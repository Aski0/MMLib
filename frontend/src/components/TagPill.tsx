interface TagPillProps {
  label: string;
  active?: boolean;
  onClick?: () => void;
}

export default function TagPill({ label, active = false, onClick }: TagPillProps) {
  const classes = `inline-flex items-center rounded-full border border-[#8B0000] px-3 py-1 text-xs font-medium uppercase tracking-wide transition ${
    active
      ? "bg-[#8B0000] text-white"
      : "bg-white text-[#8B0000] hover:bg-[#8B0000]/10"
  }`;

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={classes}>
        {label}
      </button>
    );
  }

  return <span className={classes}>{label}</span>;
}
