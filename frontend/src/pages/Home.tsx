import { useQuery } from "@tanstack/react-query";
import { apiClient } from "../api/client";
import MovieCard from "../components/MovieCard";

export default function Home() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["movies"],
    queryFn: apiClient.getMovies,
  });

  if (isLoading) return <p className="text-sm text-slate-400">Ładowanie katalogu...</p>;
  if (error) return <p className="text-sm text-rose-400">Nie udało się połączyć z API backendu.</p>;

  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold text-slate-200">Katalog tytułów</h2>
      {data?.items.length ? (
        <div className="grid gap-3">
          {data.items.map((movie) => (
            <MovieCard key={movie.id_movie} movie={movie} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-slate-400">Brak tytułów. Uruchom python seed.py w katalogu backend.</p>
      )}
    </section>
  );
}
