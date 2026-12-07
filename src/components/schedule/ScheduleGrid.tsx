"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import type { Booking, Room, RoomSchedule, TimeSlot } from "@/types/schedule";
import {
  buildMobileTimelineItems,
  buildRoomSchedule,
  findBookingConflict,
  formatDate,
  formatDateShort,
  formatDuration,
  generateTimeSlots,
  getErroAlmocoSalaVerde,
  getWeekDates,
  parseDate,
  SLOT_MINUTES,
  toISODate,
} from "@/lib/schedule";
import { FUSO_AGENDA, relogioDaAgenda } from "@/lib/fuso";
import { ROOMS } from "@/lib/rooms";
import { DepartamentoCombobox } from "./DepartamentoCombobox";
import { ROOM_COLORS } from "@/lib/room-colors";
import { NovoAgendamentoModal } from "./NovoAgendamentoModal";
import { CancelarAgendamentoModal } from "./CancelarAgendamentoModal";
import { DetalhesAgendamentoSheet } from "./DetalhesAgendamentoSheet";
import { NOVO_AGENDAMENTO_EVENT } from "@/components/layout/BottomNav";
import {
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Toast,
} from "@/components/ui";
import { getSlotError, isPastToday, isSlotValido } from "@/lib/validations";
import { ApiError, editarAgendamento } from "@/lib/apiClient";
import { cn } from "@/lib/utils";

function computeEndTime(startTime: string, durationBlocks: number): string {
  const slots = generateTimeSlots();
  const index = slots.findIndex((s) => s.startTime === startTime);
  if (index !== -1 && index + durationBlocks <= slots.length) {
    return slots[index + durationBlocks - 1].endTime;
  }
  const [hour, minute] = startTime.split(":").map(Number);
  const totalMinutes = hour * 60 + minute + durationBlocks * SLOT_MINUTES;
  const endHour = Math.floor(totalMinutes / 60);
  const endMinute = totalMinutes % 60;
  return `${String(endHour).padStart(2, "0")}:${String(endMinute).padStart(2, "0")}`;
}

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

const SELECT_CLASSES =
  "flex min-h-11 sm:min-h-10 h-11 sm:h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-900 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary-100 transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary-400 focus-visible:outline-none";

interface BookingFormModalProps {
  mode: "create" | "edit";
  room: Room;
  date: string;
  initialStartTime?: string;
  booking?: Booking;
  existingBookings: Booking[];
  onSave: (booking: Booking) => void | Promise<void>;
  onClose: () => void;
  externalError?: string | null;
}

