"use client";

import { useMemo, useState } from "react";
import { useForm, useStore } from "@tanstack/react-form";
import { Eye, EyeOff } from "lucide-react";
import {
  Modal,
  ModalHeader,
  ModalBody,
  ModalFooter,
  ModalContent,
  Input,
  Button,
} from "@/components/ui";
import { DepartamentoCombobox } from "./DepartamentoCombobox";
import { useDayRoomBookingsQuery } from "@/lib/queries/agendamentos";
import { ROOMS } from "@/lib/rooms";
import {
  findBookingConflict,
  getErroAlmocoSalaVerde,
  MSG_ALMOCO_SALA_VERDE,
  toISODate,
} from "@/lib/schedule";
import {
  getSlotError,
  isDataPassada,
  isDataValida,
  isPastToday,
  MSG_DATA_PASSADA,
} from "@/lib/validations";
import type { Booking } from "@/types/schedule";
import { cn } from "@/lib/utils";

const gerarSlotsInicio = () => {
  const slots: string[] = [];
  for (let h = 8; h <= 16; h++) {
    for (const m of [0, 30]) {
      const hour = String(h).padStart(2, "0");
      const minute = String(m).padStart(2, "0");
      slots.push(`${hour}:${minute}`);
    }
  }
  return slots;
};

const SLOTS_INICIO = gerarSlotsInicio();
const SLOTS_FIM = SLOTS_INICIO.map((_, i) => {
  const [h, m] = SLOTS_INICIO[i].split(":").map(Number);
  const total = h * 60 + m + 30;
  const hour = String(Math.floor(total / 60)).padStart(2, "0");
  const minute = String(total % 60).padStart(2, "0");
  return `${hour}:${minute}`;
});

const QUICK_DURATIONS = [
  { label: "30 min", blocks: 1 },
  { label: "1h", blocks: 2 },
  { label: "1h30", blocks: 3 },
  { label: "2h", blocks: 4 },
] as const;

const SELECT_CLASSES =
  "flex min-h-11 sm:min-h-10 h-11 sm:h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-900 focus:outline-none focus:ring-2 focus:border-primary focus:ring-primary-100";

export interface NovoAgendamentoModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (data: {
    sala: string;
    data: string;
    inicio: string;
    fim: string;
    nome: string;
    departamento: string;
    senha: string;
  }) => Promise<boolean> | boolean;
  salaInicial?: string;
  dataInicial?: string;
  horarioInicial?: string;
  /** Agendamentos da sala/data iniciais, já carregados pela grade. */
  existingBookings?: Booking[];
  externalError?: string | null;
}

