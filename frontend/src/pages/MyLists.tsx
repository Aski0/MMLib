import { Bookmark, Check, Layers } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import AppShell from "../components/layout/AppShell";
import MovieCard from "../components/MovieCard";
import MovieFilterBar, {
  applyMovieFilters,
  countActiveFilters,
  DEFAULT_MOVIE_FILTERS,
  type MovieFilterState,
} from "../components/MovieFilterBar";
import MoviePreviewPanel from "../components/MoviePreviewPanel";
import PillButton from "../components/ui/PillButton";
import SectionDivider from "../components/ui/SectionDivider";
import { useAuth } from "../features/auth/AuthContext";
import { useMyLists } from "../features/lists/useMyLists";

type ListTab = "ALL" | "to_watch" | "already_watched";

export default function MyLists() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<ListTab>("ALL");
  const [filters, setFilters] = useState<MovieFilterState>(DEFAULT_MOVIE_FILTERS);
  const [hoveredMovieId, setHoveredMovieId] = useState<number | null>(null);

  const { data, isLoading, error } = useMyLists();

  if (isAuthLoading) {
    return (
      <AppShell title="Moje listy">
        <p className="py-12 text-center text-xs text-neutral-600">Ładowanie sesji...</p>
      </AppShell>
    );
  }

  if (!user) {
    return (
      <AppShell title="Moje listy">
        <div className="mx-auto max-w-md space-y-4 border border-black bg-white p-6 text-center">
          <p className="text-xs text-neutral-700">
            Zaloguj się, aby tworzyć i filtrować prywatne listy <strong>Do obejrzenia</strong> oraz{" "}
            <strong>Już obejrzane</strong>.
          </p>
          <PillButton type="button" variant="solid" fullWidth onClick={() => navigate("/login")}>
            Przejdź do logowania
          </PillButton>
        </div>
      </AppShell>
    );
  }

  const toWatch = data?.to_watch ?? [];
  const alreadyWatched = data?.already_watched ?? [];
  const allItems = [...toWatch, ...alreadyWatched];

  const baseList =
    activeTab === "to_watch"
      ? toWatch
      : activeTab === "already_watched"
        ? alreadyWatched
        : allItems;

  const filteredItems = applyMovieFilters(baseList, filters);
  const activeFiltersCount = countActiveFilters(filters);
  const activeMovie =
    filteredItems.find((m) => m.id_movie === hoveredMovieId) ?? filteredItems[0] ?? null;

  const sectionHeading =
    activeTab === "to_watch"
      ? "TWOJE WYBORY DO OBEJRZENIA:"
      : activeTab === "already_watched"
        ? "JUŻ OBEJRZANE PRZEZ CIEBIE:"
        : "WSZYSTKIE POZYCJE NA TWOICH LISTACH:";

  return (
    <AppShell title="Moje listy">
      <div className="space-y-6">
        {/* List Category Switcher */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <PillButton
            type="button"
            variant={activeTab === "ALL" ? "solid" : "outline"}
            onClick={() => setActiveTab("ALL")}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Wszystkie ({allItems.length})</span>
          </PillButton>

          <PillButton
            type="button"
            variant={activeTab === "to_watch" ? "solid" : "outline"}
            onClick={() => setActiveTab("to_watch")}
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>Do obejrzenia ({toWatch.length})</span>
          </PillButton>

          <PillButton
            type="button"
            variant={activeTab === "already_watched" ? "solid" : "outline"}
            onClick={() => setActiveTab("already_watched")}
          >
            <Check className="h-3.5 w-3.5" />
            <span>Już obejrzane ({alreadyWatched.length})</span>
          </PillButton>
        </div>

        {/* Same Search, Rating, Year, Sort & Tag Filter Bar as Home */}
        <MovieFilterBar
          filters={filters}
          onChange={setFilters}
          placeholder="Przeszukuj swoje listy (tytuł, obsada, tag)..."
        />

        <SectionDivider />

        {/* Master-Detail List + Hover Preview */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-black">
              {sectionHeading} ({filteredItems.length})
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

          {isLoading && <p className="text-xs text-neutral-600">Ładowanie Twoich list...</p>}
          {error && (
            <p className="text-xs text-[#8B0000]">
              Nie udało się pobrać list użytkownika. Sprawdź czy backend działa.
            </p>
          )}

          {!isLoading &&
            !error &&
            (filteredItems.length > 0 ? (
              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
                {/* Left: Scrollable 1-column list */}
                <div className="flex max-h-[680px] flex-col gap-3 overflow-y-auto pr-2">
                  {filteredItems.map((movie) => (
                    <MovieCard
                      key={movie.id_movie}
                      movie={movie}
                      listStatus={movie.list_status}
                      userRating={movie.user_rating?.ocena_ogolna}
                      active={activeMovie?.id_movie === movie.id_movie}
                      onHover={() => setHoveredMovieId(movie.id_movie)}
                    />
                  ))}
                </div>

                {/* Right: Hover preview panel with quick list & rating actions */}
                <div className="lg:sticky lg:top-20">
                  <MoviePreviewPanel movie={activeMovie} />
                </div>
              </div>
            ) : (
              <div className="space-y-3 border border-neutral-300 bg-neutral-50 p-6 text-center">
                <p className="text-xs text-neutral-700">
                  {activeFiltersCount > 0
                    ? "Brak tytułów na Twoich listach pasujących do wybranych filtrów."
                    : "Ta lista jest jeszcze pusta. Najedź na dowolny tytuł na stronie głównej i dodaj go do listy!"}
                </p>
                {activeFiltersCount > 0 ? (
                  <PillButton
                    type="button"
                    variant="outline"
                    onClick={() => setFilters(DEFAULT_MOVIE_FILTERS)}
                  >
                    Wyczyść filtry
                  </PillButton>
                ) : (
                  <PillButton type="button" variant="solid" onClick={() => navigate("/")}>
                    Przeglądaj katalog tytułów
                  </PillButton>
                )}
              </div>
            ))}
        </section>
      </div>
    </AppShell>
  );
}
