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

interface RegisterFormProps {
  onSwitchToLogin?: () => void;
  onSuccess?: () => void;
}

export default function RegisterForm({ onSwitchToLogin, onSuccess }: RegisterFormProps) {
  const { setSession } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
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

    if (username.trim().length < 3) {
      setError("Nazwa użytkownika musi mieć minimum 3 znaki.");
      return;
    }
    if (password.length < 6) {
      setError("Hasło musi mieć minimum 6 znaków.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Podane hasła nie są identyczne.");
      return;
    }

    setIsSubmitting(true);
    try {
      const auth = await authApi.register({
        username: username.trim(),
        email: email.trim(),
        password,
      });
      setSession(auth);
      handleSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nie udało się utworzyć konta.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="border border-black bg-white p-4">
        <div className="mb-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8B0000]">
            NOWY UŻYTKOWNIK
          </p>
          <h2 className="text-lg font-medium uppercase tracking-wide text-black">REJESTRACJA</h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <PillInput
            id="register-username"
            label="Nazwa użytkownika:"
            type="text"
            autoComplete="username"
            required
            placeholder="kinoman99"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />

          <PillInput
            id="register-email"
            label="Adres e-mail:"
            type="email"
            autoComplete="email"
            required
            placeholder="jan@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <PillInput
            id="register-password"
            label="Hasło (min. 6 znaków):"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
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

          <PillInput
            id="register-confirm-password"
            label="Powtórz hasło:"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            placeholder="••••••••"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />

          {error && <FormAlert variant="error" message={error} />}

          <div className="pt-1">
            <PillButton type="submit" variant="solid" fullWidth disabled={isSubmitting}>
              {isSubmitting ? "Tworzenie konta..." : "Zarejestruj się"}
            </PillButton>
          </div>
        </form>

        <SectionDivider label="lub" />

        <GoogleAuthButton mode="register" onSuccess={handleSuccess} />
      </div>

      <div className="space-y-2 text-center">
        <p className="text-xs text-neutral-700">Masz już konto w MyMovieLib?</p>
        <PillButton
          type="button"
          variant="outline"
          fullWidth
          onClick={() => (onSwitchToLogin ? onSwitchToLogin() : navigate("/login"))}
        >
          Przejdź do logowania
        </PillButton>
      </div>
    </div>
  );
}