export function NovoAgendamentoModal({
  open,
  onClose,
  onConfirm,
  salaInicial,
  dataInicial,
  horarioInicial,
  existingBookings,
  externalError,
}: NovoAgendamentoModalProps) {
  // `toISODate` usa o relógio da agenda (America/Sao_Paulo).
  const today = toISODate(new Date());
  const defaultSala = salaInicial ?? ROOMS[0].name;
  const defaultData = dataInicial ?? today;
  const inicioInicial =
    horarioInicial && SLOTS_INICIO.includes(horarioInicial)
      ? horarioInicial
      : SLOTS_INICIO[0];
  const fimInicial = SLOTS_FIM[SLOTS_INICIO.indexOf(inicioInicial)];

  const [mostrarSenha, setMostrarSenha] = useState(false);

  // Ref de bookings atualizado a cada render para o validator onSubmit acessar
  // sempre a lista mais recente sem recriar o form.
  let latestBookingsConflito: Booking[] = existingBookings ?? [];

  const form = useForm({
    defaultValues: {
      sala: defaultSala,
      data: defaultData,
      inicio: inicioInicial,
      fim: fimInicial,
      nome: "",
      departamento: "",
      senha: "",
    },
    validators: {
      onSubmit: ({ value }) => {
        if (isDataPassada(value.data)) return MSG_DATA_PASSADA;
        if (isPastToday(value.data, value.inicio)) return "Horário já passou no dia atual.";
        if (!value.nome.trim()) return "Nome é obrigatório";
        if (!value.departamento) return "Departamento é obrigatório";
        if (value.senha.trim().length < 4) return "A senha deve ter ao menos 4 caracteres.";
        if (value.fim <= value.inicio) return "Horário de fim deve ser posterior ao início";
        if (!isDataValida(value.data)) return "Data inválida. Use o formato YYYY-MM-DD.";
        const erroSlot = getSlotError(value.inicio, value.fim);
        if (erroSlot) return erroSlot;
        const erroAlmoco = getErroAlmocoSalaVerde(value.sala, value.inicio, value.fim);
        if (erroAlmoco) return erroAlmoco;
        if (findBookingConflict(value.inicio, value.fim, latestBookingsConflito)) {
          return "Horário conflita com agendamento existente";
        }
        return undefined;
      },
    },
    onSubmit: async ({ value }) => {
      try {
        const result = await onConfirm({
          sala: value.sala,
          data: value.data,
          inicio: value.inicio,
          fim: value.fim,
          nome: value.nome,
          departamento: value.departamento,
          senha: value.senha.trim(),
        });
        if (result) {
          onClose();
        }
      } catch {
        // erro tratado pelo chamador via externalError
      }
    },
  });

  const sala = useStore(form.store, (s) => s.values.sala);
  const data = useStore(form.store, (s) => s.values.data);
  const inicio = useStore(form.store, (s) => s.values.inicio);
  const fim = useStore(form.store, (s) => s.values.fim);
  const formSubmitError = useStore(form.store, (s) => {
    const err = s.errorMap.onSubmit;
    return typeof err === "string" ? err : null;
  });

  const selectedRoomId = ROOMS.find((r) => r.name === sala)?.id ?? "";
  const { data: queriedBookings, isPending: carregandoPrimeiraBusca } =
    useDayRoomBookingsQuery(selectedRoomId, data, open);

  const isSameInitialContext = sala === defaultSala && data === defaultData;
  const bookingsConflito = useMemo(
    () => queriedBookings ?? (isSameInitialContext ? (existingBookings ?? []) : []),
    [queriedBookings, isSameInitialContext, existingBookings]
  );
  latestBookingsConflito = bookingsConflito;

  const carregandoBookings = carregandoPrimeiraBusca && queriedBookings === undefined && !isSameInitialContext;

  const slotsInicio = useMemo(
    () =>
      SLOTS_INICIO.map((value, i) => ({
        value,
        conflito: findBookingConflict(value, SLOTS_FIM[i], bookingsConflito),
        almoco: getErroAlmocoSalaVerde(sala, value, SLOTS_FIM[i]) !== null,
      })),
    [bookingsConflito, sala]
  );

  const slotsFim = useMemo(
    () =>
      SLOTS_FIM.map((value) => ({
        value,
        conflito: findBookingConflict(inicio, value, bookingsConflito),
        almoco: getErroAlmocoSalaVerde(sala, inicio, value) !== null,
      })),
    [inicio, bookingsConflito, sala]
  );

  const conflitoAtual = findBookingConflict(inicio, fim, bookingsConflito);
  const inicioIndex = SLOTS_INICIO.indexOf(inicio);

  return (
    <Modal open={open} onClose={onClose}>
      <ModalContent>
        <ModalHeader>Novo Agendamento</ModalHeader>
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
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <form.Field name="sala">
                {(field) => (
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="sala-select"
                      className="text-caption font-medium text-neutral-700"
                    >
                      Sala
                    </label>
                    <select
                      id="sala-select"
                      className={SELECT_CLASSES}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                    >
                      {ROOMS.map((op) => (
                        <option key={op.name} value={op.name}>
                          {op.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </form.Field>

              <form.Field name="data">
                {(field) => {
                  const fieldError = field.state.meta.isBlurred
                    ? !isDataValida(field.state.value)
                      ? "Data inválida. Use o formato YYYY-MM-DD."
                      : isDataPassada(field.state.value)
                        ? MSG_DATA_PASSADA
                        : undefined
                    : undefined;
                  return (
                    <Input
                      label="Data"
                      type="date"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      min={today}
                      error={fieldError}
                      required
                    />
                  );
                }}
              </form.Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <form.Field name="inicio">
                {(field) => (
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="inicio-select"
                      className="text-caption font-medium text-neutral-700"
                    >
                      Horário início
                    </label>
                    <select
                      id="inicio-select"
                      className={SELECT_CLASSES}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => {
                        const novoInicio = e.target.value;
                        field.handleChange(novoInicio);
                        const index = SLOTS_INICIO.indexOf(novoInicio);
                        const novoFim = SLOTS_FIM[index] ?? SLOTS_FIM[SLOTS_FIM.length - 1];
                        if (fim <= novoInicio) {
                          form.setFieldValue("fim", novoFim);
                        }
                      }}
                    >
                      {slotsInicio.map((slot) => (
                        <option
                          key={slot.value}
                          value={slot.value}
                          disabled={!!slot.conflito || slot.almoco}
                          className={
                            slot.conflito || slot.almoco
                              ? "opacity-50 cursor-not-allowed"
                              : undefined
                          }
                          title={
                            slot.conflito
                              ? `Horário já agendado por ${slot.conflito.name} — ${slot.conflito.department}`
                              : slot.almoco
                                ? MSG_ALMOCO_SALA_VERDE
                                : undefined
                          }
                        >
                          {slot.conflito
                            ? `${slot.value} (Ocupado)`
                            : slot.almoco
                              ? `${slot.value} (Almoço)`
                              : slot.value}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </form.Field>

              <form.Field name="fim">
                {(field) => (
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="fim-select"
                      className="text-caption font-medium text-neutral-700"
                    >
                      Horário fim
                    </label>
                    <select
                      id="fim-select"
                      className={SELECT_CLASSES}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                    >
                      {slotsFim
                        .filter((slot) => slot.value > inicio)
                        .map((slot) => (
                          <option
                            key={slot.value}
                            value={slot.value}
                            disabled={!!slot.conflito || slot.almoco}
                            className={
                              slot.conflito || slot.almoco
                                ? "opacity-50 cursor-not-allowed"
                                : undefined
                            }
                            title={
                              slot.conflito
                                ? `Horário já agendado por ${slot.conflito.name} — ${slot.conflito.department}`
                                : slot.almoco
                                  ? MSG_ALMOCO_SALA_VERDE
                                  : undefined
                            }
                          >
                            {slot.conflito
                              ? `${slot.value} (Ocupado)`
                              : slot.almoco
                                ? `${slot.value} (Almoço)`
                                : slot.value}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </form.Field>
            </div>

            {/* Atalhos rápidos de duração */}
            <div className="flex flex-col gap-1.5">
              <span className="text-tiny font-medium text-neutral-600">Duração rápida</span>
              <div className="grid grid-cols-4 gap-1.5">
                {QUICK_DURATIONS.map(({ label, blocks }) => {
                  const targetFim = SLOTS_FIM[inicioIndex + blocks - 1];
                  const targetSlot = targetFim
                    ? slotsFim.find((s) => s.value === targetFim)
                    : undefined;
                  const disabled =
                    !targetFim || !targetSlot || !!targetSlot.conflito || targetSlot.almoco;
                  const active = fim === targetFim;
                  return (
                    <button
                      key={label}
                      type="button"
                      disabled={disabled}
                      onClick={() => targetFim && form.setFieldValue("fim", targetFim)}
                      className={cn(
                        "min-h-10 rounded-lg border px-2 py-1.5 text-tiny font-semibold tabular-nums tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400",
                        active
                          ? "border-primary-600 bg-primary-50 text-primary-800"
                          : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50",
                        disabled && "cursor-not-allowed opacity-45"
                      )}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {carregandoBookings && (
              <p className="text-tiny text-neutral-600">Verificando disponibilidade…</p>
            )}
            {conflitoAtual && (
              <p className="text-tiny font-medium text-danger-700" role="alert">
                Conflito de horário com o agendamento de {conflitoAtual.name} (
                {conflitoAtual.department}) das {conflitoAtual.startTime} às{" "}
                {conflitoAtual.endTime}.
              </p>
            )}

            <form.Field name="nome">
              {(field) => {
                const fieldError =
                  field.state.meta.isBlurred && !field.state.value.trim()
                    ? "Nome é obrigatório"
                    : undefined;
                return (
                  <Input
                    label="Nome"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                    autoComplete="name"
                    error={fieldError}
                    required
                  />
                );
              }}
            </form.Field>

            <form.Field name="departamento">
              {(field) => {
                const fieldError =
                  field.state.meta.isBlurred && !field.state.value
                    ? "Departamento é obrigatório"
                    : undefined;
                return (
                  <div className="flex flex-col gap-1">
                    <DepartamentoCombobox
                      id="departamento-select"
                      value={field.state.value}
                      onChange={(val) => field.handleChange(val)}
                      onBlur={field.handleBlur}
                      ariaInvalid={Boolean(fieldError)}
                      required
                    />
                    {fieldError && (
                      <p className="text-tiny text-danger-700">{fieldError}</p>
                    )}
                  </div>
                );
              }}
            </form.Field>

            <form.Field name="senha">
              {(field) => {
                const fieldError =
                  field.state.meta.isBlurred && field.state.value.trim().length < 4
                    ? "A senha deve ter ao menos 4 caracteres."
                    : undefined;
                return (
                  <Input
                    label="Senha para cancelar"
                    type={mostrarSenha ? "text" : "password"}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                    maxLength={64}
                    autoComplete="off"
                    enterKeyHint="done"
                    error={fieldError}
                    helperText="Guarde esta senha: é ela que autoriza o cancelamento da reserva."
                    rightElement={
                      <button
                        type="button"
                        onClick={() => setMostrarSenha((v) => !v)}
                        aria-label={mostrarSenha ? "Ocultar senha" : "Mostrar senha"}
                        className="flex size-11 sm:size-10 items-center justify-center rounded-lg text-neutral-500 hover:text-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
                      >
                        {mostrarSenha ? (
                          <EyeOff className="size-4" aria-hidden="true" />
                        ) : (
                          <Eye className="size-4" aria-hidden="true" />
                        )}
                      </button>
                    }
                    required
                  />
                );
              }}
            </form.Field>

            {formSubmitError && (
              <p
                id="error-message"
                className="text-tiny font-medium text-danger-700"
                role="alert"
              >
                {formSubmitError}
              </p>
            )}
            {externalError && (
              <p
                id="external-error-message"
                className="text-tiny font-medium text-danger-700"
                role="alert"
              >
                {externalError}
              </p>
            )}
          </ModalBody>

          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <ModalFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="w-full sm:w-auto"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting || carregandoBookings || !!conflitoAtual}
                  className="w-full sm:w-auto"
                >
                  {isSubmitting ? "Carregando…" : "Confirmar"}
                </Button>
              </ModalFooter>
            )}
          </form.Subscribe>
        </form>
      </ModalContent>
    </Modal>
  );
}
