import type { ButtonHTMLAttributes, ReactNode } from "react";

interface PillButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "outline" | "solid" | "neutral";
  fullWidth?: boolean;
  children: ReactNode;
}

export default function PillButton({
  variant = "outline",
  fullWidth = false,
  className = "",
  children,
  ...props
}: PillButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2 text-xs font-medium uppercase tracking-wide transition disabled:cursor-not-allowed disabled:opacity-50";

  const variants = {
    outline: "border border-[#8B0000] bg-white text-[#8B0000] hover:bg-[#8B0000] hover:text-white",
    solid: "border border-[#8B0000] bg-[#8B0000] text-white hover:bg-[#6E0000] hover:border-[#6E0000]",
    neutral: "border border-neutral-400 bg-white text-neutral-900 hover:border-black hover:bg-neutral-50",
  };

  return (
    <button
      className={`${base} ${variants[variant]} ${fullWidth ? "w-full" : ""} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
