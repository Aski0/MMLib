import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "../api/client";

export default function MovieDetails() {
  const { id } = useParams();
  const movieId = Number(id);

  const { data, isLoading, error } = useQuery({
    queryKey: ["movie", movieId],
    queryFn: () => apiClient.getMovieDetails(movieId),
    enabled: Number.isFinite(movieId),
  });

  if (isLoading) return <p className="text-sm text-slate-400">Ładowanie szczegółów...</p>;
  if (error || !data) return <p className="text-sm text-rose-400">Nie znaleziono tytułu.</p>;

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold text-slate-100">Szczegóły tytułu #{movieId}</h2>
      <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900 p-3 text-xs text-slate-300">
        {JSON.stringify(data, null, 2)}
      </pre>
    </section>
  );
}
