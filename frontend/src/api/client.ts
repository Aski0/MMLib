export interface MovieCardData {
  id_movie: number;
  movieTitle: string;
  mediaType: "FILM" | "SERIAL" | "ANIME" | "DOKUMENT";
  releaseYear?: number;
  description?: string;
  movieTags?: string[];
  cast?: string[];
}

async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`API error: ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export const apiClient = {
  getHealth: () => apiGet<{ status: string; databases: Record<string, boolean> }>("/api/health"),
  getMovies: () => apiGet<{ items: MovieCardData[] }>("/api/filmy/"),
  getMovieDetails: (id: number) => apiGet<Record<string, unknown>>(`/api/filmy/${id}`),
  searchMovies: (fraza: string) =>
    apiGet<{ query: string; results: MovieCardData[]; pending_proposals: unknown[] }>(
      `/api/szukaj/?fraza=${encodeURIComponent(fraza)}`
    ),
  getUserProfile: (userId: number) => apiGet<Record<string, unknown>>(`/api/uzytkownicy/${userId}/profil`),
};
