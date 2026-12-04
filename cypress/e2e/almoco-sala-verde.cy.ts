/// <reference types="cypress" />

/**
 * Issue #86 — almoço da Sala Verde (11h–14h) e selection de departamento.
 *
 * O bloqueio é regra de validação (sem agendamento fantasma no banco): a API
 * responde 400 com a mensagem, e os dois modais antecipam a mesma regra na UI.
 * Só é permitido terminar às 11:00 ou começar às 14:00.
 *
 * As reservas são semeadas no próximo dia útil (sempre futuro para a RN12) e
 * limpas por DELETE com a senha, como nas specs de edição existentes.
 */

const SALA_VERDE = "Sala Verde";
const SALA_AMARELA = "Sala Amarela";
const ROOM_ID = "sala-verde";
const DEPARTAMENTO =
  "Secretaria Municipal Fazenda, Desenvolvimento Econômico e Finanças";
const COMITE = "Comitê";
const SENHA = "senha-de-teste";
const MSG_ALMOCO =
  "Indisponível para agendamento: a Sala Verde não está disponível entre 11h e 14h devido ao horário de almoço.";

function paraISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function proximoDiaUtilISO(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  while (d.getDay() === 0 || d.getDay() === 6) {
    d.setDate(d.getDate() + 1);
  }
  return paraISO(d);
}

const data = proximoDiaUtilISO();

function semear(body: Record<string, unknown>): void {
  cy.request({ method: "POST", url: "/api/agendamentos", body, failOnStatusCode: false });
}

function limparSala(sala: string, departamento: string): void {
  cy.request({
    url: `/api/agendamentos?sala=${encodeURIComponent(sala)}&data=${data}`,
    failOnStatusCode: false,
  }).then((res) => {
    const agendamentos = res.body as Array<{ id: string }>;
    if (!Array.isArray(agendamentos)) return;
    agendamentos.forEach((agendamento) => {
      cy.request({
        method: "DELETE",
        url: `/api/agendamentos/${agendamento.id}`,
        body: { senha: SENHA, departamento },
        failOnStatusCode: false,
      });
    });
  });
}

describe("API — almoço da Sala Verde (#86)", () => {
  afterEach(() => {
    limparSala(SALA_VERDE, DEPARTAMENTO);
    limparSala(SALA_AMARELA, DEPARTAMENTO);
  });

  it("400 com a mensagem na Verde 12:00–13:00, sem gravar", () => {
    semear({
      nome: "Teste Almoco 86",
      departamento: DEPARTAMENTO,
      sala: SALA_VERDE,
      data,
      horaInicio: "12:00",
      horaFim: "13:00",
      senha: SENHA,
    });

    cy.request({
      method: "POST",
      url: "/api/agendamentos",
      body: {
        nome: "Teste Almoco 86",
        departamento: DEPARTAMENTO,
        sala: SALA_VERDE,
        data,
        horaInicio: "12:00",
        horaFim: "13:00",
        senha: SENHA,
      },
      failOnStatusCode: false,
    }).then((res) => {
      expect(res.status).to.eq(400);
      expect(res.body.error).to.eq(MSG_ALMOCO);
    });
  });

  it("201 na Verde começando exatamente às 14:00 (read-back)", () => {
    cy.request({
      method: "POST",
      url: "/api/agendamentos",
      body: {
        nome: "Teste Almoco 86 Tarde",
        departamento: DEPARTAMENTO,
        sala: SALA_VERDE,
        data,
        horaInicio: "14:00",
        horaFim: "14:30",
        senha: SENHA,
      },
    })
      .its("status")
      .should("eq", 201);

    cy.request(`/api/agendamentos?sala=${encodeURIComponent(SALA_VERDE)}&data=${data}`).then(
      (res) => {
        expect(JSON.stringify(res.body)).to.include("Teste Almoco 86 Tarde");
      }
    );
  });

  it("201 na Amarela 12:00–13:00 (regra só se aplica à Verde)", () => {
    cy.request({
      method: "POST",
      url: "/api/agendamentos",
      body: {
        nome: "Teste Almoco 86 Amarela",
        departamento: DEPARTAMENTO,
        sala: SALA_AMARELA,
        data,
        horaInicio: "12:00",
        horaFim: "13:00",
        senha: SENHA,
      },
    })
      .its("status")
      .should("eq", 201);
  });

  it("201 com os departamentos novos Dívida Ativa e Comitê", () => {
    cy.request({
      method: "POST",
      url: "/api/agendamentos",
      body: {
        nome: "Teste Dept 86 Comitê",
        departamento: COMITE,
        sala: SALA_VERDE,
        data,
        horaInicio: "14:00",
        horaFim: "14:30",
        senha: SENHA,
      },
    })
      .its("status")
      .should("eq", 201);

    cy.request({
      method: "POST",
      url: "/api/agendamentos",
      body: {
        nome: "Teste Dept 86 Divida",
        departamento: "Dívida Ativa",
        sala: SALA_AMARELA,
        data,
        horaInicio: "15:00",
        horaFim: "15:30",
        senha: SENHA,
      },
    })
      .its("status")
      .should("eq", 201);
  });
});

