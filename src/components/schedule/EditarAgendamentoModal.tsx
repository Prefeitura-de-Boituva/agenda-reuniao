"use client";

import { useState } from "react";
import type { Booking, Room } from "@/types/schedule";
import {
  SLOT_MINUTES,
  findBookingConflict,
  generateTimeSlots,
  getErroAlmocoSalaVerde,
} from "@/lib/schedule";
import { getSlotError, isPastToday, isSlotValido } from "@/lib/validations";
import {
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@/components/ui";
import { DepartamentoCombobox } from "./DepartamentoCombobox";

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

const SELECT_CLASSES =
  "flex min-h-11 sm:min-h-10 h-11 sm:h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-900 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary-100 transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary-400 focus-visible:outline-none";

export interface EditarAgendamentoModalProps {
  mode?: "create" | "edit";
  room: Room;
  date: string;
  initialStartTime?: string;
  booking?: Booking;
  existingBookings: Booking[];
  onSave: (booking: Booking, credencial: string) => void | Promise<void>;
  onClose: () => void;
  externalError?: string | null;
}

export function EditarAgendamentoModal({
  mode = "edit",
  room,
  date,
  initialStartTime,
  booking,
  existingBookings,
  onSave,
  onClose,
  externalError,
}: EditarAgendamentoModalProps) {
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
  // Issue #95: a edição exige a credencial da reserva (senha, ou o departamento
  // cadastrado nas reservas legadas sem hash). Na criação não há credencial.
  const [credencial, setCredencial] = useState("");
  const exigeCredencial = mode === "edit";

  const startIndex = slots.findIndex((s) => s.startTime === startTime);
  const maxBlocks = slots.length - startIndex;

  // Em edições o próprio agendamento é ignorado (`booking?.id`).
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
    if (exigeCredencial && credencial.trim() === "") return;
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
      await onSave({ ...base, name, department, startTime, endTime }, credencial.trim());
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
            {exigeCredencial && (
              <Input
                label="Senha para editar"
                value={credencial}
                onChange={(e) => setCredencial(e.target.value)}
                maxLength={64}
                autoComplete="off"
                helperText="Reservas antigas, criadas antes da senha, autorizam a edição informando o departamento cadastrado."
              />
            )}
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
                saving ||
                !!conflict ||
                slotError !== null ||
                !!almocoError ||
                pastError !== null ||
                (exigeCredencial && credencial.trim() === "")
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
