/// <reference types="cypress" />

/**
 * Edição de agendamento pela grade mobile.
 *
 * Na visão mobile (< md), a grade exibe a faixa horizontal de dias (Day Strip)
 * respeitando `?date=` da URL. Tocar no bloco ocupado abre o Bottom Sheet de
 * detalhes da reserva, com ações claras de Editar e Cancelar.
 */

const SALA = "Sala Verde";
const ROOM_ID = "sala-verde";
const DEPARTAMENTO =
  "Secretaria Municipal Fazenda, Desenvolvimento Econômico e Finanças";
const SENHA = "senha-de-teste";
const NOME = "Teste Edicao Mobile";
const NOME_EDITADO = "Teste Edicao Mobile OK";

function paraISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function proximaDataUtilISO(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  while (d.getDay() === 0 || d.getDay() === 6) {
    d.setDate(d.getDate() + 1);
  }
  return paraISO(d);
}

const data = proximaDataUtilISO();

function limparDia() {
  return cy
    .request({
      url: `/api/agendamentos?sala=${encodeURIComponent(SALA)}&data=${data}`,
      failOnStatusCode: false,
    })
    .then((res) => {
      const agendamentos = res.body as Array<{ id: string }>;
      if (!Array.isArray(agendamentos)) return;
      agendamentos.forEach((agendamento) => {
        cy.request({
          method: "DELETE",
          url: `/api/agendamentos/${agendamento.id}`,
          body: { senha: SENHA, departamento: DEPARTAMENTO },
          failOnStatusCode: false,
        });
      });
    });
}

describe("Edição de agendamento no celular", () => {
  beforeEach(() => {
    limparDia();
    cy.request({
      method: "POST",
      url: "/api/agendamentos",
      body: {
        nome: NOME,
        departamento: DEPARTAMENTO,
        sala: SALA,
        data,
        horaInicio: "15:30",
        horaFim: "16:00",
        senha: SENHA,
      },
    }).its("status");
  });

  afterEach(limparDia);

  it("abre o Sheet de detalhes ao tocar no bloco ocupado e grava a edição na API", () => {
    cy.viewport(390, 844);
    cy.intercept("PUT", "/api/agendamentos/*").as("editar");

    cy.visit(`/grade?date=${data}&room=${ROOM_ID}`);
    cy.get("section[aria-label='Grade de horários por dia']").should("be.visible");

    // O Day Strip já abre diretamente no dia de `?date=`; rola o painel encapsulado até o horário das 15:30.
    cy.get(`[aria-label^="Ver agendamento de ${NOME}"]`)
      .scrollIntoView()
      .should("be.visible")
      .click();

    cy.get("[role='dialog']").should("contain.text", "Detalhes da Reserva");
    cy.get(`[aria-label^="Editar agendamento de ${NOME}"]`).click();

    cy.get("[role='dialog']").should("contain.text", "Editar Agendamento");
    cy.get("[role='dialog']")
      .contains("label", "Nome")
      .invoke("attr", "for")
      .then((id) => cy.get(`[id="${id}"]`).clear().type(NOME_EDITADO));
    // Issue #95: a edição exige a senha cadastrada na criação da reserva.
    cy.get("[role='dialog']")
      .contains("label", "Senha para editar")
      .invoke("attr", "for")
      .then((id) => cy.get(`[id="${id}"]`).type(SENHA));
    cy.get("[role='dialog']").contains("button", "Salvar").click();

    cy.wait("@editar").its("response.statusCode").should("eq", 200);
    cy.get(`[aria-label^="Ver agendamento de ${NOME_EDITADO}"]`).should("exist");

    // A edição sobrevive ao reload: gravou no banco.
    cy.reload();
    cy.get("section[aria-label='Grade de horários por dia']").should("be.visible");
    cy.get(`[aria-label^="Ver agendamento de ${NOME_EDITADO}"]`)
      .scrollIntoView()
      .should("be.visible");
  });
});

export {};
