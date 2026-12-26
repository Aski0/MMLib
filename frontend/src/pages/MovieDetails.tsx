import { useQuery } from "@tanstack/react-query";
import { Calendar, MessageSquare, Users } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { apiRequest, type MovieCardData } from "../api/client";
import type { RatingItem } from "../api/oceny";
import AppShell from "../components/layout/AppShell";
import RatingStars from "../components/RatingStars";
import TagPill from "../components/TagPill";
import { FilmReelIcon } from "../components/ui/BrandLogo";
import SectionDivider from "../components/ui/SectionDivider";
import { useAuth } from "../features/auth/AuthContext";
import ListActionButtons from "../features/lists/ListActionButtons";
import { useMyLists } from "../features/lists/useMyLists";
import RatingCommentForm from "../features/ratings/RatingCommentForm";

interface MovieDetailsResponse {
  movie: MovieCardData;
  ratings: RatingItem[];
  avg_rating?: number | null;
  ratings_count?: number;
  recommendations: Array<{ id_movie: number; title: string; score: number }>;
}

export default function MovieDetails() {
  const { id } = useParams();
  const movieId = Number(id);
  const { user } = useAuth();
  const { statusMap, ratingMap } = useMyLists();

  const { data, isLoading, error } = useQuery({
    queryKey: ["movie", movieId],
    queryFn: () => apiRequest<MovieDetailsResponse>(`/api/filmy/${movieId}`),
    enabled: Number.isFinite(movieId),
  });

  const listStatus = statusMap.get(movieId);
  const myRating = ratingMap.get(movieId) ?? null;

  return (
    <AppShell title={data?.movie?.movieTitle ?? `Tytuł #${id ?? ""}`} showBack>
      <div className="mx-auto max-w-5xl space-y-8">
        {isLoading && <p className="text-xs text-neutral-600">Ładowanie szczegółów...</p>}
        {(error || (!isLoading && !data)) && (
          <p className="text-xs text-[#8B0000]">Nie znaleziono tytułu.</p>
        )}

        {data && (
          <>
            {/* Top section: Poster + Metadata + List Actions */}
            <div className="grid grid-cols-1 gap-6 md:grid-cols-[280px_1fr]">
              <div className="flex h-[390px] items-center justify-center overflow-hidden border border-black bg-neutral-900">
                {data.movie.posterUrl ? (
                  <img
                    src={data.movie.posterUrl}
                    alt={data.movie.movieTitle}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-3 px-4 text-center">
                    <FilmReelIcon className="h-16 w-16" color="#8B0000" />
                    <span className="text-xs uppercase text-neutral-400">
                      {data.movie.mediaType}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="block text-xs font-semibold uppercase text-[#8B0000]">
                        {data.movie.mediaType}
                      </span>
                      <h2 className="text-2xl font-semibold uppercase tracking-wide text-black">
                        {data.movie.movieTitle}
                      </h2>
                    </div>

                    <div className="text-right">
                      {data.avg_rating != null ? (
                        <>
                          <RatingStars value={data.avg_rating} />
                          <span className="block text-[11px] text-neutral-500">
                            Liczba ocen: {data.ratings_count ?? data.ratings.length}
                          </span>
                        </>
                      ) : (
                        <span className="text-xs text-neutral-500">Brak ocen</span>
                      )}
                    </div>
                  </div>

                  {data.movie.releaseYear && (
                    <div className="flex items-center gap-1.5 text-xs text-neutral-700">
                      <Calendar className="h-4 w-4 text-[#8B0000]" />
                      <span>Rok produkcji: {data.movie.releaseYear}</span>
                    </div>
                  )}

                  {data.movie.cast && data.movie.cast.length > 0 && (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-semibold uppercase text-neutral-600">
                        <Users className="h-4 w-4 text-[#8B0000]" />
                        <span>Aktorzy / Obsada</span>
                      </div>
                      <p className="text-xs text-black">{data.movie.cast.join(", ")}</p>
                    </div>
                  )}

                  {data.movie.movieTags && data.movie.movieTags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {data.movie.movieTags.map((tag) => (
                        <TagPill key={tag} label={tag} />
                      ))}
                    </div>
                  )}

                  {data.movie.description && (
                    <p className="border-t border-neutral-200 pt-3 text-xs leading-relaxed text-neutral-800">
                      {data.movie.description}
                    </p>
                  )}
                </div>

                <ListActionButtons movieId={movieId} />
              </div>
            </div>

            {/* Rating & Comment Form (when watched) */}
            {user && listStatus === "already_watched" && (
              <section className="space-y-2">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-black">
                  Twoja ocena i komentarz
                </h3>
                <RatingCommentForm movieId={movieId} initialRating={myRating} />
              </section>
            )}

            {user && listStatus !== "already_watched" && (
              <div className="border border-neutral-300 bg-neutral-50 p-4 text-xs text-neutral-700">
                Dodaj ten tytuł do listy <strong>Obejrzane</strong> powyżej, aby wystawić ocenę
                (0–10) i zostawić komentarz.
              </div>
            )}

            <SectionDivider />

            {/* Community Ratings & Comments */}
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-[#8B0000]" />
                <h3 className="text-sm font-semibold uppercase tracking-wide text-black">
                  Oceny i komentarze użytkowników ({data.ratings.length})
                </h3>
              </div>

              {data.ratings.length > 0 ? (
                <div className="grid gap-3">
                  {data.ratings.map((item) => (
                    <article
                      key={`${item.id_movie}-${item.id_user}`}
                      className="space-y-2 border border-black bg-white p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-black">
                          {item.username || `Użytkownik #${item.id_user}`}
                        </span>
                        <RatingStars value={item.ocena_ogolna} variant="user" />
                      </div>

                      <div className="flex flex-wrap gap-3 text-[11px] text-neutral-600">
                        <span>Postacie: {item.oceny.postacie}</span>
                        <span>Fabuła: {item.oceny.fabula}</span>
                        <span>Muzyka: {item.oceny.muzyka}</span>
                        <span>Sceneria: {item.oceny.sceneria}</span>
                      </div>

                      {item.komentarz && (
                        <p className="border-t border-neutral-200 pt-2 text-xs text-neutral-800">
                          {item.komentarz}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-neutral-600">
                  Brak komentarzy dla tego tytułu. Bądź pierwszą osobą, która go oceni!
                </p>
              )}
            </section>

            {/* Neo4j Recommendations */}
            {data.recommendations.length > 0 && (
              <>
                <SectionDivider />
                <section className="space-y-3">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-black">
                    Inni obejrzeli też (Neo4j):
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {data.recommendations.map((rec) => (
                      <Link
                        key={rec.id_movie}
                        to={`/movies/${rec.id_movie}`}
                        className="rounded-full border border-[#8B0000] bg-white px-4 py-1.5 text-xs font-medium text-[#8B0000] transition hover:bg-[#8B0000] hover:text-white"
                      >
                        {rec.title}
                      </Link>
                    ))}
                  </div>
                </section>
              </>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
