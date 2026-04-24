"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BeforeAfter } from "@/components/BeforeAfter";
import { ImageUploader } from "@/components/ImageUploader";
import {
  ProcessingProgressPanel,
  type StepState,
} from "@/components/ProcessingProgressPanel";
import { StretchSlider } from "@/components/StretchSlider";
import { isLocalTestMode } from "@/lib/env";
import { mapProcessErrorToUserMessage } from "@/lib/user-messages";
import {
  HARDCODED_LANDMARKS,
  yFromNormalized,
  loadImageToCanvas,
  buildFinalPreview,
  isMirrorReflectionLikely,
} from "@/lib/image-processing";
import { convertHeicToJpegIfNeeded, isHeicFile } from "@/lib/heic-convert";
import {
  processUserImage,
  loadImageFromUrlAsBlob,
  type ProcessPipelineEvent,
} from "@/lib/process-pipeline";

const useLocal = isLocalTestMode();

const DEMO = {
  original: "/test/原图测试.jpg",
  bg: "/test/原图去掉主体.jpg",
  person: "/test/原图抠出主体.jpg",
} as const;

function makePlaceholderBackground(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  if (!x) {
    return c;
  }
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#fff7f7");
  g.addColorStop(1, "#ffe4e9");
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  return c;
}

function percentToRatio(p: number) {
  return 1 + p / 100;
}

type Status = "idle" | "processing" | "ready" | "error";

