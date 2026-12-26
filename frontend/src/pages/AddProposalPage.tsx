import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquare, Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { propozycjeApi, type ProposalPayload } from "../api/propozycje";
import AppShell from "../components/layout/AppShell";
import PillButton from "../components/ui/PillButton";
import { useAuth } from "../features/auth/AuthContext";
import ProposalChat from "../features/proposals/ProposalChat";
import ProposalForm from "../features/proposals/ProposalForm";

export default function AddProposalPage() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ error?: string | null; success?: string | null }>({});

  const myProposalsQuery = useQuery({
    queryKey: ["my-proposals", user?.id_user],
    queryFn: propozycjeApi.getMyProposals,
    enabled: Boolean(user),
  });

  const detailQuery = useQuery({
    queryKey: ["proposal-detail", selectedId],
    queryFn: () => propozycjeApi.getDetail(selectedId!),
    enabled: Boolean(user) && selectedId !== null,
  });

  const createMutation = useMutation({
    mutationFn: (payload: ProposalPayload) => propozycjeApi.create(payload),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["my-proposals"] });
      queryClient.invalidateQueries({ queryKey: ["movies"] });
      setSelectedId(created.id_propozycji);
      setFeedback({
        success:
          "Dodano produkcję! Jest już widoczna na Twoim koncie i czeka na zatwierdzenie administratora.",
      });
    },
    onError: (err) => {
      setFeedback({ error: err instanceof Error ? err.message : "Nie udało się dodać propozycji." });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload, resubmit }: { id: number; payload: ProposalPayload; resubmit?: boolean }) =>
      propozycjeApi.update(id, { ...payload, resubmit }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-proposals"] });
      queryClient.invalidateQueries({ queryKey: ["proposal-detail", selectedId] });
      queryClient.invalidateQueries({ queryKey: ["movies"] });
      setFeedback({ success: "Zapisano zmiany w propozycji." });
    },
    onError: (err) => {
      setFeedback({ error: err instanceof Error ? err.message : "Nie udało się zapisać zmian." });
    },
  });

  if (isAuthLoading) {
    return (
      <AppShell title="Zgłoś nową produkcję">
        <p className="py-12 text-center text-xs text-neutral-600">Ładowanie...</p>
      </AppShell>
    );
  }

  if (!user) {
    return (
      <AppShell title="Zgłoś nową produkcję">
        <div className="mx-auto max-w-md space-y-4 border border-black bg-white p-6 text-center">
          <p className="text-xs text-neutral-700">
            Zaloguj się, aby dodać nową produkcję do bazy MyMovieLib i śledzić jej status.
          </p>
          <PillButton type="button" variant="solid" fullWidth onClick={() => navigate("/login")}>
            Przejdź do logowania
          </PillButton>
        </div>
      </AppShell>
    );
  }

  const proposals = myProposalsQuery.data ?? [];

  return (
    <AppShell title="Dodaj produkcję i moje zgłoszenia">
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[320px_1fr]">
        {/* Left: New proposal button + list of user's proposals */}
        <aside className="space-y-3 border border-black bg-neutral-50 p-3">
          <PillButton
            type="button"
            variant={selectedId === null ? "solid" : "outline"}
            fullWidth
            onClick={() => {
              setSelectedId(null);
              setFeedback({});
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Nowa propozycja</span>
          </PillButton>

          <div className="border-t border-neutral-300 pt-2">
            <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-neutral-700">
              Moje zgłoszenia ({proposals.length})
            </h2>

            {myProposalsQuery.isLoading && (
              <p className="text-xs text-neutral-500">Ładowanie zgłoszeń...</p>
            )}

            <div className="flex max-h-[540px] flex-col gap-2 overflow-y-auto">
              {proposals.map((item) => {
                const isSelected = selectedId === item.id_propozycji;
                return (
                  <button
                    key={item.id_propozycji}
                    type="button"
                    onClick={() => {
                      setSelectedId(item.id_propozycji);
                      setFeedback({});
                    }}
                    className={`w-full border p-2.5 text-left transition ${
                      isSelected
                        ? "border-[#8B0000] bg-red-50/70 ring-1 ring-[#8B0000]"
                        : "border-neutral-400 bg-white hover:border-[#8B0000]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase text-[#8B0000]">
                        {item.media_type}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase ${
                          item.status === "APPROVED"
                            ? "bg-emerald-700 text-white"
                            : item.status === "REJECTED"
                              ? "bg-[#8B0000] text-white"
                              : "border border-[#8B0000] text-[#8B0000]"
                        }`}
                      >
                        {item.status === "APPROVED"
                          ? "Zatwierdzona"
                          : item.status === "REJECTED"
                            ? "Odrzucona"
                            : "Oczekuje"}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs font-semibold uppercase text-black">
                      {item.title}
                    </p>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-neutral-500">
                      <span>{item.release_year ?? "—"}</span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="h-3 w-3" />
                        {item.messages_count}
                      </span>
                    </div>
                  </button>
                );
              })}

              {!myProposalsQuery.isLoading && proposals.length === 0 && (
                <p className="py-3 text-center text-[11px] text-neutral-500">
                  Nie zgłosiłeś jeszcze żadnych tytułów.
                </p>
              )}
            </div>
          </div>
        </aside>

        {/* Right: Create form OR Edit form + Admin Chat */}
        <div className="space-y-6">
          {selectedId === null ? (
            <ProposalForm
              mode="create"
              isBusy={createMutation.isPending}
              error={feedback.error}
              success={feedback.success}
              onSubmit={(payload) => {
                setFeedback({});
                createMutation.mutate(payload);
              }}
            />
          ) : detailQuery.isLoading ? (
            <p className="text-xs text-neutral-600">Ładowanie szczegółów propozycji...</p>
          ) : detailQuery.data ? (
            <>
              <ProposalForm
                mode="user-edit"
                initial={detailQuery.data}
                isBusy={updateMutation.isPending}
                error={feedback.error}
                success={feedback.success}
                onSubmit={(payload, options) => {
                  setFeedback({});
                  updateMutation.mutate({
                    id: detailQuery.data.id_propozycji,
                    payload,
                    resubmit: options?.resubmit,
                  });
                }}
              />

              <ProposalChat
                proposalId={detailQuery.data.id_propozycji}
                messages={detailQuery.data.messages}
              />
            </>
          ) : null}
        </div>
      </div>
    </AppShell>
  );
}
