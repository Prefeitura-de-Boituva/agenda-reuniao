"use client";

import { Building2, CalendarDays, Clock, Pencil, Trash2, User } from "lucide-react";
import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@/components/ui";
import { ROOMS_TODAS } from "@/lib/rooms";
import { ROOM_COLORS } from "@/lib/room-colors";
import { formatDate, formatDuration, parseDate } from "@/lib/schedule";
import type { Booking } from "@/types/schedule";
import { cn } from "@/lib/utils";

export interface DetalhesAgendamentoSheetProps {
  booking: Booking;
  onEdit: (booking: Booking) => void;
  onCancelBooking: (booking: Booking) => void;
  onClose: () => void;
}

function calcDurationMinutes(start: string, end: string): number {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  return Math.max(30, eh * 60 + em - (sh * 60 + sm));
}

/**
 * Bottom Sheet / Dialog de detalhes da reserva.
 * Evita abrir a tela destrutiva de cancelamento com um toque acidental no card
 * ocupado e expõe o nome completo do departamento sem truncamento.
 */
export function DetalhesAgendamentoSheet({
  booking,
  onEdit,
  onCancelBooking,
  onClose,
}: DetalhesAgendamentoSheetProps) {
  const roomName =
    ROOMS_TODAS.find((r) => r.id === booking.roomId)?.name ?? booking.roomId;
  const color = ROOM_COLORS[booking.roomId] ?? ROOM_COLORS["sala-verde"];
  const durationLabel = formatDuration(
    calcDurationMinutes(booking.startTime, booking.endTime)
  );

  return (
    <Modal open onClose={onClose}>
      <ModalContent>
        <ModalHeader>Detalhes da Reserva</ModalHeader>
        <ModalBody className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center rounded-full px-3 py-1 text-tiny font-semibold",
                color.bg,
                color.text
              )}
            >
              {roomName}
            </span>
            <span className="inline-flex items-center rounded-full bg-neutral-100 px-2.5 py-1 text-tiny font-medium text-neutral-700 tabular-nums">
              {durationLabel}
            </span>
          </div>

          <dl className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5 text-caption sm:text-body">
            <div className="flex items-start gap-2.5">
              <CalendarDays className="mt-0.5 size-4 shrink-0 text-neutral-500" aria-hidden="true" />
              <div className="min-w-0">
                <dt className="text-tiny font-medium text-neutral-500">Data</dt>
                <dd className="font-medium text-neutral-900 capitalize">
                  {formatDate(parseDate(booking.date))}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Clock className="mt-0.5 size-4 shrink-0 text-neutral-500" aria-hidden="true" />
              <div className="min-w-0">
                <dt className="text-tiny font-medium text-neutral-500">Horário</dt>
                <dd className="font-semibold text-neutral-900 tabular-nums">
                  {booking.startTime} – {booking.endTime}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <User className="mt-0.5 size-4 shrink-0 text-neutral-500" aria-hidden="true" />
              <div className="min-w-0">
                <dt className="text-tiny font-medium text-neutral-500">Responsável</dt>
                <dd className="font-medium text-neutral-900 break-words">{booking.name}</dd>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Building2 className="mt-0.5 size-4 shrink-0 text-neutral-500" aria-hidden="true" />
              <div className="min-w-0">
                <dt className="text-tiny font-medium text-neutral-500">Departamento</dt>
                <dd className="text-neutral-800 break-words">{booking.department}</dd>
              </div>
            </div>
          </dl>
        </ModalBody>

        <ModalFooter>
          <Button
            type="button"
            variant="danger"
            onClick={() => onCancelBooking(booking)}
            icon={<Trash2 className="size-4" aria-hidden="true" />}
            className="w-full sm:w-auto"
          >
            Cancelar reserva
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={() => onEdit(booking)}
            icon={<Pencil className="size-4" aria-hidden="true" />}
            aria-label={`Editar agendamento de ${booking.name}, ${booking.startTime} às ${booking.endTime}`}
            className="w-full sm:w-auto"
          >
            Editar agendamento
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
