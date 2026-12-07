import React from "react";
import Link from "next/link";
import { AlertCircle, CalendarDays, CalendarPlus, ChevronRight, RefreshCw } from "lucide-react";
import type { Booking } from "@/types/schedule";
import type { RoomLiveStatus } from "@/lib/homeStatus";
import { formatDuration } from "@/lib/schedule";
import { separarSiglaENome } from "@/lib/buscarDepartamentos";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";

function calcDurationMinutes(start: string, end: string): number {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  return Math.max(30, eh * 60 + em - (sh * 60 + sm));
}

const STATUS_STYLE: Record<RoomLiveStatus["kind"], string> = {
  livre: "border-success-200 bg-success-50 text-success-700",
  ocupada: "border-danger-200 bg-danger-50 text-danger-700",
  almoco: "border-warning-200 bg-warning-50 text-warning-700",
  futuro: "border-primary-200 bg-primary-50 text-primary-800",
  encerrado: "border-neutral-200 bg-neutral-100 text-neutral-700",
  passado: "border-neutral-200 bg-neutral-100 text-neutral-700",
};

/**
 * Agenda da sala selecionada: bloco único e limpo com status ao vivo,
 * lista de reuniões interativas e acesso direto à grade semanal.
 */
export const Agenda: React.FC<{
  selectedSala: string;
  bookings: Booking[];
  isLoading: boolean;
  hasError: boolean;
  onRetry?: () => void;
  liveStatus?: RoomLiveStatus;
  onSelectBooking?: (booking: Booking) => void;
  onQuickCreate?: () => void;
  canQuickCreate?: boolean;
  gradeHref?: string;
  transitionKey?: string;
  transitionDir?: "next" | "prev" | null;
}> = ({
  selectedSala,
  bookings,
  isLoading,
  hasError,
  onRetry,
  liveStatus,
  onSelectBooking,
  onQuickCreate,
  canQuickCreate = true,
  gradeHref = "/grade",
  transitionKey,
  transitionDir,
}) => (
  <section className="flex min-h-0 w-full flex-1 flex-col gap-2.5 sm:gap-3 overflow-hidden rounded-xl border border-neutral-200 bg-white p-3.5 sm:p-5 shadow-card md:flex-none md:overflow-visible">
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <h2 className="text-body sm:text-h4 font-semibold text-neutral-900">
          {selectedSala}
        </h2>
        {!isLoading && !hasError && liveStatus && (
          <span
            className={cn(
              "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums",
              STATUS_STYLE[liveStatus.kind]
            )}
          >
            {liveStatus.label}
          </span>
        )}
      </div>

      <Link
        href={gradeHref}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-tiny font-semibold text-primary-700 tap-feedback hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
      >
        <CalendarDays className="size-3.5" aria-hidden="true" />
        Ver grade
      </Link>
    </div>

    {isLoading ? (
      <div className="flex flex-col gap-2" aria-busy="true" aria-label="Carregando agenda">
        <p className="sr-only">Carregando agenda...</p>
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="h-14 animate-pulse rounded-xl border border-neutral-100 bg-neutral-100"
          />
        ))}
      </div>
    ) : hasError ? (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger-200 bg-danger-50 p-3 text-caption text-danger-700"
      >
        <div className="flex items-center gap-2">
          <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          <span>Não foi possível carregar a agenda.</span>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-danger-200 bg-white px-3 py-1 text-tiny font-semibold text-danger-700 tap-feedback hover:bg-danger-100"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Tentar novamente
          </button>
        )}
      </div>
    ) : bookings.length === 0 ? (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-neutral-200 bg-neutral-50/70 p-3.5">
        <div className="min-w-0">
          <p className="text-caption font-medium text-neutral-700">
            Nenhuma reunião agendada.
          </p>
          {liveStatus?.nextAvailableSlot && (
            <p className="text-tiny text-neutral-600 tabular-nums">
              Próximo horário livre: {liveStatus.nextAvailableSlot}
            </p>
          )}
        </div>
        {onQuickCreate && canQuickCreate && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onQuickCreate}
            icon={<CalendarPlus className="size-4" aria-hidden="true" />}
            className="shrink-0"
          >
            Agendar
          </Button>
        )}
      </div>
    ) : (
      <ul
        key={transitionKey}
        className={cn(
          "flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-y-contain pb-20 md:overflow-visible md:pb-0",
          transitionDir === "next" && "animate-day-next",
          transitionDir === "prev" && "animate-day-prev"
        )}
      >
        {bookings.map((b) => {
          const isOngoing = liveStatus?.currentBookingId === b.id;
          const duration = formatDuration(calcDurationMinutes(b.startTime, b.endTime));
          const { sigla, nome: deptNome } = separarSiglaENome(b.department);

          const cardContent = (
            <>
              <div
                className={cn(
                  "flex w-14 shrink-0 flex-col items-center justify-center rounded-lg py-1 tabular-nums",
                  isOngoing ? "bg-danger-100 text-danger-800" : "bg-primary-50 text-primary-800"
                )}
              >
                <span className="text-caption font-bold leading-tight">{b.startTime}</span>
                <span className="text-tiny leading-tight">{b.endTime}</span>
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-caption sm:text-body font-semibold text-neutral-900">
                    {b.name}
                  </span>
                  <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-semibold text-neutral-700 tabular-nums">
                    {duration}
                  </span>
                  {isOngoing && (
                    <span className="shrink-0 rounded-full bg-danger-100 px-2 py-0.5 text-[11px] font-semibold text-danger-800">
                      Agora
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-tiny text-neutral-600 min-w-0">
                  {sigla && (
                    <span className="inline-flex shrink-0 items-center rounded bg-primary-50 px-1.5 py-0.5 text-[11px] font-bold text-primary-800">
                      {sigla}
                    </span>
                  )}
                  <span className="truncate">{deptNome}</span>
                </div>
              </div>

              <ChevronRight className="size-4 shrink-0 text-neutral-400" aria-hidden="true" />
            </>
          );

          const cardClasses = cn(
            "flex min-h-14 w-full items-center gap-3 rounded-xl border p-2.5 sm:p-3 text-left tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400",
            isOngoing
              ? "border-danger-200 bg-danger-50/50 hover:bg-danger-50"
              : "border-neutral-200 bg-white hover:border-primary-200 hover:bg-primary-50/40 active:bg-primary-50"
          );

          return (
            <li key={b.id}>
              {onSelectBooking ? (
                <button
                  type="button"
                  onClick={() => onSelectBooking(b)}
                  aria-label={`Ver agendamento de ${b.name}, ${b.startTime} às ${b.endTime}`}
                  className={cardClasses}
                >
                  {cardContent}
                </button>
              ) : (
                <Link href={gradeHref} className={cardClasses}>
                  {cardContent}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    )}
  </section>
);

export default Agenda;
