// O clique pode cair antes da hidratação do React e não ter efeito;
// repete até o alvo montar, sem clicar de novo quando já está aberto.
function repetirAte(condicao: string, clique: () => void, rotulo: string) {
  const tentar = (restantes: number) => {
    cy.get("body").then(($body) => {
      if ($body.find(condicao).length > 0) return;
      expect(restantes, rotulo).to.be.greaterThan(0);
      clique();
      cy.wait(250);
      tentar(restantes - 1);
    });
  };
  tentar(6);
  cy.get(condicao).should("be.visible");
}

describe("Responsividade e Acessibilidade", () => {
  const viewports = [
    { name: "Mobile 320px", width: 320, height: 568 },
    { name: "Mobile 375px", width: 375, height: 667 },
    { name: "Mobile 390px", width: 390, height: 844 },
    { name: "Tablet 768px", width: 768, height: 1024 },
    { name: "Desktop 1024px", width: 1024, height: 768 },
    { name: "Desktop 1440px", width: 1440, height: 900 },
  ];

  viewports.forEach(({ name, width, height }) => {
    describe(name, () => {
      beforeEach(() => {
        cy.viewport(width, height);
        cy.visit("/");
      });

      it("deve carregar a pagina sem erros e sem overflow horizontal", () => {
        cy.get("body").should("be.visible");
        cy.window().then((win) => {
          expect(win.document.documentElement.scrollWidth).to.be.at.most(width + 1);
        });
      });

      it("header e navegacao estao visiveis conforme o breakpoint", () => {
        cy.get("header").should("be.visible");
        cy.get("header a").should("have.attr", "href");
        if (width < 768) {
          cy.get("nav[aria-label='Navegação mobile']").should("be.visible");
          cy.get("nav[aria-label='Navegação mobile'] a[aria-current='page']").should("exist");
          cy.get("[data-testid='mobile-agendar-fab']").should("be.visible");
          cy.get("nav[aria-label='Navegação principal']").should("not.be.visible");
        } else {
          cy.get("nav[aria-label='Navegação principal']").should("be.visible");
          cy.get("nav[aria-label='Navegação mobile']").should("not.be.visible");
          cy.get("[data-testid='mobile-agendar-fab']").should("not.be.visible");
        }
      });

      it("grade de horarios esta legivel", () => {
        cy.visit("/grade");
        if (width < 768) {
          cy.get("section[aria-label='Grade de horários por dia']").should("be.visible");
          cy.get("[role='tablist'][aria-label='Dias da semana'] [role='tab']").should(
            "have.length",
            5
          );
          cy.get("[data-testid='desktop-table-container']").should("not.be.visible");
        } else {
          cy.get("table").should("be.visible");
          cy.get("[data-testid='desktop-table-container']").then(($wrapper) => {
            expect($wrapper[0].getBoundingClientRect().width).to.be.at.most(width + 1);
          });
          cy.get("section[aria-label='Grade de horários por dia']").should("not.be.visible");
        }
        cy.window().then((win) => {
          expect(win.document.documentElement.scrollWidth).to.be.at.most(width + 1);
        });
      });

      it("navegacao por teclado funciona - foco visivel", () => {
        const seletor =
          width < 768
            ? "nav[aria-label='Navegação mobile'] a"
            : "header nav[aria-label='Navegação principal'] a";
        cy.get(seletor).first().focus().should("be.focused");
      });

      it("contraste adequado (WCAG AA)", () => {
        cy.injectAxe();
        cy.checkA11y();
      });
    });
  });

  describe("Fluxo Mobile (BottomNav, Alvos Touch e Picker de Departamento)", () => {
    beforeEach(() => {
      cy.viewport(390, 844);
    });

    it("posiciona o FAB Agendar no canto inferior direito com respiro da borda e alvos >= 44px", () => {
      cy.visit("/");
      cy.get("nav[aria-label='Navegação mobile'] a").each(($link) => {
        expect($link[0].getBoundingClientRect().height).to.be.at.least(44);
      });
      cy.get("[data-testid='mobile-agendar-fab']").then(($fab) => {
        const rect = $fab[0].getBoundingClientRect();
        expect(rect.height).to.be.at.least(48);
        // Afastado da borda direita (>= 16px) e acima da barra inferior (>= 64px)
        expect(390 - rect.right).to.be.at.least(16);
        expect(844 - rect.bottom).to.be.at.least(64);
      });
      cy.get("button[aria-label='Próxima semana']").then(($btn) => {
        expect($btn[0].getBoundingClientRect().height).to.be.at.least(44);
        expect($btn[0].getBoundingClientRect().width).to.be.at.least(44);
      });
      cy.get("[role='tablist'][aria-label='Dias da semana'] [role='tab']").should("have.length", 5);
    });

    it("abre Bottom Sheet de agendamento pelo FAB e Picker full-height de departamentos no mobile", () => {
      cy.visit("/grade");
      cy.get("[data-testid='mobile-slots-scroll']").should("be.visible").then(($panel) => {
        const style = window.getComputedStyle($panel[0]);
        expect(style.overflowY).to.eq("auto");
        expect($panel[0].getBoundingClientRect().bottom).to.be.at.most(844);
      });
      cy.window().then((win) => {
        expect(win.document.documentElement.scrollHeight).to.be.at.most(win.innerHeight + 1);
      });
      repetirAte(
        "[role='dialog']",
        () => cy.get("[data-testid='mobile-agendar-fab']").click(),
        "tentativas de abrir sheet de novo agendamento pelo FAB"
      );

      cy.get("[role='dialog'] #departamento-select").click();
      cy.get('input[role="combobox"][aria-label="Departamento"]')
        .should("be.visible")
        .type("SAGEP DRH");
      cy.get('[role="option"]')
        .should("have.length.at.least", 1)
        .first()
        .should("contain.text", "SAGEP-AGS-DRH")
        .click();

      cy.get("[role='dialog'] #departamento-select").should("contain.text", "SAGEP-AGS-DRH");
    });

    it("mantem a Home limpa no padrão da Grade e abre agendamento direto sem scroll", () => {
      cy.visit("/");
      cy.get("[role='group'][aria-label='Selecionar sala'] button")
        .should("have.length.at.least", 2);
      cy.get("[role='group'][aria-label='Selecionar sala']")
        .contains("button", "Sala Amarela")
        .click()
        .should("have.attr", "aria-pressed", "true");

      // Confirma que o card principal da Agenda já aparece visível acima da dobra (sem scroll)
      cy.contains("h2", "Sala Amarela").then(($heading) => {
        expect($heading[0].getBoundingClientRect().bottom).to.be.lessThan(700);
      });

      repetirAte(
        "[role='dialog']",
        () => cy.get("[data-testid='mobile-agendar-fab']").click(),
        "tentativas de abrir Novo Agendamento direto na Home"
      );
      cy.location("pathname").should("eq", "/");
      cy.get("[role='dialog'] #sala-select").should("have.value", "Sala Amarela");
    });

    it("mantem layout integro em orientacao landscape mobile (844x390)", () => {
      cy.viewport(844, 390);
      cy.visit("/grade");
      cy.window().then((win) => {
        expect(win.document.documentElement.scrollWidth).to.be.at.most(845);
      });
    });
  });

  describe("Modais Desktop", () => {
    beforeEach(() => {
      cy.viewport(1024, 768);
      cy.visit("/grade");
    });

    function abrirNovoAgendamento() {
      repetirAte(
        "[role='dialog']",
        () => cy.contains("button", "Novo agendamento").click(),
        "tentativas de abrir o modal de novo agendamento"
      );
    }

    it("botao Novo agendamento abre modal responsivo", () => {
      abrirNovoAgendamento();
    });

    it("botao fechar fecha o modal", () => {
      abrirNovoAgendamento();
      cy.get("button[aria-label='Fechar']").click();
      cy.get("[role='dialog']").should("not.exist");
    });
  });
});
