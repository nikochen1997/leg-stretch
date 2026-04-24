import {
  drawContactShadow,
  drawFeetAreaShadow,
  featherEdges,
  getFootprintFromAlpha,
  sampleGroundBrightness,
} from "@/lib/edge-and-shadow";

/**
 * 只拉伸「髋–踝」之间（大腿+小腿），脚踝以下（鞋、底、原图阴影）原样保留下移。
 * 总增量中大腿 / 小腿按 55% / 45% 分配；上半身与脚段不做纵向缩放。
 */
export function stretchLegs(
  personCanvas: HTMLCanvasElement,
  hipY: number,
  kneeY: number,
  ankleY: number,
  stretchRatio: number
): HTMLCanvasElement {
  const w = personCanvas.width;
  const h = personCanvas.height;
  const top = Math.max(0, Math.min(hipY, h));
  const knee = Math.max(top, Math.min(kneeY, h));
  const ankle = Math.max(knee, Math.min(ankleY, h));

  const legLength = ankle - top;
  if (legLength <= 0) {
    return cloneCanvas(personCanvas);
  }

  const totalExtra = Math.round(legLength * (stretchRatio - 1));
  const thighLen = knee - top;
  const calfLen = ankle - knee;
  const extraThigh = Math.round(totalExtra * 0.55);
  const extraCalf = totalExtra - extraThigh;
  const newH = h + totalExtra;

  const out = document.createElement("canvas");
  out.width = w;
  out.height = newH;
  const ctx = out.getContext("2d");
  if (!ctx) {
    return cloneCanvas(personCanvas);
  }

  ctx.clearRect(0, 0, w, newH);
  // 0 .. hipY 不变
  if (top > 0) {
    ctx.drawImage(personCanvas, 0, 0, w, top, 0, 0, w, top);
  }
  // 大腿段
  if (thighLen > 0) {
    ctx.drawImage(
      personCanvas,
      0,
      top,
      w,
      thighLen,
      0,
      top,
      w,
      thighLen + extraThigh
    );
  }
  const thighBottom = top + thighLen + extraThigh;
  // 小腿段
  if (calfLen > 0) {
    ctx.drawImage(
      personCanvas,
      0,
      knee,
      w,
      calfLen,
      0,
      thighBottom,
      w,
      calfLen + extraCalf
    );
  }
  // 脚踝以下整体下移
  const below = h - ankle;
  if (below > 0) {
    const footTop = ankle + totalExtra;
    ctx.drawImage(personCanvas, 0, ankle, w, below, 0, footTop, w, below);
  }

  return out;
}

function cloneCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = source.width;
  c.height = source.height;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.drawImage(source, 0, 0);
  }
  return c;
}

/**
 * 将原图 + 带透明人物合成（人物绘制在 offset 位置；当前阶段人物与底图同尺寸、offset=0）
 */
export function composite(
  bgCanvas: HTMLCanvasElement,
  personCanvas: HTMLCanvasElement,
  offsetX = 0,
  offsetY = 0
): HTMLCanvasElement {
  const result = document.createElement("canvas");
  result.width = bgCanvas.width;
  result.height = bgCanvas.height;
  const ctx = result.getContext("2d");
  if (!ctx) {
    return result;
  }
  ctx.drawImage(bgCanvas, 0, 0);
  ctx.drawImage(personCanvas, offsetX, offsetY);
  return result;
}

export function loadImageToCanvas(
  source: string | HTMLImageElement
): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img: HTMLImageElement =
      typeof source === "string" ? new Image() : source;
    if (typeof source === "string") {
      img.crossOrigin = "anonymous";
    }
    const done = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const x = c.getContext("2d");
      if (x) {
        x.drawImage(img, 0, 0);
        resolve(c);
      } else {
        reject(new Error("无法获得 Canvas 上下文"));
      }
    };
    if (img.complete && img.naturalWidth) {
      done();
      return;
    }
    img.onload = done;
    img.onerror = () => reject(new Error("图片加载失败"));
    if (typeof source === "string") {
      img.src = source;
    }
  });
}

/** 以图片高度为基准的归一化关键点，用于在尚未接入 MediaPipe 时调参（0~1） */
export const HARDCODED_LANDMARKS = {
  /** 左右髋中较高一点 = 腿部区域上沿（Y 小） / 以全身照常见比例 */
  hipY: 0.4,
  kneeY: 0.62,
  ankleY: 0.9,
  headTopY: 0.06,
  headBottomY: 0.2,
  footLeftX: 0.36,
  footRightX: 0.64,
} as const;

export function yFromNormalized(frac: number, height: number): number {
  return Math.round(frac * height);
}

export function xFromNormalized(frac: number, width: number): number {
  return Math.round(frac * width);
}

/**
 * 头部区域抠图内半透明像素比例过高，常见于镜面/反射导致 alpha 发虚
 */
