/// <reference types="cypress" />

/**
 * Issue #83: a home pré-renderizada carregava a data do dia do build para quem
 * acessava pela primeira vez. A data exibida deve ser sempre o dia do acesso,
 * no fuso da agenda, e o link da grade deve apontar para ele.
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

  it("mostra o dia do acesso no seletor de data", () => {
    cy.get("#date-selector-input").should("have.value", hoje);
  });

  it("aponta o link da grade para o dia do acesso", () => {
    cy.get(`a[href*="/grade?date=${hoje}"]`).should("exist");
  });

  it("exibe o dia atual por extenso junto ao seletor", () => {
    cy.get("#date-selector-input")
      .parent()
      .find("span")
      .last()
      .should("not.be.empty")
      .and("contain", String(new Date(hoje + "T12:00:00").getFullYear()));
  });
});
