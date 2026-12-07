"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Plus } from "lucide-react";
import Agenda from "@/components/Agenda";
import {
  CancelarAgendamentoModal,
  DetalhesAgendamentoSheet,
  EditarAgendamentoModal,
  NovoAgendamentoModal,
  WeekDayStrip,
} from "@/components/schedule";
import { NOVO_AGENDAMENTO_EVENT } from "@/components/layout";
import { Toast } from "@/components/ui";
import { ApiError } from "@/lib/apiClient";
import { FUSO_AGENDA, relogioDaAgenda } from "@/lib/fuso";
import {
  getAvailableStartSlots,
  getRoomLiveStatus,
  type RoomLiveStatus,
} from "@/lib/homeStatus";
import {
  useCriarAgendamento,
  useEditarAgendamento,
  usePrefetchWeek,
} from "@/lib/queries/agendamentos";
import { ROOM_COLORS, applyRoomTint } from "@/lib/room-colors";
import { ROOMS } from "@/lib/rooms";
import {
  buildRoomSchedule,
  formatDate,
  getWeekDates,
  getWeekStart,
  parseDate,
  shiftDate,
  toISODate,
} from "@/lib/schedule";
import { useWeekBookings } from "@/lib/use-day-bookings";
import { useHojeAgenda } from "@/lib/use-hoje";
import type { Booking } from "@/types/schedule";
import { cn } from "@/lib/utils";

