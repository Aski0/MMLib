import { LogOut, ShieldCheck, User as UserIcon } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import AppShell from "../components/layout/AppShell";
import PillButton from "../components/ui/PillButton";
import SectionDivider from "../components/ui/SectionDivider";
import { useAuth } from "../features/auth/AuthContext";
import LoginForm from "../features/auth/LoginForm";
import RegisterForm from "../features/auth/RegisterForm";

export default function Account() {
  const { user, isLoading, logout } = useAuth();
  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const navigate = useNavigate();

  if (isLoading) {
    return (
      <AppShell title="Moje konto">
        <p className="py-12 text-center text-xs text-neutral-600">Sprawdzanie sesji...</p>
      </AppShell>
    );
  }

  if (!user) {
    return (
      <AppShell title="Moje konto">
        <div className="mx-auto max-w-md py-2">
          <div className="mb-4 grid grid-cols-2 gap-2">
            <PillButton
              type="button"
              variant={authTab === "login" ? "solid" : "outline"}
              onClick={() => setAuthTab("login")}
            >
              Logowanie
            </PillButton>
            <PillButton
              type="button"
              variant={authTab === "register" ? "solid" : "outline"}
              onClick={() => setAuthTab("register")}
            >
              Rejestracja
            </PillButton>
          </div>

          {authTab === "login" ? (
            <LoginForm onSwitchToRegister={() => setAuthTab("register")} />
          ) : (
            <RegisterForm onSwitchToLogin={() => setAuthTab("login")} />
          )}
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title="Moje konto">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="border border-black bg-white p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#8B0000] bg-red-50 text-[#8B0000]">
                <UserIcon className="h-6 w-6" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase text-[#8B0000]">
                  {user.role} &bull; {user.auth_provider}
                </p>
                <h2 className="text-xl font-semibold text-black">{user.username}</h2>
                <p className="text-xs text-neutral-600">{user.email}</p>
              </div>
            </div>
            <ShieldCheck className="h-6 w-6 text-[#8B0000]" />
          </div>

          <SectionDivider />

          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
            <div className="border border-neutral-300 p-3">
              <span className="block text-[10px] uppercase text-neutral-500">ID użytkownika</span>
              <span className="font-semibold text-black">#{user.id_user}</span>
            </div>
            <div className="border border-neutral-300 p-3">
              <span className="block text-[10px] uppercase text-neutral-500">Metoda logowania</span>
              <span className="font-semibold text-black">{user.auth_provider}</span>
            </div>
            <div className="border border-neutral-300 p-3">
              <span className="block text-[10px] uppercase text-neutral-500">Dołączono</span>
              <span className="font-semibold text-black">
                {new Date(user.created_at).toLocaleDateString("pl-PL")}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <PillButton type="button" variant="outline" onClick={() => navigate("/lists")}>
            Przejdź do moich list
          </PillButton>
          <PillButton type="button" variant="solid" onClick={logout}>
            <LogOut className="h-4 w-4" />
            <span>Wyloguj się</span>
          </PillButton>
        </div>
      </div>
    </AppShell>
  );
}