describe("UI — Novo Agendamento marca o almoço da Verde", () => {
  beforeEach(() => {
    cy.viewport(1280, 900);
    cy.visit(`/grade?date=${data}&room=${ROOM_ID}`);
    cy.get('[aria-label="Grade de horários da semana"]').should("be.visible");
    cy.wait(1000);
    cy.contains("Novo agendamento").click();
    cy.get("[role='dialog']").should("be.visible");
  });

  it("desabilita e marca '(Almoço)' os inícios que invadem 11h–14h na Verde", () => {
    cy.get("[role='dialog'] #sala-select").select(SALA_VERDE);
    // O date do modal já vem de ?date= (dia útil futuro).
    cy.get("[role='dialog'] #inicio-select option[value='12:00']")
      .should("be.disabled")
      .and("contain.text", "(Almoço)");
    cy.get("[role='dialog'] #inicio-select option[value='13:30']")
      .should("be.disabled")
      .and("contain.text", "(Almoço)");
    // Limites: 10:30 termina às 11:00; 14:00 começa depois do almoço.
    cy.get("[role='dialog'] #inicio-select option[value='10:30']").should("not.be.disabled");
    cy.get("[role='dialog'] #inicio-select option[value='14:00']").should("not.be.disabled");
  });

  it("não marca nada na Amarela", () => {
    cy.get("[role='dialog'] #sala-select").select(SALA_AMARELA);
    cy.get("[role='dialog'] #inicio-select option[value='12:00']").should(
      "not.be.disabled"
    );
  });
});

describe("UI — Edição: bloqueio de almoço e selection de departamento", () => {
  const NOME = "Teste Edicao Almoco 86";

  beforeEach(() => {
    cy.viewport(1280, 900);
    limparSala(SALA_VERDE, DEPARTAMENTO);
    limparSala(SALA_VERDE, COMITE);
    semear({
      nome: NOME,
      departamento: DEPARTAMENTO,
      sala: SALA_VERDE,
      data,
      horaInicio: "09:00",
      horaFim: "10:00",
      senha: SENHA,
    });

    cy.intercept("PUT", "/api/agendamentos/*").as("editar");
    cy.visit(`/grade?date=${data}&room=${ROOM_ID}`);
    cy.get('[aria-label="Grade de horários da semana"]').should("be.visible");
    cy.wait(1000);
    // Na grade desktop (única visível neste viewport) o lápis tem o label
    // fixo "Editar agendamento" e mora dentro da célula da reserva; o label
    // com o nome só existe na seção mobile (md:hidden).
    cy.get(`[aria-label^="Cancelar agendamento de ${NOME}"]`)
      .filter(":visible")
      .first()
      .find('[aria-label="Editar agendamento"]')
      .click();
    cy.get("[role='dialog']").should("be.visible");
  });

  afterEach(() => {
    limparSala(SALA_VERDE, DEPARTAMENTO);
    limparSala(SALA_VERDE, COMITE);
  });

  it("mostra a mensagem e desabilita o Salvar ao mover para 12:00, sem PUT", () => {
    cy.get("[role='dialog'] #horario-inicio").select("12:00");

    cy.get("[role='dialog'] [role='alert']").should("contain.text", MSG_ALMOCO);
    cy.contains("button", "Salvar").should("be.disabled");
    cy.get("@editar.all").should("have.length", 0);
  });

  it("tem combobox pesquisável de departamento e grava a troca", () => {
    // Combobox (#88): focar abre a lista; sem busca ela mostra todas as opções.
    cy.get("[role='dialog'] #departamento-select").click();
    cy.get("[role='dialog'] [role='listbox']").should("be.visible");
    cy.get("[role='dialog'] [role='option']").should("contain.text", COMITE);
    cy.get("[role='dialog'] [role='option']").should("contain.text", "Dívida Ativa");

    // Busca filtra sem diferenciar acentos: "comite" → "Comitê".
    cy.get("[role='dialog'] #departamento-select").type("comite");
    cy.get("[role='dialog'] [role='option']").should("have.length", 1);
    cy.get("[role='dialog'] [role='option']").first().click();
    cy.get("[role='dialog'] #departamento-select").should("have.value", COMITE);

    cy.contains("button", "Salvar").click();
    cy.wait("@editar").its("response.statusCode").should("eq", 200);

    // Read-back no banco: a edição gravou o departamento novo de verdade.
    cy.request(`/api/agendamentos?sala=${encodeURIComponent(SALA_VERDE)}&data=${data}`).then(
      (res) => {
        const alvo = (res.body as Array<Record<string, unknown>>).find(
          (a) => a.nome === NOME
        );
        expect(alvo?.departamento).to.eq(COMITE);
      }
    );
  });
});

export {};
