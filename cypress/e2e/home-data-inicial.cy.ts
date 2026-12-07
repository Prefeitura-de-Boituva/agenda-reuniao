/// <reference types="cypress" />

/**
 * Issue #83: a home pré-renderizada carregava a data do dia do build para quem
 * acessava pela primeira vez. A data selecionada na faixa "Dias da semana" deve
 * ser sempre o dia do acesso (ou próximo dia útil em fim de semana), no fuso
 * da agenda, e o link da grade deve apontar para ele.
 */

function hojeNaAgenda(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
}

const hoje = hojeNaAgenda();

describe("Data inicial da tela de início", () => {
  beforeEach(() => {
    cy.visit("/");
  });

  it("mostra o dia do acesso selecionado na faixa de dias da semana", () => {
    cy.get("[role='tablist'][aria-label='Dias da semana'] [role='tab'][aria-selected='true']")
      .should("have.attr", "data-date", hoje);
  });

  it("aponta o link da grade para o dia do acesso", () => {
    cy.get(`a[href*="/grade?date=${hoje}"]`).should("exist");
  });

  it("exibe o dia atual por extenso junto à faixa de dias", () => {
    cy.get("[data-testid='home-selected-date']")
      .should("not.be.empty")
      .and("contain", String(new Date(hoje + "T12:00:00").getFullYear()));
  });
});
