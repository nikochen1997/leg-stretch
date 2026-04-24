const BILLING = "https://replicate.com/account/billing#billing";

/**
 * 将 Replicate 返回的英文/JSON 错误转为用户可读的短中文（仅处理常见码）
 */
export function humanizeReplicateError(detail: string): string {
  const d = detail.toLowerCase();
  if (
    detail.includes("402") &&
    (d.includes("insufficient credit") || d.includes("payment required"))
  ) {
    return `Replicate 账户余额不足，无法运行该模型。请到 ${BILLING} 充值，付款后等几分钟再重试。`;
  }
  if (d.includes("unauthenticated") || (detail.includes("401") && d.includes("token"))) {
    return "Replicate API 密钥无效或已撤销，请检查 .env.local 中的 REPLICATE_API_TOKEN。";
  }
  if (d.includes("429") || d.includes("rate limit")) {
    return "Replicate 请求过于频繁，请稍后再试。";
  }
  return detail;
}
