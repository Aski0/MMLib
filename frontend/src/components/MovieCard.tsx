import { Film } from "lucide-react";
import { Link } from "react-router-dom";
import type { MovieCardData } from "../api/client";
import type { ListStatus } from "../api/listy";
import RatingStars from "./RatingStars";

interface MovieCardProps {
  movie: MovieCardData;
  active?: boolean;
  listStatus?: ListStatus;
  userRating?: number | null;
  onHover?: () => void;
}

export default function MovieCard({
  movie,
  active = false,
  listStatus,
  userRating,
  onHover,
}: MovieCardProps) {
  return (
    <Link
      to={`/movies/${movie.id_movie}`}
      onMouseEnter={onHover}
      onFocus={onHover}
      className={`flex h-32 w-full min-w-0 shrink-0 overflow-hidden border bg-white transition ${
        active
          ? "border-[#8B0000] ring-1 ring-[#8B0000]"
          : "border-black hover:border-[#8B0000]"
      }`}
    >
      <div className="flex h-full w-24 shrink-0 items-center justify-center border-r border-black bg-neutral-900 text-neutral-400">
        {movie.posterUrl ? (
          <img
            src={movie.posterUrl}
            alt={movie.movieTitle}
            className="h-full w-full object-cover"
          />
        ) : (
          <Film className="h-7 w-7 text-neutral-500" />
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-between overflow-hidden p-2.5">
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="block text-[11px] font-medium uppercase text-[#8B0000]">
                  {movie.mediaType}
                </span>
                {movie.is_public === false && (
                  <span className="rounded bg-neutral-800 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-white">
                    {movie.proposal_status === "REJECTED" ? "Odrzucona" : "Prywatna"}
                  </span>
                )}
              </div>
              <h3 className="truncate text-base font-medium uppercase leading-tight text-black">
                {movie.movieTitle}
              </h3>
            </div>

            {userRating != null ? (
              <div className="shrink-0 text-right leading-none">
                <span className="block text-[9px] text-[#8B0000]">Twoja ocena</span>
                <RatingStars value={userRating} variant="user" />
              </div>
            ) : listStatus ? (
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${
                  listStatus === "already_watched"
                    ? "bg-[#8B0000] text-white"
                    : "border border-[#8B0000] bg-white text-[#8B0000]"
                }`}
              >
                {listStatus === "already_watched" ? "Obejrzane" : "Do obejrzenia"}
              </span>
            ) : null}
          </div>

          <div className="mt-1 flex items-center gap-3 text-xs text-black">
            {movie.avg_rating != null ? (
              <RatingStars value={movie.avg_rating} />
            ) : (
              <span className="text-[11px] text-neutral-500">Brak ocen</span>
            )}
            {movie.releaseYear && <span>{movie.releaseYear}</span>}
          </div>
        </div>

        <div className="min-w-0 space-y-0.5 text-[11px] leading-tight text-neutral-700">
          {movie.cast && movie.cast.length > 0 && (
            <p className="truncate">
              <span className="text-neutral-500">obsada: </span>
              {movie.cast.slice(0, 2).join(", ")}
            </p>
          )}
          {movie.movieTags && movie.movieTags.length > 0 && (
            <p className="truncate">
              <span className="text-neutral-500">gatunek: </span>
              {movie.movieTags.join(", ")}
            </p>
          )}
        </div>
      </div>
    </Link>
  );
}
