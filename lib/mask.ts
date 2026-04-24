/**
 * 从带透明通道的人物图中生成 bria/eraser 用 mask：人物区域为白、背景为黑
 */
export function generateMaskFromTransparentPNG(
  transparentImage: HTMLImageElement
): string {
  const canvas = document.createElement("canvas");
  canvas.width = transparentImage.naturalWidth;
  canvas.height = transparentImage.naturalHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("无法创建 Canvas 上下文以生成蒙版");
  }
  ctx.drawImage(transparentImage, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = imageData;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] ?? 0;
    if (a > 30) {
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = 255;
    } else {
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL("image/png").split(",")[1] ?? "";
}
