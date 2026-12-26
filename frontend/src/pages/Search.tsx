import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import { apiClient } from "../api/client";
import AppShell from "../components/layout/AppShell";
import MovieCard from "../components/MovieCard";
import MovieFilterBar, {
  applyMovieFilters,
  DEFAULT_MOVIE_FILTERS,
  type MovieFilterState,
} from "../components/MovieFilterBar";
import MoviePreviewPanel from "../components/MoviePreviewPanel";
import PillButton from "../components/ui/PillButton";
import SectionDivider from "../components/ui/SectionDivider";
import { useMyLists } from "../features/lists/useMyLists";

export default function Search() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState<MovieFilterState>({
    ...DEFAULT_MOVIE_FILTERS,
    query: searchParams.get("q") ?? "",
  });
  const [hoveredMovieId, setHoveredMovieId] = useState<number | null>(null);
  const { statusMap, ratingMap } = useMyLists();

  const hasTextQuery = filters.query.trim().length > 0;

  const searchQuery = useQuery({
    queryKey: ["search", filters.query],
    queryFn: () => apiClient.searchMovies(filters.query),
    enabled: hasTextQuery,
  });

  const catalogQuery = useQuery({
    queryKey: ["movies"],
    queryFn: apiClient.getMovies,
    enabled: !hasTextQuery,
  });

  const handleFiltersChange = (next: MovieFilterState) => {
    setFilters(next);
    setHoveredMovieId(null);
    if (next.query.trim()) {
      setSearchParams({ q: next.query });
    } else {
      setSearchParams({});
    }
  };

  const baseItems = hasTextQuery
    ? (searchQuery.data?.results ?? [])
    : (catalogQuery.data?.items ?? []);

  const results = applyMovieFilters(baseItems, filters, hasTextQuery);
  const isFetching = hasTextQuery ? searchQuery.isFetching : catalogQuery.isFetching;

  const activeMovie =
    results.find((m) => m.id_movie === hoveredMovieId) ?? results[0] ?? null;

  return (
    <AppShell title="Wyszukiwarka tytułów">
      <section className="space-y-6">
        <MovieFilterBar
          filters={filters}
          onChange={handleFiltersChange}
          placeholder="Wpisz tytuł filmu, serialu lub tag..."
        />

        <SectionDivider />

        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-black">
            {hasTextQuery ? "WYNIKI WYSZUKIWANIA:" : "PRZEGLĄDAJ KATALOG:"}
          </h2>
          <span className="text-xs text-neutral-600">
            Znaleziono: <strong>{results.length}</strong>
          </span>
        </div>

        {isFetching && <p className="text-xs text-neutral-600">Wyszukiwanie...</p>}

        {!isFetching &&
          (results.length > 0 ? (
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
              {/* Left: Scrollable 1-column results list */}
              <div className="flex max-h-[680px] flex-col gap-3 overflow-y-auto pr-2">
                {results.map((movie) => (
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
              Brak wyników pasujących do podanych kryteriów.
            </p>
          ))}

        <SectionDivider />

        <div className="flex flex-col items-center justify-between gap-3 border border-neutral-300 bg-neutral-50 p-4 sm:flex-row">
          <p className="text-xs text-black">Dalej nie możesz znaleźć swojego tytułu w bazie?</p>
          <PillButton type="button" variant="outline" onClick={() => navigate("/propozycje")}>
            Dodaj propozycję filmu
          </PillButton>
        </div>
      </section>
    </AppShell>
  );
}
