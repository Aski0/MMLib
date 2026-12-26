import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listyApi, type ListStatus, type UserRatingSummary } from "../../api/listy";
import { useAuth } from "../auth/AuthContext";

export function useMyLists() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["my-lists", user?.id_user],
    queryFn: listyApi.getMyLists,
    enabled: Boolean(user),
    retry: false,
  });

  const statusMap = new Map<number, ListStatus>();
  const ratingMap = new Map<number, UserRatingSummary>();

  if (query.data) {
    for (const item of query.data.to_watch) {
      statusMap.set(item.id_movie, "to_watch");
      if (item.user_rating) ratingMap.set(item.id_movie, item.user_rating);
    }
    for (const item of query.data.already_watched) {
      statusMap.set(item.id_movie, "already_watched");
      if (item.user_rating) ratingMap.set(item.id_movie, item.user_rating);
    }
  }

  const setStatusMutation = useMutation({
    mutationFn: ({ movieId, status }: { movieId: number; status: ListStatus }) =>
      listyApi.setStatus(movieId, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-lists"] });
      queryClient.invalidateQueries({ queryKey: ["movie"] });
    },
  });

  const removeMutation = useMutation({
    mutationFn: (movieId: number) => listyApi.remove(movieId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-lists"] });
      queryClient.invalidateQueries({ queryKey: ["movie"] });
    },
  });

  return {
    ...query,
    statusMap,
    ratingMap,
    setStatus: setStatusMutation.mutate,
    removeFromList: removeMutation.mutate,
    isMutating: setStatusMutation.isPending || removeMutation.isPending,
  };
}
