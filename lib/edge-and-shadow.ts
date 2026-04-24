/**
 * 脚底真实阴影、椭圆阴影兜底、alpha 边缘羽化（与 cursor_prompt_shadow_edge 一致）
 */

const ALPHA_CUT = 30;

/**
 * 对人物边缘做轻微羽化，减轻与背景的割裂
 */
export function featherEdges(
  personCanvas: HTMLCanvasElement,
  featherRadius: number
): HTMLCanvasElement {
  const w = personCanvas.width;
  const h = personCanvas.height;
  const t = document.createElement("canvas");
  t.width = w;
  t.height = h;
  const tctx = t.getContext("2d");
  if (!tctx) {
    return personCanvas;
  }
  tctx.drawImage(personCanvas, 0, 0);
  const imageData = tctx.getImageData(0, 0, w, h);
  const { data } = imageData;
  const n = w * h;
  const alpha = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    alpha[i] = (data[i * 4 + 3] ?? 0) / 255;
  }
  const blurred = boxBlurAlpha(alpha, w, h, Math.max(1, Math.floor(featherRadius)));
  for (let i = 0; i < n; i++) {
    const oa = alpha[i];
    if (oa > 0 && oa < 0.95) {
      data[i * 4 + 3] = Math.round(Math.min(1, blurred[i]) * 255);
    } else if (oa >= 0.95) {
      const x = i % w;
      const y = Math.floor(i / w);
      let nearEdge = false;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
            if (alpha[ny * w + nx] < 0.1) {
              nearEdge = true;
              break;
            }
          }
        }
        if (nearEdge) {
          break;
        }
      }
      if (nearEdge) {
        data[i * 4 + 3] = Math.round(
          Math.min(oa, blurred[i] * 1.12) * 255
        );
      }
    }
  }
  tctx.putImageData(imageData, 0, 0);
  return t;
}

function boxBlurAlpha(
  alpha: Float32Array,
  width: number,
  height: number,
  radius: number
): Float32Array {
  let src = new Float32Array(alpha);
  let dst = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let s = 0;
      let c = 0;
      for (let dx = -radius; dx <= radius; dx++) {
        const nx = x + dx;
        if (nx >= 0 && nx < width) {
          s += src[y * width + nx]!;
          c++;
        }
      }
      dst[y * width + x] = c ? s / c : 0;
    }
  }
  src = dst;
  dst = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let s = 0;
      let c = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const ny = y + dy;
        if (ny >= 0 && ny < height) {
          s += src[ny * width + x]!;
          c++;
        }
      }
      dst[y * width + x] = c ? s / c : 0;
    }
  }
  return dst;
}

export function getAverageBrightness(
  d: Uint8ClampedArray,
  step = 4
): number {
  let sum = 0;
  let c = 0;
  for (let i = 0; i < d.length; i += step) {
    sum += ((d[i]! + d[i + 1]! + d[i + 2]!) / 3);
    c++;
  }
  return c ? sum / c : 0;
}

/**
 * 脚底下与侧向地面相比明显更暗 → 认为有真实可提取的阴影
 */
export function hasNaturalShadow(
  originalCanvas: HTMLCanvasElement,
  footBottomY: number,
  footCenterX: number
): boolean {
  const w = originalCanvas.width;
  const h = originalCanvas.height;
  const y0 = Math.min(
    h - 25,
    Math.max(0, Math.floor(footBottomY) - 5)
  );
  const cx = Math.max(30, Math.min(w - 90, Math.floor(footCenterX) - 30));
  const gx = Math.max(0, Math.min(w - 60, cx + 100));
  if (y0 < 0 || y0 + 20 > h) {
    return false;
  }
  const sctx = originalCanvas.getContext("2d");
  if (!sctx) {
    return false;
  }
  const underFoot = sctx.getImageData(cx, y0, 60, 20);
  const sideGround = sctx.getImageData(gx, y0, 60, 20);
  const a1 = getAverageBrightness(underFoot.data);
  const a2 = getAverageBrightness(sideGround.data);
  return a2 - a1 > 20;
}

type Footprint = { bottomY: number; left: number; right: number; centerX: number };

