import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { apiClient } from "../api/client";
import AppShell from "../components/layout/AppShell";
import MovieCard from "../components/MovieCard";
import MovieFilterBar, {
  applyMovieFilters,
  countActiveFilters,
  DEFAULT_MOVIE_FILTERS,
  type MovieFilterState,
} from "../components/MovieFilterBar";
import MoviePreviewPanel from "../components/MoviePreviewPanel";
import SystemStatusBanner from "../components/SystemStatusBanner";
import BrandLogo from "../components/ui/BrandLogo";
import PillButton from "../components/ui/PillButton";
import SectionDivider from "../components/ui/SectionDivider";
import { useMyLists } from "../features/lists/useMyLists";

export default function Home() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState<MovieFilterState>(DEFAULT_MOVIE_FILTERS);
  const [hoveredMovieId, setHoveredMovieId] = useState<number | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["movies"],
    queryFn: apiClient.getMovies,
    retry: false,
  });

  const { statusMap, ratingMap } = useMyLists();

  const filteredMovies = applyMovieFilters(data?.items ?? [], filters);
  const activeFiltersCount = countActiveFilters(filters);

  const activeMovie =
    filteredMovies.find((m) => m.id_movie === hoveredMovieId) ?? filteredMovies[0] ?? null;

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Desktop Hero / Discovery Bar */}
        <section className="mx-auto max-w-4xl space-y-5 text-center">
          <BrandLogo />

          <div className="flex flex-wrap items-center justify-center gap-3">
            <PillButton type="button" variant="outline">
              Newsy
            </PillButton>
            <PillButton type="button" variant="outline">
              Rankingi
            </PillButton>
            <PillButton type="button" variant="outline">
              Recenzje
            </PillButton>
          </div>

          <MovieFilterBar
            filters={filters}
            onChange={setFilters}
            onSearchSubmit={() => {
              const q = filters.query.trim();
              if (q) navigate(`/search?q=${encodeURIComponent(q)}`);
            }}
          />
        </section>

        <SectionDivider />

        {/* Desktop Master-Detail: Scrollable vertical list (left) + Hover preview panel (right) */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-black">
              POLECANE NOWOŚCI: ({filteredMovies.length})
            </h2>
            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={() => setFilters(DEFAULT_MOVIE_FILTERS)}
                className="text-xs text-[#8B0000] underline hover:text-black"
              >
                Wyczyść filtry ({activeFiltersCount})
              </button>
            )}
          </div>

          {isLoading && <p className="text-xs text-neutral-600">Ładowanie katalogu...</p>}
          {error && (
            <p className="text-xs text-[#8B0000]">
              Nie udało się pobrać katalogu z backendu. Sprawdź status połączeń poniżej.
            </p>
          )}
          {!isLoading &&
            !error &&
            (filteredMovies.length > 0 ? (
              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
                {/* Left: Scrollable 1-column list */}
                <div className="flex max-h-[680px] flex-col gap-3 overflow-y-auto pr-2">
                  {filteredMovies.map((movie) => (
                    <MovieCard
                      key={movie.id_movie}
                      movie={movie}
                      listStatus={statusMap.get(movie.id_movie)}
                      userRating={ratingMap.get(movie.id_movie)?.ocena_ogolna}
                      active={activeMovie?.id_movie === movie.id_movie}
                      onHover={() => setHoveredMovieId(movie.id_movie)}
                    />
                  ))}
                </div>

                {/* Right: Hover preview panel */}
                <div className="lg:sticky lg:top-20">
                  <MoviePreviewPanel movie={activeMovie} />
                </div>
              </div>
            ) : (
              <p className="border border-neutral-300 p-4 text-xs text-neutral-600">
                Brak pasujących tytułów. Uruchom <code>python seed.py</code> w katalogu{" "}
                <code>backend</code> lub wyczyść filtry.
              </p>
            ))}
        </section>

        <div className="pt-2">
          <SystemStatusBanner />
        </div>
      </div>
    </AppShell>
  );
}
