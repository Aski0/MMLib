import { Link } from "react-router-dom";
import type { MovieCardData } from "../api/client";
import TagPill from "./TagPill";

interface MovieCardProps {
  movie: MovieCardData;
}

export default function MovieCard({ movie }: MovieCardProps) {
  return (
    <Link
      to={`/movies/${movie.id_movie}`}
      className="block rounded-xl border border-slate-800 bg-slate-900 p-4 transition hover:border-indigo-500/60"
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-slate-100">{movie.movieTitle}</h3>
        <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-xs font-medium text-indigo-300">
          {movie.mediaType}
        </span>
      </div>
      {movie.releaseYear && <p className="mt-1 text-xs text-slate-400">{movie.releaseYear}</p>}
      {movie.movieTags && movie.movieTags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {movie.movieTags.map((tag) => (
            <TagPill key={tag} label={tag} />
          ))}
        </div>
      )}
    </Link>
  );
}
