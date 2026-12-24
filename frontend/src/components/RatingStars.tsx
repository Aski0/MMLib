import { Star } from "lucide-react";

interface RatingStarsProps {
  value: number;
  max?: number;
}

export default function RatingStars({ value, max = 10 }: RatingStarsProps) {
  return (
    <span className="inline-flex items-center gap-1 text-sm font-medium text-amber-400">
      <Star className="h-4 w-4 fill-amber-400" />
      {value.toFixed(1)} / {max}
    </span>
  );
}
