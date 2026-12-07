"use client";

import { useCallback, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Booking } from "@/types/schedule";
import {
  agendamentosKeys,
  removeBookingFromList,
  upsertBookingInList,
  useWeekBookingsQuery,
} from "./queries/agendamentos";
import { ROOMS } from "./rooms";
import { computeDayStats, type DayStats } from "./stats";

const ALL_ROOM_IDS = ROOMS.map((room) => room.id);

export interface DayData {
  bookingsByRoom: Record<string, Booking[]>;
  stats: DayStats;
  /** `false` enquanto os agendamentos carregados ainda não estão disponíveis. */
  isReady: boolean;
  /** `true` quando a busca do dia falhou: os blocos não podem mostrar zero. */
  erro: boolean;
  /** Reexecuta a busca do dia atual (ex.: após erro de rede). */
  retry: () => void;
  /** Mescla uma reserva criada/editada no cache global. */
  mergeBooking: (booking: Booking) => void;
  /** Remove uma reserva cancelada do cache global imediatamente. */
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
 * ativas via TanStack Query: alimenta as bolinhas de ocupação do `WeekDayStrip`
 * na Home e compartilha cache com `/grade` e o modal de agendamento.
 */
export function useWeekBookings(weekDates: string[]): WeekBookingsData {
  const queryClient = useQueryClient();
  const { bookingsByRoomDate, isReady, isError, refetch } = useWeekBookingsQuery(
    ALL_ROOM_IDS,
    weekDates
  );

  const retry = useCallback(() => {
    void refetch();
  }, [refetch]);

  const mergeBooking = useCallback(
    (booking: Booking) => {
      const key = agendamentosKeys.byRoomDate(booking.roomId, booking.date);
      queryClient.setQueryData<Booking[]>(key, (old) =>
        upsertBookingInList(old, booking)
      );
    },
    [queryClient]
  );

  const removeBooking = useCallback(
    (bookingId: string, roomId: string, date: string) => {
      const key = agendamentosKeys.byRoomDate(roomId, date);
      queryClient.setQueryData<Booking[]>(key, (old) =>
        removeBookingFromList(old, bookingId)
      );
    },
    [queryClient]
  );

  return useMemo(
    () => ({
      bookingsByRoomDate,
      isReady,
      erro: isError,
      retry,
      mergeBooking,
      removeBooking,
    }),
    [bookingsByRoomDate, isReady, isError, retry, mergeBooking, removeBooking]
  );
}

/**
 * Busca os agendamentos de uma única data para todas as salas ativas.
 */
export function useDayBookings(date: string): DayData {
  const queryClient = useQueryClient();
  const dates = useMemo(() => (date ? [date] : []), [date]);
  const { bookingsByRoomDate, isReady, isError, refetch } = useWeekBookingsQuery(
    ALL_ROOM_IDS,
    dates
  );

  const retry = useCallback(() => {
    void refetch();
  }, [refetch]);

  const mergeBooking = useCallback(
    (booking: Booking) => {
      const key = agendamentosKeys.byRoomDate(booking.roomId, booking.date);
      queryClient.setQueryData<Booking[]>(key, (old) =>
        upsertBookingInList(old, booking)
      );
    },
    [queryClient]
  );

  const removeBooking = useCallback(
    (bookingId: string, roomId: string) => {
      if (!date) return;
      const key = agendamentosKeys.byRoomDate(roomId, date);
      queryClient.setQueryData<Booking[]>(key, (old) =>
        removeBookingFromList(old, bookingId)
      );
    },
    [date, queryClient]
  );

  return useMemo(() => {
    const bookingsByRoom: Record<string, Booking[]> = {};
    if (isReady && !isError && date) {
      for (const room of ROOMS) {
        bookingsByRoom[room.id] = bookingsByRoomDate[room.id]?.[date] ?? [];
      }
    }
    return {
      isReady,
      erro: isError,
      bookingsByRoom,
      stats: computeDayStats(ROOMS, bookingsByRoom),
      retry,
      mergeBooking,
      removeBooking,
    };
  }, [isReady, isError, date, bookingsByRoomDate, retry, mergeBooking, removeBooking]);
}
