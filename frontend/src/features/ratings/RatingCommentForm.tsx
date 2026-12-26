import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, MessageSquare, Star, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { UserRatingSummary } from "../../api/listy";
import { ocenyApi } from "../../api/oceny";
import FormAlert from "../../components/ui/FormAlert";
import PillButton from "../../components/ui/PillButton";

interface RatingCommentFormProps {
  movieId: number;
  initialRating?: UserRatingSummary | null;
  compact?: boolean;
}

const CATEGORIES: Array<{ key: "postacie" | "fabula" | "muzyka" | "sceneria"; label: string }> = [
  { key: "postacie", label: "Postacie" },
  { key: "fabula", label: "Fabuła" },
  { key: "muzyka", label: "Muzyka" },
  { key: "sceneria", label: "Sceneria" },
];

export default function RatingCommentForm({
  movieId,
  initialRating,
  compact = false,
}: RatingCommentFormProps) {
  const queryClient = useQueryClient();

  const [scores, setScores] = useState({
    postacie: initialRating?.oceny?.postacie ?? 7,
    fabula: initialRating?.oceny?.fabula ?? 7,
    muzyka: initialRating?.oceny?.muzyka ?? 7,
    sceneria: initialRating?.oceny?.sceneria ?? 7,
  });
  const [komentarz, setKomentarz] = useState(initialRating?.komentarz ?? "");
  const [showSubcategories, setShowSubcategories] = useState(!compact);
  const [feedback, setFeedback] = useState<{ variant: "success" | "error"; text: string } | null>(
    null
  );

  useEffect(() => {
    setScores({
      postacie: initialRating?.oceny?.postacie ?? 7,
      fabula: initialRating?.oceny?.fabula ?? 7,
      muzyka: initialRating?.oceny?.muzyka ?? 7,
      sceneria: initialRating?.oceny?.sceneria ?? 7,
    });
    setKomentarz(initialRating?.komentarz ?? "");
    setFeedback(null);
  }, [movieId, initialRating]);

  const overall =
    Math.round(((scores.postacie + scores.fabula + scores.muzyka + scores.sceneria) / 4) * 10) / 10;

  const handleOverallChange = (value: number) => {
    setScores({
      postacie: value,
      fabula: value,
      muzyka: value,
      sceneria: value,
    });
  };

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["my-lists"] });
    queryClient.invalidateQueries({ queryKey: ["movies"] });
    queryClient.invalidateQueries({ queryKey: ["movie", movieId] });
    queryClient.invalidateQueries({ queryKey: ["ratings", movieId] });
  };

  const saveMutation = useMutation({
    mutationFn: () => ocenyApi.saveRating(movieId, { ...scores, komentarz }),
    onSuccess: () => {
      invalidateAll();
      setFeedback({ variant: "success", text: "Zapisano ocenę i komentarz." });
    },
    onError: (err) => {
      setFeedback({
        variant: "error",
        text: err instanceof Error ? err.message : "Nie udało się zapisać oceny.",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => ocenyApi.deleteRating(movieId),
    onSuccess: () => {
      invalidateAll();
      setFeedback({ variant: "success", text: "Usunięto ocenę." });
    },
    onError: (err) => {
      setFeedback({
        variant: "error",
        text: err instanceof Error ? err.message : "Nie udało się usunąć oceny.",
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    saveMutation.mutate();
  };

  const isBusy = saveMutation.isPending || deleteMutation.isPending;

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 border border-[#8B0000]/40 bg-red-50/40 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-[#8B0000]">
          Twoja ocena (0–10)
        </span>
        <span className="inline-flex items-center gap-1 text-base font-bold text-[#8B0000]">
          {overall.toFixed(1).replace(".", ",")}
          <Star className="h-4 w-4 fill-[#8B0000] text-[#8B0000]" />
        </span>
      </div>

      {/* Main 0-10 Slider */}
      <div className="space-y-1">
        <input
          type="range"
          min={0}
          max={10}
          step={0.5}
          value={overall}
          onChange={(e) => handleOverallChange(Number(e.target.value))}
          className="h-2 w-full cursor-pointer accent-[#8B0000]"
          aria-label="Ocena ogólna od 0 do 10"
        />
        <div className="flex justify-between text-[10px] text-neutral-500">
          <span>0</span>
          <span>2,5</span>
          <span>5</span>
          <span>7,5</span>
          <span>10</span>
        </div>
      </div>

      {/* Expandable 4-subcategory sliders */}
      <div>
        <button
          type="button"
          onClick={() => setShowSubcategories((prev) => !prev)}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-700 hover:text-[#8B0000]"
        >
          {showSubcategories ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
          <span>Szczegółowe kategorie (4)</span>
        </button>

        {showSubcategories && (
          <div className="mt-2 grid grid-cols-2 gap-2 border-t border-neutral-200 pt-2">
            {CATEGORIES.map(({ key, label }) => (
              <label key={key} className="space-y-0.5 text-[11px] text-neutral-700">
                <div className="flex justify-between">
                  <span>{label}</span>
                  <strong className="text-black">
                    {scores[key].toFixed(1).replace(".", ",")}
                  </strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={0.5}
                  value={scores[key]}
                  onChange={(e) =>
                    setScores((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                  }
                  className="h-1.5 w-full cursor-pointer accent-[#8B0000]"
                />
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Comment */}
      <div className="space-y-1">
        <label
          htmlFor={`comment-${movieId}`}
          className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-800"
        >
          <MessageSquare className="h-3.5 w-3.5 text-[#8B0000]" />
          <span>Komentarz:</span>
        </label>
        <textarea
          id={`comment-${movieId}`}
          rows={compact ? 2 : 3}
          maxLength={2000}
          value={komentarz}
          onChange={(e) => setKomentarz(e.target.value)}
          placeholder="Napisz krótką recenzję lub swoje wrażenia..."
          className="w-full resize-y border border-[#8B0000] bg-white px-3 py-2 text-xs text-black placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#8B0000]/25"
        />
      </div>

      {feedback && <FormAlert variant={feedback.variant} message={feedback.text} />}

      <div className="flex items-center gap-2">
        <PillButton
          type="submit"
          variant="solid"
          fullWidth
          disabled={isBusy}
          className="py-1.5 text-[11px]"
        >
          {saveMutation.isPending ? "Zapisywanie..." : "Zapisz ocenę i komentarz"}
        </PillButton>

        {initialRating && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => deleteMutation.mutate()}
            title="Usuń ocenę"
            aria-label="Usuń ocenę"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-neutral-400 bg-white text-neutral-600 transition hover:border-[#8B0000] hover:text-[#8B0000] disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </form>
  );
}
