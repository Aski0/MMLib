import { Undo2 } from "lucide-react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "./Navbar";

interface AppShellProps {
  title?: string;
  showBack?: boolean;
  children: ReactNode;
}

export default function AppShell({ title, showBack = false, children }: AppShellProps) {
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen flex-col bg-[#EFEFEF] text-[#111111]">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <div className="min-h-[calc(100vh-11rem)] border border-neutral-300 bg-white p-5 shadow-sm sm:p-8">
          {(title || showBack) && (
            <div className="mb-6 flex items-center gap-3 border-b border-neutral-300 pb-3">
              {showBack && (
                <button
                  type="button"
                  onClick={() => navigate(-1)}
                  aria-label="Wróć"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#8B0000] px-3 py-1 text-xs font-medium uppercase text-[#8B0000] transition hover:bg-[#8B0000] hover:text-white"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  <span>Wróć</span>
                </button>
              )}
              {title && (
                <h1 className="text-lg font-semibold uppercase tracking-wide text-black">
                  {title}
                </h1>
              )}
            </div>
          )}

          {children}
        </div>
      </main>

      <footer className="border-t border-neutral-300 bg-[#DCDCDC] py-3 text-center text-[11px] text-neutral-600">
        MyMovieLib &bull; Polyglot Persistence (PostgreSQL + MongoDB + Neo4j)
      </footer>
    </div>
  );
}
