import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquare, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { propozycjeApi, type ProposalPayload } from "../api/propozycje";
import AppShell from "../components/layout/AppShell";
import FormAlert from "../components/ui/FormAlert";
import PillButton from "../components/ui/PillButton";
import { useAuth } from "../features/auth/AuthContext";
import ProposalChat from "../features/proposals/ProposalChat";
import ProposalForm from "../features/proposals/ProposalForm";

type StatusFilter = "PENDING" | "REJECTED" | "APPROVED" | "ALL";

export default function AdminPanelPage() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("PENDING");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ error?: string | null; success?: string | null }>({});

  const isAdmin = user?.role === "ADMIN";

  const listQuery = useQuery({
    queryKey: ["admin-proposals", statusFilter],
    queryFn: () => propozycjeApi.getAdminProposals(statusFilter),
    enabled: isAdmin,
  });

  const proposals = listQuery.data ?? [];
  const activeId =
    proposals.some((p) => p.id_propozycji === selectedId)
      ? selectedId
      : proposals[0]?.id_propozycji ?? null;

  const detailQuery = useQuery({
    queryKey: ["proposal-detail", activeId],
    queryFn: () => propozycjeApi.getDetail(activeId!),
    enabled: isAdmin && activeId !== null,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-proposals"] });
    queryClient.invalidateQueries({ queryKey: ["my-proposals"] });
    queryClient.invalidateQueries({ queryKey: ["proposal-detail", activeId] });
    queryClient.invalidateQueries({ queryKey: ["movies"] });
  };

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: ProposalPayload }) =>
      propozycjeApi.update(id, payload),
    onSuccess: () => {
      invalidateAll();
      setFeedback({ success: "Zapisano zmiany w propozycji." });
    },
    onError: (err) => {
      setFeedback({ error: err instanceof Error ? err.message : "Błąd zapisu." });
    },
  });

  const approveMutation = useMutation({
    mutationFn: ({ id, payload, note }: { id: number; payload: ProposalPayload; note: string }) =>
      propozycjeApi.approve(id, { proposal: payload, note }),
    onSuccess: () => {
      invalidateAll();
      setFeedback({
        success: "Propozycja została zatwierdzona i udostępniona wszystkim użytkownikom!",
      });
    },
    onError: (err) => {
      setFeedback({ error: err instanceof Error ? err.message : "Nie udało się zatwierdzić." });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => propozycjeApi.reject(id, reason),
    onSuccess: () => {
      invalidateAll();
      setFeedback({
        success: "Propozycja została odrzucona, a powód wysłany na czat do użytkownika.",
      });
    },
    onError: (err) => {
      setFeedback({ error: err instanceof Error ? err.message : "Nie udało się odrzucić." });
    },
  });

  if (isAuthLoading) {
    return (
      <AppShell title="Panel administratora">
        <p className="py-12 text-center text-xs text-neutral-600">Ładowanie...</p>
      </AppShell>
    );
  }

  if (!isAdmin) {
    return (
      <AppShell title="Panel administratora">
        <div className="mx-auto max-w-lg">
          <FormAlert
            variant="error"
            message="Brak uprawnień. Ten panel jest dostępny wyłącznie dla użytkowników z rolą ADMIN."
          />
        </div>
      </AppShell>
    );
  }

  const isBusy =
    updateMutation.isPending || approveMutation.isPending || rejectMutation.isPending;

  return (
    <AppShell title="Panel administratora – Weryfikacja propozycji">
      <div className="space-y-6">
        {/* Status Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { value: "PENDING", label: "Oczekujące" },
                { value: "REJECTED", label: "Odrzucone" },
                { value: "APPROVED", label: "Zatwierdzone" },
                { value: "ALL", label: "Wszystkie" },
              ] as Array<{ value: StatusFilter; label: string }>
            ).map(({ value, label }) => (
              <PillButton
                key={value}
                type="button"
                variant={statusFilter === value ? "solid" : "outline"}
                onClick={() => {
                  setStatusFilter(value);
                  setSelectedId(null);
                  setFeedback({});
                }}
              >
                {label}
              </PillButton>
            ))}
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs text-neutral-600">
            <ShieldCheck className="h-4 w-4 text-[#8B0000]" />
            Zalogowano jako ADMIN ({user?.username})
          </span>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[320px_1fr]">
          {/* Left: Queue list */}
          <aside className="space-y-2 border border-black bg-neutral-50 p-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-wide text-neutral-700">
              Zgłoszenia ({proposals.length})
            </h2>

            {listQuery.isLoading && <p className="text-xs text-neutral-500">Ładowanie...</p>}

            <div className="flex max-h-[600px] flex-col gap-2 overflow-y-auto">
              {proposals.map((item) => {
                const isSelected = activeId === item.id_propozycji;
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
                        {item.status}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs font-semibold uppercase text-black">
                      {item.title}
                    </p>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-neutral-500">
                      <span>Autor: {item.author_username}</span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="h-3 w-3" />
                        {item.messages_count}
                      </span>
                    </div>
                  </button>
                );
              })}

              {!listQuery.isLoading && proposals.length === 0 && (
                <p className="py-6 text-center text-xs text-neutral-500">
                  Brak zgłoszeń w tej kategorii.
                </p>
              )}
            </div>
          </aside>

          {/* Right: Exact same ProposalForm in admin-edit mode + ProposalChat */}
          <div className="space-y-6">
            {activeId === null ? (
              <div className="border border-neutral-300 bg-neutral-50 p-8 text-center text-xs text-neutral-600">
                Wybierz zgłoszenie z listy po lewej, aby je zweryfikować.
              </div>
            ) : detailQuery.isLoading ? (
              <p className="text-xs text-neutral-600">Ładowanie szczegółów zgłoszenia...</p>
            ) : detailQuery.data ? (
              <>
                <ProposalForm
                  mode="admin-edit"
                  initial={detailQuery.data}
                  isBusy={isBusy}
                  error={feedback.error}
                  success={feedback.success}
                  onSubmit={(payload) => {
                    setFeedback({});
                    updateMutation.mutate({ id: detailQuery.data.id_propozycji, payload });
                  }}
                  onApprove={(payload, note) => {
                    setFeedback({});
                    approveMutation.mutate({ id: detailQuery.data.id_propozycji, payload, note });
                  }}
                  onReject={(reason) => {
                    setFeedback({});
                    rejectMutation.mutate({ id: detailQuery.data.id_propozycji, reason });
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
      </div>
    </AppShell>
  );
}
