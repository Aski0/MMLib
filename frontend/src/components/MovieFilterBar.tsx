import { ArrowUpDown, Calendar, RotateCcw, Search as SearchIcon, SlidersHorizontal, Star } from "lucide-react";
import type { MovieCardData } from "../api/client";
import TagPill from "./TagPill";
import PillInput from "./ui/PillInput";
import SectionDivider from "./ui/SectionDivider";

export const FEATURED_TAGS = [
  "DRAMAT",
  "AKCJA",
  "HORROR",
  "THRILLER",
  "KOMEDIA",
  "FAMILIJNY",
  "KRYMINAŁ",
  "ROMANS",
  "SCI-FI",
  "ANIME",
];

export const MEDIA_TYPE_FILTERS: Array<{ value: string; label: string }> = [
  { value: "ALL", label: "Wszystkie" },
  { value: "FILM", label: "Film" },
  { value: "SERIAL", label: "Serial" },
  { value: "ANIME", label: "Anime" },
  { value: "DOKUMENT", label: "Dokument" },
];

export type SortOption =
  | "default"
  | "rating_desc"
  | "rating_asc"
  | "year_desc"
  | "year_asc"
  | "title_asc"
  | "title_desc";

export interface MovieFilterState {
  query: string;
  tags: string[];
  mediaType: string;
  minRating: number | null;
  yearFrom: string;
  yearTo: string;
  sortBy: SortOption;
}

export const DEFAULT_MOVIE_FILTERS: MovieFilterState = {
  query: "",
  tags: [],
  mediaType: "ALL",
  minRating: null,
  yearFrom: "",
  yearTo: "",
  sortBy: "default",
};

export function countActiveFilters(filters: MovieFilterState): number {
  let count = 0;
  if (filters.query.trim()) count += 1;
  if (filters.mediaType !== "ALL") count += 1;
  count += filters.tags.length;
  if (filters.minRating !== null) count += 1;
  if (filters.yearFrom.trim()) count += 1;
  if (filters.yearTo.trim()) count += 1;
  if (filters.sortBy !== "default") count += 1;
  return count;
}

export function applyMovieFilters<T extends MovieCardData>(
  movies: T[],
  filters: MovieFilterState,
  skipQueryFilter = false
): T[] {
  const q = filters.query.trim().toLowerCase();
  const parsedFrom = filters.yearFrom.trim() ? Number(filters.yearFrom) : null;
  const parsedTo = filters.yearTo.trim() ? Number(filters.yearTo) : null;

  const filtered = movies.filter((movie) => {
    if (filters.mediaType !== "ALL" && movie.mediaType !== filters.mediaType) {
      return false;
    }

    if (filters.tags.length > 0) {
      const movieTags = (movie.movieTags ?? []).map((t) => t.toUpperCase());
      if (!filters.tags.some((tag) => movieTags.includes(tag))) {
        return false;
      }
    }

    if (filters.minRating !== null) {
      const rating = movie.avg_rating ?? -1;
      if (rating < filters.minRating) {
        return false;
      }
    }

    if (parsedFrom !== null && Number.isFinite(parsedFrom)) {
      if (!movie.releaseYear || movie.releaseYear < parsedFrom) {
        return false;
      }
    }

    if (parsedTo !== null && Number.isFinite(parsedTo)) {
      if (!movie.releaseYear || movie.releaseYear > parsedTo) {
        return false;
      }
    }

    if (!skipQueryFilter && q) {
      const haystack = [
        movie.movieTitle,
        movie.mediaType,
        String(movie.releaseYear ?? ""),
        ...(movie.cast ?? []),
        ...(movie.movieTags ?? []),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }

    return true;
  });

  if (filters.sortBy === "default") {
    return filtered;
  }

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (filters.sortBy) {
      case "rating_desc":
        return (b.avg_rating ?? -1) - (a.avg_rating ?? -1);
      case "rating_asc":
        return (a.avg_rating ?? 99) - (b.avg_rating ?? 99);
      case "year_desc":
        return (b.releaseYear ?? 0) - (a.releaseYear ?? 0);
      case "year_asc":
        return (a.releaseYear ?? 9999) - (b.releaseYear ?? 9999);
      case "title_asc":
        return a.movieTitle.localeCompare(b.movieTitle, "pl");
      case "title_desc":
        return b.movieTitle.localeCompare(a.movieTitle, "pl");
      default:
        return 0;
    }
  });
  return sorted;
}

interface MovieFilterBarProps {
  filters: MovieFilterState;
  onChange: (next: MovieFilterState) => void;
  onSearchSubmit?: () => void;
  placeholder?: string;
}

