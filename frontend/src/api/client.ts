export const AUTH_TOKEN_KEY = "mmlib_access_token";

export interface DatabaseHealth {
  connected: boolean;
  latency_ms: number;
  database?: string | null;
  details?: string;
  error?: string;
}

export interface HealthResponse {
  status: "ok" | "degraded";
  service: string;
  timestamp: string;
  databases: {
    postgres: DatabaseHealth;
    mongo: DatabaseHealth;
    neo4j: DatabaseHealth;
  };
}

export interface MovieCardData {
  id_movie: number;
  movieTitle: string;
  mediaType: "FILM" | "SERIAL" | "ANIME" | "DOKUMENT";
  releaseYear?: number;
  description?: string;
  posterUrl?: string;
  movieTags?: string[];
  cast?: string[];
  avg_rating?: number | null;
  is_public?: boolean;
  proposal_status?: "PENDING" | "APPROVED" | "REJECTED";
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  const headers = new Headers(options.headers);

  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(path, { ...options, headers });

  if (!response.ok) {
    let message = `Błąd API (${response.status})`;
    try {
      const errBody = await response.json();
      if (typeof errBody?.detail === "string") {
        message = errBody.detail;
      } else if (Array.isArray(errBody?.detail) && errBody.detail[0]?.msg) {
        message = errBody.detail[0].msg;
      }
    } catch {
      // ignore non-json body
    }
    throw new ApiError(message, response.status);
  }

  return response.json() as Promise<T>;
}

export const apiClient = {
  getHealth: () => apiRequest<HealthResponse>("/api/health"),
  getMovies: () => apiRequest<{ items: MovieCardData[] }>("/api/filmy/"),
  getMovieDetails: (id: number) => apiRequest<Record<string, unknown>>(`/api/filmy/${id}`),
  searchMovies: (fraza: string) =>
    apiRequest<{ query: string; results: MovieCardData[]; pending_proposals: unknown[] }>(
      `/api/szukaj/?fraza=${encodeURIComponent(fraza)}`
    ),
  getUserProfile: (userId: number) => apiRequest<Record<string, unknown>>(`/api/uzytkownicy/${userId}/profil`),
};
