import { fetchWithTimeout } from "@/lib/fetch-with-timeout";
import { generateMaskFromTransparentPNG } from "@/lib/mask";
import { detectPoseLandmarks, type LegLandmarks } from "@/lib/pose-detection";
import { humanizeReplicateError } from "@/lib/replicate-user-message";
import {
  backgroundCanvasToObjectUrl,
  personCanvasToObjectUrl,
  resizeImageFileIfNeeded,
  scaleImageToCanvas,
} from "@/lib/resize-image";

const API_TIMEOUT_MS = 120_000;
const TOTAL_TIMEOUT_MS = 240_000;
const API_LONG_EDGE = 1500;
/** 单次轮询查询（GET）应在数秒内完成 */
const POLL_GET_TIMEOUT_MS = 30_000;
const POLL_INTERVAL_MS = 1_500;

export const PROCESS_STEP_LABELS = [
  "处理照片",
  "识别你的照片",
  "智能处理",
  "优化细节",
  "即将完成",
] as const;

export type ProcessStepIndex = 0 | 1 | 2 | 3 | 4;

export type ProcessResult = {
  transparentPersonURL: string;
  cleanBackgroundURL: string;
  landmarks: LegLandmarks;
  beforeObjectUrl: string;
  width: number;
  height: number;
};

export type ProcessPipelineEvent =
  | { type: "poseAndSeg"; status: "processing" | "done" }
  | { type: "erase"; status: "processing" | "done" }
  | { type: "polish"; status: "processing" | "done" };

export type OnProcessEvent = (e: ProcessPipelineEvent) => void;

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const result = r.result;
      if (typeof result === "string") {
        const b = result.split(",")[1];
        if (b) {
          resolve(b);
          return;
        }
      }
      reject(new Error("无法编码图片"));
    };
    r.onerror = () => reject(new Error("读取图片失败"));
    r.readAsDataURL(file);
  });
}

function loadImageElement(src: string | Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let objectUrl: string | null = null;
    if (src instanceof Blob) {
      objectUrl = URL.createObjectURL(src);
      img.src = objectUrl;
    } else {
      if (src.startsWith("http")) {
        img.crossOrigin = "anonymous";
      }
      img.src = src;
    }
    img.onload = () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
      resolve(img);
    };
    img.onerror = () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
      reject(new Error("图片加载失败"));
    };
  });
}

/** 用 fetch 拉取远程图为 blob 再读入，保证 mask 读取像素不污染 canvas */
export async function loadImageFromUrlAsBlob(
  url: string
): Promise<HTMLImageElement> {
  const r = await fetch(url);
  if (!r.ok) {
    throw new Error("拉取透明人物图失败，请重试");
  }
  const blob = await r.blob();
  return loadImageElement(blob);
}

export function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const o = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(o);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(o);
      reject(new Error("原图无法解码"));
    };
    img.src = o;
  });
}

type ApiJson = {
  url?: string;
  error?: string;
  detail?: string;
  id?: string;
  status?: string;
};

function messageFromApi(res: Response, j: ApiJson): string {
  if (j.detail && String(j.detail).trim()) {
    return humanizeReplicateError(String(j.detail).trim());
  }
  if (j.error) {
    return humanizeReplicateError(j.error);
  }
  return `请求失败（${res.status}）`;
}

/**
 * Replicate 异步：POST 得 id 后，短 GET 轮询直到成功或失败（避免单请求长挂导致浏览器超时）
 */
async function waitForReplicateUrl(
  startPath: string,
  startInit: RequestInit,
  pollPathForId: (id: string) => string
): Promise<string> {
  const startRes = await fetchWithTimeout(
    startPath,
    startInit,
    API_TIMEOUT_MS
  );
  const startJson: ApiJson = await startRes.json().catch(() => ({}));
  if (!startRes.ok) {
    throw new Error(messageFromApi(startRes, startJson));
  }
  const id = startJson.id;
  if (!id || typeof id !== "string") {
    throw new Error(
      startJson.error
        ? humanizeReplicateError(String(startJson.error).trim())
        : "未收到处理任务 id"
    );
  }
  const t0 = Date.now();
  for (;;) {
    if (Date.now() - t0 > TOTAL_TIMEOUT_MS) {
      throw new Error("API_CALL_TIMEOUT");
    }
    const url = pollPathForId(id);
    const res = await fetchWithTimeout(
      url,
      { method: "GET" },
      POLL_GET_TIMEOUT_MS
    );
    const j: ApiJson = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(messageFromApi(res, j));
    }
    if (j.status === "succeeded" && j.url) {
      return j.url;
    }
    if (j.status === "failed" || j.status === "canceled") {
      throw new Error(messageFromApi({ ...res, ok: false } as Response, j));
    }
    await new Promise((r) => {
      setTimeout(r, POLL_INTERVAL_MS);
    });
  }
}

