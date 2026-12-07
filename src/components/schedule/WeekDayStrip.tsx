"use client";

import type { TimeSlot } from "@/types/schedule";
import { FUSO_AGENDA } from "@/lib/fuso";
import {
  buildMobileTimelineItems,
  formatDateShort,
  parseDate,
} from "@/lib/schedule";
import { isPastToday } from "@/lib/validations";
import { cn } from "@/lib/utils";

function formatWeekdayShort(date: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO_AGENDA,
    weekday: "short",
  })
    .format(date)
    .replace(".", "");
}

function formatDayNumber(date: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO_AGENDA,
    day: "2-digit",
  }).format(date);
}

export interface WeekDayStripProps {
  dates: string[];
  selectedDate: string;
  todayISO: string;
  roomName: string;
  slotsByDate: Record<string, TimeSlot[]>;
  onSelectDate: (date: string) => void;
  className?: string;
}

/**
 * Faixa horizontal de dias úteis (Seg–Sex) compartilhada entre Início (`/`)
 * e Grade de Horários (`/grade`), com indicadores de ocupação e vagas livres.
 */
export function WeekDayStrip({
  dates,
  selectedDate,
  todayISO,
  roomName,
  slotsByDate,
  onSelectDate,
  className,
}: WeekDayStripProps) {
  return (
    <div
      role="tablist"
      aria-label="Dias da semana"
      className={cn(
        "grid grid-cols-5 gap-1.5 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-card",
        className
      )}
    >
      {dates.map((date) => {
        const dayDate = parseDate(date);
        const isSelected = date === selectedDate;
        const isToday = date === todayISO;
        const isPastDay = Boolean(todayISO) && date < todayISO;
        const daySlots = slotsByDate[date] ?? [];
        const dayItems = buildMobileTimelineItems(roomName, daySlots);
        const bookedCount = dayItems.filter((i) => i.kind === "booked").length;
        const freeCount = dayItems.filter(
          (i) => i.kind === "available" && !isPastDay && !isPastToday(date, i.startTime)
        ).length;

        return (
          <button
            key={date}
            type="button"
            role="tab"
            data-date={date}
            aria-selected={isSelected}
            aria-label={`${formatDateShort(dayDate)}${isToday ? ", hoje" : ""}; ${freeCount} livres, ${bookedCount} agendados`}
            onClick={() => onSelectDate(date)}
            className={cn(
              "flex min-h-[62px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400",
              isSelected
                ? "bg-primary text-white shadow-card"
                : isToday
                  ? "bg-primary-50 text-primary-800 ring-1 ring-inset ring-primary-300"
                  : isPastDay
                    ? "text-neutral-400 hover:bg-neutral-50"
                    : "text-neutral-700 hover:bg-neutral-100"
            )}
          >
            <span className="text-[11px] font-medium uppercase tracking-wide leading-none">
              {formatWeekdayShort(dayDate)}
            </span>
            <span className="text-body font-bold tabular-nums leading-tight">
              {formatDayNumber(dayDate)}
            </span>
            <span className="flex items-center gap-1" aria-hidden="true">
              {bookedCount > 0 && (
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    isSelected ? "bg-white" : "bg-danger-500"
                  )}
                />
              )}
              {freeCount > 0 && (
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    isSelected ? "bg-primary-200" : "bg-success-500"
                  )}
                />
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
