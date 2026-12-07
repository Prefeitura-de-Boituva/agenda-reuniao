import type { Booking, TimeSlot } from "@/types/schedule";
import { relogioDaAgenda } from "./fuso";
import {
  ALMOCO_SALA_VERDE,
  CLOSING_HOUR,
  OPENING_HOUR,
  generateTimeSlots,
  getBookingStatus,
  getErroAlmocoSalaVerde,
  parseDate,
  shiftDate,
  toISODate,
} from "./schedule";
import { isPastToday, timeToMinutes } from "./validations";

export type RoomLiveStatusKind =
  | "livre"
  | "ocupada"
  | "almoco"
  | "encerrado"
  | "futuro"
  | "passado";

export interface RoomLiveStatus {
  kind: RoomLiveStatusKind;
  label: string;
  detail: string;
  availableCount: number;
  occupiedCount: number;
  bookableTotalSlots: number;
  nextAvailableSlot: string | null;
  currentBookingId: string | null;
}

/**
 * Retorna os próximos `count` dias úteis (seg–sex) a partir de `baseISO` no fuso da agenda.
 * Se `baseISO` for sábado ou domingo, inicia na segunda-feira seguinte.
 */
export function getProximosDiasUteis(baseISO: string, count = 5): string[] {
  if (!baseISO) return [];
  const dias: string[] = [];
  let cursor = parseDate(baseISO);
  while (dias.length < count) {
    const { diaDaSemana, iso } = relogioDaAgenda(cursor);
    if (diaDaSemana >= 1 && diaDaSemana <= 5) {
      dias.push(iso);
    }
    cursor = shiftDate(cursor, 1);
  }
  return dias;
}

/**
 * Retorna todos os slots de 30 min efetivamente agendáveis para a sala na data,
 * descontando horários ocupados, almoço da Sala Verde (11h–14h) e horários passados.
 */
export function getAvailableStartSlots(
  roomName: string,
  date: string,
  bookings: Booking[],
  now: Date = new Date()
): TimeSlot[] {
  if (!date) return [];
  const todayISO = toISODate(now);
  if (date < todayISO) return [];

  const rawSlots = generateTimeSlots();
  const available: TimeSlot[] = [];

  for (const slot of rawSlots) {
    if (getErroAlmocoSalaVerde(roomName, slot.startTime, slot.endTime) !== null) {
      continue;
    }
    if (getBookingStatus(date, slot.startTime, slot.endTime, bookings).status === "booked") {
      continue;
    }
    if (isPastToday(date, slot.startTime, now)) {
      continue;
    }
    available.push({ ...slot, status: "available" });
  }

  return available;
}

/**
 * Calcula o status em tempo real (ou resumo do dia futuro) de uma sala,
 * sempre usando o fuso fixo da agenda (`America/Sao_Paulo`).
 */
