"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Booking } from "@/types/schedule";
import { fetchBookings } from "./bookings";
import { ROOMS } from "./rooms";
import { computeDayStats, type DayStats } from "./stats";

export interface DayData {
  bookingsByRoom: Record<string, Booking[]>;
  stats: DayStats;
  /** `false` enquanto os agendamentos carregados ainda são de outra data. */
  isReady: boolean;
  /** `true` quando a busca do dia falhou: os blocos não podem mostrar zero. */
  erro: boolean;
  /** Reexecuta a busca do dia atual (ex.: após erro de rede). */
  retry: () => void;
  /** Mescla uma reserva criada/editada no estado local quando pertence ao dia ativo. */
  mergeBooking: (booking: Booking) => void;
  /** Remove uma reserva cancelada do estado local imediatamente. */
  removeBooking: (bookingId: string, roomId: string) => void;
}

export interface WeekBookingsData {
  /** Mapa `roomId -> dateISO -> Booking[]` para todos os dias úteis da semana carregada. */
  bookingsByRoomDate: Record<string, Record<string, Booking[]>>;
  isReady: boolean;
  erro: boolean;
  retry: () => void;
  mergeBooking: (booking: Booking) => void;
  removeBooking: (bookingId: string, roomId: string, date: string) => void;
}

/**
 * Busca os agendamentos de toda a semana útil (`weekDates`) para todas as salas
 * ativas de uma vez: alimenta as bolinhas de ocupação do `WeekDayStrip` na Home
 * e torna a troca entre dias da mesma semana instantânea.
 */
export function useWeekBookings(weekDates: string[]): WeekBookingsData {
  const weekKey = weekDates.join(",");
  const [state, setState] = useState<{
    weekKey: string;
    bookingsByRoomDate: Record<string, Record<string, Booking[]>>;
    erro: boolean;
  }>({ weekKey: "", bookingsByRoomDate: {}, erro: false });
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!weekKey) return;
    const dates = weekKey.split(",");
    let cancelled = false;

    Promise.all(
      ROOMS.map(async (room) => {
        const byDate = await fetchBookings(room.id, dates);
        const sortedByDate: Record<string, Booking[]> = {};
        for (const d of dates) {
          sortedByDate[d] = [...(byDate[d] ?? [])].sort((a, b) =>
            a.startTime.localeCompare(b.startTime)
          );
        }
        return [room.id, sortedByDate] as const;
      })
    )
      .then((entries) => {
        if (cancelled) return;
        setState({
          weekKey,
          bookingsByRoomDate: Object.fromEntries(entries),
          erro: false,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setState({ weekKey, bookingsByRoomDate: {}, erro: true });
      });

    return () => {
      cancelled = true;
    };
  }, [weekKey, reloadToken]);

  const retry = useCallback(() => {
    setState((prev) => ({ ...prev, weekKey: "", erro: false }));
    setReloadToken((n) => n + 1);
  }, []);

  const mergeBooking = useCallback((booking: Booking) => {
    setState((prev) => {
      const roomDates = prev.bookingsByRoomDate[booking.roomId] ?? {};
      const dayList = (roomDates[booking.date] ?? []).filter(
        (item) => item.id !== booking.id
      );
      const nextList = [...dayList, booking].sort((a, b) =>
        a.startTime.localeCompare(b.startTime)
      );
      return {
        ...prev,
        bookingsByRoomDate: {
          ...prev.bookingsByRoomDate,
          [booking.roomId]: {
            ...roomDates,
            [booking.date]: nextList,
          },
        },
      };
    });
  }, []);

  const removeBooking = useCallback((bookingId: string, roomId: string, date: string) => {
    setState((prev) => {
      const roomDates = prev.bookingsByRoomDate[roomId];
      if (!roomDates || !roomDates[date]) return prev;
      return {
        ...prev,
        bookingsByRoomDate: {
          ...prev.bookingsByRoomDate,
          [roomId]: {
            ...roomDates,
            [date]: roomDates[date].filter((item) => item.id !== bookingId),
          },
        },
      };
    });
  }, []);

  return useMemo(() => {
    const isReady = Boolean(weekKey) && state.weekKey === weekKey;
    const erro = isReady && state.erro;
    const bookingsByRoomDate = isReady && !state.erro ? state.bookingsByRoomDate : {};
    return {
      bookingsByRoomDate,
      isReady,
      erro,
      retry,
      mergeBooking,
      removeBooking,
    };
  }, [weekKey, state, retry, mergeBooking, removeBooking]);
}

/**
 * Busca os agendamentos de uma única data para todas as salas ativas.
 */
export function useDayBookings(date: string): DayData {
  const [day, setDay] = useState<{
    date: string | null;
    bookingsByRoom: Record<string, Booking[]>;
    erro: boolean;
  }>({ date: null, bookingsByRoom: {}, erro: false });
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!date) return;
    let cancelled = false;
    Promise.all(
      ROOMS.map(async (room) => ({
        roomId: room.id,
        bookings: ((await fetchBookings(room.id, [date]))[date] ?? []).sort((a, b) =>
          a.startTime.localeCompare(b.startTime)
        ),
      }))
    )
      .then((entries) => {
        if (cancelled) return;
        setDay({
          date,
          bookingsByRoom: Object.fromEntries(entries.map((e) => [e.roomId, e.bookings])),
          erro: false,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setDay({ date, bookingsByRoom: {}, erro: true });
      });
    return () => {
      cancelled = true;
    };
  }, [date, reloadToken]);

  const retry = useCallback(() => {
    setDay((prev) => ({ ...prev, date: null, erro: false }));
    setReloadToken((n) => n + 1);
  }, []);

  const mergeBooking = useCallback((booking: Booking) => {
    setDay((prev) => {
      if (prev.date !== booking.date) return prev;
      const roomList = (prev.bookingsByRoom[booking.roomId] ?? []).filter(
        (item) => item.id !== booking.id
      );
      const nextList = [...roomList, booking].sort((a, b) =>
        a.startTime.localeCompare(b.startTime)
      );
      return {
        ...prev,
        bookingsByRoom: {
          ...prev.bookingsByRoom,
          [booking.roomId]: nextList,
        },
      };
    });
  }, []);

  const removeBooking = useCallback((bookingId: string, roomId: string) => {
    setDay((prev) => {
      const roomList = prev.bookingsByRoom[roomId];
      if (!roomList) return prev;
      return {
        ...prev,
        bookingsByRoom: {
          ...prev.bookingsByRoom,
          [roomId]: roomList.filter((item) => item.id !== bookingId),
        },
      };
    });
  }, []);

  return useMemo(() => {
    const isReady = day.date === date;
    const erro = isReady && day.erro;
    const bookingsByRoom = isReady && !day.erro ? day.bookingsByRoom : {};
    return {
      isReady,
      erro,
      bookingsByRoom,
      stats: computeDayStats(ROOMS, bookingsByRoom),
      retry,
      mergeBooking,
      removeBooking,
    };
  }, [day, date, retry, mergeBooking, removeBooking]);
}
