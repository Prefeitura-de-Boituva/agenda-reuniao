import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Os instantes abaixo são UTC, mas descrevem o relógio de Boituva (UTC-3, sem
// horário de verão): `T10:00:00.000Z` é 07:00 na agenda. Nada depende do fuso
// do processo — as regras leem `src/lib/fuso.ts`.

/** Registro como a rota o grava no store. */
type AgendamentoRecord = {
  id: string;
  nome: string;
  departamento: string;
  sala: string;
  data: string;
  horaInicio: string;
  horaFim: string;
  criadoEm: string;
  cancelamentoSenha: string;
};

/**
 * Diferente de `rn12.test.ts`, aqui `@/lib/validations` NÃO é mockado: o
 * objetivo é exercitar a cadeia real de validações da rota.
 *
 * O store in-memory é substituído por um dublê que respeita o filtro
 * `{ sala, data }` e a cadeia `.where().orderBy()`, reproduzindo o contrato de
 * `src/lib/conflict.ts`.
 */
const { _store } = vi.hoisted(() => ({ _store: [] as AgendamentoRecord[] }));

vi.mock("@/prisma/db", () => ({
  db: {
    orm: {
      public: {
        _store,
        Agendamento: {
          where: vi.fn((filter: Record<string, unknown>) => {
            const matched = _store.filter((a) =>
              Object.entries(filter).every(
                ([key, value]) => (a as Record<string, unknown>)[key] === value
              )
            );
            return {
              // Prisma 8: `.orderBy(...)` devolve a coleção; `.all()` a resolve.
              orderBy: vi
                .fn()
                .mockReturnValue({ all: vi.fn().mockResolvedValue(matched) }),
              first: vi.fn().mockResolvedValue(matched[0] ?? null),
            };
          }),
          create: vi.fn(async (data: AgendamentoRecord) => {
            _store.push(data);
            return data;
          }),
        },
      },
    },
  },
}));

import { db } from "../../prisma/db";
import { POST } from "../../../src/app/api/agendamentos/route";

const bodyValido = {
  nome: "Maria Souza",
  departamento: "Secretaria Municipal Fazenda, Desenvolvimento Econômico e Finanças",
  sala: "Sala Azul",
  data: "2026-09-21", // futura: não cai na regra RN12
  horaInicio: "10:00",
  horaFim: "11:00",
  senha: "senha-da-maria",
};

const criarRequest = (body: unknown): Request =>
  new Request("http://localhost/api/agendamentos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const post = async (body: unknown) => {
  const response = await POST(criarRequest(body));
  return { status: response.status, json: await response.json() };
};

beforeEach(() => {
  _store.length = 0;
  vi.clearAllMocks();
  // Congela o relógio em uma data compatível com as fixtures (`2026-09-21`),
  // para que a RN16 não transforme os cenários de sucesso/conflito em "data
  // passada" com o passar do tempo. Usamos 07:00 para que os testes de janela
  // (ex.: início às 07:30) continuem exercitando `getSlotError`, e não a RN12.
  // Os testes da RN12 sobrescrevem o horário.
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-09-21T10:00:00.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("POST /api/agendamentos – criação", () => {
  describe("201 – sucesso", () => {
    it("cria o agendamento e devolve 201 com o id gerado", async () => {
      const { status, json } = await post(bodyValido);

      expect(status).toBe(201);
      expect(json.id).toEqual(expect.any(String));
      expect(json.id.length).toBeGreaterThan(0);
      expect(json).toMatchObject({
        nome: bodyValido.nome,
        departamento: bodyValido.departamento,
        sala: bodyValido.sala,
        data: bodyValido.data,
        horaInicio: bodyValido.horaInicio,
        horaFim: bodyValido.horaFim,
      });
      expect(json.criadoEm).toEqual(expect.any(String));
      expect(db.orm.public.Agendamento.create).toHaveBeenCalledTimes(1);
      // A senha é gravada como hash com salt e não volta em lugar nenhum.
      expect(_store[0].cancelamentoSenha).toMatch(/^scrypt\$/);
      expect(_store[0].cancelamentoSenha).not.toContain(bodyValido.senha);
      expect(JSON.stringify(json)).not.toMatch(/cancelamentoSenha|senha-da-maria/);
    });

    it("persiste exatamente um registro no store", async () => {
      await post(bodyValido);
      expect(_store).toHaveLength(1);
    });
  });

  describe("400 – corpo e campos inválidos", () => {
    it("rejeita JSON malformado", async () => {
      const { status, json } = await post("{ isto não é json");
      expect(status).toBe(400);
      expect(json.error).toBe("Corpo da requisição inválido.");
    });

    it("rejeita corpo que não é objeto", async () => {
      const { status } = await post("[]");
      expect(status).toBe(400);
    });

    it("rejeita senha ausente", async () => {
      const semSenha: Partial<typeof bodyValido> = { ...bodyValido };
      delete semSenha.senha;
      const { status, json } = await post(semSenha);

      expect(status).toBe(400);
      expect(json.error).toBe("A senha deve ter ao menos 4 caracteres.");
      expect(_store).toHaveLength(0);
    });

    it("rejeita senha mais curta que o mínimo depois de normalizada", async () => {
      // Três espaços ao redor não contam: a rota normaliza antes de medir.
      const { status, json } = await post({ ...bodyValido, senha: "  ab  " });

      expect(status).toBe(400);
      expect(json.error).toBe("A senha deve ter ao menos 4 caracteres.");
    });

    it("rejeita campo ausente com a mensagem original", async () => {
      const semNome: Partial<typeof bodyValido> = { ...bodyValido };
      delete semNome.nome;
      const { status, json } = await post(semNome);

      expect(status).toBe(400);
      // Mensagem preservada do bloco de checagem de tipos que já existia.
      expect(json.error).toBe("Todos os campos são obrigatórios.");
    });

    it("rejeita campo com tipo errado com a mensagem original", async () => {
      const { status, json } = await post({ ...bodyValido, sala: 42 });

      expect(status).toBe(400);
      expect(json.error).toBe("Todos os campos são obrigatórios.");
    });

    it.each([
      ["nome", "O campo nome é obrigatório."],
      ["departamento", "O campo departamento é obrigatório."],
      ["sala", "O campo sala é obrigatório."],
    ])("rejeita %s vazio", async (campo, mensagem) => {
      const { status, json } = await post({ ...bodyValido, [campo]: "" });

      expect(status).toBe(400);
      expect(json.error).toBe(mensagem);
    });

    it.each([["nome"], ["departamento"], ["sala"]])(
      "rejeita %s composto apenas por espaços",
      async (campo) => {
        const { status, json } = await post({ ...bodyValido, [campo]: "   " });

        expect(status).toBe(400);
        expect(json.error).toBe(`O campo ${campo} é obrigatório.`);
      }
    );

    it("rejeita data vazia", async () => {
      const { status, json } = await post({ ...bodyValido, data: "" });

      expect(status).toBe(400);
      expect(json.error).toBe("O campo data é obrigatório.");
    });

    it.each([
      ["20/09/2026"],
      ["2026-9-21"],
      ["20260921"],
      ["2026-13-01"],
      ["2026-02-30"],
    ])("rejeita data fora do formato YYYY-MM-DD: %s", async (data) => {
      const { status, json } = await post({ ...bodyValido, data });

      expect(status).toBe(400);
      expect(json.error).toBe("Data inválida. Use o formato YYYY-MM-DD.");
    });

    it("rejeita horário de início fora do formato HH:MM", async () => {
      const { status, json } = await post({ ...bodyValido, horaInicio: "7:00" });

      expect(status).toBe(400);
      expect(json.error).toBe("Horário de início inválido. Use o formato HH:MM.");
    });

    it("rejeita horário de fim fora do formato HH:MM", async () => {
      const { status, json } = await post({ ...bodyValido, horaFim: "11h00" });

      expect(status).toBe(400);
      expect(json.error).toBe("Horário de fim inválido. Use o formato HH:MM.");
    });

    it("rejeita hora acima de 23 e minuto acima de 59", async () => {
      const horaAlta = await post({ ...bodyValido, horaInicio: "25:00" });
      expect(horaAlta.json.error).toBe(
        "Horário de início inválido. Use o formato HH:MM."
      );

      const minutoAlto = await post({ ...bodyValido, horaFim: "11:75" });
      expect(minutoAlto.json.error).toBe(
        "Horário de fim inválido. Use o formato HH:MM."
      );
    });

    it("rejeita horário de início fora da grade de 30 minutos", async () => {
      const { status, json } = await post({
        ...bodyValido,
        horaInicio: "10:10",
        horaFim: "11:00",
      });

      expect(status).toBe(400);
      expect(json.error).toBe(
        "O horário de início deve estar alinhado em blocos de 30 minutos."
      );
    });

    it("rejeita horário de fim fora da grade de 30 minutos", async () => {
      const { status, json } = await post({
        ...bodyValido,
        horaInicio: "10:00",
        horaFim: "11:45",
      });

      expect(status).toBe(400);
      expect(json.error).toBe(
        "O horário de fim deve estar alinhado em blocos de 30 minutos."
      );
    });
  });

  describe("400 – janela, duração e ordem dos horários", () => {
    it("rejeita início antes de 08:00", async () => {
      const { status, json } = await post({
        ...bodyValido,
        horaInicio: "07:30",
        horaFim: "08:30",
      });

      expect(status).toBe(400);
      expect(json.error).toBe(
        "O horário de início deve estar entre 08:00 e 17:00."
      );
    });

    it("rejeita fim depois de 17:00", async () => {
      const { status, json } = await post({
        ...bodyValido,
        horaInicio: "16:00",
        horaFim: "17:30",
      });

      expect(status).toBe(400);
      expect(json.error).toBe(
        "O horário de fim deve estar entre 08:00 e 17:00."
      );
    });

    it("rejeita fim igual ao início", async () => {
      const { status, json } = await post({
        ...bodyValido,
        horaInicio: "10:00",
        horaFim: "10:00",
      });

      expect(status).toBe(400);
      expect(json.error).toBe(
        "O horário de fim deve ser posterior ao horário de início."
      );
    });

    it("rejeita fim anterior ao início", async () => {
      const { status, json } = await post({
        ...bodyValido,
        horaInicio: "11:00",
        horaFim: "10:00",
      });

      expect(status).toBe(400);
      expect(json.error).toBe(
        "O horário de fim deve ser posterior ao horário de início."
      );
    });

    it("aceita a menor duração alcançável na grade de 30 minutos", async () => {
      // Com a grade de 30 minutos e `fim > início`, o menor delta possível já é
      // 30 minutos. A regra de duração mínima (`isDuracaoMinima`) é, portanto,
      // inalcançável pela rota e é exercitada no nível unitário, em
      // `validations.test.ts` — ela só importa para o caminho que produz
      // horários em `:29` (grade de edição).
      const { status } = await post({
        ...bodyValido,
        horaInicio: "10:00",
        horaFim: "10:30",
      });

      expect(status).toBe(201);
    });
  });

  describe("400 – RN12: horário já passado no dia corrente", () => {
    it("rejeita início já decorrido hoje", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-09-21T17:00:00.000Z"));

      const { status, json } = await post({
        ...bodyValido,
        data: "2026-09-21",
        horaInicio: "13:00",
        horaFim: "14:00",
      });

      expect(status).toBe(400);
      expect(json.error).toBe("Horário já passou no dia atual.");
    });
  });

  describe("400 – RN16: data anterior ao dia atual", () => {
    it("rejeita ontem com a mensagem padronizada", async () => {
      const { status, json } = await post({
        ...bodyValido,
        data: "2026-09-20",
        horaInicio: "10:00",
        horaFim: "11:00",
      });

      expect(status).toBe(400);
      expect(json.error).toBe(
        "Erro 400: Não é possível agendar para uma data passada."
      );
      expect(_store).toHaveLength(0);
    });

    it("rejeita data anterior mesmo com horário ainda futuro no relógio", async () => {
      // RN16 é independente da RN12: a data é de ontem, mas o horário das 10h
      // ainda não "decorreu" no relógio congelado às 07h.
      const { status, json } = await post({
        ...bodyValido,
        data: "2026-09-20",
        horaInicio: "10:00",
        horaFim: "11:00",
      });

      expect(status).toBe(400);
      expect(json.error).toBe(
        "Erro 400: Não é possível agendar para uma data passada."
      );
    });

    it("continua aceitando hoje com horário futuro", async () => {
      const { status } = await post({
        ...bodyValido,
        data: "2026-09-21",
        horaInicio: "10:00",
        horaFim: "11:00",
      });

      expect(status).toBe(201);
    });

    it("continua aceitando amanhã", async () => {
      const { status } = await post({
        ...bodyValido,
        data: "2026-09-22",
        horaInicio: "08:00",
        horaFim: "09:00",
      });

      expect(status).toBe(201);
    });
  });

  describe("409 – conflito de horário", () => {
    const semear = async () => {
      await post(bodyValido); // 10:00–11:00 na Sala Azul
    };

    it("detecta sobreposição total", async () => {
      await semear();
      const { status, json } = await post(bodyValido);

      expect(status).toBe(409);
      expect(json.error).toBe("Horário conflita com agendamento existente");
    });

    it("detecta sobreposição parcial no fim", async () => {
      await semear();
      const { status, json } = await post({
        ...bodyValido,
        horaInicio: "10:30",
        horaFim: "11:30",
      });

      expect(status).toBe(409);
      expect(json.error).toBe("Horário conflita com agendamento existente");
    });

    it("detecta sobreposição parcial no início", async () => {
      await semear();
      const { status } = await post({
        ...bodyValido,
        horaInicio: "09:30",
        horaFim: "10:30",
      });

      expect(status).toBe(409);
    });

    it("detecta sobreposição quando o início coincide", async () => {
      await semear();
      const { status } = await post({
        ...bodyValido,
        horaInicio: "10:00",
        horaFim: "10:30",
      });

      expect(status).toBe(409);
    });

    it("detecta sobreposição quando o fim coincide", async () => {
      await semear();
      const { status } = await post({
        ...bodyValido,
        horaInicio: "10:30",
        horaFim: "11:00",
      });

      expect(status).toBe(409);
    });

    it("NÃO conflita em outra sala", async () => {
      await semear();
      const { status } = await post({
        ...bodyValido,
        sala: "Sala Verde",
        // Fora do almoço da Verde (11h–14h, issue #86) para medir só a sala.
        horaInicio: "09:00",
        horaFim: "10:00",
      });

      expect(status).toBe(201);
    });

    it("NÃO conflita em outra data", async () => {
      await semear();
      const { status } = await post({
        ...bodyValido,
        data: "2026-09-22",
        horaInicio: "10:30",
        horaFim: "11:30",
      });

      expect(status).toBe(201);
    });

    it("NÃO conflita em reservas consecutivas (RN13)", async () => {
      await semear();
      const { status } = await post({
        ...bodyValido,
        horaInicio: "11:00",
        horaFim: "12:00",
      });

      expect(status).toBe(201);
      expect(_store).toHaveLength(2);
    });

    it("não grava nada quando há conflito", async () => {
      await semear();
      await post(bodyValido);

      expect(_store).toHaveLength(1);
    });
  });

  describe("500 – falha de persistência", () => {
    it("devolve 500 e registra o erro quando o create falha", async () => {
      // `registrarErroDb` escreve no console; o spy mantém a saída da suíte
      // limpa e verifica que a falha não é mais engolida por um `catch {}`.
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
      (db.orm.public.Agendamento.create as unknown as ReturnType<typeof vi.fn>)
        .mockRejectedValueOnce(new Error("conexão recusada"));

      const { status, json } = await post(bodyValido);

      expect(status).toBe(500);
      expect(json.error).toBe("Erro interno ao criar agendamento.");
      expect(_store).toHaveLength(0);
      expect(consoleError).toHaveBeenCalledWith(
        expect.stringContaining("POST /api/agendamentos"),
        expect.any(Error)
      );
      consoleError.mockRestore();
    });

    it("devolve 500 quando a checagem de conflito não alcança o banco", async () => {
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
      // O `temConflito` agora divide o `try` do `create`: sem isso, a falha de
      // conexão escapava como exceção não tratada do handler.
      (db.orm.public.Agendamento.where as unknown as ReturnType<typeof vi.fn>)
        .mockImplementationOnce(() => {
          throw new Error("connection terminated");
        });

      const { status, json } = await post(bodyValido);

      expect(status).toBe(500);
      expect(json.error).toBe("Erro interno ao criar agendamento.");
      expect(_store).toHaveLength(0);
      consoleError.mockRestore();
    });
  });

  describe("409 – constraint @@unique do banco (corrida)", () => {
    /** Shape real registrado contra o Neon: `SqlQueryError` no topo, driver no `cause`. */
    const erroDeUnique = () => {
      const causa = Object.assign(
        new Error('duplicate key value violates unique constraint "agendamento_sala_data_horaInicio_key"'),
        { code: "23505" }
      );
      return Object.assign(
        new Error('duplicate key value violates unique constraint "agendamento_sala_data_horaInicio_key"', {
          cause: causa,
        }),
        { name: "SqlQueryError", kind: "sql_query", sqlState: "23505" }
      );
    };

    it("traduz a violação da constraint na mesma mensagem de conflito", async () => {
      // Simula as duas requisições que passaram juntas pelo `temConflito` e
      // disputaram o slot no INSERT.
      (db.orm.public.Agendamento.create as unknown as ReturnType<typeof vi.fn>)
        .mockRejectedValueOnce(erroDeUnique());

      const { status, json } = await post(bodyValido);

      expect(status).toBe(409);
      expect(json.error).toBe("Horário conflita com agendamento existente");
      expect(_store).toHaveLength(0);
    });

    it("não vaza o texto nem o detalhe do driver na resposta", async () => {
      (db.orm.public.Agendamento.create as unknown as ReturnType<typeof vi.fn>)
        .mockRejectedValueOnce(erroDeUnique());

      const { json } = await post(bodyValido);

      expect(JSON.stringify(json)).not.toMatch(/23505|SqlQueryError|duplicate key/);
    });
  });

  describe("400 – almoço da Sala Verde 11h–14h (#86)", () => {
    const MSG =
      "Indisponível para agendamento: a Sala Verde não está disponível entre 11h e 14h devido ao horário de almoço.";

    it("bloqueia reserva inteiramente dentro do almoço", async () => {
      const { status, json } = await post({
        ...bodyValido,
        sala: "Sala Verde",
        horaInicio: "12:00",
        horaFim: "13:00",
      });

      expect(status).toBe(400);
      expect(json.error).toBe(MSG);
      expect(_store).toHaveLength(0);
    });

    it("bloqueia reserva que só invade o almoço no fim", async () => {
      const { status } = await post({
        ...bodyValido,
        sala: "Sala Verde",
        horaInicio: "10:30",
        horaFim: "12:00",
      });
      expect(status).toBe(400);
    });

    it("permite terminar exatamente às 11:00", async () => {
      const { status } = await post({
        ...bodyValido,
        sala: "Sala Verde",
        horaInicio: "10:30",
        horaFim: "11:00",
      });
      expect(status).toBe(201);
    });

    it("permite começar exatamente às 14:00", async () => {
      const { status } = await post({
        ...bodyValido,
        sala: "Sala Verde",
        horaInicio: "14:00",
        horaFim: "14:30",
      });
      expect(status).toBe(201);
    });

    it("não se aplica às demais salas no almoço", async () => {
      const { status } = await post({
        ...bodyValido,
        sala: "Sala Amarela",
        horaInicio: "12:00",
        horaFim: "13:00",
      });
      expect(status).toBe(201);
    });
  });

  describe("201 – departamentos novos (#86)", () => {
    it.each(["Dívida Ativa", "Comitê"])("aceita %s", async (departamento) => {
      const { status } = await post({ ...bodyValido, departamento });
      expect(status).toBe(201);
      expect(_store[0].departamento).toBe(departamento);
    });
  });

  describe("departamentos renomeados e secretarias novas (#88)", () => {
    it.each([
      "Secretaria Municipal de Governo e Planejamento Estratégico",
      "Secretaria Municipal de Administração, Gestão e Equipamentos Públicos",
      "Secretaria Municipal de Assistência Social, Cidadania e Inclusão",
      "Secretaria Municipal de Cultura e Economia Criativa",
      "Secretaria Municipal da Educação",
      "Secretaria Municipal de Esportes",
      "Secretaria de Meio Ambiente, Parques e Bem-Estar Animal",
      "Secretaria Municipal de Comunicação",
      "Secretaria Municipal de Saúde",
      "Secretaria Municipal de Serviços",
      "Secretaria Municipal de Segurança Pública",
      "Secretaria Municipal de Trânsito e Mobilidade Urbana",
    ])("aceita %s", async (departamento) => {
      const { status } = await post({ ...bodyValido, departamento });
      expect(status).toBe(201);
      expect(_store[0].departamento).toBe(departamento);
    });

    it.each([
      "Secretaria Municipal Governo e Planejamento Estratégico",
      "Secretaria Municipal Administração, Gestão e Equipe Públicos",
    ])("rejeita o nome antigo %s", async (departamento) => {
      const { status, json } = await post({ ...bodyValido, departamento });
      expect(status).toBe(400);
      expect(json.error).toBe("Departamento inválido.");
    });
  });
});
