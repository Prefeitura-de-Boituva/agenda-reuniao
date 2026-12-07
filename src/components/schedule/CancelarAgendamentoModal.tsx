"use client";

import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Input,
} from "@/components/ui";
import { useState, useEffect, useRef } from "react";
import type { Booking } from "@/types/schedule";
import { cancelarAgendamento, ApiError } from "@/lib/apiClient";
import { ROOMS_TODAS } from "@/lib/rooms";
import { formatDate, parseDate } from "@/lib/schedule";

interface CancelarAgendamentoModalProps {
  booking: Booking;
  onConfirm: (bookingId: string, date: string) => void;
  onClose: () => void;
}

export function CancelarAgendamentoModal({
  booking,
  onConfirm,
  onClose,
}: CancelarAgendamentoModalProps) {
  const [credencial, setCredencial] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const roomName = ROOMS_TODAS.find((r) => r.id === booking.roomId)?.name ?? booking.roomId;

  // Em desktop foca o campo automaticamente; no mobile evita subir o teclado
  // antes de o usuário conferir os dados da reserva.
  useEffect(() => {
    if (!booking || typeof window === "undefined") return;
    if (window.matchMedia("(min-width: 640px)").matches) {
      inputRef.current?.focus();
    }
  }, [booking]);

  const handleConfirm = async () => {
    const valor = credencial.trim();
    if (!valor) {
      setError("Senha é obrigatória");
      return;
    }

    setError(null);
    setLoading(true);
    try {
      await cancelarAgendamento(booking.id, { senha: valor, departamento: valor });
      onConfirm(booking.id, booking.date);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        onConfirm(booking.id, booking.date);
        onClose();
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível cancelar o agendamento. Tente novamente."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open onClose={onClose}>
      <ModalContent>
        <ModalHeader>Cancelar Agendamento</ModalHeader>
        <ModalBody className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5 rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 text-caption sm:text-body">
            <p>
              <strong>Sala:</strong> {roomName}
            </p>
            <p className="capitalize">
              <strong>Data:</strong> {formatDate(parseDate(booking.date))}
            </p>
            <p className="tabular-nums">
              <strong>Horário:</strong> {booking.startTime} – {booking.endTime}
            </p>
            <p className="break-words">
              <strong>Nome:</strong> {booking.name}
            </p>
            <p className="break-words">
              <strong>Departamento atual:</strong> {booking.department}
            </p>
          </div>

          <Input
            ref={inputRef}
            label="Informe a senha para confirmar o cancelamento"
            value={credencial}
            onChange={(e) => {
              setCredencial(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleConfirm();
              }
            }}
            helperText="Reservas antigas, criadas antes da senha, cancelam informando o departamento."
            autoComplete="off"
            enterKeyHint="done"
            aria-invalid={!!error}
            aria-describedby={error ? "cancel-error-message" : undefined}
            className={error ? "border-danger focus:ring-danger-200" : undefined}
            disabled={loading}
          />
          {error && (
            <p
              id="cancel-error-message"
              className="-mt-2 text-tiny font-medium text-danger-700"
              role="alert"
            >
              {error}
            </p>
          )}
        </ModalBody>
        <ModalFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={loading}
            className="w-full sm:w-auto"
          >
            Voltar
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={handleConfirm}
            disabled={loading}
            className="w-full sm:w-auto"
          >
            {loading ? "Cancelando…" : "Confirmar cancelamento"}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
