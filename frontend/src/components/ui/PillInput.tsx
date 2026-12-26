import type { InputHTMLAttributes, ReactNode } from "react";

interface PillInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  rightSlot?: ReactNode;
  error?: string;
}

export default function PillInput({ label, rightSlot, error, id, className = "", ...props }: PillInputProps) {
  return (
    <div className="space-y-1">
      {label && (
        <label htmlFor={id} className="block px-2 text-xs font-medium text-neutral-800">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        <input
          id={id}
          className={`w-full rounded-full border bg-white px-4 py-2.5 text-sm text-black placeholder-[#8B0000]/60 transition focus:outline-none focus:ring-2 focus:ring-[#8B0000]/25 ${
            error ? "border-red-600" : "border-[#8B0000]"
          } ${rightSlot ? "pr-11" : ""} ${className}`}
          {...props}
        />
        {rightSlot && <div className="absolute right-3 flex items-center">{rightSlot}</div>}
      </div>
      {error && <p className="px-2 text-[11px] text-red-700">{error}</p>}
    </div>
  );
}