export function getFootprintFromAlpha(c: HTMLCanvasElement): Footprint | null {
  const w = c.width;
  const h = c.height;
  const d = c
    .getContext("2d")
    ?.getImageData(0, 0, w, h)
    .data;
  if (!d) {
    return null;
  }
  let bottomY = -1;
  for (let y = h - 1; y >= 0; y--) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3]! > ALPHA_CUT) {
        bottomY = y;
        break;
      }
    }
    if (bottomY >= 0) {
      break;
    }
  }
  if (bottomY < 0) {
    return null;
  }
  let left = w;
  let right = 0;
  const y0 = bottomY;
  for (let y = y0; y > Math.max(0, y0 - 40); y--) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3]! > ALPHA_CUT) {
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
    }
  }
  if (right < left) {
    return { bottomY, left: 0, right: w, centerX: w / 2 };
  }
  return {
    bottomY,
    left,
    right,
    centerX: (left + right) / 2,
  };
}

/**
 * 在脚底侧旁采样干净背景，估计地面灰度，供接触阴影强度自适配
 */
export function sampleGroundBrightness(
  bgCanvas: HTMLCanvasElement,
  footBottomY: number,
  footCenterX: number
): number {
  const ctx = bgCanvas.getContext("2d");
  if (!ctx) {
    return 128;
  }
  const w = bgCanvas.width;
  const h = bgCanvas.height;
  const sampleX = Math.min(w - 40, Math.max(0, footCenterX + 80));
  const sampleY = Math.min(h - 20, Math.max(0, footBottomY - 5));
  const sampleW = Math.min(40, w - sampleX);
  const sampleH = Math.min(15, h - sampleY);
  if (sampleW < 4 || sampleH < 4) {
    return 128;
  }
  const imageData = ctx.getImageData(sampleX, sampleY, sampleW, sampleH);
  return getAverageBrightness(imageData.data);
}

const CONTACT_SMOOTH_RADIUS = 3;
const CONTACT_SHADOW_DEPTH = 20;
const CONTACT_LINE_OPACITY = 1;
const HORIZ_SPREAD = 4;
const CONTACT_BLUR_PX = 1.5;

/**
 * 沿透明人物底部每列的 alpha 轮廓画接触阴影：外圈渐隐 + 横扩会经模糊，紧贴鞋底一截单独叠一层零模糊，更实更黑
 */
