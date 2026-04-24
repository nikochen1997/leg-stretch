import { errorMessageForClient } from "@/lib/api-error";
import { REPLICATE_BG_REMOVER } from "@/lib/replicate-models";
import { normalizeReplicateImageOutput } from "@/lib/replicate-url";
import Replicate from "replicate";
import { NextResponse } from "next/server";

export const maxDuration = 300;

const replicate = () =>
  new Replicate({
    auth: process.env.REPLICATE_API_TOKEN ?? "",
    useFileOutput: false,
  });

const BG_VERSION = (() => {
  const s = String(REPLICATE_BG_REMOVER);
  const i = s.lastIndexOf(":");
  return i >= 0 ? s.slice(i + 1) : s;
})();

function jsonForPrediction(
  p: { status: string; output?: unknown; error?: unknown; id: string }
) {
  if (p.status === "succeeded" && p.output != null) {
    try {
      const url = normalizeReplicateImageOutput(p.output);
      return NextResponse.json({ status: "succeeded" as const, url });
    } catch {
      return NextResponse.json(
        { status: "failed" as const, error: "Replicate 未返回有效图片地址" },
        { status: 200 }
      );
    }
  }
  if (p.status === "failed" || p.status === "canceled") {
    const err = p.error;
    const detail =
      typeof err === "string"
        ? err
        : err != null
          ? JSON.stringify(err)
          : "Replicate 处理失败";
    return NextResponse.json({
      status: p.status,
      error: "图片处理失败，请稍后重试",
      detail,
    });
  }
  return NextResponse.json({ status: p.status });
}

export async function GET(req: Request) {
  if (!process.env.REPLICATE_API_TOKEN) {
    return NextResponse.json(
      { error: "服务器未配置 REPLICATE_API_TOKEN" },
      { status: 500 }
    );
  }
  const id = new URL(req.url).searchParams.get("id");
  if (!id?.trim()) {
    return NextResponse.json({ error: "缺少 id" }, { status: 400 });
  }
  try {
    const p = await replicate().predictions.get(id.trim());
    return jsonForPrediction(
      p as { status: string; output?: unknown; error?: unknown; id: string }
    );
  } catch (e) {
    const detail = errorMessageForClient(e);
    console.error("remove-bg poll", detail, e);
    return NextResponse.json(
      { error: "查询处理状态失败", detail },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  if (!process.env.REPLICATE_API_TOKEN) {
    return NextResponse.json(
      { error: "服务器未配置 REPLICATE_API_TOKEN" },
      { status: 500 }
    );
  }
  try {
    const formData = await req.formData();
    const file = formData.get("image");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "请上传有效图片" }, { status: 400 });
    }
    const bytes = await file.arrayBuffer();
    const receivedKB = Math.round(bytes.byteLength / 1024);
    console.log(`[remove-bg] 收到图片: ${receivedKB}KB`);
    if (receivedKB > 2048) {
      console.warn(
        `[remove-bg] 警告: 图片过大 (${receivedKB}KB)，压缩可能未生效`
      );
    }
    const base64 = Buffer.from(bytes).toString("base64");
    const mimeType = file.type || "image/jpeg";
    const prediction = await replicate().predictions.create({
      version: BG_VERSION,
      input: {
        image: `data:${mimeType};base64,${base64}`,
        background_type: "rgba",
      },
    });
    if (!prediction.id) {
      return NextResponse.json(
        { error: "Replicate 未返回任务 id" },
        { status: 500 }
      );
    }
    console.log(`[remove-bg] 已创建预测: ${prediction.id}`);
    return NextResponse.json({ id: prediction.id });
  } catch (e) {
    const detail = errorMessageForClient(e);
    console.error("remove-bg", detail, e);
    return NextResponse.json(
      { error: "图片处理失败，请稍后重试", detail },
      { status: 500 }
    );
  }
}
