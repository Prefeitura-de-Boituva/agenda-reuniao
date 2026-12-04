import { useEffect, useMemo, useState } from "react";
import {
  Modal,
  ModalHeader,
  ModalBody,
  ModalFooter,
  ModalContent,
  Input,
  Button,
} from "@/components/ui";
import { DEPARTAMENTOS } from "@/lib/agendamentoOpcoes";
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
  // `toISODate` usa os getters locais; `toISOString()` (UTC) fazia o `min`
  // apontar para o dia seguinte entre 21h e 24h em fusos negativos como UTC-3.
  const today = toISODate(new Date());
  // Sala pausada fora de ROOMS fica fora do select (ver salas pausadas em rooms.ts).
  const [sala, setSala] = useState(salaInicial ?? ROOMS[0].name);
  const [data, setData] = useState(dataInicial ?? today);
  // Vindo de um slot livre da grade, o início precisa ser o horário clicado;
  // sem isso o usuário era obrigado a escolher o horário de novo.
  const inicioInicial =
    horarioInicial && SLOTS_INICIO.includes(horarioInicial)
      ? horarioInicial
      : SLOTS_INICIO[0];
  const [inicio, setInicio] = useState(inicioInicial);
  const [fim, setFim] = useState(SLOTS_FIM[SLOTS_INICIO.indexOf(inicioInicial)]);
  const [nome, setNome] = useState("");
  const [departamento, setDepartamento] = useState("");
  const [senha, setSenha] = useState("");
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // Seed instantâneo com o que a grade já buscou; o effect abaixo revalida
  // contra o servidor sempre que sala ou data mudam.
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
    fetchBookings(roomId, [data]).then((resultado) => {
      if (cancelado) return;
      setBookingsConflito(resultado[data] ?? []);
      setCarregandoBookings(false);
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

  const validar = () => {
    if (isDataPassada(data)) return MSG_DATA_PASSADA;
    if (isPastToday(data, inicio)) return "Horário já passou no dia atual.";
    if (!nome.trim()) return "Nome é obrigatório";
    if (!departamento) return "Departamento é obrigatório";
    // O servidor normaliza a senha antes de medir; a checagem aqui só evita uma
    // ida e volta na API para o caso óbvio de senha curta.
    if (senha.trim().length < 4) return "A senha deve ter ao menos 4 caracteres.";
    if (fim <= inicio) return "Horário de fim deve ser posterior ao início";
    // Complemento das verificações acima: reaproveita as mesmas funções usadas
    // no endpoint (janela 08:00–17:00, duração mínima e fim > início) para que
    // o formulário e a API falhem com as mesmas mensagens.
    if (!isDataValida(data)) return "Data inválida. Use o formato YYYY-MM-DD.";
    const erroSlot = getSlotError(inicio, fim);
    if (erroSlot) return erroSlot;
    // Issue #86: almoço da Sala Verde (11h–14h), mesma regra e mensagem da API.
    const erroAlmoco = getErroAlmocoSalaVerde(sala, inicio, fim);
    if (erroAlmoco) return erroAlmoco;
    // Guarda extra: o botão já fica desabilitado em conflito, mas o submit
    // implícito (Enter num campo) não deve passar. Mesma mensagem do 409 da API.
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
      const result = await onConfirm({ sala, data, inicio, fim, nome, departamento, senha: senha.trim() });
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
        <form onSubmit={handleSubmit} noValidate>
          <ModalBody className="flex flex-col gap-4">
            <div>
              <label htmlFor="sala-select" className="text-caption font-medium text-neutral-700">
                Sala
              </label>
              <select
                id="sala-select"
                className="flex h-10 w-full rounded-lg border bg-white px-3 text-body text-neutral-900 focus:outline-none focus:ring-2 focus:border-primary focus:ring-primary-100"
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

            <div>
              <label htmlFor="inicio-select" className="text-caption font-medium text-neutral-700">
                Horário início
              </label>
              <select
                id="inicio-select"
                className="flex h-10 w-full rounded-lg border bg-white px-3 text-body text-neutral-900 focus:outline-none focus:ring-2 focus:border-primary focus:ring-primary-100"
                value={inicio}
                onChange={(e) => {
                  const novoInicio = e.target.value;
                  setInicio(novoInicio);
                  // Mantém o fim sempre posterior ao início; se o início passou
                  // do fim atual, alinha o fim ao próximo bloco de 30 min.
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
                    className={slot.conflito || slot.almoco ? "opacity-50 cursor-not-allowed" : undefined}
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

            <div>
              <label htmlFor="fim-select" className="text-caption font-medium text-neutral-700">
                Horário fim
              </label>
              <select
                id="fim-select"
                className="flex h-10 w-full rounded-lg border bg-white px-3 text-body text-neutral-900 focus:outline-none focus:ring-2 focus:border-primary focus:ring-primary-100"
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
                      className={slot.conflito || slot.almoco ? "opacity-50 cursor-not-allowed" : undefined}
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

            {carregandoBookings && (
              <p className="text-tiny text-neutral-500">Verificando disponibilidade…</p>
            )}
            {conflitoAtual && (
              <p className="text-tiny font-medium text-danger-700" role="alert">
                Conflito de horário com o agendamento de {conflitoAtual.name} (
                {conflitoAtual.department}) das {conflitoAtual.startTime} às{" "}
                {conflitoAtual.endTime}.
              </p>
            )}

            <Input label="Nome" value={nome} onChange={(e) => setNome(e.target.value)} required />

            <div>
              <label htmlFor="departamento-select" className="text-caption font-medium text-neutral-700">
                Departamento
              </label>
              <select
                id="departamento-select"
                className="flex h-10 w-full rounded-lg border bg-white px-3 text-body text-neutral-900 focus:outline-none focus:ring-2 focus:border-primary focus:ring-primary-100"
                value={departamento}
                onChange={(e) => setDepartamento(e.target.value)}
              >
                <option value="" disabled hidden>Selecione o departamento</option>
                {DEPARTAMENTOS.map((op) => (
                  <option key={op} value={op}>
                    {op}
                  </option>
                ))}
              </select>
            </div>

            <Input
              label="Senha para cancelar"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              maxLength={64}
              autoComplete="off"
              helperText="Guarde esta senha: é ela que autoriza o cancelamento da reserva."
              required
            />

{erro && (
          <p id="error-message" className="text-tiny text-danger-700" role="alert">
            {erro}
          </p>
        )}
        {externalError && (
          <p id="external-error-message" className="text-tiny text-danger-700" role="alert">
            {externalError}
          </p>
        )}
          </ModalBody>
          <ModalFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
              Cancelar
            </Button>
            <Button type="submit" disabled={loading || carregandoBookings || !!conflitoAtual}>
              {loading ? "Carregando…" : "Confirmar"}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}