export function getRoomLiveStatus(
  roomName: string,
  date: string,
  bookings: Booking[],
  now: Date = new Date()
): RoomLiveStatus {
  const rawSlots = generateTimeSlots();
  const bookableTotalSlots = rawSlots.filter(
    (s) => getErroAlmocoSalaVerde(roomName, s.startTime, s.endTime) === null
  ).length;
  const occupiedCount = rawSlots.filter(
    (s) => getBookingStatus(date, s.startTime, s.endTime, bookings).status === "booked"
  ).length;

  const availableSlots = getAvailableStartSlots(roomName, date, bookings, now);
  const availableCount = availableSlots.length;
  const nextAvailableSlot = availableSlots[0]?.startTime ?? null;

  const { iso: todayISO, minutosDoDia } = relogioDaAgenda(now);

  if (!date || date < todayISO) {
    return {
      kind: "passado",
      label: "Dia encerrado",
      detail: `${bookings.length} ${bookings.length === 1 ? "reunião" : "reuniões"}`,
      availableCount: 0,
      occupiedCount,
      bookableTotalSlots,
      nextAvailableSlot: null,
      currentBookingId: null,
    };
  }

  // Dia futuro: foco na quantidade de vagas e no primeiro horário disponível
  if (date > todayISO) {
    return {
      kind: "futuro",
      label: availableCount > 0 ? `${availableCount} livres` : "Sem vagas",
      detail: nextAvailableSlot
        ? `A partir das ${nextAvailableSlot}`
        : "Todos os horários ocupados",
      availableCount,
      occupiedCount,
      bookableTotalSlots,
      nextAvailableSlot,
      currentBookingId: null,
    };
  }

  // Dia atual (`date === todayISO`)
  const openingMin = OPENING_HOUR * 60;
  const closingMin = CLOSING_HOUR * 60;
  const lunchStartMin = timeToMinutes(ALMOCO_SALA_VERDE.inicio);
  const lunchEndMin = timeToMinutes(ALMOCO_SALA_VERDE.fim);

  if (minutosDoDia >= closingMin) {
    return {
      kind: "encerrado",
      label: "Expediente encerrado",
      detail: "Abre às 08:00 no próximo dia útil",
      availableCount: 0,
      occupiedCount,
      bookableTotalSlots,
      nextAvailableSlot: null,
      currentBookingId: null,
    };
  }

  // Verifica se há uma reunião acontecendo neste instante
  const currentBooking = bookings.find(
    (b) => timeToMinutes(b.startTime) <= minutosDoDia && minutosDoDia < timeToMinutes(b.endTime)
  );
  if (currentBooking) {
    return {
      kind: "ocupada",
      label: `Ocupada até ${currentBooking.endTime}`,
      detail: nextAvailableSlot ? `Próx. livre: ${nextAvailableSlot}` : "Sem mais vagas hoje",
      availableCount,
      occupiedCount,
      bookableTotalSlots,
      nextAvailableSlot,
      currentBookingId: currentBooking.id,
    };
  }

  // Sala Verde em horário de almoço (11:00–14:00)
  if (
    roomName === "Sala Verde" &&
    minutosDoDia >= lunchStartMin &&
    minutosDoDia < lunchEndMin
  ) {
    return {
      kind: "almoco",
      label: `Almoço até ${ALMOCO_SALA_VERDE.fim}`,
      detail: nextAvailableSlot ? `Próx. livre: ${nextAvailableSlot}` : "Sem vagas à tarde",
      availableCount,
      occupiedCount,
      bookableTotalSlots,
      nextAvailableSlot,
      currentBookingId: null,
    };
  }

  // Antes das 08:00: mostra o primeiro horário livre do dia
  if (minutosDoDia < openingMin) {
    return {
      kind: "livre",
      label: availableCount > 0 ? `${availableCount} livres hoje` : "Sem vagas hoje",
      detail: nextAvailableSlot ? `Próx. livre: ${nextAvailableSlot}` : "Agenda completa",
      availableCount,
      occupiedCount,
      bookableTotalSlots,
      nextAvailableSlot,
      currentBookingId: null,
    };
  }

  // Dentro do expediente e sem reunião/almoço agora → livre agora!
  // Descobre até quando permanece livre (próxima reunião, início do almoço da Verde, ou 17:00).
  const upcomingLimits: number[] = [closingMin];
  for (const b of bookings) {
    const startMin = timeToMinutes(b.startTime);
    if (startMin > minutosDoDia) upcomingLimits.push(startMin);
  }
  if (roomName === "Sala Verde" && lunchStartMin > minutosDoDia) {
    upcomingLimits.push(lunchStartMin);
  }
  const freeUntilMin = Math.min(...upcomingLimits);
  const freeUntilStr = `${String(Math.floor(freeUntilMin / 60)).padStart(2, "0")}:${String(
    freeUntilMin % 60
  ).padStart(2, "0")}`;

  return {
    kind: "livre",
    label: "Livre agora",
    detail: nextAvailableSlot
      ? `Livre até ${freeUntilStr} · próx. ${nextAvailableSlot}`
      : `Livre até ${freeUntilStr}`,
    availableCount,
    occupiedCount,
    bookableTotalSlots,
    nextAvailableSlot,
    currentBookingId: null,
  };
}
