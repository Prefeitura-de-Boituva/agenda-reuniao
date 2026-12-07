import { useEffect, useMemo, useState } from "react";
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
import { fetchBookings } from "@/lib/bookings";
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
  // Sala pausada fora de ROOMS fica fora do select (ver salas pausadas em rooms.ts).
  const [sala, setSala] = useState(salaInicial ?? ROOMS[0].name);
  const [data, setData] = useState(dataInicial ?? today);
  const inicioInicial =
    horarioInicial && SLOTS_INICIO.includes(horarioInicial)
      ? horarioInicial
      : SLOTS_INICIO[0];
  const [inicio, setInicio] = useState(inicioInicial);
  const [fim, setFim] = useState(SLOTS_FIM[SLOTS_INICIO.indexOf(inicioInicial)]);
  const [nome, setNome] = useState("");
  const [departamento, setDepartamento] = useState("");
  const [senha, setSenha] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [bookingsConflito, setBookingsConflito] = useState<Booking[]>(
    () => existingBookings ?? []
  );
  const [carregandoBookings, setCarregandoBookings] = useState(false);

  useEffect(() => {
    if (!open) return;
    const roomId = ROOMS.find((r) => r.name === sala)?.id;
    if (!roomId) return;
    let cancelado = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ativa o loading antes do fetch; mesmo padrão de grade/page.tsx.
    setCarregandoBookings(true);
    fetchBookings(roomId, [data])
      .then((resultado) => {
        if (cancelado) return;
        setBookingsConflito(resultado[data] ?? []);
      })
      .catch(() => {
        // Falha silenciosa na checagem antecipada; o POST continua validando no servidor.
      })
      .finally(() => {
        if (!cancelado) setCarregandoBookings(false);
      });
    return () => {
      cancelado = true;
    };
  }, [open, sala, data]);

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

  const validar = () => {
    if (isDataPassada(data)) return MSG_DATA_PASSADA;
    if (isPastToday(data, inicio)) return "Horário já passou no dia atual.";
    if (!nome.trim()) return "Nome é obrigatório";
    if (!departamento) return "Departamento é obrigatório";
    if (senha.trim().length < 4) return "A senha deve ter ao menos 4 caracteres.";
    if (fim <= inicio) return "Horário de fim deve ser posterior ao início";
    if (!isDataValida(data)) return "Data inválida. Use o formato YYYY-MM-DD.";
    const erroSlot = getSlotError(inicio, fim);
    if (erroSlot) return erroSlot;
    const erroAlmoco = getErroAlmocoSalaVerde(sala, inicio, fim);
    if (erroAlmoco) return erroAlmoco;
    if (conflitoAtual) return "Horário conflita com agendamento existente";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = validar();
    if (msg) {
      setErro(msg);
      return;
    }
    setErro(null);
    setLoading(true);
    try {
      const result = await onConfirm({
        sala,
        data,
        inicio,
        fim,
        nome,
        departamento,
        senha: senha.trim(),
      });
      if (result) {
        onClose();
      }
    } catch {
      // error is handled by parent via externalError
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose}>
      <ModalContent>
        <ModalHeader>Novo Agendamento</ModalHeader>
        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <ModalBody className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="sala-select" className="text-caption font-medium text-neutral-700">
                  Sala
                </label>
                <select
                  id="sala-select"
                  className={SELECT_CLASSES}
                  value={sala}
                  onChange={(e) => setSala(e.target.value)}
                >
                  {ROOMS.map((op) => (
                    <option key={op.name} value={op.name}>
                      {op.name}
                    </option>
                  ))}
                </select>
              </div>

              <Input
                label="Data"
                type="date"
                value={data}
                onChange={(e) => setData(e.target.value)}
                min={today}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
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
                  value={inicio}
                  onChange={(e) => {
                    const novoInicio = e.target.value;
                    setInicio(novoInicio);
                    const index = SLOTS_INICIO.indexOf(novoInicio);
                    const novoFim = SLOTS_FIM[index] ?? SLOTS_FIM[SLOTS_FIM.length - 1];
                    if (fim <= novoInicio) setFim(novoFim);
                  }}
                >
                  {slotsInicio.map((slot) => (
                    <option
                      key={slot.value}
                      value={slot.value}
                      disabled={!!slot.conflito || slot.almoco}
                      className={
                        slot.conflito || slot.almoco ? "opacity-50 cursor-not-allowed" : undefined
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

              <div className="flex flex-col gap-1.5">
                <label htmlFor="fim-select" className="text-caption font-medium text-neutral-700">
                  Horário fim
                </label>
                <select
                  id="fim-select"
                  className={SELECT_CLASSES}
                  value={fim}
                  onChange={(e) => setFim(e.target.value)}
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
                      onClick={() => targetFim && setFim(targetFim)}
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

            <Input
              label="Nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              autoComplete="name"
              required
            />

            <div>
              <DepartamentoCombobox
                id="departamento-select"
                value={departamento}
                onChange={setDepartamento}
                required
              />
            </div>

            <Input
              label="Senha para cancelar"
              type={mostrarSenha ? "text" : "password"}
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              maxLength={64}
              autoComplete="off"
              enterKeyHint="done"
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

            {erro && (
              <p id="error-message" className="text-tiny font-medium text-danger-700" role="alert">
                {erro}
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
          <ModalFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={loading}
              className="w-full sm:w-auto"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={loading || carregandoBookings || !!conflitoAtual}
              className="w-full sm:w-auto"
            >
              {loading ? "Carregando…" : "Confirmar"}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