function BookingFormModal({
  mode,
  room,
  date,
  initialStartTime,
  booking,
  existingBookings,
  onSave,
  onClose,
  externalError,
}: BookingFormModalProps) {
  const slots = generateTimeSlots();
  const [name, setName] = useState(booking?.name ?? "");
  const [department, setDepartment] = useState(booking?.department ?? "");
  const [startTime, setStartTime] = useState(
    booking?.startTime ?? initialStartTime ?? slots[0].startTime
  );

  const [initialBlocks] = useState(() => {
    if (!booking) return 1;
    const [startHour, startMinute] = booking.startTime.split(":").map(Number);
    const [endHour, endMinute] = booking.endTime.split(":").map(Number);
    const startTotal = startHour * 60 + startMinute;
    const endTotal = endHour * 60 + endMinute;
    return Math.round((endTotal - startTotal) / SLOT_MINUTES);
  });
  const [durationBlocks, setDurationBlocks] = useState(initialBlocks);
  const [saving, setSaving] = useState(false);

  const startIndex = slots.findIndex((s) => s.startTime === startTime);
  const maxBlocks = slots.length - startIndex;

  // Em edições o próprio agendamento é ignorado (`booking?.id`); em criações
  // `booking` é undefined e nenhum id é excluído.
  const findConflict = (candidateStart: string, blocks: number): Booking | undefined =>
    findBookingConflict(
      candidateStart,
      computeEndTime(candidateStart, blocks),
      existingBookings,
      booking?.id
    );

  const durationOptions = Array.from({ length: maxBlocks }, (_, index) => index + 1).filter(
    (blocks) => !findConflict(startTime, blocks)
  );

  const availableStarts = slots.filter(
    (_, index) =>
      index + durationBlocks <= slots.length &&
      !findConflict(slots[index].startTime, durationBlocks)
  );
  const endTime = computeEndTime(startTime, durationBlocks);
  const conflict = findConflict(startTime, durationBlocks);
  const slotError = isSlotValido(startTime, endTime) ? null : getSlotError(startTime, endTime);

  // Issue #86: almoço da Sala Verde (11h–14h), mesma regra e mensagem da API.
  const almocoError = getErroAlmocoSalaVerde(room.name, startTime, endTime);

  const pastError = isPastToday(date, startTime) ? "Horário já passou no dia atual." : null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (conflict || slotError || almocoError || pastError || saving) return;
    const base =
      booking ??
      ({
        id: crypto.randomUUID(),
        roomId: room.id,
        date,
      } as Booking);
    setSaving(true);
    try {
      await onSave({ ...base, name, department, startTime, endTime });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose}>
      <ModalContent>
        <ModalHeader>
          {mode === "create" ? `Novo Agendamento — ${room.name}` : "Editar Agendamento"}
        </ModalHeader>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <ModalBody className="flex flex-col gap-4">
            <Input
              label="Nome"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <div className="flex flex-col gap-1.5">
              <DepartamentoCombobox
                id="departamento-select"
                value={department}
                required
                onChange={setDepartment}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="horario-inicio"
                  className="text-caption font-medium text-neutral-700"
                >
                  Horário de início
                </label>
                <select
                  id="horario-inicio"
                  className={SELECT_CLASSES}
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                >
                  {availableStarts.map((slot) => (
                    <option key={slot.startTime} value={slot.startTime}>
                      {slot.startTime}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="duracao" className="text-caption font-medium text-neutral-700">
                  Duração
                </label>
                <select
                  id="duracao"
                  className={SELECT_CLASSES}
                  value={durationBlocks}
                  onChange={(e) => setDurationBlocks(Number(e.target.value))}
                >
                  {durationOptions.map((blocks) => (
                    <option key={blocks} value={blocks}>
                      {blocks * 30} min ({startTime} – {computeEndTime(startTime, blocks)})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className="text-tiny text-neutral-600 tabular-nums">
              Novo horário: {startTime} – {endTime}
            </p>
            {conflict && (
              <p className="text-tiny font-medium text-danger-700" role="alert">
                Conflito de horário com o agendamento de {conflict.name} das {conflict.startTime}{" "}
                às {conflict.endTime}.
              </p>
            )}
            {pastError && (
              <p className="text-tiny font-medium text-danger-700" role="alert">
                {pastError}
              </p>
            )}
            {!conflict && slotError && (
              <p className="text-tiny font-medium text-danger-700" role="alert">
                {slotError}
              </p>
            )}
            {almocoError && (
              <p className="text-tiny font-medium text-danger-700" role="alert">
                {almocoError}
              </p>
            )}
            {externalError && (
              <p className="text-tiny font-medium text-danger-700" role="alert">
                {externalError}
              </p>
            )}
          </ModalBody>
          <ModalFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={saving}
              className="w-full sm:w-auto"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={
                saving || !!conflict || slotError !== null || !!almocoError || pastError !== null
              }
              className="w-full sm:w-auto"
            >
              {saving ? "Salvando…" : mode === "create" ? "Agendar" : "Salvar"}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}

type MobileFilter = "all" | "available" | "booked";

export interface ScheduleGridProps {
  bookings: Record<string, Booking[]>;
  isLoading?: boolean;
  hasError?: boolean;
  onRetry?: () => void;
  selectedRoomId: string;
  onSelectRoom: (roomId: string) => void;
  onSelectDate?: (date: string) => void;
  weekStart: Date;
  onNavigateWeek: (days: number) => void;
  onGoToCurrentWeek: () => void;
  onCreateBooking: (booking: Booking) => void;
  onUpdateBooking: (booking: Booking) => void;
  onDeleteBooking: (bookingId: string, date: string) => void;
  highlightedDate?: string;
  autoOpenCreate?: boolean;
  onConsumeAutoOpenCreate?: () => void;
}

export function ScheduleGrid({
  bookings,
  isLoading = false,
  hasError = false,
  onRetry,
  selectedRoomId,
  onSelectRoom,
  onSelectDate,
  weekStart,
  onNavigateWeek,
  onGoToCurrentWeek,
  onCreateBooking,
  onUpdateBooking,
  onDeleteBooking,
  highlightedDate,
  autoOpenCreate = false,
  onConsumeAutoOpenCreate,
}: ScheduleGridProps) {
  const [createTarget, setCreateTarget] = useState<{ date: string; startTime: string } | null>(
    null
  );
  const [detailTarget, setDetailTarget] = useState<Booking | null>(null);
  const [editTarget, setEditTarget] = useState<Booking | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Booking | null>(null);
  const [mobileFilter, setMobileFilter] = useState<MobileFilter>("all");
  const [dayDirection, setDayDirection] = useState<"next" | "prev" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(id);
  }, [notice]);

  const selectedRoom = ROOMS.find((room) => room.id === selectedRoomId) ?? ROOMS[0];

  const schedule: RoomSchedule = useMemo(
    () => buildRoomSchedule(selectedRoom, weekStart, (date) => bookings[date] ?? []),
    [selectedRoom, weekStart, bookings]
  );

  const weekDates = getWeekDates(weekStart);
  const todayISO = toISODate(new Date());

  // Dia ativo na visão mobile: respeita `?date=` da URL se pertence à semana atual;
  // senão cai em hoje (se estiver nesta semana) ou na segunda-feira da semana.
  const activeMobileDate = useMemo(() => {
    if (highlightedDate && schedule.dates.includes(highlightedDate)) return highlightedDate;
    if (schedule.dates.includes(todayISO)) return todayISO;
    return schedule.dates[0];
  }, [highlightedDate, schedule.dates, todayISO]);

  // Permite abrir o modal pelo CTA `+ Agendar` da BottomNav (evento ou `?novo=1`).
  useEffect(() => {
    const defaultCreateDate = activeMobileDate >= todayISO ? activeMobileDate : todayISO;
    const handleEvent = () => {
      setCreateTarget({ date: defaultCreateDate, startTime: "08:00" });
    };
    window.addEventListener(NOVO_AGENDAMENTO_EVENT, handleEvent);
    return () => window.removeEventListener(NOVO_AGENDAMENTO_EVENT, handleEvent);
  }, [activeMobileDate, todayISO]);

  useEffect(() => {
    if (!autoOpenCreate) return;
    const defaultCreateDate = activeMobileDate >= todayISO ? activeMobileDate : todayISO;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- abre o modal uma vez quando `?novo=1` chega pela BottomNav.
    setCreateTarget({ date: defaultCreateDate, startTime: "08:00" });
    onConsumeAutoOpenCreate?.();
  }, [autoOpenCreate, activeMobileDate, todayISO, onConsumeAutoOpenCreate]);

  const openCreateModal = (slot: TimeSlot, date: string) => {
    if (slot.status !== "available") return;
    // RN16: a grade continua navegável em semanas passadas para consulta, mas
    // não abre a criação em dias anteriores a hoje.
    if (date < todayISO) return;
    if (isPastToday(date, slot.startTime)) return;
    if (getErroAlmocoSalaVerde(selectedRoom.name, slot.startTime, slot.endTime) !== null) return;
    setCreateTarget({ date, startTime: slot.startTime });
  };

  const openCancelModal = (booking: Booking) => {
    setDeleteTarget(booking);
  };

  const handleSelectMobileDay = (date: string) => {
    if (date !== activeMobileDate) {
      setDayDirection(date > activeMobileDate ? "next" : "prev");
    }
    if (onSelectDate) {
      onSelectDate(date);
    }
  };

  // Navegação por swipe horizontal na timeline mobile entre dias úteis da semana.
  const handleTimelineTouchStart = (event: React.TouchEvent<HTMLElement>) => {
    const touch = event.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTimelineTouchEnd = (event: React.TouchEvent<HTMLElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;

    const currentIndex = schedule.dates.indexOf(activeMobileDate);
    if (currentIndex === -1) return;

    if (dx < 0) {
      // Swipe esquerda → próximo dia (ou próxima semana)
      setDayDirection("next");
      if (currentIndex < schedule.dates.length - 1) {
        handleSelectMobileDay(schedule.dates[currentIndex + 1]);
      } else {
        onNavigateWeek(7);
      }
    } else {
      // Swipe direita → dia anterior (ou semana anterior)
      setDayDirection("prev");
      if (currentIndex > 0) {
        handleSelectMobileDay(schedule.dates[currentIndex - 1]);
      } else {
        onNavigateWeek(-7);
      }
    }
  };

  const activeDayItems = useMemo(
    () =>
      buildMobileTimelineItems(
        selectedRoom.name,
        schedule.slotsByDate[activeMobileDate] ?? []
      ),
    [selectedRoom.name, schedule.slotsByDate, activeMobileDate]
  );

  const mobileCounts = useMemo(() => {
    let available = 0;
    let booked = 0;
    for (const item of activeDayItems) {
      if (item.kind === "booked") booked += 1;
      if (
        item.kind === "available" &&
        activeMobileDate >= todayISO &&
        !isPastToday(activeMobileDate, item.startTime)
      ) {
        available += 1;
      }
    }
    return { available, booked, all: activeDayItems.length };
  }, [activeDayItems, activeMobileDate, todayISO]);

  const filteredMobileItems = useMemo(() => {
    if (mobileFilter === "all") return activeDayItems;
    if (mobileFilter === "booked") return activeDayItems.filter((item) => item.kind === "booked");
    return activeDayItems.filter(
      (item) =>
        item.kind === "available" &&
        activeMobileDate >= todayISO &&
        !isPastToday(activeMobileDate, item.startTime)
    );
  }, [activeDayItems, mobileFilter, activeMobileDate, todayISO]);

  // Horário atual em Boituva para indicador "agora" quando vendo o dia de hoje.
  const agoraRelogio = relogioDaAgenda(new Date());
  const horaAtualLabel =
    activeMobileDate === todayISO &&
    agoraRelogio.minutosDoDia >= 8 * 60 &&
    agoraRelogio.minutosDoDia <= 17 * 60
      ? `${String(Math.floor(agoraRelogio.minutosDoDia / 60)).padStart(2, "0")}:${String(
          agoraRelogio.minutosDoDia % 60
        ).padStart(2, "0")}`
      : null;

  const isCurrentWeekShown = schedule.dates.includes(todayISO);

  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      <div className="flex flex-col gap-3">
        {/* Cabeçalho + barra de semana */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <CalendarDays className="size-5 shrink-0 text-primary" aria-hidden="true" />
            <h1 className="text-h4 sm:text-h3 font-semibold text-neutral-900">
              Grade de Horários
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-1 items-center justify-between gap-1 rounded-xl border border-neutral-200 bg-white p-1 shadow-card sm:flex-none sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none sm:gap-2">
              <button
                type="button"
                onClick={() => onNavigateWeek(-7)}
                className="flex size-11 sm:size-10 shrink-0 items-center justify-center rounded-lg border border-transparent sm:border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 active:bg-neutral-100 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
                aria-label="Semana anterior"
              >
                <ChevronLeft className="size-5 sm:size-4" aria-hidden="true" />
              </button>
              <div className="px-2 py-1 text-center text-caption font-semibold text-neutral-800 tabular-nums sm:px-3 sm:py-2 sm:font-medium sm:text-neutral-700">
                {weekDates[0].toLocaleDateString("pt-BR", {
                  timeZone: FUSO_AGENDA,
                  day: "2-digit",
                  month: "2-digit",
                })}
                {" – "}
                {weekDates[weekDates.length - 1].toLocaleDateString("pt-BR", {
                  timeZone: FUSO_AGENDA,
                  day: "2-digit",
                  month: "2-digit",
                })}
              </div>
              <button
                type="button"
                onClick={() => onNavigateWeek(7)}
                className="flex size-11 sm:size-10 shrink-0 items-center justify-center rounded-lg border border-transparent sm:border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 active:bg-neutral-100 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
                aria-label="Próxima semana"
              >
                <ChevronRight className="size-5 sm:size-4" aria-hidden="true" />
              </button>
            </div>

            {(!isCurrentWeekShown || toISODate(weekStart) !== todayISO || activeMobileDate !== todayISO) && (
              <button
                type="button"
                onClick={onGoToCurrentWeek}
                className="inline-flex min-h-11 sm:min-h-10 items-center rounded-xl sm:rounded-lg border border-primary-200 bg-primary-50 px-3 py-2 text-caption font-semibold sm:font-medium text-primary-700 hover:bg-primary-100 active:bg-primary-200 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
              >
                Hoje
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setCreateTarget({
                  date: activeMobileDate >= todayISO ? activeMobileDate : todayISO,
                  startTime: "08:00",
                })
              }
              className="hidden md:inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-caption font-medium text-neutral-700 hover:bg-neutral-50 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
            >
              <Plus className="size-4" aria-hidden="true" />
              Novo agendamento
            </button>
          </div>
        </div>

        {/* Seletor de Sala — segmented full-width no mobile */}
        <div
          className={cn(
            "grid gap-2 sm:flex sm:flex-wrap sm:items-center",
            ROOMS.length === 2 ? "grid-cols-2" : "grid-cols-3"
          )}
        >
          {ROOMS.map((room) => {
            const isSelected = room.id === selectedRoomId;
            const color = ROOM_COLORS[room.id] ?? ROOM_COLORS["sala-azul"];
            return (
              <button
                key={room.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectRoom(room.id)}
                className={cn(
                  "min-h-11 sm:min-h-10 rounded-xl sm:rounded-lg px-3 py-2 text-caption font-semibold sm:px-4 sm:font-medium transition-[color,background-color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 focus-visible:ring-offset-1",
                  isSelected
                    ? cn(color.bg, color.border, color.text, "border shadow-card")
                    : "border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50"
                )}
              >
                {room.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Erro de rede recuperável */}
      {hasError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-caption text-danger-700"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            <span>Não foi possível carregar os agendamentos desta semana.</span>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-danger-200 bg-white px-3 py-1.5 text-tiny font-semibold text-danger-700 hover:bg-danger-100 active:bg-danger-200 transition-colors"
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Tentar novamente
            </button>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* VISÃO MOBILE (< md): Horizontal Day Strip + Timeline Agrupada         */}
      {/* ===================================================================== */}
      <section
        className="flex w-full min-w-0 flex-col gap-3 md:hidden"
        aria-label="Grade de horários por dia"
      >
        {/* Horizontal Day Strip (Seg–Sex) */}
        <div
          role="tablist"
          aria-label="Dias da semana"
          className="grid grid-cols-5 gap-1.5 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-card"
        >
          {schedule.dates.map((date) => {
            const dayDate = parseDate(date);
            const isSelected = date === activeMobileDate;
            const isToday = date === todayISO;
            const isPastDay = date < todayISO;
            const daySlots = schedule.slotsByDate[date] ?? [];
            const dayItems = buildMobileTimelineItems(selectedRoom.name, daySlots);
            const bookedCount = dayItems.filter((i) => i.kind === "booked").length;
            const freeCount = dayItems.filter(
              (i) => i.kind === "available" && !isPastDay && !isPastToday(date, i.startTime)
            ).length;

            return (
              <button
                key={date}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-label={`${formatDateShort(dayDate)}${isToday ? ", hoje" : ""}; ${freeCount} livres, ${bookedCount} agendados`}
                onClick={() => handleSelectMobileDay(date)}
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

        {/* Contexto do dia selecionado + filtros rápidos */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h2 className="text-caption font-semibold text-neutral-900 capitalize truncate">
              {formatDate(parseDate(activeMobileDate))}
            </h2>
            {horaAtualLabel && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-100 px-2.5 py-0.5 text-tiny font-semibold text-primary-800 tabular-nums">
                <Clock className="size-3" aria-hidden="true" />
                Agora {horaAtualLabel}
              </span>
            )}
          </div>

          <div
            className="grid grid-cols-3 gap-1.5"
            role="group"
            aria-label="Filtrar horários do dia"
          >
            {(
              [
                { id: "all", label: `Todos (${mobileCounts.all})` },
                { id: "available", label: `Livres (${mobileCounts.available})` },
                { id: "booked", label: `Ocupados (${mobileCounts.booked})` },
              ] as const
            ).map((opt) => {
              const active = mobileFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMobileFilter(opt.id)}
                  className={cn(
                    "min-h-10 rounded-lg border px-2 py-1.5 text-tiny font-semibold tabular-nums tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400",
                    active
                      ? "border-primary-600 bg-primary-50 text-primary-800"
                      : "border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50"
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Timeline do dia selecionado (com swipe horizontal) */}
        <div
          role="tabpanel"
          aria-label={`Horários de ${formatDateShort(parseDate(activeMobileDate))}`}
          onTouchStart={handleTimelineTouchStart}
          onTouchEnd={handleTimelineTouchEnd}
          className="flex flex-col gap-2 touch-pan-y"
        >
          {isLoading ? (
            <div
              className="flex flex-col gap-2"
              aria-busy="true"
              aria-label="Carregando agendamentos"
            >
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <div
                  key={idx}
                  className="h-16 animate-pulse rounded-xl border border-neutral-200 bg-white/80"
                />
              ))}
            </div>
          ) : filteredMobileItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-6 text-center text-caption text-neutral-600">
              {mobileFilter === "booked"
                ? "Nenhuma reunião agendada para este dia."
                : "Nenhum horário disponível neste filtro."}
            </div>
          ) : (
            <ul
              key={`${activeMobileDate}-${mobileFilter}`}
              className={cn(
                "flex flex-col gap-2",
                dayDirection === "next" && "animate-day-next",
                dayDirection === "prev" && "animate-day-prev"
              )}
            >
              {filteredMobileItems.map((item) => {
                if (item.kind === "booked") {
                  const { booking } = item;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => setDetailTarget(booking)}
                        aria-label={`Ver agendamento de ${booking.name}, ${item.startTime} às ${item.endTime}`}
                        className="flex min-h-[68px] w-full items-center gap-3 rounded-xl border border-danger-200 bg-danger-50/90 p-3 text-left text-danger-900 shadow-card tap-feedback hover:bg-danger-100 active:bg-danger-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
                      >
                        <div className="flex w-14 shrink-0 flex-col items-center justify-center rounded-lg bg-white/80 py-1.5 text-danger-800 tabular-nums">
                          <span className="text-caption font-bold leading-tight">
                            {item.startTime}
                          </span>
                          <span className="text-tiny leading-tight text-danger-700">
                            {item.endTime}
                          </span>
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-body font-semibold text-neutral-900">
                              {booking.name}
                            </span>
                            <span className="shrink-0 rounded-full bg-danger-100 px-2 py-0.5 text-[11px] font-semibold text-danger-800 tabular-nums">
                              {formatDuration(item.durationMinutes)}
                            </span>
                          </div>
                          <span className="line-clamp-2 text-tiny text-neutral-700">
                            {booking.department}
                          </span>
                        </div>
                        <ChevronRight
                          className="size-5 shrink-0 text-danger-600"
                          aria-hidden="true"
                        />
                      </button>
                    </li>
                  );
                }

                if (item.kind === "lunch") {
                  return (
                    <li key={item.id}>
                      <div className="flex min-h-14 items-center gap-3 rounded-xl border border-warning-200 bg-warning-50 px-3 py-2.5 text-warning-700">
                        <div className="flex w-14 shrink-0 flex-col items-center justify-center rounded-lg bg-white/80 py-1 text-warning-700 tabular-nums">
                          <span className="text-caption font-semibold leading-tight">
                            {item.startTime}
                          </span>
                          <span className="text-tiny leading-tight">{item.endTime}</span>
                        </div>
                        <UtensilsCrossed className="size-4 shrink-0" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <p className="text-caption font-semibold text-neutral-900">
                            Horário de almoço
                          </p>
                          <p className="text-tiny text-neutral-700">
                            Sala Verde indisponível neste intervalo
                          </p>
                        </div>
                      </div>
                    </li>
                  );
                }

                const isPastSlot =
                  activeMobileDate < todayISO || isPastToday(activeMobileDate, item.startTime);

                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      disabled={isPastSlot}
                      onClick={() => openCreateModal(item.slot, activeMobileDate)}
                      aria-label={`Agendar ${activeMobileDate} das ${item.startTime} às ${item.endTime}`}
                      className={cn(
                        "flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400",
                        isPastSlot
                          ? "cursor-not-allowed border-neutral-200 bg-neutral-100/80 text-neutral-500 opacity-70"
                          : "border-success-200 bg-white text-success-700 shadow-card hover:bg-success-50 active:bg-success-100"
                      )}
                    >
                      <div
                        className={cn(
                          "flex w-14 shrink-0 flex-col items-center justify-center rounded-lg py-1 tabular-nums",
                          isPastSlot
                            ? "bg-neutral-200/70 text-neutral-600"
                            : "bg-success-50 text-success-700"
                        )}
                      >
                        <span className="text-caption font-semibold leading-tight">
                          {item.startTime}
                        </span>
                        <span className="text-tiny leading-tight">{item.endTime}</span>
                      </div>
                      <span className="flex-1 text-caption font-medium text-neutral-700">
                        {isPastSlot ? "Horário encerrado" : "Disponível"}
                      </span>
                      {!isPastSlot && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success-100 px-2.5 py-1 text-tiny font-semibold text-success-700">
                          <Plus className="size-3.5" aria-hidden="true" />
                          Agendar
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* VISÃO DESKTOP (md+): Grade Semanal Completa                           */}
      {/* ===================================================================== */}
      <div
        className={cn(
          "relative hidden w-full min-w-0 overflow-x-auto rounded-xl border border-neutral-200 bg-white shadow-card md:block",
          isLoading && "pointer-events-none"
        )}
        role="grid"
        aria-label="Grade de horários da semana"
        data-testid="desktop-table-container"
      >
        {isLoading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-white/70">
            <Loader2 className="size-6 animate-spin text-primary" />
            <span className="text-caption font-medium text-neutral-500">
              Carregando agendamentos...
            </span>
          </div>
        )}
        <table
          className={cn(
            "w-full min-w-[760px] border-collapse text-sm sm:min-w-0",
            isLoading && "pointer-events-none"
          )}
        >
          <thead>
            <tr className="border-b border-neutral-200">
              <th className="sticky left-0 z-10 w-28 min-w-28 bg-white px-2 py-3 text-left text-caption font-semibold text-neutral-500 sm:px-4">
                Horário
              </th>
              {schedule.dates.map((date) => {
                const dayStart = parseDate(date);
                const isToday = date === todayISO;
                const isHighlighted = date === highlightedDate;
                return (
                  <th
                    key={date}
                    className={cn(
                      "min-w-20 px-2 py-3 text-left text-caption font-semibold sm:px-4",
                      isHighlighted
                        ? "bg-primary-100 text-primary-900 border-b-2 border-primary"
                        : isToday
                          ? "text-primary"
                          : "text-neutral-700"
                    )}
                    scope="col"
                  >
                    <span className="capitalize">{formatDateShort(dayStart)}</span>
                    {isToday && <span className="ml-1 text-tiny font-normal">(hoje)</span>}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {schedule.slotsByDate[schedule.dates[0]].map((_, index) => {
              const startTime = schedule.slotsByDate[schedule.dates[0]][index].startTime;
              const endTime = schedule.slotsByDate[schedule.dates[0]][index].endTime;
              return (
                <tr key={startTime} className="border-b border-neutral-100 last:border-b-0">
                  <td className="sticky left-0 z-[1] w-28 min-w-28 bg-white px-2 py-2 whitespace-nowrap text-body tabular-nums text-neutral-600 sm:px-4">
                    {startTime} – {endTime}
                  </td>
                  {schedule.dates.map((date) => {
                    const slot = schedule.slotsByDate[date][index];
                    const isLunch =
                      slot.status === "available" &&
                      getErroAlmocoSalaVerde(selectedRoom.name, slot.startTime, slot.endTime) !==
                        null;
                    return (
                      <td key={date} className="min-w-20 px-1 py-1.5 sm:px-2">
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            slot.status === "booked"
                              ? slot.booking && openCancelModal(slot.booking)
                              : openCreateModal(slot, date)
                          }
                          onKeyDown={(e) => {
                            if (e.key !== "Enter" && e.key !== " ") return;
                            e.preventDefault();
                            if (slot.status === "booked") {
                              if (slot.booking) openCancelModal(slot.booking);
                            } else {
                              openCreateModal(slot, date);
                            }
                          }}
                          aria-label={
                            slot.status === "booked" && slot.booking
                              ? `Cancelar agendamento de ${slot.booking.name} das ${slot.startTime} às ${slot.endTime}`
                              : `Agendar ${date} das ${slot.startTime} às ${slot.endTime}`
                          }
                          className={cn(
                            "flex h-12 w-full min-w-0 items-center gap-1 overflow-hidden rounded-lg border px-1 py-1 text-caption sm:gap-2 sm:px-2",
                            "focus-visible:ring-2 focus-visible:ring-primary-400 focus-visible:outline-none",
                            slot.status === "available" &&
                              !isLunch &&
                              "cursor-pointer border-success-200 bg-success-50 text-success-700 hover:border-success-300 hover:bg-success-100",
                            isLunch &&
                              "cursor-not-allowed border-warning-200 bg-warning-50 text-warning-700",
                            slot.status === "booked" &&
                              "cursor-pointer border-danger-200 bg-danger-50 text-danger-700 hover:border-danger-300 hover:bg-danger-100"
                          )}
                        >
                          {slot.status === "booked" && slot.booking && (
                            <>
                              <span
                                className="flex min-w-0 flex-1 flex-col leading-tight"
                                title={`${slot.booking.name} — ${slot.booking.department}`}
                              >
                                <span className="truncate font-medium">{slot.booking.name}</span>
                                <span className="truncate">{slot.booking.department}</span>
                              </span>
                              <span className="flex shrink-0 items-center gap-0 sm:gap-1">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditTarget(slot.booking!);
                                  }}
                                  className="rounded p-0.5 text-danger-700 hover:bg-danger-100 transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-danger-400 focus-visible:outline-none sm:p-1"
                                  aria-label="Editar agendamento"
                                  type="button"
                                >
                                  <Pencil className="size-3 sm:size-3.5" />
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openCancelModal(slot.booking!);
                                  }}
                                  className="rounded p-0.5 text-danger-700 hover:bg-danger-100 transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-danger-400 focus-visible:outline-none sm:p-1"
                                  aria-label="Cancelar agendamento"
                                  type="button"
                                >
                                  <Trash2 className="size-3 sm:size-3.5" />
                                </button>
                              </span>
                            </>
                          )}
                          {slot.status === "available" && (
                            <span className="mx-auto">{isLunch ? "ALMOÇO" : "LIVRE"}</span>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Legenda */}
      <div className="flex flex-wrap items-center gap-4 px-0.5">
        <div className="flex items-center gap-1.5">
          <span className="size-3 rounded-full bg-success-500" aria-hidden="true" />
          <span className="text-tiny text-neutral-600">Disponível</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="size-3 rounded-full bg-danger-500" aria-hidden="true" />
          <span className="text-tiny text-neutral-600">Ocupado</span>
        </div>
        {selectedRoom.name === "Sala Verde" && (
          <div className="flex items-center gap-1.5">
            <span className="size-3 rounded-full bg-warning-500" aria-hidden="true" />
            <span className="text-tiny text-neutral-600">Almoço (11h–14h)</span>
          </div>
        )}
      </div>

      {/* Sheet de Detalhes (mobile) */}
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

      {createTarget && (
        <NovoAgendamentoModal
          open={true}
          onClose={() => {
            setCreateTarget(null);
            setCreateError(null);
          }}
          onConfirm={async (data) => {
            try {
              const res = await fetch("/api/agendamentos", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  nome: data.nome,
                  departamento: data.departamento,
                  senha: data.senha,
                  sala: data.sala,
                  data: data.data,
                  horaInicio: data.inicio,
                  horaFim: data.fim,
                }),
              });
              if (!res.ok) {
                const err = await res.json();
                if (err?.error) {
                  setCreateError(err.error);
                } else if (res.status === 409) {
                  setCreateError("Horário conflita com agendamento existente");
                } else {
                  setCreateError(err?.error ?? "Erro ao criar agendamento.");
                }
                return false;
              }
              const created = (await res.json()) as { id?: string };
              const targetRoom =
                ROOMS.find((room) => room.name === data.sala) ?? selectedRoom;
              onCreateBooking({
                id: created.id ?? crypto.randomUUID(),
                roomId: targetRoom.id,
                date: data.data,
                startTime: data.inicio,
                endTime: data.fim,
                name: data.nome,
                department: data.departamento,
              });
              setCreateTarget(null);
              setCreateError(null);
              setNotice("Sua reunião foi agendada!");
              return true;
            } catch {
              setCreateError("Erro ao criar agendamento.");
              return false;
            }
          }}
          salaInicial={selectedRoom.name}
          dataInicial={createTarget.date}
          horarioInicial={createTarget.startTime}
          existingBookings={bookings[createTarget.date] ?? []}
          externalError={createError}
        />
      )}

      {editTarget && (
        <BookingFormModal
          mode="edit"
          room={selectedRoom}
          date={editTarget.date}
          booking={editTarget}
          existingBookings={bookings[editTarget.date] ?? []}
          externalError={editError}
          onSave={async (booking) => {
            try {
              await editarAgendamento(booking.id, {
                nome: booking.name,
                departamento: booking.department,
                horaInicio: booking.startTime,
                horaFim: booking.endTime,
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
            onUpdateBooking(booking);
            setEditTarget(null);
            setNotice("Editado com sucesso!");
          }}
          onClose={() => {
            setEditTarget(null);
            setEditError(null);
          }}
        />
      )}

      {deleteTarget && (
        <CancelarAgendamentoModal
          booking={deleteTarget}
          onConfirm={(id, date) => {
            onDeleteBooking(id, date);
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

export default ScheduleGrid;
