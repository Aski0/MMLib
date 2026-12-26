import AppShell from "../components/layout/AppShell";
import RegisterForm from "../features/auth/RegisterForm";

export default function RegisterPage() {
  return (
    <AppShell title="Rejestracja" showBack>
      <div className="mx-auto max-w-md py-2">
        <RegisterForm />
      </div>
    </AppShell>
  );
}