export default function MovieFilterBar({
  filters,
  onChange,
  onSearchSubmit,
  placeholder = "Szukaj filmów, seriali, obsady lub tagów...",
}: MovieFilterBarProps) {
  const activeCount = countActiveFilters(filters);

  const toggleTag = (tag: string) => {
    const exists = filters.tags.includes(tag);
    onChange({
      ...filters,
      tags: exists ? filters.tags.filter((item) => item !== tag) : [...filters.tags, tag],
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchSubmit?.();
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4 text-center">
      {/* Main Search Input */}
      <form onSubmit={handleSubmit} className="mx-auto max-w-2xl">
        <PillInput
          type="search"
          value={filters.query}
          onChange={(e) => onChange({ ...filters, query: e.target.value })}
          placeholder={placeholder}
          rightSlot={
            <button type="submit" aria-label="Szukaj" className="text-[#8B0000]">
              <SearchIcon className="h-5 w-5" />
            </button>
          }
        />
      </form>

      {/* Media Type Pills */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {MEDIA_TYPE_FILTERS.map(({ value, label }) => (
          <TagPill
            key={value}
            label={label}
            active={filters.mediaType === value}
            onClick={() => onChange({ ...filters, mediaType: value })}
          />
        ))}
      </div>

      {/* Advanced Filters Row: Rating, Year Range, Sorting */}
      <div className="border border-neutral-300 bg-neutral-50 p-3 text-left">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-700">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#8B0000]" />
            <span>Filtry i sortowanie</span>
          </div>

          {activeCount > 0 && (
            <button
              type="button"
              onClick={() => onChange(DEFAULT_MOVIE_FILTERS)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8B0000] hover:text-black"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Resetuj ({activeCount})</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* Min Rating */}
          <label className="space-y-1 text-[11px] text-neutral-700">
            <span className="flex items-center gap-1 font-medium">
              <Star className="h-3.5 w-3.5 text-[#E69F2A]" />
              Min. ocena
            </span>
            <select
              value={filters.minRating === null ? "" : String(filters.minRating)}
              onChange={(e) =>
                onChange({
                  ...filters,
                  minRating: e.target.value === "" ? null : Number(e.target.value),
                })
              }
              className="w-full rounded-full border border-[#8B0000] bg-white px-3 py-1.5 text-xs text-black focus:outline-none focus:ring-2 focus:ring-[#8B0000]/25"
            >
              <option value="">Dowolna</option>
              <option value="5">≥ 5,0</option>
              <option value="6">≥ 6,0</option>
              <option value="7">≥ 7,0</option>
              <option value="8">≥ 8,0</option>
              <option value="9">≥ 9,0</option>
            </select>
          </label>

          {/* Release Year From */}
          <label className="space-y-1 text-[11px] text-neutral-700">
            <span className="flex items-center gap-1 font-medium">
              <Calendar className="h-3.5 w-3.5 text-[#8B0000]" />
              Rok od
            </span>
            <input
              type="number"
              min={1888}
              max={2100}
              placeholder="np. 1990"
              value={filters.yearFrom}
              onChange={(e) => onChange({ ...filters, yearFrom: e.target.value })}
              className="w-full rounded-full border border-[#8B0000] bg-white px-3 py-1.5 text-xs text-black placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#8B0000]/25"
            />
          </label>

          {/* Release Year To */}
          <label className="space-y-1 text-[11px] text-neutral-700">
            <span className="flex items-center gap-1 font-medium">
              <Calendar className="h-3.5 w-3.5 text-[#8B0000]" />
              Rok do
            </span>
            <input
              type="number"
              min={1888}
              max={2100}
              placeholder="np. 2026"
              value={filters.yearTo}
              onChange={(e) => onChange({ ...filters, yearTo: e.target.value })}
              className="w-full rounded-full border border-[#8B0000] bg-white px-3 py-1.5 text-xs text-black placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#8B0000]/25"
            />
          </label>

          {/* Sort By */}
          <label className="space-y-1 text-[11px] text-neutral-700">
            <span className="flex items-center gap-1 font-medium">
              <ArrowUpDown className="h-3.5 w-3.5 text-[#8B0000]" />
              Sortuj według
            </span>
            <select
              value={filters.sortBy}
              onChange={(e) => onChange({ ...filters, sortBy: e.target.value as SortOption })}
              className="w-full rounded-full border border-[#8B0000] bg-white px-3 py-1.5 text-xs text-black focus:outline-none focus:ring-2 focus:ring-[#8B0000]/25"
            >
              <option value="default">Domyślne</option>
              <option value="rating_desc">Ocena: od najwyższej</option>
              <option value="rating_asc">Ocena: od najniższej</option>
              <option value="year_desc">Rok: od najnowszych</option>
              <option value="year_asc">Rok: od najstarszych</option>
              <option value="title_asc">Tytuł: A–Z</option>
              <option value="title_desc">Tytuł: Z–A</option>
            </select>
          </label>
        </div>
      </div>

      <SectionDivider label="lub wyszukaj po tagach" />

      {/* Tag Pills */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {FEATURED_TAGS.map((tag) => (
          <TagPill
            key={tag}
            label={tag}
            active={filters.tags.includes(tag)}
            onClick={() => toggleTag(tag)}
          />
        ))}
      </div>
    </div>
  );
}
