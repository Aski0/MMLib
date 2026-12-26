import { apiRequest } from "./client";

export interface UserPublic {
  id_user: number;
  username: string;
  email: string;
  role: "USER" | "ADMIN";
  auth_provider: "LOCAL" | "GOOGLE";
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: UserPublic;
}

export interface AuthConfigResponse {
  google_client_id: string | null;
  google_demo_mode: boolean;
}

export const authApi = {
  getConfig: () => apiRequest<AuthConfigResponse>("/api/auth/config"),
  register: (data: { username: string; email: string; password: string }) =>
    apiRequest<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  login: (data: { identifier: string; password: string }) =>
    apiRequest<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  googleAuth: (data: { credential?: string; demo_email?: string; demo_name?: string }) =>
    apiRequest<AuthResponse>("/api/auth/google", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  me: () => apiRequest<UserPublic>("/api/auth/me"),
};
