import React from "react";
import Link from "next/link";
import { CalendarPlus, ChevronRight, Clock } from "lucide-react";
import type { Booking } from "@/types/schedule";
import { buttonClasses } from "@/components/ui";

/**
 * Agenda da sala selecionada: as mesmas reservas que a Grade de Horários mostra
 * para aquela sala naquele dia, já ordenadas por horário de início.
 */
export const Agenda: React.FC<{
  selectedSala: string;
  bookings: Booking[];
  isLoading: boolean;
  hasError: boolean;
  gradeHref?: string;
}> = ({ selectedSala, bookings, isLoading, hasError, gradeHref = "/grade" }) => (
  <section className="flex w-full flex-col gap-3 sm:gap-4 rounded-xl bg-white p-4 sm:p-6 shadow-card border border-neutral-200 lg:max-w-2xl">
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-h4 sm:text-h3 font-semibold text-neutral-900">
        Agenda da {selectedSala}
      </h2>
      {!isLoading && !hasError && (
        <span className="shrink-0 rounded-full bg-neutral-100 px-2.5 py-0.5 text-tiny font-medium text-neutral-700 tabular-nums">
          {bookings.length} {bookings.length === 1 ? "reunião" : "reuniões"}
        </span>
      )}
    </div>

    {isLoading ? (
      <div className="flex flex-col gap-2" aria-busy="true" aria-label="Carregando agenda">
        <p className="sr-only">Carregando agenda...</p>
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="h-16 animate-pulse rounded-lg border border-neutral-100 bg-neutral-100"
          />
        ))}
      </div>
    ) : hasError ? (
      <p className="text-caption sm:text-sm text-danger-700" role="alert">
        Não foi possível carregar a agenda desta sala.
      </p>
    ) : bookings.length === 0 ? (
      <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-neutral-200 bg-neutral-50/70 p-4">
        <p className="text-caption sm:text-sm text-neutral-600">
          Nenhuma reunião agendada para este dia.
        </p>
        <Link
          href={gradeHref}
          className={buttonClasses({ variant: "secondary", size: "sm" })}
        >
          <CalendarPlus className="size-4" aria-hidden="true" />
          Agendar nesta sala
        </Link>
      </div>
    ) : (
      <ul className="flex flex-col gap-2">
        {bookings.map((b) => (
          <li key={b.id}>
            <Link
              href={gradeHref}
              className="flex min-h-14 items-center gap-3 rounded-lg border border-neutral-200 bg-white p-3 tap-feedback hover:border-primary-200 hover:bg-primary-50/40 active:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
            >
              <div className="flex shrink-0 flex-col items-center justify-center rounded-md bg-primary-50 px-2.5 py-1.5 text-primary-800 tabular-nums">
                <span className="text-caption font-semibold leading-tight">{b.startTime}</span>
                <span className="text-tiny text-primary-700 leading-tight">{b.endTime}</span>
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p className="truncate text-body font-medium text-neutral-900">{b.name}</p>
                <p className="line-clamp-2 text-tiny text-neutral-600">{b.department}</p>
              </div>
              <ChevronRight className="size-4 shrink-0 text-neutral-400" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    )}
    {!isLoading && !hasError && bookings.length > 0 && (
      <p className="flex items-center gap-1.5 text-tiny text-neutral-600">
        <Clock className="size-3.5 shrink-0" aria-hidden="true" />
        Toque em uma reunião para editar ou cancelar na grade.
      </p>
    )}
  </section>
);

export default Agenda;
