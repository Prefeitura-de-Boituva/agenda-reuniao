"use client";

import { useEffect, useRef, useState } from "react";
import { useForm, useStore } from "@tanstack/react-form";
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Input,
} from "@/components/ui";
import type { Booking } from "@/types/schedule";
import { ApiError } from "@/lib/apiClient";
import { useCancelarAgendamento } from "@/lib/queries/agendamentos";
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
  const [serverError, setServerError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelarMutation = useCancelarAgendamento();
  const roomName = ROOMS_TODAS.find((r) => r.id === booking.roomId)?.name ?? booking.roomId;

  // Em desktop foca o campo automaticamente; no mobile evita subir o teclado
  // antes de o usuário conferir os dados da reserva.
  useEffect(() => {
    if (!booking || typeof window === "undefined") return;
    if (window.matchMedia("(min-width: 640px)").matches) {
      inputRef.current?.focus();
    }
  }, [booking]);

  const form = useForm({
    defaultValues: {
      credencial: "",
    },
    validators: {
      onChange: () => undefined,
      onSubmit: ({ value }) => (!value.credencial.trim() ? "Senha é obrigatória" : undefined),
    },
    onSubmit: async ({ value }) => {
      const valor = value.credencial.trim();
      setServerError(null);
      try {
        await cancelarMutation.mutateAsync({
          id: booking.id,
          roomId: booking.roomId,
          date: booking.date,
          credenciais: { senha: valor, departamento: valor },
        });
        onConfirm(booking.id, booking.date);
        onClose();
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          onConfirm(booking.id, booking.date);
          onClose();
          return;
        }
        setServerError(
          err instanceof Error
            ? err.message
            : "Não foi possível cancelar o agendamento. Tente novamente."
        );
      }
    },
  });

  const formError = useStore(form.store, (s) => {
    const err = s.errorMap.onSubmit;
    return typeof err === "string" ? err : null;
  });
  const isSubmitting = useStore(form.store, (s) => s.isSubmitting);
  const loading = isSubmitting || cancelarMutation.isPending;
  const displayError = serverError ?? formError;

  return (
    <Modal open onClose={onClose}>
      <ModalContent>
        <ModalHeader>Cancelar Agendamento</ModalHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            void form.handleSubmit();
          }}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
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

            <form.Field name="credencial">
              {(field) => (
                <Input
                  ref={inputRef}
                  label="Informe a senha para confirmar o cancelamento"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => {
                    field.handleChange(e.target.value);
                    if (serverError) setServerError(null);
                  }}
                  helperText="Reservas antigas, criadas antes da senha, cancelam informando o departamento."
                  autoComplete="off"
                  enterKeyHint="done"
                  aria-invalid={Boolean(displayError)}
                  aria-describedby={displayError ? "cancel-error-message" : undefined}
                  className={displayError ? "border-danger focus:ring-danger-200" : undefined}
                  disabled={loading}
                />
              )}
            </form.Field>
            {displayError && (
              <p
                id="cancel-error-message"
                className="-mt-2 text-tiny font-medium text-danger-700"
                role="alert"
              >
                {displayError}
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
              type="submit"
              variant="danger"
              disabled={loading}
              className="w-full sm:w-auto"
            >
              {loading ? "Cancelando…" : "Confirmar cancelamento"}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