export function isMirrorReflectionLikely(
  personCanvas: HTMLCanvasElement,
  headTopY: number,
  headBottomY: number
): boolean {
  const t = Math.max(0, Math.floor(headTopY));
  const b = Math.min(
    personCanvas.height,
    Math.max(t + 1, Math.ceil(headBottomY))
  );
  const w = personCanvas.width;
  if (b <= t || w < 1) {
    return false;
  }
  const ctx = personCanvas.getContext("2d");
  if (!ctx) {
    return false;
  }
  const { data } = ctx.getImageData(0, t, w, b - t);
  let semi = 0;
  let personPx = 0;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] ?? 0;
    if (a > 10) {
      personPx++;
      if (a < 200) {
        semi++;
      }
    }
  }
  if (personPx < 20) {
    return false;
  }
  return semi / personPx > 0.3;
}

/**
 * 将去人物背景纵向补齐到与拉伸后人物同高（用底图最下方一条带做纵向平铺/拉伸，便于本地无 API 时预览）
 */
export function extendBackgroundToHeight(
  bgCanvas: HTMLCanvasElement,
  minHeight: number
): HTMLCanvasElement {
  const w = bgCanvas.width;
  const h = bgCanvas.height;
  if (minHeight <= h) {
    return cloneToCanvas(bgCanvas, h);
  }
  const out = document.createElement("canvas");
  out.width = w;
  out.height = minHeight;
  const ctx = out.getContext("2d");
  if (!ctx) {
    return cloneToCanvas(bgCanvas, h);
  }
  ctx.drawImage(bgCanvas, 0, 0);
  const band = Math.min(32, h);
  const topBandY = h - band;
  let y = h;
  while (y < minHeight) {
    const chunkH = Math.min(band, minHeight - y);
    ctx.drawImage(
      bgCanvas,
      0,
      topBandY,
      w,
      band,
      0,
      y,
      w,
      chunkH
    );
    y += chunkH;
  }
  return out;
}

function cloneToCanvas(
  source: HTMLCanvasElement,
  useHeight: number
): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = source.width;
  c.height = useHeight;
  const x = c.getContext("2d");
  if (x) {
    x.drawImage(source, 0, 0, source.width, useHeight, 0, 0, source.width, useHeight);
  }
  return c;
}

/**
 * 将源画布绘制到与目标等宽高（人物与底图同构图时常需先对齐再检测/拉伸）
 */
export function matchCanvasSize(
  source: HTMLCanvasElement,
  targetW: number,
  targetH: number
): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = targetW;
  c.height = targetH;
  const x = c.getContext("2d");
  if (x) {
    x.drawImage(source, 0, 0, source.width, source.height, 0, 0, targetW, targetH);
  }
  return c;
}

export type BuildPreviewOptions = {
  featherRadius?: number;
};

/**
 * 人物、底图尺寸可不一致，先按底图等比铺满人物，再对关键点作纵向缩放后拉伸。
 * 合成：干净背景 → 双脚区域椭圆阴 → 鞋底接触阴影 → 羽化后人物。
 */
export function buildFinalPreview(
  bgCanvas: HTMLCanvasElement,
  personCanvas: HTMLCanvasElement,
  hipY: number,
  kneeY: number,
  ankleY: number,
  stretchRatio: number,
  options?: BuildPreviewOptions
): HTMLCanvasElement {
  const tw = bgCanvas.width;
  const th = bgCanvas.height;
  const aligned = matchCanvasSize(personCanvas, tw, th);
  const scaleX = tw / personCanvas.width;
  const scaleY = th / personCanvas.height;
  const hip = Math.round(hipY * scaleY);
  const knee = Math.round(kneeY * scaleY);
  const ankle = Math.round(ankleY * scaleY);
  const stretched = stretchLegs(aligned, hip, knee, ankle, stretchRatio);
  const fr = options?.featherRadius ?? 2.5;
  const feathered = featherEdges(stretched, fr);

  const fpA = getFootprintFromAlpha(aligned);
  const fpF = getFootprintFromAlpha(feathered);
  const fOrig = fpA?.bottomY ?? th - 1;
  const fStr = fpF?.bottomY ?? stretched.height - 1;
  const cOrig = fpA?.centerX ?? tw / 2;
  const cStr = fpF?.centerX ?? tw / 2;
  const offsetX = cOrig - cStr;
  const offsetY = fOrig - fStr;

  if (offsetY < -th * 0.2) {
    if (typeof console !== "undefined" && console.warn) {
      console.warn(
        "LegStretch: 人物上方裁切较多，可尝试调低拉伸程度"
      );
    }
  }

  const out = document.createElement("canvas");
  out.width = tw;
  out.height = th;
  const ctx = out.getContext("2d");
  if (!ctx) {
    return out;
  }
  ctx.drawImage(bgCanvas, 0, 0, tw, th, 0, 0, tw, th);

  const footForSample = getFootprintFromAlpha(aligned);
  const groundBrightness = sampleGroundBrightness(
    bgCanvas,
    footForSample?.bottomY ?? th - 1,
    footForSample?.centerX ?? tw / 2
  );
  drawFeetAreaShadow(
    ctx,
    feathered,
    offsetX,
    offsetY,
    groundBrightness
  );
  drawContactShadow(
    ctx,
    feathered,
    offsetX,
    offsetY,
    groundBrightness
  );

  ctx.drawImage(feathered, offsetX, offsetY);
  return out;
}
