"use client";

type Props = {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  defaultValue?: number;
  className?: string;
};

/**
 * 拉伸率：3%–15%（不展示具体数字，仅自然–显著）；轨道上有 25%/50%/75% 的浅刻度
 */
export function StretchSlider({
  value,
  onChange,
  min = 3,
  max = 15,
  className = "",
}: Props) {
  return (
    <div className={`w-full max-w-md ${className}`}>
      <p className="text-sm text-rose-700/80 mb-2">拉伸程度</p>
      <div className="flex items-center gap-3">
        <span className="shrink-0 text-xs text-rose-500 w-8 text-right">自然</span>
        <div className="relative flex-1 h-1.5 flex items-center">
          <div
            className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-1.5 rounded-full
              bg-gradient-to-r from-rose-200 to-rose-400"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-1.5 rounded-full
              opacity-35
              [background:linear-gradient(90deg,transparent_24.3%,#fb7185_25.2%,#fb7185_25.7%,transparent_25.8%,transparent_49.3%,#fb7185_50.2%,#fb7185_50.7%,transparent_50.8%,transparent_74.3%,#fb7185_75.2%,#fb7185_75.7%,transparent_75.8%)]"
            aria-hidden
          />
          <input
            type="range"
            min={min}
            max={max}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            className="relative z-10 w-full h-1.5 rounded-full appearance-none cursor-grab
              bg-transparent
              accent-rose-500
              [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4
              [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full
              [&::-webkit-slider-thumb]:bg-rose-500
              [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white
              [&::-webkit-slider-thumb]:shadow
              focus:outline-none focus:ring-2 focus:ring-rose-300/60"
          />
        </div>
        <span className="shrink-0 text-xs text-rose-500 w-8">显著</span>
      </div>
      <p className="text-center text-[10px] text-rose-400/55 mt-2.5">可左右拖动调节</p>
    </div>
  );
}
