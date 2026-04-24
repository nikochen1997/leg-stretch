"use client";

export function isHeicFile(file: File): boolean {
  const t = file.type.toLowerCase();
  if (t === "image/heic" || t === "image/heif") {
    return true;
  }
  const n = file.name.toLowerCase();
  return n.endsWith(".heic") || n.endsWith(".heif");
}

/**
 * 将 HEIC/HEIF 转为 JPEG；非 HEIC 原样返回。
 */
export async function convertHeicToJpegIfNeeded(file: File): Promise<File> {
  if (!isHeicFile(file)) {
    return file;
  }
  const { default: heic2any } = await import("heic2any");
  const blob = await heic2any({
    blob: file,
    toType: "image/jpeg",
    quality: 0.92,
  });
  const resultBlob = Array.isArray(blob) ? blob[0] : blob;
  if (!resultBlob) {
    throw new Error("HEIC 转 JPEG 失败");
  }
  const name = file.name
    .replace(/\.heic$/i, ".jpg")
    .replace(/\.heif$/i, ".jpg");
  return new File([resultBlob], name, { type: "image/jpeg" });
}
