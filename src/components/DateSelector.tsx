"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toISODate, parseDate, shiftDate, formatDate } from "@/lib/schedule";
import { cn } from "@/lib/utils";

/**
 * DateSelector – permite navegar entre dias e escolher uma data via input
 *
 * • `selectedDate` – string ISO (YYYY-MM-DD) controlada pelo pai; "" até o mount
 * • `todayISO` – hoje no fuso da agenda, calculado no navegador pelo pai; "" até o mount
 * • `onDateChange` – callback para atualizar a data
 * • Visualmente desabilita datas anteriores a hoje (input `min` + botão anterior desabilitado)
 */
export const DateSelector: React.FC<{
  selectedDate: string;
  todayISO: string;
  onDateChange: (date: string) => void;
  className?: string;
}> = ({ selectedDate, todayISO, onDateChange, className }) => {
  const goPrev = () => {
    if (!selectedDate) return;
    const prev = shiftDate(parseDate(selectedDate), -1);
    onDateChange(toISODate(prev));
  };
  const goNext = () => {
    if (!selectedDate) return;
    const next = shiftDate(parseDate(selectedDate), 1);
    onDateChange(toISODate(next));
  };
  const goToday = () => {
    if (!todayISO) return;
    onDateChange(todayISO);
  };

  const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (!todayISO || value < todayISO) return;
    onDateChange(value);
  };

  const isPrevDisabled = !selectedDate || !todayISO || selectedDate <= todayISO;
  const showTodayShortcut = Boolean(selectedDate && todayISO && selectedDate !== todayISO);

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <label htmlFor="date-selector-input" className="sr-only">
        Selecionar data
      </label>
      <button
        type="button"
        onClick={goPrev}
        disabled={isPrevDisabled}
        aria-label="Dia anterior"
        className={cn(
          "flex size-11 sm:size-10 shrink-0 items-center justify-center rounded-lg border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 active:bg-neutral-100",
          "tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400",
          isPrevDisabled && "opacity-50 cursor-not-allowed"
        )}
      >
        <ChevronLeft className="size-5 sm:size-4" aria-hidden="true" />
      </button>

      <input
        id="date-selector-input"
        type="date"
        value={selectedDate}
        min={todayISO || undefined}
        onChange={onInputChange}
        aria-label="Selecionar data da reunião"
        className={cn(
          "flex min-h-11 sm:min-h-10 h-11 sm:h-10 min-w-0 flex-1 sm:flex-none items-center rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-900",
          "focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary-100"
        )}
      />

      <button
        type="button"
        onClick={goNext}
        aria-label="Próximo dia"
        className={cn(
          "flex size-11 sm:size-10 shrink-0 items-center justify-center rounded-lg border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 active:bg-neutral-100",
          "tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
        )}
      >
        <ChevronRight className="size-5 sm:size-4" aria-hidden="true" />
      </button>

      {showTodayShortcut && (
        <button
          type="button"
          onClick={goToday}
          className="min-h-11 sm:min-h-10 rounded-lg border border-primary-200 bg-primary-50 px-3 text-caption font-medium text-primary-700 hover:bg-primary-100 active:bg-primary-200 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
        >
          Hoje
        </button>
      )}

      <span className="w-full text-caption sm:w-auto sm:text-body text-neutral-700 capitalize">
        {selectedDate ? formatDate(parseDate(selectedDate)) : ""}
      </span>
    </div>
  );
};

export default DateSelector;
