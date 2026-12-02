describe("RN12 – bloqueio de agendamento em horário passado (UI)", () => {
  // O botão já vem do HTML pré-renderizado, mas no primeiro `next dev` do rota
  // o clique pode chegar antes de o React anexar os handlers e não abrir nada;
  // repete até o diálogo existir, sem clicar de novo quando ele já está aberto.
  function abrirModalAteHidratar() {
    const tentar = (restantes: number) => {
      cy.get("body").then(($b) => {
        if ($b.find("[role='dialog']").length) return;
        expect(restantes, "tentativas para abrir o modal").to.be.greaterThan(0);
        cy.contains("Novo agendamento").click();
        cy.wait(250);
        tentar(restantes - 1);
      });
    };
    tentar(6);
  }

  it("a modal Novo Agendamento impede a submissão de horário já passado no dia atual", () => {
    cy.intercept("POST", "/api/agendamentos").as("createBooking");

    cy.visit("/grade");
    abrirModalAteHidratar();
    cy.get("[role='dialog']").should("be.visible");

    // Preenche os campos obrigatórios (Nome e Senha) para a validação nativa do
    // HTML (required) não bloquear o submit antes de o código React rodar.
    cy.get("[role='dialog']").within(() => {
      cy.contains("label", "Nome")
        .invoke("attr", "for")
        .then((id) => cy.get(`[id="${id}"]`).type("Usuário teste RN12"));
      cy.contains("label", "Senha para cancelar")
        .invoke("attr", "for")
        .then((id) => cy.get(`[id="${id}"]`).type("senha-de-teste"));
    });

    // Congela apenas o Date do navegador às 20h do dia atual: assim todos os
    // slots da grade (08:00–16:30) já terão passado. setHours(20) mantém a
    // mesma data local de hoje (fuso-alvo do projeto: UTC-3).
    const fakedNow = new Date();
    fakedNow.setHours(20, 0, 0, 0);
    cy.clock(fakedNow, ["Date"]);

    cy.get("[role='dialog']").within(() => {
      cy.get("#inicio-select").should("have.value", "08:00");
      cy.get("button[type='submit']").click();
    });

    // A UI bloqueia antes de chamar a API e exibe a mensagem
    cy.get("#error-message").should("contain", "Horário já passou no dia atual.");
    cy.get("@createBooking.all").should("have.length", 0);
  });
});