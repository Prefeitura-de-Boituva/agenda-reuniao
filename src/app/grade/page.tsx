"use client";

import { useCallback, useEffect, useMemo, Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ScheduleGrid } from "@/components/schedule";
import { useWeekBookingsQuery } from "@/lib/queries/agendamentos";
import { getWeekDates, getWeekStart, parseDate, shiftDate, toISODate } from "@/lib/schedule";
import { ROOMS } from "@/lib/rooms";
import { applyRoomTint } from "@/lib/room-colors";

/** `?room=` só vale se for uma sala conhecida; qualquer outra coisa cai na primeira. */
function salaDaUrl(param: string | null): string {
  return ROOMS.find((room) => room.id === param)?.id ?? ROOMS[0].id;
}

/**
 * `?date=` aceitável: "YYYY-MM-DD" que o relógio da agenda consiga interpretar.
 * `parseDate` lança para formato inválido e rola o mês para frente para datas
 * impossíveis, então a checagem é regex + `Date` válido.
 */
function dataDaUrl(param: string | null): string | undefined {
  if (!param || !/^\d{4}-\d{2}-\d{2}$/.test(param)) return undefined;
  try {
    return Number.isNaN(parseDate(param).getTime()) ? undefined : param;
  } catch {
    return undefined;
  }
}

function GradeContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const selectedRoomId = salaDaUrl(searchParams?.get("room") ?? null);
  const highlightedDate = dataDaUrl(searchParams?.get("date") ?? null);
  const openCreateFromQuery = searchParams?.get("novo") === "1";
  /** Dia que ancora a semana mostrada: o da URL, ou hoje quando a URL não informa. */
  const anchorDate = highlightedDate ?? toISODate(new Date());
  const weekStart = useMemo(() => getWeekStart(parseDate(anchorDate)), [anchorDate]);
  const weekISOs = useMemo(() => getWeekDates(weekStart).map(toISODate), [weekStart]);
  const roomIds = useMemo(() => [selectedRoomId], [selectedRoomId]);

  const { bookingsByRoomDate, isLoading, isError, refetch } = useWeekBookingsQuery(
    roomIds,
    weekISOs
  );

  /**
   * Sala e semana vivem na URL: `router.replace` escreve `?room=`/`?date=` sem
   * empilhar entradas no histórico e sem recarregar a página. Com o endereço como
   * única fonte, recarregar, compartilhar o link e voltar para a grade reabrem a
   * grade que estava na tela.
   */
  const abrir = useCallback(
    (date: string, roomId: string) => {
      const params = new URLSearchParams(searchParams?.toString());
      params.set("date", date);
      params.set("room", roomId);
      params.delete("novo");
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  // Limpa `?novo=1` da URL depois de consumido para não reabrir o modal no reload.
  const clearNovoParam = useCallback(() => {
    if (!searchParams?.has("novo")) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete("novo");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [pathname, router, searchParams]);

  // Light background tint per room, aplicado ao body
  useEffect(() => {
    applyRoomTint(selectedRoomId);
  }, [selectedRoomId]);

  const bookings = useMemo(
    () => bookingsByRoomDate[selectedRoomId] ?? {},
    [bookingsByRoomDate, selectedRoomId]
  );

  const handleSelectRoom = (roomId: string) => abrir(anchorDate, roomId);
  const handleSelectDate = (date: string) => abrir(date, selectedRoomId);
  /**
   * Trocar de semana desloca o próprio dia âncora, e não só o início da semana:
   * assim o `?date=` continua sendo um dia da semana exibida e o reload reabre nela.
   */
  const handleNavigateWeek = (days: number) =>
    abrir(toISODate(shiftDate(parseDate(anchorDate), days)), selectedRoomId);
  const handleGoToCurrentWeek = () => abrir(toISODate(new Date()), selectedRoomId);

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col md:block">
      <ScheduleGrid
        bookings={bookings}
        isLoading={isLoading}
        hasError={isError}
        onRetry={() => void refetch()}
        selectedRoomId={selectedRoomId}
        onSelectRoom={handleSelectRoom}
        onSelectDate={handleSelectDate}
        weekStart={weekStart}
        onNavigateWeek={handleNavigateWeek}
        onGoToCurrentWeek={handleGoToCurrentWeek}
        highlightedDate={highlightedDate}
        autoOpenCreate={openCreateFromQuery}
        onConsumeAutoOpenCreate={clearNovoParam}
      />
    </div>
  );
}

export default function GradePage() {
  return (
    <Suspense fallback={<p className="p-8 text-center text-neutral-600">Carregando grade...</p>}>
      <GradeContent />
    </Suspense>
  );
}
