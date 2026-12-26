import { AlertCircle, CheckCircle2, Info } from "lucide-react";

interface FormAlertProps {
  variant?: "error" | "success" | "info";
  message: string;
}

export default function FormAlert({ variant = "error", message }: FormAlertProps) {
  const styles = {
    error: "border-[#8B0000] bg-red-50 text-[#8B0000]",
    success: "border-emerald-700 bg-emerald-50 text-emerald-900",
    info: "border-neutral-400 bg-neutral-100 text-neutral-800",
  };

  const Icon = variant === "error" ? AlertCircle : variant === "success" ? CheckCircle2 : Info;

  return (
    <div className={`flex items-start gap-2 border px-3 py-2 text-xs ${styles[variant]}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
