import { Calendar, Users } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { MovieCardData } from "../api/client";
import ListActionButtons from "../features/lists/ListActionButtons";
import { useMyLists } from "../features/lists/useMyLists";
import RatingCommentForm from "../features/ratings/RatingCommentForm";
import RatingStars from "./RatingStars";
import TagPill from "./TagPill";
import { FilmReelIcon } from "./ui/BrandLogo";
import PillButton from "./ui/PillButton";

interface MoviePreviewPanelProps {
  movie: MovieCardData | null;
}

export default function MoviePreviewPanel({ movie }: MoviePreviewPanelProps) {
  const navigate = useNavigate();
  const { statusMap, ratingMap } = useMyLists();

  if (!movie) {
    return (
      <aside className="flex h-[640px] flex-col items-center justify-center border border-neutral-300 bg-neutral-50 p-6 text-center">
        <FilmReelIcon className="mb-3 h-12 w-12 opacity-40" color="#8B0000" />
        <p className="text-xs text-neutral-600">
          Najedź kursorem na tytuł z listy po lewej, aby zobaczyć podgląd.
        </p>
      </aside>
    );
  }

  const listStatus = statusMap.get(movie.id_movie);
  const userRating = ratingMap.get(movie.id_movie) ?? null;

  return (
    <aside className="flex flex-col border border-black bg-white">
      {/* Majority of the panel: Poster / Cover */}
      <div className="relative flex h-[320px] w-full items-center justify-center overflow-hidden border-b border-black bg-neutral-900">
        {movie.posterUrl ? (
          <img
            src={movie.posterUrl}
            alt={movie.movieTitle}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-3 px-6 text-center">
            <FilmReelIcon className="h-16 w-16" color="#8B0000" />
            <span className="rounded-full border border-[#8B0000] bg-black/70 px-3 py-0.5 text-[11px] font-medium uppercase tracking-wider text-white">
              {movie.mediaType}
            </span>
            <p className="text-lg font-medium uppercase tracking-wide text-white">
              {movie.movieTitle}
            </p>
          </div>
        )}
      </div>

      {/* Below poster: Metadata, Actors, List Buttons, Rating Form & Action */}
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="block text-[11px] font-semibold uppercase text-[#8B0000]">
              {movie.mediaType}
            </span>
            <h3 className="break-words text-base font-semibold uppercase leading-tight text-black">
              {movie.movieTitle}
            </h3>
          </div>
          {movie.avg_rating != null ? (
            <RatingStars value={movie.avg_rating} />
          ) : (
            <span className="text-[11px] text-neutral-500">Brak ocen</span>
          )}
        </div>

        {movie.releaseYear && (
          <div className="flex items-center gap-1.5 text-xs text-neutral-700">
            <Calendar className="h-3.5 w-3.5 text-[#8B0000]" />
            <span>Rok produkcji: {movie.releaseYear}</span>
          </div>
        )}

        {movie.cast && movie.cast.length > 0 && (
          <div className="space-y-1 border-t border-neutral-200 pt-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase text-neutral-600">
              <Users className="h-3.5 w-3.5 text-[#8B0000]" />
              <span>Aktorzy / Obsada</span>
            </div>
            <p className="text-xs leading-relaxed text-black">{movie.cast.join(", ")}</p>
          </div>
        )}

        {movie.movieTags && movie.movieTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {movie.movieTags.map((tag) => (
              <TagPill key={tag} label={tag} />
            ))}
          </div>
        )}

        {movie.description && (
          <p className="line-clamp-3 border-t border-neutral-200 pt-2 text-[11px] leading-relaxed text-neutral-700">
            {movie.description}
          </p>
        )}

        <ListActionButtons movieId={movie.id_movie} />

        {/* Rating & Comment form available when item is on "Obejrzane" list */}
        {listStatus === "already_watched" && (
          <RatingCommentForm
            movieId={movie.id_movie}
            initialRating={userRating}
            compact
          />
        )}

        <div className="pt-1">
          <PillButton
            type="button"
            variant="outline"
            fullWidth
            onClick={() => navigate(`/movies/${movie.id_movie}`)}
          >
            Zobacz szczegóły
          </PillButton>
        </div>
      </div>
    </aside>
  );
}
