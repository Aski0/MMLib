import { apiRequest } from "./client";

export type MediaType = "FILM" | "SERIAL" | "ANIME" | "DOKUMENT";
export type ProposalStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface ProposalPayload {
  title: string;
  media_type: MediaType;
  release_year: number | null;
  description: string;
  poster_url: string;
  cast: string[];
  tags: string[];
}

export interface ChatMessageItem {
  id_message: number;
  id_propozycji: number;
  sender_id: number;
  sender_username: string;
  sender_role: "USER" | "ADMIN";
  message: string;
  created_at: string;
}

export interface ProposalItem {
  id_propozycji: number;
  id_user: number;
  author_username: string;
  id_movie?: number | null;
  title: string;
  media_type: MediaType;
  release_year?: number | null;
  description: string;
  poster_url: string;
  cast: string[];
  tags: string[];
  status: ProposalStatus;
  is_public: boolean;
  messages_count: number;
  created_at: string;
  reviewed_at?: string | null;
}

export interface ProposalDetail extends ProposalItem {
  messages: ChatMessageItem[];
}

export const propozycjeApi = {
  getMyProposals: () => apiRequest<ProposalItem[]>("/api/propozycje/moje"),
  getAdminProposals: (status?: string) =>
    apiRequest<ProposalItem[]>(
      status && status !== "ALL"
        ? `/api/propozycje/admin?status=${encodeURIComponent(status)}`
        : "/api/propozycje/admin"
    ),
  getDetail: (id: number) => apiRequest<ProposalDetail>(`/api/propozycje/${id}`),
  create: (payload: ProposalPayload) =>
    apiRequest<ProposalDetail>("/api/propozycje/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  update: (id: number, payload: ProposalPayload & { resubmit?: boolean }) =>
    apiRequest<ProposalDetail>(`/api/propozycje/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  approve: (id: number, payload: { note?: string; proposal?: ProposalPayload }) =>
    apiRequest<ProposalDetail>(`/api/propozycje/${id}/approve`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  reject: (id: number, reason: string) =>
    apiRequest<ProposalDetail>(`/api/propozycje/${id}/reject`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),
  sendMessage: (id: number, message: string) =>
    apiRequest<ChatMessageItem>(`/api/propozycje/${id}/messages`, {
      method: "POST",
      body: JSON.stringify({ message }),
    }),
};
