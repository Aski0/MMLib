interface SectionDividerProps {
  label?: string;
}

export default function SectionDivider({ label }: SectionDividerProps) {
  if (!label) {
    return <hr className="my-4 border-t border-neutral-400" />;
  }
  return (
    <div className="my-4 flex items-center gap-3">
      <div className="h-px flex-1 bg-neutral-300" />
      <span className="text-xs text-neutral-600">{label}</span>
      <div className="h-px flex-1 bg-neutral-300" />
    </div>
  );
}
