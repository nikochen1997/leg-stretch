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

type Body = {
  imageBase64: string;
  maskBase64: string;
  imageMime?: string;
};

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
    const t0 = Date.now();
    const out = await replicate().run(REPLICATE_BRIA_REF as `${string}/${string}`, {
      input: {
        image: `data:${imageMime};base64,${body.imageBase64}`,
        mask: `data:image/png;base64,${body.maskBase64}`,
      },
    });
    const elapsedS = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`[remove-person] Replicate 处理耗时: ${elapsedS}s`);
    const url = normalizeReplicateImageOutput(out);
    return NextResponse.json({ url });
  } catch (e) {
    const detail = errorMessageForClient(e);
    console.error("remove-person", detail, e);
    return NextResponse.json(
      { error: "图片处理失败，请稍后重试", detail },
      { status: 500 }
    );
  }
}
