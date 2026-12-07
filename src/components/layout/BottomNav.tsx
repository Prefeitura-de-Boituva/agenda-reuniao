"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Home, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export const NOVO_AGENDAMENTO_EVENT = "agenda:novo-agendamento";

/**
 * Navegação inferior fixa + Botão Flutuante (FAB) "Agendar" para web mobile (< md).
 * O FAB fica posicionado na zona natural do polegar (inferior direito, afastado
 * da borda e acima da barra inferior) com respeito à safe-area (iOS/Android).
 */
export function BottomNav() {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const isGrade = pathname.startsWith("/grade");

  const handleQuickCreate = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (isHome || isGrade) {
      event.preventDefault();
      window.dispatchEvent(new CustomEvent(NOVO_AGENDAMENTO_EVENT));
    }
  };

  return (
    <>
      {/* Botão flutuante fixado no alcance do polegar (inferior direito, com respiro da borda) */}
      <aside
        aria-label="Ação rápida"
        className="fixed right-5 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 md:hidden"
      >
        <Link
          href="/grade?novo=1"
          onClick={handleQuickCreate}
          aria-label="Agendar reunião"
          data-testid="mobile-agendar-fab"
          className="inline-flex min-h-14 items-center gap-2 rounded-2xl bg-primary px-5 py-3 text-body font-semibold text-white shadow-[0_12px_28px_-6px_rgba(29,78,216,0.45),0_4px_10px_-2px_rgba(15,23,42,0.16)] hover:bg-primary-800 active:bg-primary-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 focus-visible:ring-offset-2 tap-feedback tap-feedback-primary animate-fab-enter"
        >
          <Plus className="size-5 shrink-0 stroke-[2.5]" aria-hidden="true" />
          <span>Agendar</span>
        </Link>
      </aside>

      {/* Barra inferior com as 2 rotas principais */}
      <nav
        aria-label="Navegação mobile"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_10px_rgba(15,23,42,0.06)] md:hidden"
      >
        <div className="mx-auto grid h-16 max-w-lg grid-cols-2 items-center gap-2 px-4">
          <Link
            href="/"
            aria-current={isHome ? "page" : undefined}
            className={cn(
              "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-3 py-1.5 text-tiny font-medium tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 active:bg-neutral-100",
              isHome ? "text-primary-700" : "text-neutral-600 hover:text-neutral-900"
            )}
          >
            <span
              className={cn(
                "flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-200",
                isHome ? "bg-primary-100 text-primary-700" : "bg-transparent"
              )}
            >
              <Home className={cn("size-5", isHome && "stroke-[2.25]")} aria-hidden="true" />
            </span>
            <span>Início</span>
          </Link>

          <Link
            href="/grade"
            aria-current={isGrade ? "page" : undefined}
            className={cn(
              "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-3 py-1.5 text-tiny font-medium tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 active:bg-neutral-100",
              isGrade ? "text-primary-700" : "text-neutral-600 hover:text-neutral-900"
            )}
          >
            <span
              className={cn(
                "flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-200",
                isGrade ? "bg-primary-100 text-primary-700" : "bg-transparent"
              )}
            >
              <CalendarDays
                className={cn("size-5", isGrade && "stroke-[2.25]")}
                aria-hidden="true"
              />
            </span>
            <span>Grade</span>
          </Link>
        </div>
      </nav>
    </>
  );
}
