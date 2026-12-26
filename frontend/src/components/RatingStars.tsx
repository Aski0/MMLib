import { Star } from "lucide-react";

interface RatingStarsProps {
  value: number;
  variant?: "average" | "user";
}

export default function RatingStars({ value, variant = "average" }: RatingStarsProps) {
  const formatted = value.toFixed(1).replace(".", ",");
  if (variant === "user") {
    return (
      <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#8B0000]">
        {formatted}
        <Star className="h-4 w-4 fill-[#8B0000] text-[#8B0000]" />
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-base font-medium text-black">
      <Star className="h-5 w-5 fill-[#E69F2A] text-[#E69F2A]" />
      {formatted}
    </span>
  );
}