export function drawContactShadow(
  ctx: CanvasRenderingContext2D,
  personCanvas: HTMLCanvasElement,
  offsetX: number,
  offsetY: number,
  groundBrightness?: number
): void {
  const w = personCanvas.width;
  const h = personCanvas.height;
  if (w < 2 || h < 2) {
    return;
  }
  const pCtx = personCanvas.getContext("2d");
  if (!pCtx) {
    return;
  }
  const imageData = pCtx.getImageData(0, 0, w, h);
  const data = imageData.data;
  const bottomEdge: number[] = new Array(w).fill(-1);
  for (let x = 0; x < w; x++) {
    for (let y = h - 1; y >= 0; y--) {
      if (data[(y * w + x) * 4 + 3]! > ALPHA_CUT) {
        bottomEdge[x] = y;
        break;
      }
    }
  }

  let maxOpacity = 0.55;
  if (groundBrightness !== undefined) {
    if (groundBrightness < 80) {
      maxOpacity = 0.65;
    } else if (groundBrightness < 140) {
      maxOpacity = 0.55;
    } else {
      maxOpacity = 0.42;
    }
  }

  const shadowDepth = CONTACT_SHADOW_DEPTH;
  const shadowH = h + shadowDepth + 10;
  const contactLineOpacity = CONTACT_LINE_OPACITY;
  const smoothRadius = CONTACT_SMOOTH_RADIUS;
  const horizSpread = HORIZ_SPREAD;

  const softCanvas = document.createElement("canvas");
  softCanvas.width = w;
  softCanvas.height = shadowH;
  const sharpCanvas = document.createElement("canvas");
  sharpCanvas.width = w;
  sharpCanvas.height = shadowH;
  const sCtx = softCanvas.getContext("2d");
  if (!sCtx) {
    return;
  }
  const softData = sCtx.createImageData(w, shadowH);
  const sd = softData.data;
  const sharpData = sCtx.createImageData(w, shadowH);
  const sSharp = sharpData.data;

  for (let x = 0; x < w; x++) {
    const edgeY = bottomEdge[x]!;
    if (edgeY < 0) {
      continue;
    }
    let avgEdgeY = 0;
    let count = 0;
    for (let dx = -smoothRadius; dx <= smoothRadius; dx++) {
      const nx = x + dx;
      if (nx >= 0 && nx < w && bottomEdge[nx]! >= 0) {
        avgEdgeY += bottomEdge[nx]!;
        count++;
      }
    }
    if (count === 0) {
      continue;
    }
    avgEdgeY /= count;

    const r = Math.round(avgEdgeY);
    for (let dy = 0; dy <= 5; dy++) {
      const py = r + dy + 1;
      if (py < 0 || py >= shadowH) {
        continue;
      }
      const opacity = contactLineOpacity * maxOpacity * (1 - dy / 6);
      const idx = (py * w + x) * 4;
      const a = Math.round(opacity * 255);
      if (a > (sSharp[idx + 3] ?? 0)) {
        sSharp[idx] = 0;
        sSharp[idx + 1] = 0;
        sSharp[idx + 2] = 0;
        sSharp[idx + 3] = a;
      }
    }

    const gradientStart = 6;
    for (let dy = 7; dy <= shadowDepth; dy++) {
      const py = r + dy;
      if (py < 0 || py >= shadowH) {
        continue;
      }
      const t = (dy - gradientStart) / (shadowDepth - gradientStart);
      const opacity = maxOpacity * 0.6 * (1 - t) * (1 - t);
      const idx = (py * w + x) * 4;
      const a = Math.round(opacity * 255);
      if (a > (sd[idx + 3] ?? 0)) {
        sd[idx] = 0;
        sd[idx + 1] = 0;
        sd[idx + 2] = 0;
        sd[idx + 3] = a;
      }
    }

    for (let dx = -horizSpread; dx <= horizSpread; dx++) {
      if (dx === 0) {
        continue;
      }
      const nx = x + dx;
      if (nx < 0 || nx >= w) {
        continue;
      }
      const hFade = 1 - Math.abs(dx) / (horizSpread + 1);
      for (let dy = 1; dy <= 6; dy++) {
        const py = r + dy;
        if (py < 0 || py >= shadowH) {
          continue;
        }
        const vFade = 1 - dy / 7;
        const opacity = maxOpacity * 0.3 * hFade * vFade;
        const idx = (py * w + nx) * 4;
        const a = Math.round(opacity * 255);
        if (a > (sd[idx + 3] ?? 0)) {
          sd[idx] = 0;
          sd[idx + 1] = 0;
          sd[idx + 2] = 0;
          sd[idx + 3] = a;
        }
      }
    }
  }

  sCtx.putImageData(softData, 0, 0);
  const sharpCtx = sharpCanvas.getContext("2d");
  if (!sharpCtx) {
    return;
  }
  sharpCtx.putImageData(sharpData, 0, 0);

  ctx.save();
  ctx.filter = `blur(${CONTACT_BLUR_PX}px)`;
  ctx.drawImage(softCanvas, offsetX, offsetY);
  ctx.restore();

  ctx.save();
  ctx.filter = "none";
  ctx.drawImage(sharpCanvas, offsetX, offsetY);
  ctx.restore();
}

/**
 * 在双足包络范围内画扁椭圆柔和暗区，覆盖脚间地面（比接触阴影更浅）
 */
export function drawFeetAreaShadow(
  ctx: CanvasRenderingContext2D,
  personCanvas: HTMLCanvasElement,
  offsetX: number,
  offsetY: number,
  groundBrightness?: number
): void {
  const foot = getFootprintFromAlpha(personCanvas);
  if (!foot) {
    return;
  }
  const { bottomY, left, right, centerX } = foot;
  const shadowWidth = (right - left) * 1.1;
  if (shadowWidth < 10) {
    return;
  }
  let opacity = 0.4;
  if (groundBrightness !== undefined) {
    if (groundBrightness < 80) {
      opacity = 0.5;
    } else if (groundBrightness < 140) {
      opacity = 0.4;
    } else {
      opacity = 0.3;
    }
  }
  const shadowCenterX = offsetX + centerX;
  const shadowCenterY = offsetY + bottomY + 3;
  const shadowHeight = Math.max(5, shadowWidth * 0.15);
  ctx.save();
  ctx.translate(shadowCenterX, shadowCenterY);
  ctx.scale(1, shadowHeight / shadowWidth);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, shadowWidth / 2);
  g.addColorStop(0, `rgba(0,0,0,${opacity})`);
  g.addColorStop(0.5, `rgba(0,0,0,${opacity * 0.5})`);
  g.addColorStop(0.8, `rgba(0,0,0,${opacity * 0.15})`);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, shadowWidth / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * 对脚底区域向下膨胀 mask，用原图色 + 渐隐 alpha 合成，再「抠出」只保留比抠图多出来的那部分
 */