function runWithTotalTimeout(
  work: () => Promise<ProcessResult>
): Promise<ProcessResult> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("PROCESS_TIMEOUT")),
      TOTAL_TIMEOUT_MS
    );
    Promise.resolve(work())
      .then((r) => {
        clearTimeout(timer);
        resolve(r);
      })
      .catch((e) => {
        clearTimeout(timer);
        reject(e);
      });
  });
}

/**
 * 姿态检测（原图全分辨率）与抠图（长边压到 1500px）并行；背景修复在抠图后。
 * 将 API 返回的透明人物/干净底图放大回原图尺寸后用于合成
 */
export async function processUserImage(
  file: File,
  onEvent: OnProcessEvent
): Promise<ProcessResult> {
  return runWithTotalTimeout(async () => {
    const beforeObjectUrl = URL.createObjectURL(file);
    const fullImg = await loadImageFromFile(file);
    const fullW = fullImg.naturalWidth;
    const fullH = fullImg.naturalHeight;
    if (fullW < 1 || fullH < 1) {
      throw new Error("原图无法解码");
    }
    const apiFile = await resizeImageFileIfNeeded(file, API_LONG_EDGE);
    if (typeof console !== "undefined" && console.log) {
      const origMb = (file.size / 1024 / 1024).toFixed(2);
      const compKb = (apiFile.size / 1024).toFixed(0);
      console.log(
        `[LegStretch] 原图: ${file.name}, ${origMb}MB`
      );
      console.log(
        `[LegStretch] 压缩后(长边≤${API_LONG_EDGE}px): ${compKb}KB`
      );
    }

    onEvent({ type: "poseAndSeg", status: "processing" });
    const [landmarks, bgRes] = await Promise.all([
      (async () => {
        return detectPoseLandmarks(fullImg);
      })(),
      (async () => {
        const form = new FormData();
        form.append("image", apiFile, apiFile.name);
        return waitForReplicateUrl(
          "/api/remove-bg",
          { method: "POST", body: form },
          (id) => `/api/remove-bg?id=${encodeURIComponent(id)}`
        );
      })(),
    ]);
    const transparentPersonURL = bgRes;
    onEvent({ type: "poseAndSeg", status: "done" });

    onEvent({ type: "erase", status: "processing" });
    const transparentImg = await loadImageFromUrlAsBlob(transparentPersonURL);
    const maskBase64 = generateMaskFromTransparentPNG(transparentImg);
    const imageBase64 = await fileToBase64(apiFile);
    const imageMime: string = apiFile.type && apiFile.type.startsWith("image/")
      ? apiFile.type
      : "image/jpeg";

    const cleanBackgroundURL = await waitForReplicateUrl(
      "/api/remove-person",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64, maskBase64, imageMime }),
      },
      (id) => `/api/remove-person?id=${encodeURIComponent(id)}`
    );
    onEvent({ type: "erase", status: "done" });

    onEvent({ type: "polish", status: "processing" });
    const [pImg, bImg] = await Promise.all([
      loadImageFromUrlAsBlob(transparentPersonURL),
      loadImageFromUrlAsBlob(cleanBackgroundURL),
    ]);
    const pCanvas = scaleImageToCanvas(pImg, fullW, fullH);
    const bCanvas = scaleImageToCanvas(bImg, fullW, fullH);
    const [
      transparentPersonObjectUrl,
      cleanBackgroundObjectUrl,
    ] = await Promise.all([
      personCanvasToObjectUrl(pCanvas),
      backgroundCanvasToObjectUrl(bCanvas),
    ]);
    await new Promise((r) => {
      setTimeout(r, 120);
    });
    onEvent({ type: "polish", status: "done" });

    return {
      transparentPersonURL: transparentPersonObjectUrl,
      cleanBackgroundURL: cleanBackgroundObjectUrl,
      landmarks,
      beforeObjectUrl,
      width: fullW,
      height: fullH,
    };
  });
}
