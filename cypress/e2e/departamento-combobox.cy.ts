/// <reference types="cypress" />

describe("Departamento pesquisável", () => {
  it("filtra a listagem completa e envia uma divisão ao criar agendamento", () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const date = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
    }).format(tomorrow);
    const departamento = "SAGEP-AGS-DCCM-DA - Divisão de Almoxarifado";

    cy.intercept("GET", "/api/agendamentos*", { statusCode: 200, body: [] });
    cy.intercept("POST", "/api/agendamentos", (request) => {
      expect(request.body.departamento).to.equal(departamento);
      request.reply({ statusCode: 201, body: { id: "agendamento-de-teste" } });
    }).as("createBooking");

    cy.visit("/grade");
    cy.contains("button", "Novo agendamento").click();
    cy.get('input[type="date"]').clear().type(date);
    cy.get('input[role="combobox"][aria-label="Departamento"]')
      .type("Almoxarifado");
    cy.get('[role="option"]').should("have.length", 1).click();
    cy.contains("label", "Nome").parent().find("input").type("Reserva de teste da divisão");
    cy.contains("label", "Senha para cancelar").parent().find("input").type("senha-teste");
    cy.contains("button", "Agendar").click();
    cy.wait("@createBooking");
    cy.contains("Sua reunião foi agendada!").should("exist");
  });
});
