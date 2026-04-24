"use client";

import { useCallback, useRef } from "react";
import { isHeicFile } from "@/lib/heic-convert";

const MAX_SIZE = 10 * 1024 * 1024; // 10MB
const ACCEPT =
  "image/jpeg,image/jpg,image/png,image/heic,image/heif,.heic,.heif";

function isAcceptedImage(f: File): boolean {
  if (isHeicFile(f)) {
    return true;
  }
  const t = f.type.toLowerCase();
  return t === "image/jpeg" || t === "image/jpg" || t === "image/png";
}

type Props = {
  onFile: (file: File) => void;
  disabled?: boolean;
  className?: string;
};

export function ImageUploader({ onFile, disabled, className = "" }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handle = useCallback(
    (f: File | null) => {
      if (!f) {
        return;
      }
      if (!isAcceptedImage(f)) {
        alert("仅支持 JPG、PNG、HEIC 格式的图片");
        return;
      }
      if (f.size > MAX_SIZE) {
        alert("图片超过 10MB 限制，请压缩后重新上传");
        return;
      }
      onFile(f);
    },
    [onFile]
  );

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (disabled) {
      return;
    }
    const f = e.dataTransfer.files[0];
    handle(f);
  };

  return (
    <div
      className={`rounded-2xl border-2 border-dashed border-rose-300/70 bg-rose-50/50 px-4 py-6
        text-center max-w-sm transition hover:border-rose-400
        ${className}`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          handle(f ?? null);
        }}
        disabled={disabled}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        className="rounded-xl bg-rose-400/90 text-white px-5 py-2.5 text-sm font-medium
          shadow-sm hover:bg-rose-500
          disabled:opacity-50 disabled:pointer-events-none"
      >
        选择照片
      </button>
      <p className="mt-3 text-xs text-rose-500/90">
        支持 JPG / PNG / HEIC，不超过 10MB
      </p>
      <p className="mt-1.5 text-[11px] text-rose-400/80">
        请上传单人全身站立照 · 预计 1-2 分钟
      </p>
      <p className="mt-1.5 text-[10px] text-rose-400/45 leading-relaxed max-w-xs mx-auto">
        避免多人合照、镜面反射、视频截图
      </p>
    </div>
  );
}
