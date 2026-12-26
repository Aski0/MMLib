import AppShell from "../components/layout/AppShell";
import LoginForm from "../features/auth/LoginForm";

export default function LoginPage() {
  return (
    <AppShell title="Logowanie" showBack>
      <div className="mx-auto max-w-md py-2">
        <LoginForm />
      </div>
    </AppShell>
  );
}
