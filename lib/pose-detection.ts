import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";

export type LegLandmarks = {
  hipY: number;
  kneeY: number;
  ankleY: number;
  /** 脚底带左右留白，用于从原图裁取地面/阴影 */
  footLeftX: number;
  footRightX: number;
  footBottomY: number;
  /** 头部区域（面部关键点围框），用于半透明/镜面质量检测 */
  headTopY: number;
  headBottomY: number;
};

let poseLandmarker: PoseLandmarker | null = null;
const NPOSES_VERSION = 3;
let nposesConfigVersion: number | null = null;

/** 与 MediaPipe Pose 的腿部 landmark 索引进阶用法一致，便于单元理解 */
const IDX = {
  L_HIP: 23,
  R_HIP: 24,
  L_KNEE: 25,
  R_KNEE: 26,
  L_ANKLE: 27,
  R_ANKLE: 28,
} as const;

async function initPoseLandmarker(): Promise<PoseLandmarker> {
  if (poseLandmarker && nposesConfigVersion === NPOSES_VERSION) {
    return poseLandmarker;
  }
  poseLandmarker = null;
  const vision = await FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm"
  );
  poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath:
        "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/latest/pose_landmarker_heavy.task",
      delegate: "GPU",
    },
    runningMode: "IMAGE",
    numPoses: 3,
  });
  nposesConfigVersion = NPOSES_VERSION;
  return poseLandmarker;
}

function vis(landmark: { visibility?: number } | undefined) {
  return typeof landmark?.visibility === "number" ? landmark.visibility : 1;
}

/**
 * 基于原图（与送抠图/修复一致的分辨率）得到髋/膝/踝像素 y 坐标
 */
export async function detectPoseLandmarks(
  image: HTMLImageElement
): Promise<LegLandmarks> {
  const landmarker = await initPoseLandmarker();
  const result = landmarker.detect(image);
  if (!result.landmarks || result.landmarks.length === 0) {
    throw new Error("未检测到人物，请上传清晰的全身站立照");
  }
  if (result.landmarks.length > 1) {
    throw new Error("检测到多人，请上传单人全身照");
  }
  const lm = result.landmarks[0]!;
  const h = image.naturalHeight;
  if (!h) {
    throw new Error("图片尚未解码完成，请重试");
  }
  if (!lm[IDX.L_ANKLE] || !lm[IDX.R_ANKLE]) {
    throw new Error("未能识别完整腿部，请确保照片中包含从腰部到脚部的完整画面");
  }
  const aL = vis(lm[IDX.L_ANKLE]);
  const aR = vis(lm[IDX.R_ANKLE]);
  if (aL < 0.15 && aR < 0.15) {
    throw new Error("未能识别完整腿部，请确保照片中包含从腰部到脚部的完整画面");
  }
  const w = image.naturalWidth;
  if (!w) {
    throw new Error("图片尚未解码完成，请重试");
  }
  const hipY = Math.min(lm[IDX.L_HIP]!.y, lm[IDX.R_HIP]!.y) * h;
  const kneeY = Math.min(lm[IDX.L_KNEE]!.y, lm[IDX.R_KNEE]!.y) * h;
  const ankleY = Math.max(lm[IDX.L_ANKLE]!.y, lm[IDX.R_ANKLE]!.y) * h;
  if (kneeY <= hipY + 1 || ankleY <= kneeY + 1) {
    throw new Error("未能识别完整人物，建议上传清晰全身站立照");
  }
  const lAnkleX = lm[IDX.L_ANKLE]!.x * w;
  const rAnkleX = lm[IDX.R_ANKLE]!.x * w;
  const margin = Math.max(12, w * 0.03);
  const footLeftX = Math.max(0, Math.min(lAnkleX, rAnkleX) - margin);
  const footRightX = Math.min(w, Math.max(lAnkleX, rAnkleX) + margin);
  const footBottomY = Math.min(
    h - 1,
    Math.round(ankleY + h * 0.03)
  );
  let headMinY = 1.0;
  let headMaxY = 0.0;
  for (let i = 0; i <= 10; i++) {
    const p = lm[i];
    if (p) {
      headMinY = Math.min(headMinY, p.y);
      headMaxY = Math.max(headMaxY, p.y);
    }
  }
  let headTopY: number;
  let headBottomY: number;
  if (headMaxY > headMinY) {
    headTopY = headMinY * h;
    headBottomY = Math.min(h, headMaxY * h);
  } else {
    headTopY = 0.04 * h;
    headBottomY = Math.min(h, 0.25 * h);
  }
  return {
    hipY,
    kneeY,
    ankleY,
    footLeftX,
    footRightX,
    footBottomY,
    headTopY,
    headBottomY,
  };
}
