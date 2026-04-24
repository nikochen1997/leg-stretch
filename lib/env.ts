/**
 * 本地无 API/无 Key 时设为 true，使用 public/test 硬编码；线上或联调为 false
 */
export function isLocalTestMode(): boolean {
  return process.env.NEXT_PUBLIC_USE_LOCAL_TEST === "true";
}
