const DEFAULT_MAX = 2000;

/**
 * 将已解码的图缩放到指定输出尺寸
 */
export function scaleImageToCanvas(
  img: HTMLImageElement,
  targetW: number,
  targetH: number
): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = targetW;
  c.height = targetH;
  const ctx = c.getContext("2d");
  if (!ctx) {
    throw new Error("无法创建 Canvas 上下文以缩放");
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return c;
}

function canvasToObjectUrl(
  c: HTMLCanvasElement,
  mime: "image/png" | "image/jpeg",
  quality?: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    c.toBlob(
      (b) => {
        if (!b) {
          reject(new Error("无法导出为 Blob"));
          return;
        }
        resolve(URL.createObjectURL(b));
      },
      mime,
      quality
    );
  });
}

/** 将人物（通常含透明）以 PNG 导出为 blob: URL，避免 JPEG 去透明 */
export function personCanvasToObjectUrl(
  c: HTMLCanvasElement
): Promise<string> {
  return canvasToObjectUrl(c, "image/png");
}

export function backgroundCanvasToObjectUrl(
  c: HTMLCanvasElement
): Promise<string> {
  return canvasToObjectUrl(c, "image/jpeg", 0.95);
}

/**
 * 将 data URL 中的 base64 或裸 base64 缩放到长边不超过 maxLongEdge
 */
export function resizeBase64ImageToMaxLongEdge(
  base64: string,
  imageMime: "image/jpeg" | "image/png",
  maxLongEdge: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const m = `data:${imageMime};base64,`;
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        const long = Math.max(w, h);
        if (long <= maxLongEdge) {
          resolve(base64);
          return;
        }
        const s = maxLongEdge / long;
        const nw = Math.round(w * s);
        const nh = Math.round(h * s);
        const c = document.createElement("canvas");
        c.width = nw;
        c.height = nh;
        const x = c.getContext("2d");
        if (!x) {
          reject(new Error("无法缩放 base64 图"));
          return;
        }
        x.drawImage(img, 0, 0, nw, nh);
        const outMime = imageMime;
        if (outMime === "image/jpeg") {
          const dataUrl = c.toDataURL("image/jpeg", 0.9);
          resolve(dataUrl.split(",")[1] ?? base64);
        } else {
          const dataUrl = c.toDataURL("image/png");
          resolve(dataUrl.split(",")[1] ?? base64);
        }
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = () => {
      reject(new Error("无法解码以缩放的图"));
    };
    img.src = m + base64;
  });
}

/**
 * 长边压到 maxLongEdge 内，仅在上传/送 API 前使用，保持 JPEG 或 PNG
 */
export function resizeImageFileIfNeeded(
  file: File,
  maxLongEdge = DEFAULT_MAX
): Promise<File> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("请使用图片文件"));
      return;
    }
    const img = new Image();
    const o = URL.createObjectURL(file);
    img.onload = () => {
      try {
        URL.revokeObjectURL(o);
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        const long = Math.max(w, h);
        if (long <= maxLongEdge) {
          resolve(file);
          return;
        }
        const scale = maxLongEdge / long;
        const nw = Math.round(w * scale);
        const nh = Math.round(h * scale);
        const c = document.createElement("canvas");
        c.width = nw;
        c.height = nh;
        const x = c.getContext("2d");
        if (!x) {
          reject(new Error("无法压缩图片"));
          return;
        }
        x.drawImage(img, 0, 0, nw, nh);
        c.toBlob(
          (b) => {
            if (!b) {
              reject(new Error("压缩失败"));
              return;
            }
            const name = file.name.replace(/\.[^.]+$/, "_resized.jpg");
            resolve(
              new File([b], name, {
                type: "image/jpeg",
                lastModified: Date.now(),
              })
            );
          },
          "image/jpeg",
          0.92
        );
      } catch (e) {
        URL.revokeObjectURL(o);
        reject(e);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(o);
      reject(new Error("无法读取该图片"));
    };
    img.src = o;
  });
}
