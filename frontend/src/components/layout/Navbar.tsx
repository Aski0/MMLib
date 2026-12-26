import { Compass, Home, LogOut, PlusCircle, Search, Shield, Ticket, User } from "lucide-react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../features/auth/AuthContext";
import BrandLogo from "../ui/BrandLogo";
import PillButton from "../ui/PillButton";

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const navItems = [
    { to: "/", label: "Start", icon: Home },
    { to: "/search", label: "Szukaj", icon: Search },
    { to: "/eksploruj", label: "Eksploruj", icon: Compass },
    { to: "/lists", label: "Moje listy", icon: Ticket },
    ...(user ? [{ to: "/propozycje", label: "Dodaj tytuł", icon: PlusCircle }] : []),
    ...(user?.role === "ADMIN" ? [{ to: "/admin", label: "Admin", icon: Shield }] : []),
  ];

  return (
    <header className="sticky top-0 z-30 w-full border-b border-neutral-400 bg-[#DCDCDC] shadow-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        {/* Left: Brand Logo */}
        <Link to="/" className="shrink-0 transition hover:opacity-85" aria-label="MyMovieLib Start">
          <BrandLogo compact />
        </Link>

        {/* Center: Primary Desktop Navigation */}
        <nav className="flex items-center gap-1 sm:gap-2" aria-label="Nawigacja główna">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                `inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium uppercase tracking-wide transition ${
                  isActive
                    ? "border-[#8B0000] bg-[#8B0000] text-white"
                    : "border-transparent text-[#333333] hover:border-[#8B0000]/50 hover:bg-white/70 hover:text-[#8B0000]"
                }`
              }
            >
              <Icon className="h-4 w-4" />
              <span className="hidden md:inline">{label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Right: User Account / Auth Actions */}
        <div className="flex shrink-0 items-center gap-2">
          {user ? (
            <>
              <NavLink
                to="/account"
                className={({ isActive }) =>
                  `inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                    isActive
                      ? "border-[#8B0000] bg-[#8B0000] text-white"
                      : "border-[#8B0000] bg-white text-[#8B0000] hover:bg-[#8B0000] hover:text-white"
                  }`
                }
              >
                <User className="h-4 w-4" />
                <span className="max-w-[120px] truncate">{user.username}</span>
              </NavLink>
              <button
                type="button"
                onClick={logout}
                title="Wyloguj się"
                aria-label="Wyloguj się"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-neutral-500 bg-white text-neutral-700 transition hover:border-[#8B0000] hover:text-[#8B0000]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <PillButton
                type="button"
                variant="outline"
                className="px-3.5 py-1.5 text-[11px]"
                onClick={() => navigate("/login")}
              >
                Logowanie
              </PillButton>
              <PillButton
                type="button"
                variant="solid"
                className="hidden px-3.5 py-1.5 text-[11px] sm:inline-flex"
                onClick={() => navigate("/register")}
              >
                Rejestracja
              </PillButton>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
