const MSG = {
  multiplePeople: "检测到照片中有多个人物，目前仅支持单人照片处理，请重新上传单人全身照",
  noPerson: "未能识别到完整人物，请上传清晰的全身站立照（确保腿部完整可见）",
  incompleteLegs: "未能识别完整腿部，请确保照片中包含从腰部到脚部的完整画面",
  processTimeout: "处理时间较长，请稍后重试。建议上传较小的照片（3MB以内）以加快处理速度。",
  tooLarge: "图片超过 10MB 限制，请压缩后重新上传",
  badFormat: "仅支持 JPG、PNG、HEIC 格式的图片",
  apiFail: "图片处理失败，请稍后重试",
} as const;

/**
 * 将技术类 Error.message 转为用户可读的短句（见 cursor_prompt_ui_polish 文案表）
 */
export function mapProcessErrorToUserMessage(err: unknown): string {
  if (!(err instanceof Error)) {
    return MSG.apiFail;
  }
  const m = err.message;
  if (m === "PROCESS_TIMEOUT" || m.includes("PROCESS_TIMEOUT")) {
    return MSG.processTimeout;
  }
  if (m === "API_CALL_TIMEOUT" || m.includes("API_CALL_TIMEOUT")) {
    return MSG.processTimeout;
  }
  if (m.includes("处理超时") || m.includes("AbortError")) {
    return MSG.processTimeout;
  }
  if (m.includes("检测到多人")) {
    return MSG.multiplePeople;
  }
  if (m.includes("未检测到人物") || m.includes("未检测到人")) {
    return MSG.noPerson;
  }
  if (
    m.includes("未能识别完整腿部") ||
    m.includes("完整腿") ||
    m.includes("请上传包含完整双腿")
  ) {
    return MSG.incompleteLegs;
  }
  if (m.includes("10MB") || m.includes("小一些")) {
    return MSG.tooLarge;
  }
  if (m.includes("JPG") && m.includes("PNG")) {
    return MSG.badFormat;
  }
  if (m.includes("图片处理失败，请稍后重试")) {
    return MSG.apiFail;
  }
  if (m.includes("未能") && m.includes("识别") && m.includes("人物")) {
    return MSG.noPerson;
  }
  return m;
}
