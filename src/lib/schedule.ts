import {
  FUSO_AGENDA,
  meioDiaDaAgenda,
  meioDiaPorIndice,
  relogioDaAgenda,
} from "./fuso";
import type { Booking, Room, RoomSchedule, SlotStatus, TimeSlot } from "@/types/schedule";

export const OPENING_HOUR = 8;
export const CLOSING_HOUR = 17;
export const SLOT_MINUTES = 30;
const WEEKDAY_COUNT = 5;

export function generateTimeSlots(): Array<{ startTime: string; endTime: string }> {
  const slots: Array<{ startTime: string; endTime: string }> = [];

  for (let hour = OPENING_HOUR; hour < CLOSING_HOUR; hour++) {
    for (let minutes = 0; minutes < 60; minutes += SLOT_MINUTES) {
      const start = `${String(hour).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
      // Cada bloco dura exatamente SLOT_MINUTES. O código anterior encurtava em
      // um minuto o slot das `:30` (`minutes + 29`), fazendo-o terminar em
      // `:59` — 10:30–10:59, ou seja, 29 minutos. O desvio era desnecessário:
      // `getBookingStatus` compara com `>=`, que já trata a igualdade
      // (10:00–10:30 casa com o slot 10:00–10:30). Ele só existia para que
      // `isDuracaoMinima` aceitasse um bloco de 30 minutos, o que obrigava
      // `MIN_DURATION_MINUTES` a valer 29 em vez de 30.
      //
      // A soma é feita em minutos totais para que o último slot do dia feche
      // em 17:00 (16:30–17:00) em vez de transbordar para 17:30.
      const endTotal = hour * 60 + minutes + SLOT_MINUTES;
      const end = `${String(Math.floor(endTotal / 60)).padStart(2, "0")}:${String(
        endTotal % 60
      ).padStart(2, "0")}`;
      slots.push({ startTime: start, endTime: end });
    }
  }

  return slots;
}

/**
 * "YYYY-MM-DD" → um `Date` ancorado no meio-dia da agenda. Os helpers abaixo só
 * leem calendário através de `relogioDaAgenda`, então a âncora não importa para
 * eles — mas importa para qualquer `Date` que saia daqui para `Intl` ou aritmética.
 */
export function parseDate(date: string): Date {
  return meioDiaDaAgenda(date);
}

export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO_AGENDA,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function formatDateShort(date: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO_AGENDA,
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  }).format(date);
}

export function toISODate(date: Date): string {
  return relogioDaAgenda(date).iso;
}

export function shiftDate(date: Date, days: number): Date {
  return meioDiaPorIndice(relogioDaAgenda(date).indiceDia + days);
}

/** Segunda-feira da semana da agenda; domingo pertence à semana seguinte. */
export function getWeekStart(date: Date): Date {
  const { indiceDia, diaDaSemana } = relogioDaAgenda(date);
  const diasDesdeSegunda = diaDaSemana === 0 ? -1 : diaDaSemana - 1;
  return meioDiaPorIndice(indiceDia - diasDesdeSegunda);
}

export function getWeekDates(startDate: Date): Date[] {
  const dates: Date[] = [];
  for (let i = 0; i < WEEKDAY_COUNT; i++) {
    dates.push(shiftDate(startDate, i));
  }
  return dates;
}

export function getBookingStatus(
  date: string,
  startTime: string,
  endTime: string,
  bookings: Booking[]
): { status: SlotStatus; booking?: Booking } {
  const booking = bookings.find((b) => b.startTime <= startTime && b.endTime >= endTime);
  if (booking) return { status: "booked", booking };
  return { status: "available" };
}

/**
 * Mesma regra de sobreposição de `temConflito` (src/lib/conflict.ts) e do
 * BookingFormModal: dois intervalos conflitam quando `startTime < b.endTime &&
 * b.startTime < endTime`. Blocos adjacentes (10:00–10:30 vs 10:30–11:00) não
 * conflitam. `ignoreId` exclui o próprio agendamento em edições.
 */
export function findBookingConflict(
  startTime: string,
  endTime: string,
  bookings: Booking[],
  ignoreId?: string
): Booking | undefined {
  return bookings.find((b) => b.id !== ignoreId && b.startTime < endTime && startTime < b.endTime);
}

/**
 * Horário de almoço da Sala Verde (issue #86): intervalo indisponível por regra,
 * sem agendamento fantasma no banco. Vale a mesma sobreposição de
 * `findBookingConflict`: termina às 11:00 ou começa às 14:00 não conflita.
 */
export const ALMOCO_SALA_VERDE = { inicio: "11:00", fim: "14:00" } as const;

export const MSG_ALMOCO_SALA_VERDE =
  "Indisponível para agendamento: a Sala Verde não está disponível entre 11h e 14h devido ao horário de almoço.";

export function getErroAlmocoSalaVerde(
  sala: string,
  startTime: string,
  endTime: string
): string | null {
  if (sala !== "Sala Verde") return null;
  const tocaAlmoco = endTime > ALMOCO_SALA_VERDE.inicio && startTime < ALMOCO_SALA_VERDE.fim;
  return tocaAlmoco ? MSG_ALMOCO_SALA_VERDE : null;
}

export function buildRoomSchedule(
  room: Room,
  startDate: Date,
  getBookingsForDate: (date: string) => Booking[]
): RoomSchedule {
  const rawSlots = generateTimeSlots();
  const weekDates = getWeekDates(getWeekStart(startDate));
  const dates = weekDates.map(toISODate);
  const slotsByDate: Record<string, TimeSlot[]> = {};

  for (const date of dates) {
    const bookings = getBookingsForDate(date);
    slotsByDate[date] = rawSlots.map((slot) => {
      const { status, booking } = getBookingStatus(date, slot.startTime, slot.endTime, bookings);
      return { ...slot, status, booking };
    });
  }

  return { roomId: room.id, roomName: room.name, dates, slotsByDate };
}

export type MobileTimelineItem =
  | {
      kind: "booked";
      id: string;
      startTime: string;
      endTime: string;
      durationMinutes: number;
      booking: Booking;
    }
  | {
      kind: "lunch";
      id: string;
      startTime: string;
      endTime: string;
    }
  | {
      kind: "available";
      id: string;
      startTime: string;
      endTime: string;
      slot: TimeSlot;
    };

function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hours}h` : `${hours}h${String(rem).padStart(2, "0")}`;
}

/**
 * Agrupa os slots de 30 min de um dia para exibição mobile:
 * - Reuniões multi-slot viram 1 bloco contínuo com início, fim e duração.
 * - Faixa de almoço da Sala Verde (11h–14h) vira 1 bloco informativo único.
 * - Slots disponíveis continuam individuais para agendamento com 1 toque.
 */
export function buildMobileTimelineItems(
  roomName: string,
  slots: TimeSlot[]
): MobileTimelineItem[] {
  const items: MobileTimelineItem[] = [];
  const seenBookings = new Set<string>();

  for (const slot of slots) {
    if (slot.status === "booked" && slot.booking) {
      if (seenBookings.has(slot.booking.id)) continue;
      seenBookings.add(slot.booking.id);
      items.push({
        kind: "booked",
        id: `booking-${slot.booking.id}`,
        startTime: slot.booking.startTime,
        endTime: slot.booking.endTime,
        durationMinutes: Math.max(
          SLOT_MINUTES,
          toMinutes(slot.booking.endTime) - toMinutes(slot.booking.startTime)
        ),
        booking: slot.booking,
      });
      continue;
    }

    if (getErroAlmocoSalaVerde(roomName, slot.startTime, slot.endTime) !== null) {
      const prev = items[items.length - 1];
      if (prev && prev.kind === "lunch" && prev.endTime === slot.startTime) {
        prev.endTime = slot.endTime;
      } else {
        items.push({
          kind: "lunch",
          id: `lunch-${slot.startTime}`,
          startTime: slot.startTime,
          endTime: slot.endTime,
        });
      }
      continue;
    }

    items.push({
      kind: "available",
      id: `slot-${slot.startTime}`,
      startTime: slot.startTime,
      endTime: slot.endTime,
      slot,
    });
  }

  return items;
}

export type { RoomSchedule, TimeSlot };