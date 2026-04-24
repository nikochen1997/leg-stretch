/**
 * 将服务端异常转为可 JSON 返回的文案，便于联调时看到 Replicate 原始信息
 */
export function errorMessageForClient(e: unknown): string {
  if (e instanceof Error) {
    return e.message;
  }
  return String(e);
}
