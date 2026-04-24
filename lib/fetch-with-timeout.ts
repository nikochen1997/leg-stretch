/**
 * 带 Abort 的 fetch，超时后抛出，便于与总超时一起映射用户文案
 */
export async function fetchWithTimeout(
  input: string | URL | globalThis.Request,
  init: RequestInit | undefined,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") {
      throw new Error("API_CALL_TIMEOUT");
    }
    throw e;
  } finally {
    clearTimeout(t);
  }
}
