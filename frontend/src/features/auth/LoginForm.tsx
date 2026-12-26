import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { authApi } from "../../api/auth";
import FormAlert from "../../components/ui/FormAlert";
import PillButton from "../../components/ui/PillButton";
import PillInput from "../../components/ui/PillInput";
import SectionDivider from "../../components/ui/SectionDivider";
import { useAuth } from "./AuthContext";
import GoogleAuthButton from "./GoogleAuthButton";

interface LoginFormProps {
  onSwitchToRegister?: () => void;
  onSuccess?: () => void;
}

export default function LoginForm({ onSwitchToRegister, onSuccess }: LoginFormProps) {
  const { setSession } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSuccess = () => {
    if (onSuccess) {
      onSuccess();
    } else {
      navigate("/account");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const auth = await authApi.login({ identifier, password });
      setSession(auth);
      handleSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nie udało się zalogować.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="border border-black bg-white p-4">
        <div className="mb-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8B0000]">
            KONTO MYMOVIELIB
          </p>
          <h2 className="text-lg font-medium uppercase tracking-wide text-black">LOGOWANIE</h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <PillInput
            id="login-identifier"
            label="E-mail lub nazwa użytkownika:"
            type="text"
            autoComplete="username"
            required
            placeholder="jan@example.com"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
          />

          <PillInput
            id="login-password"
            label="Hasło:"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            rightSlot={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="text-[#8B0000] hover:text-black"
                aria-label={showPassword ? "Ukryj hasło" : "Pokaż hasło"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
          />

          {error && <FormAlert variant="error" message={error} />}

          <div className="pt-1">
            <PillButton type="submit" variant="solid" fullWidth disabled={isSubmitting}>
              {isSubmitting ? "Logowanie..." : "Zaloguj się"}
            </PillButton>
          </div>
        </form>

        <SectionDivider label="lub" />

        <GoogleAuthButton mode="login" onSuccess={handleSuccess} />
      </div>

      <div className="space-y-2 text-center">
        <p className="text-xs text-neutral-700">Nie masz jeszcze konta w MyMovieLib?</p>
        <PillButton
          type="button"
          variant="outline"
          fullWidth
          onClick={() => (onSwitchToRegister ? onSwitchToRegister() : navigate("/register"))}
        >
          Utwórz nowe konto
        </PillButton>
      </div>
    </div>
  );
}
