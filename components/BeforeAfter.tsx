"use client";

/* eslint-disable @next/next/no-img-element -- 对比为 dataURL/blob，用原生 img 更简单 */

import { useCallback, useRef, useState, useEffect } from "react";

type Props = {
  beforeLabel?: string;
  afterLabel?: string;
  beforeSrc: string;
  afterSrc: string;
  className?: string;
};

/**
 * 单屏滑动对比：原图在左、效果在右，拖动中轴查看
 */
export function BeforeAfter({
  beforeLabel = "原图",
  afterLabel = "效果",
  beforeSrc,
  afterSrc,
  className = "",
}: Props) {
  const [split, setSplit] = useState(0.5);
  const boxRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState(false);

  const move = useCallback((clientX: number) => {
    const el = boxRef.current;
    if (!el) {
      return;
    }
    const r = el.getBoundingClientRect();
    const t = (clientX - r.left) / r.width;
    setSplit(Math.min(0.98, Math.max(0.02, t)));
  }, []);

  const onDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    setDrag(true);
    move(e.clientX);
  };

  useEffect(() => {
    if (!drag) {
      return;
    }
    const onMove = (e: PointerEvent) => move(e.clientX);
    const onUp = () => setDrag(false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [drag, move]);

  return (
    <div className={`w-full max-w-4xl mx-auto ${className}`}>
      <div
        ref={boxRef}
        onPointerDown={onDown}
        className="relative w-full rounded-2xl border border-rose-200/80 overflow-hidden
          bg-gradient-to-b from-rose-50/90 to-rose-100/40 shadow-sm
          select-none touch-none"
        style={{ aspectRatio: "3/4" }}
      >
        <div className="absolute inset-0 z-0">
          <img src={afterSrc} alt={afterLabel} className="w-full h-full object-contain" />
        </div>
        <div
          className="absolute inset-0 z-[1] overflow-hidden"
          style={{ clipPath: `inset(0 ${(1 - split) * 100}% 0 0)` }}
        >
          <img
            src={beforeSrc}
            alt={beforeLabel}
            className="w-full h-full object-contain"
          />
        </div>
        <div
          className="absolute top-0 bottom-0 z-10 w-0.5 bg-white shadow-md"
          style={{ left: `${split * 100}%` }}
        />
        <div
          className="absolute z-20 top-1/2 w-9 h-9 -translate-y-1/2 -translate-x-1/2
            rounded-full border-2 border-white bg-rose-500/90 shadow cursor-ew-resize
            flex items-center justify-center"
          style={{ left: `${split * 100}%` }}
        >
          <span className="text-white text-xs">◀ ▶</span>
        </div>
        <div
          className="absolute top-2 left-2 z-[3] pointer-events-none rounded-md bg-white/80
            px-2 py-0.5 text-[10px] font-medium text-rose-800"
        >
          {beforeLabel}
        </div>
        <div
          className="absolute top-2 right-2 z-[3] pointer-events-none rounded-md bg-rose-500/85
            px-2 py-0.5 text-[10px] font-medium text-white"
        >
          {afterLabel}
        </div>
        <p className="absolute bottom-2 left-0 right-0 z-[3] text-center text-[10px] text-rose-800/70 pointer-events-none">
          左右拖动或滑动对比
        </p>
      </div>
    </div>
  );
}
