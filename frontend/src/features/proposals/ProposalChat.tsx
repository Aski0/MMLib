import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MessageSquare, Send, Shield, User } from "lucide-react";
import { useState } from "react";
import { propozycjeApi, type ChatMessageItem } from "../../api/propozycje";
import FormAlert from "../../components/ui/FormAlert";
import PillButton from "../../components/ui/PillButton";

interface ProposalChatProps {
  proposalId: number;
  messages: ChatMessageItem[];
}

export default function ProposalChat({ proposalId, messages }: ProposalChatProps) {
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const sendMutation = useMutation({
    mutationFn: (message: string) => propozycjeApi.sendMessage(proposalId, message),
    onSuccess: () => {
      setText("");
      setError(null);
      queryClient.invalidateQueries({ queryKey: ["proposal-detail", proposalId] });
      queryClient.invalidateQueries({ queryKey: ["my-proposals"] });
      queryClient.invalidateQueries({ queryKey: ["admin-proposals"] });
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Nie udało się wysłać wiadomości.");
    },
  });

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    sendMutation.mutate(trimmed);
  };

  return (
    <section className="flex flex-col border border-black bg-white">
      <div className="flex items-center justify-between border-b border-black bg-[#DCDCDC] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#8B0000]" />
          <h3 className="text-xs font-semibold uppercase tracking-wide text-black">
            Czat z administratorem ({messages.length})
          </h3>
        </div>
        <span className="text-[10px] text-neutral-600">Propozycja #{proposalId}</span>
      </div>

      {/* Message list */}
      <div className="max-h-72 space-y-2.5 overflow-y-auto bg-neutral-50 p-4">
        {messages.length === 0 ? (
          <p className="py-4 text-center text-xs text-neutral-500">
            Brak wiadomości. Tutaj pojawią się informacje o zatwierdzeniu, odrzuceniu oraz
            ewentualna korespondencja z administratorem.
          </p>
        ) : (
          messages.map((msg) => {
            const isAdmin = msg.sender_role === "ADMIN";
            return (
              <div
                key={msg.id_message}
                className={`border p-3 text-xs ${
                  isAdmin
                    ? "border-[#8B0000] bg-red-50/70"
                    : "border-neutral-300 bg-white"
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    {isAdmin ? (
                      <Shield className="h-3.5 w-3.5 text-[#8B0000]" />
                    ) : (
                      <User className="h-3.5 w-3.5 text-neutral-700" />
                    )}
                    <span className={isAdmin ? "text-[#8B0000]" : "text-black"}>
                      {msg.sender_username} ({msg.sender_role})
                    </span>
                  </span>
                  <span className="text-[10px] text-neutral-500">
                    {new Date(msg.created_at).toLocaleString("pl-PL")}
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-neutral-900">{msg.message}</p>
              </div>
            );
          })
        )}
      </div>

      {/* Reply input */}
      <form onSubmit={handleSend} className="space-y-2 border-t border-neutral-300 p-3">
        {error && <FormAlert variant="error" message={error} />}
        <div className="flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Napisz wiadomość..."
            className="flex-1 rounded-full border border-[#8B0000] bg-white px-4 py-2 text-xs text-black placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#8B0000]/25"
          />
          <PillButton
            type="submit"
            variant="solid"
            disabled={sendMutation.isPending || !text.trim()}
          >
            <Send className="h-3.5 w-3.5" />
            <span>Wyślij</span>
          </PillButton>
        </div>
      </form>
    </section>
  );
}
