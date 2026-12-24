import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "../api/client";
import MovieCard from "../components/MovieCard";

export default function Search() {
  const [query, setQuery] = useState("");
  const { data, isFetching } = useQuery({
    queryKey: ["search", query],
    queryFn: () => apiClient.searchMovies(query),
    enabled: query.trim().length > 0,
  });

  return (
    <section className="space-y-4">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Szukaj tytułu lub tagu..."
        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
      />
      {isFetching && <p className="text-sm text-slate-400">Wyszukiwanie...</p>}
      {data && (
        <div className="space-y-3">
          {data.results.map((movie) => (
            <MovieCard key={movie.id_movie} movie={movie} />
          ))}
          {data.results.length === 0 && (
            <p className="text-sm text-slate-400">Brak wyników dla „{data.query}”.</p>
          )}
        </div>
      )}
    </section>
  );
}
