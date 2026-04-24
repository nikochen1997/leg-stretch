import { errorMessageForClient } from "@/lib/api-error";
import { REPLICATE_BG_REMOVER } from "@/lib/replicate-models";
import { normalizeReplicateImageOutput } from "@/lib/replicate-url";
import Replicate from "replicate";
import { NextResponse } from "next/server";

export const maxDuration = 300;

const replicate = () =>
  new Replicate({
    auth: process.env.REPLICATE_API_TOKEN ?? "",
    /** 默认 true 时 run() 返回 FileOutput 流，与 JSON 中的 url 解析逻辑不符 */
    useFileOutput: false,
  });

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
    const t0 = Date.now();
    const out = await replicate().run(
      REPLICATE_BG_REMOVER as `${string}/${string}`,
      {
        input: {
          image: `data:${mimeType};base64,${base64}`,
          background_type: "rgba",
        },
      }
    );
    const elapsedS = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`[remove-bg] Replicate 处理耗时: ${elapsedS}s`);
    const url = normalizeReplicateImageOutput(out);
    return NextResponse.json({ url });
  } catch (e) {
    const detail = errorMessageForClient(e);
    console.error("remove-bg", detail, e);
    return NextResponse.json(
      { error: "图片处理失败，请稍后重试", detail },
      { status: 500 }
    );
  }
}
