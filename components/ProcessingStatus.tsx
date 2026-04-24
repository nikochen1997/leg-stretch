type Props = {
  message: string;
  className?: string;
};

/**
 * 后续全链路处理时的步骤条；当前为提示文案用
 */
export function ProcessingStatus({ message, className = "" }: Props) {
  return (
    <div
      className={`rounded-lg border border-rose-200/60 bg-rose-50/70 px-3 py-2 text-sm text-rose-800/90 ${className}`}
    >
      {message}
    </div>
  );
}
