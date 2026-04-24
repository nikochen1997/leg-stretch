"use client";

import { PROCESS_STEP_LABELS } from "@/lib/process-pipeline";

export type StepState = "pending" | "active" | "done";

/** 步骤 1–4 的「进行中 / 完成」用户文案（与 PROCESS_STEP_LABELS 顺序对应，索引 0 为「处理照片」在下方单独写） */
const STEP_ACTIVE: Record<1 | 2 | 3 | 4, string> = {
  1: "正在识别你的照片...",
  2: "正在智能处理中...",
  3: "正在优化细节...",
  4: "即将完成...",
};
const STEP_DONE: Record<1 | 2 | 3 | 4, string> = {
  1: "已识别",
  2: "已处理",
  3: "已优化",
  4: "完成",
};

type Props = {
  steps: StepState[];
  /** 第一步为 HEIC 时显示「正在转换照片格式」 */
  heicConverting?: boolean;
  className?: string;
};

function StepIcon({ state }: { state: StepState }) {
  if (state === "done") {
    return (
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white text-[10px] shrink-0">
        ✓
      </span>
    );
  }
  if (state === "active") {
    return (
      <span className="h-5 w-5 rounded-full border-2 border-rose-400 border-t-rose-100 animate-spin shrink-0" />
    );
  }
  return (
    <span className="h-5 w-5 rounded-full border border-rose-200/90 bg-rose-50/80 shrink-0" />
  );
}

/**
 * 处理中分步：顶部/底部说明 + 五步状态（含HEIC/准备）
 */
export function ProcessingProgressPanel({
  steps,
  heicConverting = false,
  className = "",
}: Props) {
  return (
    <div
      className={`w-full max-w-md mx-auto rounded-2xl border border-rose-200/70 bg-white/80 px-5 py-5 shadow-sm
        ${className}`}
    >
      <p className="text-center text-sm font-medium text-rose-900/95">
        正在为你处理照片…
      </p>
      <p className="text-center text-xs text-rose-500/90 mt-1">
        预计需要 1-2 分钟
      </p>
      <ul className="mt-5 space-y-3 text-left">
        {PROCESS_STEP_LABELS.map((label, i) => {
          const st = steps[i] ?? "pending";
          let lineText: string = label;
          if (i === 0) {
            if (st === "active" && heicConverting) {
              lineText = "正在转换照片格式…";
            } else if (st === "active" && !heicConverting) {
              lineText = "正在处理照片";
            } else if (st === "done") {
              lineText = "照片已准备";
            }
          } else {
            const n = i as 1 | 2 | 3 | 4;
            if (st === "active") {
              lineText = STEP_ACTIVE[n];
            } else if (st === "done") {
              lineText = STEP_DONE[n];
            }
          }
          return (
            <li
              key={`${label}-${i}`}
              className="flex items-center gap-2.5 text-sm"
            >
              <StepIcon state={st} />
              <span
                className={
                  st === "active"
                    ? "text-rose-800 font-medium"
                    : st === "done"
                      ? "text-emerald-800/90"
                      : "text-rose-400/80"
                }
              >
                {lineText}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-center text-xs text-rose-500/85 mt-5">请耐心等待，不要关闭页面</p>
    </div>
  );
}
