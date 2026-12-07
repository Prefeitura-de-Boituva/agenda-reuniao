"use client";

import { useCallback, useMemo } from "react";
import {
  queryOptions,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { Booking } from "@/types/schedule";
import {
  ApiError,
  cancelarAgendamento,
  criarAgendamento,
  editarAgendamento,
  type CredenciaisCancelamento,
  type DadosCriacao,
  type DadosEdicao,
} from "@/lib/apiClient";
import { agendamentoParaBooking, fetchDayBookings } from "@/lib/bookings";

export const agendamentosKeys = {
  all: ["agendamentos"] as const,
  byRoom: (roomId: string) => ["agendamentos", roomId] as const,
  byRoomDate: (roomId: string, date: string) =>
    ["agendamentos", roomId, date] as const,
};

export function roomDateQueryOptions(roomId: string, date: string) {
  return queryOptions({
    queryKey: agendamentosKeys.byRoomDate(roomId, date),
    queryFn: ({ signal }) => fetchDayBookings(roomId, date, signal),
    enabled: Boolean(roomId && date),
  });
}

/**
 * Insere ou substitui um agendamento na lista do cache mantendo a ordenação por
 * `startTime`. Função pura para facilitar cobertura em testes unitários.
 */
export function upsertBookingInList(
  list: Booking[] | undefined,
  booking: Booking
): Booking[] {
  const withoutCurrent = (list ?? []).filter((item) => item.id !== booking.id);
  return [...withoutCurrent, booking].sort((a, b) =>
    a.startTime.localeCompare(b.startTime)
  );
}

/**
 * Remove um agendamento da lista do cache pelo `id`.
 */
export function removeBookingFromList(
  list: Booking[] | undefined,
  bookingId: string
): Booking[] {
  if (!list) return [];
  return list.filter((item) => item.id !== bookingId);
}

/**
 * Consulta os agendamentos de uma única sala em uma única data.
 * Compartilha exatamente as mesmas entradas de cache usadas pela Home e Grade.
 */
export function useDayRoomBookingsQuery(
  roomId: string,
  date: string,
  enabled = true
) {
  return useQuery({
    ...roomDateQueryOptions(roomId, date),
    enabled: enabled && Boolean(roomId && date),
  });
}

export interface WeekBookingsQueryResult {
  bookingsByRoomDate: Record<string, Record<string, Booking[]>>;
  /** `true` enquanto alguma query da semana ainda não tem dados carregados. */
  isLoading: boolean;
  /** `true` enquanto há revalidação em segundo plano. */
  isFetching: boolean;
  /** `true` se qualquer dia/sala da semana falhou. */
  isError: boolean;
  /** `true` quando todas as combinações sala × dia carregaram sem erro. */
  isReady: boolean;
  /** Reexecuta as queries da semana atual. */
  refetch: () => Promise<void>;
}

/**
 * Consulta em paralelo todas as combinações `roomIds × weekDates` com cache
 * granular por `(roomId, date)`. Trocar entre Home (`/`) e Grade (`/grade`) ou
 * voltar a uma semana já visitada reutiliza o cache instantaneamente.
 */
export function useWeekBookingsQuery(
  roomIds: readonly string[],
  weekDates: readonly string[]
): WeekBookingsQueryResult {
  const queryClient = useQueryClient();

  const pairs = useMemo(() => {
    const list: Array<{ roomId: string; date: string }> = [];
    for (const roomId of roomIds) {
      for (const date of weekDates) {
        list.push({ roomId, date });
      }
    }
    return list;
  }, [roomIds, weekDates]);

  const combined = useQueries({
    queries: pairs.map(({ roomId, date }) => roomDateQueryOptions(roomId, date)),
    combine: (results) => {
      const bookingsByRoomDate: Record<string, Record<string, Booking[]>> = {};
      let isLoading = false;
      let isFetching = false;
      let isError = false;
      let allHaveData = pairs.length > 0;

      for (let i = 0; i < pairs.length; i++) {
        const { roomId, date } = pairs[i];
        const res = results[i];
        if (!res) continue;

        if (res.isPending) isLoading = true;
        if (res.isFetching) isFetching = true;
        if (res.isError) isError = true;
        if (res.data === undefined) allHaveData = false;

        if (res.data !== undefined) {
          if (!bookingsByRoomDate[roomId]) {
            bookingsByRoomDate[roomId] = {};
          }
          bookingsByRoomDate[roomId][date] = res.data;
        }
      }

      return {
        bookingsByRoomDate: isError ? {} : bookingsByRoomDate,
        isLoading,
        isFetching,
        isError,
        isReady: !isLoading && (isError || allHaveData),
      };
    },
  });

  const refetch = useCallback(async () => {
    await Promise.all(
      pairs.map(({ roomId, date }) =>
        queryClient.refetchQueries({
          queryKey: agendamentosKeys.byRoomDate(roomId, date),
        })
      )
    );
  }, [pairs, queryClient]);

  return useMemo(
    () => ({
      ...combined,
      refetch,
    }),
    [combined, refetch]
  );
}

/**
 * Pré-carrega em segundo plano os agendamentos de uma semana ou sala antes da
 * navegação (ex.: hover/focus nos botões de semana anterior/próxima).
 */
export function usePrefetchWeek() {
  const queryClient = useQueryClient();

  return useCallback(
    (roomIds: readonly string[], weekDates: readonly string[]) => {
      for (const roomId of roomIds) {
        for (const date of weekDates) {
          void queryClient.prefetchQuery(roomDateQueryOptions(roomId, date));
        }
      }
    },
    [queryClient]
  );
}

/**
 * Cria um agendamento (`POST /api/agendamentos`), atualiza imediatamente o
 * cache de `(roomId, date)` e invalida a query para sincronizar com o banco.
 */
export function useCriarAgendamento() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (dados: DadosCriacao): Promise<Booking> => {
      const criado = await criarAgendamento(dados);
      return agendamentoParaBooking(criado);
    },
    onSuccess: (booking) => {
      const key = agendamentosKeys.byRoomDate(booking.roomId, booking.date);
      queryClient.setQueryData<Booking[]>(key, (old) =>
        upsertBookingInList(old, booking)
      );
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
}

export interface EditarAgendamentoVariables {
  id: string;
  dados: DadosEdicao;
  roomId: string;
  date: string;
}

/**
 * Edita um agendamento (`PUT /api/agendamentos/[id]`) e mantém o cache global
 * sincronizado. Quando o servidor responde `404` (já cancelado por outra pessoa),
 * remove o registro obsoleto do cache.
 */
export function useEditarAgendamento() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, dados }: EditarAgendamentoVariables): Promise<Booking> => {
      const atualizado = await editarAgendamento(id, dados);
      return agendamentoParaBooking(atualizado);
    },
    onSuccess: (booking) => {
      const key = agendamentosKeys.byRoomDate(booking.roomId, booking.date);
      queryClient.setQueryData<Booking[]>(key, (old) =>
        upsertBookingInList(old, booking)
      );
      void queryClient.invalidateQueries({ queryKey: key });
    },
    onError: (error, variables) => {
      if (error instanceof ApiError && error.status === 404) {
        const key = agendamentosKeys.byRoomDate(variables.roomId, variables.date);
        queryClient.setQueryData<Booking[]>(key, (old) =>
          removeBookingFromList(old, variables.id)
        );
        void queryClient.invalidateQueries({ queryKey: key });
      }
    },
  });
}

export interface CancelarAgendamentoVariables {
  id: string;
  credenciais: CredenciaisCancelamento;
  roomId: string;
  date: string;
}

/**
 * Cancela um agendamento (`DELETE /api/agendamentos/[id]`) e sincroniza o
 * cache global. Se a API responder `404`, remove do cache da mesma forma.
 */
export function useCancelarAgendamento() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, credenciais }: CancelarAgendamentoVariables) => {
      return cancelarAgendamento(id, credenciais);
    },
    onSuccess: (_data, variables) => {
      const key = agendamentosKeys.byRoomDate(variables.roomId, variables.date);
      queryClient.setQueryData<Booking[]>(key, (old) =>
        removeBookingFromList(old, variables.id)
      );
      void queryClient.invalidateQueries({ queryKey: key });
    },
    onError: (error, variables) => {
      if (error instanceof ApiError && error.status === 404) {
        const key = agendamentosKeys.byRoomDate(variables.roomId, variables.date);
        queryClient.setQueryData<Booking[]>(key, (old) =>
          removeBookingFromList(old, variables.id)
        );
        void queryClient.invalidateQueries({ queryKey: key });
      }
    },
  });
}
