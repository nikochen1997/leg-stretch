/**
 * Replicate 各模型 output 可能为 string 或 string[]；SDK 在 useFileOutput 为 true 时可能为流对象
 */
export function normalizeReplicateImageOutput(
  out: unknown
): string {
  if (typeof out === "string" && out.length > 0) {
    return out;
  }
  if (Array.isArray(out) && out.length > 0) {
    const u = out[0];
    if (typeof u === "string" && u.length > 0) {
      return u;
    }
  }
  if (
    out != null &&
    typeof out === "object" &&
    "url" in (out as object) &&
    typeof (out as { url: unknown }).url === "string"
  ) {
    return (out as { url: string }).url;
  }
  throw new Error("Replicate 未返回有效图片地址");
}
