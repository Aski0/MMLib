interface BrandLogoProps {
  compact?: boolean;
}

export function FilmReelIcon({ className = "h-8 w-8", color = "#8B0000" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <circle cx="18" cy="18" r="16" fill={color} />
      <circle cx="18" cy="9" r="3.2" fill="#FFFFFF" />
      <circle cx="26.5" cy="15.2" r="3.2" fill="#FFFFFF" />
      <circle cx="23.2" cy="25.2" r="3.2" fill="#FFFFFF" />
      <circle cx="12.8" cy="25.2" r="3.2" fill="#FFFFFF" />
      <circle cx="9.5" cy="15.2" r="3.2" fill="#FFFFFF" />
      <circle cx="18" cy="18" r="2.1" fill="#FFFFFF" />
    </svg>
  );
}

export default function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <div
      className={`flex select-none items-center justify-center font-normal tracking-tight ${
        compact ? "text-2xl leading-none" : "py-2 text-5xl leading-none"
      }`}
    >
      <span className="text-black">My</span>
      <span className="text-[#8B0000]">M</span>
      <FilmReelIcon className={compact ? "mx-[1px] h-5 w-5" : "mx-[2px] h-10 w-10"} />
      <span className="text-[#8B0000]">vie</span>
      <span className="text-black">Lib</span>
    </div>
  );
}
