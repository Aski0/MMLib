import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { authApi } from "../../api/auth";
import FormAlert from "../../components/ui/FormAlert";
import PillButton from "../../components/ui/PillButton";
import PillInput from "../../components/ui/PillInput";
import { useAuth } from "./AuthContext";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: {
            client_id: string;
            callback: (response: { credential: string }) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: string;
              size?: string;
              shape?: string;
              width?: number;
              text?: string;
            }
          ) => void;
        };
      };
    };
  }
}

interface GoogleAuthButtonProps {
  mode: "login" | "register";
  onSuccess?: () => void;
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export default function GoogleAuthButton({ mode, onSuccess }: GoogleAuthButtonProps) {
  const { setSession } = useAuth();
  const buttonRef = useRef<HTMLDivElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDemoForm, setShowDemoForm] = useState(false);
  const [demoEmail, setDemoEmail] = useState("");
  const [demoName, setDemoName] = useState("");

  const { data: config } = useQuery({
    queryKey: ["auth-config"],
    queryFn: authApi.getConfig,
    staleTime: 60_000,
    retry: false,
  });

  useEffect(() => {
    const clientId = config?.google_client_id;
    if (!clientId || !buttonRef.current) return;

    const initGoogle = () => {
      if (!window.google || !buttonRef.current) return;
      buttonRef.current.innerHTML = "";
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async ({ credential }) => {
          setError(null);
          setIsSubmitting(true);
          try {
            const auth = await authApi.googleAuth({ credential });
            setSession(auth);
            onSuccess?.();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Błąd logowania przez Google.");
          } finally {
            setIsSubmitting(false);
          }
        },
      });
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: "outline",
        size: "large",
        shape: "pill",
        width: 320,
        text: mode === "register" ? "signup_with" : "signin_with",
      });
    };

    if (window.google) {
      initGoogle();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = initGoogle;
    document.body.appendChild(script);
  }, [config?.google_client_id, mode, onSuccess, setSession]);

  const handleDemoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const auth = await authApi.googleAuth({
        demo_email: demoEmail,
        demo_name: demoName || undefined,
      });
      setSession(auth);
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Błąd logowania Google (tryb dev).");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (config?.google_client_id) {
    return (
      <div className="space-y-2">
        <div ref={buttonRef} className="flex justify-center" />
        {error && <FormAlert variant="error" message={error} />}
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <PillButton
        type="button"
        variant="neutral"
        fullWidth
        disabled={isSubmitting}
        onClick={() => setShowDemoForm((prev) => !prev)}
      >
        <GoogleIcon />
        <span>{mode === "register" ? "Zarejestruj przez Google" : "Zaloguj przez Google"}</span>
      </PillButton>

      {showDemoForm && (
        <form
          onSubmit={handleDemoSubmit}
          className="space-y-2.5 border border-neutral-400 bg-neutral-50 p-3"
        >
          <p className="text-[11px] text-neutral-600">
            Tryb lokalny (brak <code>GOOGLE_CLIENT_ID</code> w <code>backend/.env</code>). Podaj
            dane konta Google do testu:
          </p>
          <PillInput
            type="email"
            required
            placeholder="twoj.email@gmail.com"
            value={demoEmail}
            onChange={(e) => setDemoEmail(e.target.value)}
          />
          <PillInput
            type="text"
            placeholder="Imię / nick (opcjonalnie)"
            value={demoName}
            onChange={(e) => setDemoName(e.target.value)}
          />
          <PillButton type="submit" variant="solid" fullWidth disabled={isSubmitting}>
            {isSubmitting ? "Łączenie..." : "Kontynuuj z Google"}
          </PillButton>
        </form>
      )}

      {error && <FormAlert variant="error" message={error} />}
    </div>
  );
}