export default function Home() {
  const [stretchP, setStretchP] = useState(8);
  const [afterUrl, setAfterUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [demo, setDemo] = useState(true);
  const [userPersonUrl, setUserPersonUrl] = useState<string | null>(null);
  const [beforeUrl, setBeforeUrl] = useState<string>(DEMO.original);

  const [apiStatus, setApiStatus] = useState<Status>(useLocal ? "ready" : "idle");
  const [processSteps, setProcessSteps] = useState<StepState[]>([
    "pending",
    "pending",
    "pending",
    "pending",
    "pending",
  ]);
  const [heicConverting, setHeicConverting] = useState(false);
  const [mirrorHint, setMirrorHint] = useState(false);
  const apiBeforeRef = useRef<string | null>(null);
  const cacheRef = useRef<{
    person: HTMLCanvasElement;
    bg: HTMLCanvasElement;
    hipY: number;
    kneeY: number;
    ankleY: number;
    headTopY: number;
    headBottomY: number;
  } | null>(null);

  const personSrc = useMemo(
    () => (demo ? DEMO.person : userPersonUrl) ?? "",
    [demo, userPersonUrl]
  );

  const runLocal = useCallback(async () => {
    if (!personSrc) {
      return;
    }
    if (!demo && !userPersonUrl) {
      return;
    }
    setErr(null);
    try {
      const pCanvas = await loadImageToCanvas(personSrc);
      const bCanvas = demo
        ? await loadImageToCanvas(DEMO.bg)
        : makePlaceholderBackground(pCanvas.width, pCanvas.height);
      const w = pCanvas.width;
      const h = pCanvas.height;
      const hipY = yFromNormalized(HARDCODED_LANDMARKS.hipY, h);
      const kneeY = yFromNormalized(HARDCODED_LANDMARKS.kneeY, h);
      const ankleY = yFromNormalized(HARDCODED_LANDMARKS.ankleY, h);
      const headTopY = yFromNormalized(HARDCODED_LANDMARKS.headTopY, h);
      const headBottomY = yFromNormalized(HARDCODED_LANDMARKS.headBottomY, h);
      setMirrorHint(
        isMirrorReflectionLikely(pCanvas, headTopY, headBottomY)
      );
      const out = buildFinalPreview(
        bCanvas,
        pCanvas,
        hipY,
        kneeY,
        ankleY,
        percentToRatio(stretchP),
        { featherRadius: 2.5 }
      );
      setAfterUrl(out.toDataURL("image/jpeg", 0.92));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "处理失败，请换图或重试");
    }
  }, [demo, personSrc, stretchP, userPersonUrl]);

  const handleProcessEvent = useCallback((e: ProcessPipelineEvent) => {
    if (e.type === "poseAndSeg" && e.status === "processing") {
      setProcessSteps(["done", "active", "active", "pending", "pending"]);
    } else if (e.type === "poseAndSeg" && e.status === "done") {
      setProcessSteps(["done", "done", "done", "pending", "pending"]);
    } else if (e.type === "erase" && e.status === "processing") {
      setProcessSteps(["done", "done", "done", "active", "pending"]);
    } else if (e.type === "erase" && e.status === "done") {
      setProcessSteps(["done", "done", "done", "done", "pending"]);
    } else if (e.type === "polish" && e.status === "processing") {
      setProcessSteps(["done", "done", "done", "done", "active"]);
    } else if (e.type === "polish" && e.status === "done") {
      setProcessSteps(["done", "done", "done", "done", "done"]);
    }
  }, []);

  const runFromApiCache = useCallback(() => {
    const c = cacheRef.current;
    if (!c) {
      return;
    }
    setErr(null);
    try {
      setMirrorHint(
        isMirrorReflectionLikely(
          c.person,
          c.headTopY,
          c.headBottomY
        )
      );
      const out = buildFinalPreview(
        c.bg,
        c.person,
        c.hipY,
        c.kneeY,
        c.ankleY,
        percentToRatio(stretchP),
        { featherRadius: 2.5 }
      );
      setAfterUrl(out.toDataURL("image/jpeg", 0.92));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "合成失败");
    }
  }, [stretchP]);

  useEffect(() => {
    if (demo) {
      setBeforeUrl(DEMO.original);
    } else if (userPersonUrl) {
      setBeforeUrl(userPersonUrl);
    }
  }, [demo, userPersonUrl]);

  useEffect(() => {
    if (!useLocal) {
      return;
    }
    if (!personSrc) {
      return;
    }
    const id = requestAnimationFrame(() => {
      void runLocal();
    });
    return () => cancelAnimationFrame(id);
  }, [runLocal, personSrc, stretchP]);

  useEffect(() => {
    if (useLocal) {
      return;
    }
    if (apiStatus !== "ready" || !cacheRef.current) {
      return;
    }
    const id = requestAnimationFrame(() => {
      runFromApiCache();
    });
    return () => cancelAnimationFrame(id);
  }, [apiStatus, stretchP, runFromApiCache]);

  const handleApiUpload = useCallback(
    async (file: File) => {
      if (useLocal) {
        return;
      }
      if (apiBeforeRef.current) {
        URL.revokeObjectURL(apiBeforeRef.current);
        apiBeforeRef.current = null;
      }
      cacheRef.current = null;
      setAfterUrl(null);
      setErr(null);
      setMirrorHint(false);
      setApiStatus("processing");
      setHeicConverting(false);
      try {
        let working: File = file;
        if (isHeicFile(file)) {
          setProcessSteps([
            "active",
            "pending",
            "pending",
            "pending",
            "pending",
          ]);
          setHeicConverting(true);
          working = await convertHeicToJpegIfNeeded(file);
          setHeicConverting(false);
        }
        setProcessSteps([
          "done",
          "active",
          "active",
          "pending",
          "pending",
        ]);
        const r = await processUserImage(working, handleProcessEvent);
        setProcessSteps([
          "done",
          "done",
          "done",
          "done",
          "done",
        ]);
        apiBeforeRef.current = r.beforeObjectUrl;
        setBeforeUrl(r.beforeObjectUrl);
        const [personEl, bgEl] = await Promise.all([
          loadImageFromUrlAsBlob(r.transparentPersonURL),
          loadImageFromUrlAsBlob(r.cleanBackgroundURL),
        ]);
        const [pCanvas, bCanvas] = await Promise.all([
          loadImageToCanvas(personEl),
          loadImageToCanvas(bgEl),
        ]);
        cacheRef.current = {
          person: pCanvas,
          bg: bCanvas,
          hipY: r.landmarks.hipY,
          kneeY: r.landmarks.kneeY,
          ankleY: r.landmarks.ankleY,
          headTopY: r.landmarks.headTopY,
          headBottomY: r.landmarks.headBottomY,
        };
        setMirrorHint(
          isMirrorReflectionLikely(
            pCanvas,
            r.landmarks.headTopY,
            r.landmarks.headBottomY
          )
        );
        setApiStatus("ready");
      } catch (e) {
        setApiStatus("error");
        setHeicConverting(false);
        setProcessSteps([
          "pending",
          "pending",
          "pending",
          "pending",
          "pending",
        ]);
        setErr(mapProcessErrorToUserMessage(e));
      }
    },
    [handleProcessEvent]
  );

  const onFile = (file: File) => {
    if (useLocal) {
      void (async () => {
        setDemo(false);
        setErr(null);
        setMirrorHint(false);
        try {
          const ready = await convertHeicToJpegIfNeeded(file);
          const o = URL.createObjectURL(ready);
          if (userPersonUrl) {
            URL.revokeObjectURL(userPersonUrl);
          }
          setUserPersonUrl(o);
          setBeforeUrl(o);
        } catch (e) {
          setErr(e instanceof Error ? e.message : "处理失败，请重试");
        }
      })();
    } else {
      void handleApiUpload(file);
    }
  };

  const onDownload = () => {
    if (!afterUrl) {
      return;
    }
    const a = document.createElement("a");
    a.href = afterUrl;
    a.download = "leg-stretch.jpg";
    a.click();
  };

  const resetLocalDemo = () => {
    if (userPersonUrl) {
      URL.revokeObjectURL(userPersonUrl);
    }
    setUserPersonUrl(null);
    setDemo(true);
    setBeforeUrl(DEMO.original);
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <header className="text-center mb-8">
        <h1 className="text-2xl sm:text-3xl font-semibold text-rose-900/95 tracking-tight">
          LegStretch
        </h1>
        <p className="text-rose-600/80 text-sm mt-1">一键拉长腿，背景不变形</p>
      </header>

      <section className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-center gap-4">
        <ImageUploader
          onFile={onFile}
          disabled={!useLocal && apiStatus === "processing"}
        />
        {useLocal && (
          <button
            type="button"
            onClick={resetLocalDemo}
            className="rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-100/50"
          >
            恢复使用示例图
          </button>
        )}
      </section>

      {!useLocal && apiStatus === "processing" && (
        <ProcessingProgressPanel
          steps={processSteps}
          heicConverting={heicConverting}
          className="mb-6"
        />
      )}

      {(!useLocal && apiStatus === "ready") || useLocal ? (
        <div className="mb-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-4">
          <StretchSlider
            value={stretchP}
            onChange={setStretchP}
            min={3}
            max={15}
          />
        </div>
      ) : null}

      {err && (
        <p className="text-center text-sm text-rose-800 bg-rose-100/90 rounded py-2 mb-4 px-2">
          {err}
        </p>
      )}

      {afterUrl && (useLocal || apiStatus === "ready") && beforeUrl && (
        <div className="mb-6">
          <BeforeAfter
            beforeSrc={beforeUrl}
            afterSrc={afterUrl}
            beforeLabel="原图"
            afterLabel="美腿效果"
            className="mb-2"
          />
          {mirrorHint && (
            <p className="text-center text-[10px] text-amber-700/85 bg-amber-50/90 rounded py-1.5 px-2 mt-1">
              检测到可能存在镜面反射，建议换一张照片
            </p>
          )}
          <p className="text-center text-[10px] text-rose-400/70 mt-1.5">
            小贴士：双手自然下垂或不接触物体时效果最佳
          </p>
        </div>
      )}

      <div className="flex justify-center">
        <button
          type="button"
          onClick={onDownload}
          disabled={!afterUrl}
          className="rounded-xl bg-gradient-to-r from-rose-400 to-rose-500 text-white px-8 py-2.5 text-sm font-medium
            shadow-sm hover:from-rose-500 hover:to-rose-600 disabled:opacity-40"
        >
          下载效果
        </button>
      </div>
    </main>
  );
}
