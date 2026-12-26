import { apiRequest } from "./client";

export interface SubcategoryRatings {
  postacie: number;
  fabula: number;
  muzyka: number;
  sceneria: number;
}

export interface RatingItem {
  id_movie: number;
  id_user: number;
  username?: string | null;
  oceny: SubcategoryRatings;
  ocena_ogolna: number;
  komentarz: string;
  created_at: string;
  updated_at?: string | null;
}

export interface MovieRatingsSummary {
  id_movie: number;
  avg_rating: number | null;
  ratings_count: number;
  items: RatingItem[];
}

export interface RatingUpsertPayload extends SubcategoryRatings {
  komentarz: string;
}

export const ocenyApi = {
  getMovieRatings: (movieId: number) => apiRequest<MovieRatingsSummary>(`/api/oceny/${movieId}`),
  saveRating: (movieId: number, payload: RatingUpsertPayload) =>
    apiRequest<RatingItem>(`/api/oceny/${movieId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteRating: (movieId: number) =>
    apiRequest<{ deleted: boolean; id_movie: number }>(`/api/oceny/${movieId}`, {
      method: "DELETE",
    }),
};