export function buildRealShadowLayer(
  transparentPerson: HTMLCanvasElement,
  originalColor: HTMLCanvasElement,
  expandPixels: number
): HTMLCanvasElement {
  const w = transparentPerson.width;
  const h = transparentPerson.height;
  const pctx = transparentPerson.getContext("2d");
  if (!pctx) {
    return transparentPerson;
  }
  const personData = pctx.getImageData(0, 0, w, h);
  const pd = personData.data;
  const bottomEdge: { x: number; y: number }[] = [];
  for (let x = 0; x < w; x++) {
    for (let y = h - 1; y >= 0; y--) {
      if (pd[(y * w + x) * 4 + 3]! > ALPHA_CUT) {
        bottomEdge.push({ x, y });
        break;
      }
    }
  }
  if (bottomEdge.length === 0) {
    return transparentPerson;
  }
  const maxY = Math.max(...bottomEdge.map((e) => e.y));
  const footThreshold = maxY - 35;
  const expanded = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    expanded[i] = pd[i * 4 + 3]!;
  }
  const horz = Math.max(2, Math.round(expandPixels * 0.35));
  for (const point of bottomEdge) {
    if (point.y < footThreshold) {
      continue;
    }
    for (let dy = 1; dy <= expandPixels; dy++) {
      const ny = point.y + dy;
      if (ny >= h) {
        break;
      }
      const t = 1.0 - dy / expandPixels;
      const a = 180 * t * t;
      const idx = ny * w + point.x;
      expanded[idx] = Math.max(expanded[idx]!, a);
    }
    for (let dx = -horz; dx <= horz; dx++) {
      const nx0 = point.x + dx;
      if (nx0 < 0 || nx0 >= w) {
        continue;
      }
      for (let dy = 1; dy <= expandPixels; dy++) {
        const ny = point.y + dy;
        if (ny >= h) {
          break;
        }
        const dfx = 1.0 - Math.min(1, Math.abs(dx) / (horz + 1e-6));
        const t = 1.0 - dy / expandPixels;
        const a = 120 * dfx * t * t;
        const idx = ny * w + nx0;
        expanded[idx] = Math.max(expanded[idx]!, a);
      }
    }
  }
  const colorCopy = document.createElement("canvas");
  colorCopy.width = w;
  colorCopy.height = h;
  const cc = colorCopy.getContext("2d");
  if (!cc) {
    return transparentPerson;
  }
  cc.drawImage(originalColor, 0, 0, w, h, 0, 0, w, h);
  const od = cc.getImageData(0, 0, w, h);
  for (let i = 0; i < w * h; i++) {
    od.data[i * 4 + 3] = Math.min(255, Math.floor(expanded[i]!));
  }
  cc.putImageData(od, 0, 0);
  const shadowOnly = document.createElement("canvas");
  shadowOnly.width = w;
  shadowOnly.height = h;
  const sx = shadowOnly.getContext("2d");
  if (!sx) {
    return transparentPerson;
  }
  sx.drawImage(colorCopy, 0, 0);
  sx.globalCompositeOperation = "destination-out";
  sx.drawImage(transparentPerson, 0, 0);
  sx.globalCompositeOperation = "source-over";
  return shadowOnly;
}

/**
 * 小腿部拉伸后，脚底以下整段下移 totalExtra 像素，阴影层同步
 */
export function mapShadowToStretchedHeight(
  shadowOnly: HTMLCanvasElement,
  totalExtra: number
): HTMLCanvasElement {
  const w = shadowOnly.width;
  const h = shadowOnly.height;
  if (totalExtra === 0) {
    return shadowOnly;
  }
  const o = document.createElement("canvas");
  o.width = w;
  o.height = h + totalExtra;
  const x = o.getContext("2d");
  if (!x) {
    return shadowOnly;
  }
  x.clearRect(0, 0, w, o.height);
  x.drawImage(shadowOnly, 0, totalExtra);
  return o;
}
