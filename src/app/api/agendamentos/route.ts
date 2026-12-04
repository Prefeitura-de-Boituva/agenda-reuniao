import {
  type Departamento,
  type Sala,
} from "@/lib/agendamentoOpcoes";
import { temConflito } from "@/lib/conflict";
import { respostaPublica } from "@/lib/agendamentos";
import {
  getErroCamposObrigatorios,
  getSlotError,
  isDataPassada,
  isPastToday,
  isSlotValido,
  MSG_DATA_PASSADA,
} from "@/lib/validations";
import { getErroAlmocoSalaVerde } from "@/lib/schedule";
import { db } from "@/prisma/db";
import {
  MSG_CONFLITO_HORARIO,
  categorizarErroDb,
  registrarErroDb,
} from "@/prisma/errors";
import type { Models } from "@/prisma/contract.d";
import { gerarHashSenha, normalizarSenha, erroDaSenha } from "@/lib/senhaCancelamento";

/**
 * `horaInicio`/`horaFim` são `varchar(5)` no contrato, o que o Prisma 8 expõe
 * como o tipo marcado `Varchar<5>`. A validação de formato (HH:MM e grade de
 * 30 min) já aconteceu antes; aqui só alinhamos o tipo com o contrato.
 */
const hora = (valor: string): Models.public_Agendamento["horaInicio"] =>
  valor as Models.public_Agendamento["horaInicio"];

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  const { nome, departamento, sala, data, horaInicio, horaFim, senha } = (body ?? {}) as Record<string, unknown>;

  if (
    typeof nome !== "string" ||
    typeof departamento !== "string" ||
    typeof sala !== "string" ||
    typeof data !== "string" ||
    typeof horaInicio !== "string" ||
    typeof horaFim !== "string"
  ) {
    return Response.json({ error: "Todos os campos são obrigatórios." }, { status: 400 });
  }

  // Complemento da checagem de tipos acima: rejeita string vazia ou composta
  // apenas por espaços, `data` fora de YYYY-MM-DD, horário fora de HH:MM e
  // horário fora da grade de 30 minutos da agenda. Roda depois do bloco acima
  // para que a mensagem "Todos os campos são obrigatórios." continue sendo a
  // resposta para campo ausente ou de tipo errado.
  const erroCampos = getErroCamposObrigatorios(body);
  if (erroCampos) {
    return Response.json({ error: erroCampos }, { status: 400 });
  }

  // A senha de cancelamento é obrigatória desde a criação: é o que impede
  // qualquer pessoa que veja a reserva na grade de apagá-la. Roda depois das
  // regras de formato, para as mensagens de data e horário não perderem a vez.
  const senhaNormalizada = typeof senha === "string" ? normalizarSenha(senha) : "";
  const erroSenha = erroDaSenha(senhaNormalizada);
  if (erroSenha) {
    return Response.json({ error: erroSenha }, { status: 400 });
  }

  // `getErroCamposObrigatorios` já garantiu que os valores pertencem aos enums
  // do contrato (caso contrário teria retornado 400 acima). Os casts abaixo
  // apenas alinham o tipo `string` com as uniões literais que o Prisma 8 exige.
  const salaValida = sala as Sala;
  const departamentoValido = departamento as Departamento;

  // RN16: bloqueia qualquer data de calendário anterior ao dia corrente.
  // Roda depois da validação de formato, então `data` já é YYYY-MM-DD válida.
  // A RN12 (abaixo) continua tratando apenas o horário passado no mesmo dia.
  if (isDataPassada(data)) {
    return Response.json({ error: MSG_DATA_PASSADA }, { status: 400 });
  }

  // RN12: horário já passado **no dia corrente**. A checagem é a mesma do
  // formulário (`isPastToday`), que lê o dia e a hora pelo relógio da agenda —
  // montá-la aqui com getters locais adiantava três horas num servidor UTC.
  if (isPastToday(data, horaInicio)) {
    return Response.json({ error: "Horário já passou no dia atual." }, { status: 400 });
  }

  const slotError = isSlotValido(horaInicio, horaFim)
    ? null
    : getSlotError(horaInicio, horaFim);
  if (slotError) {
    return Response.json({ error: slotError }, { status: 400 });
  }

  // Issue #86: a Sala Verde fica indisponível no almoço (11h–14h) por regra,
  // sem agendamento fantasma no banco. Defesa no servidor; a UI só antecipa.
  const erroAlmoco = getErroAlmocoSalaVerde(salaValida, horaInicio, horaFim);
  if (erroAlmoco) {
    return Response.json({ error: erroAlmoco }, { status: 400 });
  }

  const novoAgendamento = {
    id: crypto.randomUUID(),
    nome,
    departamento: departamentoValido,
    sala: salaValida,
    data,
    horaInicio: hora(horaInicio),
    horaFim: hora(horaFim),
    criadoEm: new Date().toISOString(),
    cancelamentoSenha: await gerarHashSenha(senhaNormalizada),
  };

  // Checagem de sobreposição e gravação no mesmo `try`: falha de
  // infraestrutura (banco fora do ar, `DATABASE_URL` ausente) não pode escapar
  // como exceção não tratada nem no `temConflito`, nem no `create`.
  try {
    const conflito = await temConflito(salaValida, data, horaInicio, horaFim);

    if (conflito) {
      return Response.json({ error: MSG_CONFLITO_HORARIO }, { status: 409 });
    }

    await db.orm.public.Agendamento.create(novoAgendamento);
  } catch (erro) {
    // A constraint `@@unique([sala, data, horaInicio])` é o desempate quando duas
    // requisições simultâneas passam juntas pelo `temConflito`: o perdedor
    // precisa responder 409, e não 500.
    if (categorizarErroDb(erro) === 'conflito') {
      return Response.json({ error: MSG_CONFLITO_HORARIO }, { status: 409 });
    }
    registrarErroDb(erro, 'POST /api/agendamentos');
    return Response.json(
      { error: "Erro interno ao criar agendamento." },
      { status: 500 }
    );
  }

  return Response.json(respostaPublica(novoAgendamento), { status: 201 });
}

export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const sala = (searchParams.get('sala') ?? '').trim();
  const data = (searchParams.get('data') ?? '').trim();

  if (!sala || !data) {
    return Response.json(
      { error: "Parâmetros 'sala' e 'data' são obrigatórios." },
      { status: 400 }
    );
  }

  try {
    // Prisma 8: `.orderBy` recebe um seletor e a coleção é resolvida com `.all()`.
    const agendamentos = await db.orm.public.Agendamento.where({
      sala: sala as Sala,
      data,
    })
      .orderBy((a) => a.horaInicio.asc())
      .all();
    return Response.json(agendamentos.map(respostaPublica), { status: 200 });
  } catch (erro) {
    registrarErroDb(erro, 'GET /api/agendamentos');
    return Response.json(
      { error: 'Erro interno ao buscar agendamentos.' },
      { status: 500 }
    );
  }
}
