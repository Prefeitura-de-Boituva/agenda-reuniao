import { describe, expect, it } from "vitest";
import { DEPARTAMENTOS, isDepartamentoValido } from "../agendamentoOpcoes";

describe("DEPARTAMENTOS", () => {
  it("inclui os registros da listagem e não perde valores históricos", () => {
    expect(DEPARTAMENTOS).toHaveLength(413);
    expect(new Set(DEPARTAMENTOS).size).toBe(DEPARTAMENTOS.length);
    expect(DEPARTAMENTOS).toContain("SAGEP - Secretaria Municipal de Administração, Gestão e Equipamentos Públicos");
    expect(DEPARTAMENTOS).toContain("SAGEP-AGS-DCCM-DA - Divisão de Almoxarifado");
    expect(DEPARTAMENTOS).toContain("CAF - Comitê de Acompanhamento Financeiro");
    expect(DEPARTAMENTOS).toContain("CMJ - Conselho Municipal da Juventude.");
    expect(DEPARTAMENTOS).toContain("Chefia de Gabinete");
    expect(DEPARTAMENTOS).toContain("Comitê");
    expect(DEPARTAMENTOS).toContain("Dívida Ativa");
    expect(isDepartamentoValido("SSP - Secretaria Municipal de Segurança Pública")).toBe(true);
  });
});
