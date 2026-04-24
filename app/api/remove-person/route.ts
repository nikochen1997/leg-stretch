import { errorMessageForClient } from "@/lib/api-error";
import { REPLICATE_BRIA_REF } from "@/lib/replicate-models";
import { normalizeReplicateImageOutput } from "@/lib/replicate-url";
import Replicate from "replicate";
import { NextResponse } from "next/server";

export const maxDuration = 300;

const replicate = () =>
  new Replicate({
    auth: process.env.REPLICATE_API_TOKEN ?? "",
    useFileOutput: false,
  });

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

type Body = {
  imageBase64: string;
  maskBase64: string;
  imageMime?: string;
};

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
    console.error("remove-person poll", detail, e);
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
    const body: Body = await req.json();
    if (!body.imageBase64 || !body.maskBase64) {
      return NextResponse.json({ error: "缺少图或蒙版" }, { status: 400 });
    }
    const imageMime = body.imageMime && body.imageMime.startsWith("image/")
      ? body.imageMime
      : "image/jpeg";
    const imageBytes = Math.floor((body.imageBase64.length * 3) / 4);
    const maskBytes = Math.floor((body.maskBase64.length * 3) / 4);
    const imageKB = Math.round(imageBytes / 1024);
    const maskKB = Math.round(maskBytes / 1024);
    console.log(
      `[remove-person] 主图(解码后约): ${imageKB}KB, Mask(解码后约): ${maskKB}KB`
    );
    if (imageKB > 2048) {
      console.warn(
        `[remove-person] 警告: 主图过大 (${imageKB}KB)，压缩可能未生效`
      );
    }
    const prediction = await replicate().predictions.create({
      model: REPLICATE_BRIA_REF,
      input: {
        image: `data:${imageMime};base64,${body.imageBase64}`,
        mask: `data:image/png;base64,${body.maskBase64}`,
      },
    });
    if (!prediction.id) {
      return NextResponse.json(
        { error: "Replicate 未返回任务 id" },
        { status: 500 }
      );
    }
    console.log(`[remove-person] 已创建预测: ${prediction.id}`);
    return NextResponse.json({ id: prediction.id });
  } catch (e) {
    const detail = errorMessageForClient(e);
    console.error("remove-person", detail, e);
    return NextResponse.json(
      { error: "图片处理失败，请稍后重试", detail },
      { status: 500 }
    );
  }
}