export default function Home() {
  const [selectedRoomId, setSelectedRoomId] = useState<string>(ROOMS[0].id);
  const [escolha, setEscolha] = useState<string>("");
  const [transitionDir, setTransitionDir] = useState<"next" | "prev" | null>(null);

  const [createTarget, setCreateTarget] = useState<{ date: string; startTime: string } | null>(
    null
  );
  const [detailTarget, setDetailTarget] = useState<Booking | null>(null);
  const [editTarget, setEditTarget] = useState<Booking | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Booking | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Hoje vem só do navegador: a home é pré-renderizada no build (#83).
  const hoje = useHojeAgenda();
  const anchorDate = escolha || hoje;
  const selectedRoom = ROOMS.find((r) => r.id === selectedRoomId) ?? ROOMS[0];

  const weekStart = useMemo(
    () => (anchorDate ? getWeekStart(parseDate(anchorDate)) : null),
    [anchorDate]
  );
  const weekDates = useMemo(
    () => (weekStart ? getWeekDates(weekStart) : []),
    [weekStart]
  );
  const weekISOs = useMemo(() => weekDates.map(toISODate), [weekDates]);

  // Se hoje cair no sábado/domingo e o usuário ainda não escolheu dia, seleciona o primeiro dia útil exibido.
  const selectedDate = useMemo(() => {
    if (!anchorDate) return "";
    if (weekISOs.includes(anchorDate)) return anchorDate;
    return weekISOs[0] ?? anchorDate;
  }, [anchorDate, weekISOs]);

  const { bookingsByRoomDate, isReady, erro, retry } = useWeekBookings(weekISOs);
  const prefetchWeek = usePrefetchWeek();
  const criarAgendamentoMutation = useCriarAgendamento();
  const editarAgendamentoMutation = useEditarAgendamento();

  const prefetchOffsetWeek = (days: number) => {
    if (!weekStart) return;
    const nextStart = getWeekStart(shiftDate(weekStart, days));
    const nextISOs = getWeekDates(nextStart).map(toISODate);
    prefetchWeek(
      ROOMS.map((r) => r.id),
      nextISOs
    );
  };

  useEffect(() => {
    applyRoomTint(selectedRoomId);
  }, [selectedRoomId]);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(id);
  }, [notice]);

  const activeRoomSchedule = useMemo(() => {
    if (!weekStart) return null;
    const roomByDate = bookingsByRoomDate[selectedRoom.id] ?? {};
    return buildRoomSchedule(selectedRoom, weekStart, (d) => roomByDate[d] ?? []);
  }, [selectedRoom, weekStart, bookingsByRoomDate]);

  const activeRoomBookings = useMemo(
    () => (selectedDate ? bookingsByRoomDate[selectedRoom.id]?.[selectedDate] ?? [] : []),
    [bookingsByRoomDate, selectedRoom.id, selectedDate]
  );

  const { activeStatus, nextAvailableStart, horaAtualLabel } = useMemo(() => {
    const now = new Date();
    const status: RoomLiveStatus | undefined =
      selectedDate && isReady && !erro
        ? getRoomLiveStatus(selectedRoom.name, selectedDate, activeRoomBookings, now)
        : undefined;

    const activeSlots =
      selectedDate && isReady && !erro
        ? getAvailableStartSlots(selectedRoom.name, selectedDate, activeRoomBookings, now)
        : [];

    const relogio = relogioDaAgenda(now);
    const showNow =
      Boolean(hoje) &&
      selectedDate === hoje &&
      relogio.minutosDoDia >= 8 * 60 &&
      relogio.minutosDoDia <= 17 * 60;

    return {
      activeStatus: status,
      nextAvailableStart: activeSlots[0]?.startTime ?? "08:00",
      horaAtualLabel: showNow
        ? `${String(Math.floor(relogio.minutosDoDia / 60)).padStart(2, "0")}:${String(
            relogio.minutosDoDia % 60
          ).padStart(2, "0")}`
        : null,
    };
  }, [selectedDate, isReady, erro, selectedRoom.name, activeRoomBookings, hoje]);

  // FAB "+ Agendar" abre o sheet de criação direto na Home na sala e data ativas.
  useEffect(() => {
    const handleQuickCreate = () => {
      const defaultDate = selectedDate && (!hoje || selectedDate >= hoje) ? selectedDate : hoje;
      if (!defaultDate) return;
      setCreateTarget({ date: defaultDate, startTime: nextAvailableStart });
    };
    window.addEventListener(NOVO_AGENDAMENTO_EVENT, handleQuickCreate);
    return () => window.removeEventListener(NOVO_AGENDAMENTO_EVENT, handleQuickCreate);
  }, [selectedDate, hoje, nextAvailableStart]);

  const handleSelectDate = (nextDate: string) => {
    if (selectedDate && nextDate !== selectedDate) {
      setTransitionDir(nextDate > selectedDate ? "next" : "prev");
    }
    setEscolha(nextDate);
  };

  const handleNavigateWeek = (days: number) => {
    if (!selectedDate) return;
    setTransitionDir(days > 0 ? "next" : "prev");
    setEscolha(toISODate(shiftDate(parseDate(selectedDate), days)));
  };

  const handleGoToday = () => {
    if (!hoje) return;
    if (selectedDate && hoje !== selectedDate) {
      setTransitionDir(hoje > selectedDate ? "next" : "prev");
    }
    setEscolha(hoje);
  };

  const handleSelectRoom = (roomId: string) => {
    if (roomId === selectedRoomId) return;
    const prevIdx = ROOMS.findIndex((r) => r.id === selectedRoomId);
    const nextIdx = ROOMS.findIndex((r) => r.id === roomId);
    setTransitionDir(nextIdx >= prevIdx ? "next" : "prev");
    setSelectedRoomId(roomId);
  };

  const gradeHref = selectedDate
    ? `/grade?date=${selectedDate}&room=${selectedRoomId}`
    : "/grade";

  const canQuickCreate = Boolean(selectedDate && (!hoje || selectedDate >= hoje));
  const showHojeButton = Boolean(hoje && selectedDate && selectedDate !== hoje);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 sm:gap-4 md:flex-none">
      {/* Cabeçalho + navegação de semana fixos no topo */}
      <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarDays className="size-5 shrink-0 text-primary" aria-hidden="true" />
          <h1 className="text-h4 sm:text-h3 font-semibold text-neutral-900 truncate">
            Agenda do Dia
          </h1>
          {horaAtualLabel && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-100 px-2.5 py-0.5 text-tiny font-semibold text-primary-800 tabular-nums">
              <Clock className="size-3" aria-hidden="true" />
              {horaAtualLabel}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-1 items-center justify-between gap-1 rounded-xl border border-neutral-200 bg-white p-1 shadow-card sm:flex-none sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none sm:gap-2">
            <button
              type="button"
              onClick={() => handleNavigateWeek(-7)}
              onMouseEnter={() => prefetchOffsetWeek(-7)}
              onFocus={() => prefetchOffsetWeek(-7)}
              aria-label="Semana anterior"
              className="flex size-11 sm:size-10 shrink-0 items-center justify-center rounded-lg border border-transparent sm:border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 active:bg-neutral-100 tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
            >
              <ChevronLeft className="size-5 sm:size-4" aria-hidden="true" />
            </button>
            <div className="px-2 py-1 text-center text-caption font-semibold text-neutral-800 tabular-nums sm:px-3 sm:py-2 sm:font-medium sm:text-neutral-700">
              {weekDates.length > 0
                ? `${weekDates[0].toLocaleDateString("pt-BR", {
                    timeZone: FUSO_AGENDA,
                    day: "2-digit",
                    month: "2-digit",
                  })} – ${weekDates[weekDates.length - 1].toLocaleDateString("pt-BR", {
                    timeZone: FUSO_AGENDA,
                    day: "2-digit",
                    month: "2-digit",
                  })}`
                : "—"}
            </div>
            <button
              type="button"
              onClick={() => handleNavigateWeek(7)}
              onMouseEnter={() => prefetchOffsetWeek(7)}
              onFocus={() => prefetchOffsetWeek(7)}
              aria-label="Próxima semana"
              className="flex size-11 sm:size-10 shrink-0 items-center justify-center rounded-lg border border-transparent sm:border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 active:bg-neutral-100 tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
            >
              <ChevronRight className="size-5 sm:size-4" aria-hidden="true" />
            </button>
          </div>

          {showHojeButton && (
            <button
              type="button"
              onClick={handleGoToday}
              className="inline-flex min-h-11 sm:min-h-10 items-center rounded-xl sm:rounded-lg border border-primary-200 bg-primary-50 px-3 py-2 text-caption font-semibold sm:font-medium text-primary-700 tap-feedback hover:bg-primary-100 active:bg-primary-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
            >
              Hoje
            </button>
          )}

          <button
            type="button"
            disabled={!canQuickCreate}
            onClick={() =>
              selectedDate &&
              setCreateTarget({ date: selectedDate, startTime: nextAvailableStart })
            }
            className="hidden md:inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-caption font-medium text-neutral-700 tap-feedback hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 disabled:opacity-50"
          >
            <Plus className="size-4" aria-hidden="true" />
            Novo agendamento
          </button>
        </div>
      </div>

      {/* Seletor de sala idêntico ao de /grade */}
      <div
        role="group"
        aria-label="Selecionar sala"
        className={cn(
          "grid shrink-0 gap-2 sm:flex sm:flex-wrap sm:items-center",
          ROOMS.length === 2 ? "grid-cols-2" : "grid-cols-3"
        )}
      >
        {ROOMS.map((room) => {
          const isSelected = room.id === selectedRoomId;
          const color = ROOM_COLORS[room.id] ?? ROOM_COLORS["sala-verde"];
          const count =
            isReady && !erro && selectedDate
              ? (bookingsByRoomDate[room.id]?.[selectedDate]?.length ?? 0)
              : null;
          return (
            <button
              key={room.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => handleSelectRoom(room.id)}
              className={cn(
                "flex min-h-11 sm:min-h-10 items-center justify-center gap-2 rounded-xl sm:rounded-lg px-3 py-2 text-caption font-semibold sm:px-4 sm:font-medium tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 focus-visible:ring-offset-1",
                isSelected
                  ? cn(color.bg, color.border, color.text, "border shadow-card")
                  : "border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50"
              )}
            >
              <span>{room.name}</span>
              {count !== null && (
                <span
                  className={cn(
                    "inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums leading-none",
                    isSelected
                      ? "bg-black/15 text-current"
                      : "bg-neutral-100 text-neutral-700"
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Faixa de dias da semana — mesmo componente de /grade */}
      {activeRoomSchedule && (
        <div className="flex shrink-0 flex-col gap-1.5">
          <WeekDayStrip
            dates={activeRoomSchedule.dates}
            selectedDate={selectedDate}
            todayISO={hoje}
            roomName={selectedRoom.name}
            slotsByDate={activeRoomSchedule.slotsByDate}
            onSelectDate={handleSelectDate}
          />
          <p
            data-testid="home-selected-date"
            className="px-0.5 text-caption font-medium text-neutral-700 first-letter:uppercase"
          >
            {selectedDate ? formatDate(parseDate(selectedDate)) : ""}
          </p>
        </div>
      )}

      {/* Card único da agenda do dia */}
      <Agenda
        selectedSala={selectedRoom.name}
        bookings={activeRoomBookings}
        isLoading={!isReady}
        hasError={erro}
        onRetry={retry}
        liveStatus={activeStatus}
        onSelectBooking={(booking) => setDetailTarget(booking)}
        onQuickCreate={() =>
          selectedDate &&
          setCreateTarget({ date: selectedDate, startTime: nextAvailableStart })
        }
        canQuickCreate={canQuickCreate}
        gradeHref={gradeHref}
        transitionKey={`${selectedRoom.id}-${selectedDate}`}
        transitionDir={transitionDir}
      />

      {/* Bottom Sheet de Detalhes */}
      {detailTarget && (
        <DetalhesAgendamentoSheet
          booking={detailTarget}
          onEdit={(booking) => {
            setDetailTarget(null);
            setEditTarget(booking);
          }}
          onCancelBooking={(booking) => {
            setDetailTarget(null);
            setDeleteTarget(booking);
          }}
          onClose={() => setDetailTarget(null)}
        />
      )}

      {/* Modal / Sheet de Novo Agendamento */}
      {createTarget && (
        <NovoAgendamentoModal
          open={true}
          onClose={() => {
            setCreateTarget(null);
            setCreateError(null);
          }}
          onConfirm={async (data) => {
            try {
              const created = await criarAgendamentoMutation.mutateAsync({
                nome: data.nome,
                departamento: data.departamento,
                senha: data.senha,
                sala: data.sala,
                data: data.data,
                horaInicio: data.inicio,
                horaFim: data.fim,
              });
              if (created.roomId !== selectedRoomId) setSelectedRoomId(created.roomId);
              if (data.data !== selectedDate) setEscolha(data.data);
              setCreateTarget(null);
              setCreateError(null);
              setNotice("Sua reunião foi agendada!");
              return true;
            } catch (err) {
              if (err instanceof ApiError) {
                setCreateError(
                  err.message ||
                    (err.status === 409
                      ? "Horário conflita com agendamento existente"
                      : "Erro ao criar agendamento.")
                );
              } else {
                setCreateError("Erro ao criar agendamento.");
              }
              return false;
            }
          }}
          salaInicial={selectedRoom.name}
          dataInicial={createTarget.date}
          horarioInicial={createTarget.startTime}
          existingBookings={activeRoomBookings}
          externalError={createError}
        />
      )}

      {/* Modal / Sheet de Edição */}
      {editTarget && (
        <EditarAgendamentoModal
          mode="edit"
          room={ROOMS.find((r) => r.id === editTarget.roomId) ?? selectedRoom}
          date={editTarget.date}
          booking={editTarget}
          existingBookings={bookingsByRoomDate[editTarget.roomId]?.[editTarget.date] ?? []}
          externalError={editError}
          onSave={async (booking, credencial) => {
            try {
              await editarAgendamentoMutation.mutateAsync({
                id: booking.id,
                roomId: booking.roomId,
                date: booking.date,
                dados: {
                  nome: booking.name,
                  departamento: booking.department,
                  horaInicio: booking.startTime,
                  horaFim: booking.endTime,
                  senha: credencial,
                },
              });
            } catch (err) {
              if (!(err instanceof ApiError && err.status === 404)) {
                setEditError(
                  err instanceof Error ? err.message : "Não foi possível salvar a edição."
                );
                return;
              }
            }
            setEditError(null);
            setEditTarget(null);
            setNotice("Editado com sucesso!");
          }}
          onClose={() => {
            setEditTarget(null);
            setEditError(null);
          }}
        />
      )}

      {/* Modal / Sheet de Cancelamento */}
      {deleteTarget && (
        <CancelarAgendamentoModal
          booking={deleteTarget}
          onConfirm={() => {
            setNotice("Agendamento cancelado com sucesso!");
            setDeleteTarget(null);
          }}
          onClose={() => setDeleteTarget(null)}
        />
      )}

      <Toast show={notice !== null} onClose={() => setNotice(null)}>
        {notice}
      </Toast>
    </div>
  );
}
