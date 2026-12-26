import { apiRequest, type MovieCardData } from "./client";

export type ListStatus = "to_watch" | "already_watched";

export interface UserRatingSummary {
  ocena_ogolna: number;
  oceny: {
    postacie: number;
    fabula: number;
    muzyka: number;
    sceneria: number;
  };
  komentarz: string;
  updated_at?: string | null;
}

export interface UserListMovieItem extends MovieCardData {
  list_status: ListStatus;
  user_rating?: UserRatingSummary | null;
  updated_at: string;
}

export interface UserListsResponse {
  to_watch: UserListMovieItem[];
  already_watched: UserListMovieItem[];
  counts: {
    to_watch: number;
    already_watched: number;
  };
}

export const listyApi = {
  getMyLists: () => apiRequest<UserListsResponse>("/api/listy/moje"),
  setStatus: (movieId: number, status: ListStatus) =>
    apiRequest<{ id_user: number; id_movie: number; status: ListStatus; updated_at: string }>(
      `/api/listy/${movieId}`,
      {
        method: "PUT",
        body: JSON.stringify({ status }),
      }
    ),
  remove: (movieId: number) =>
    apiRequest<{ deleted: boolean; id_movie: number }>(`/api/listy/${movieId}`, {
      method: "DELETE",
    }),
};
