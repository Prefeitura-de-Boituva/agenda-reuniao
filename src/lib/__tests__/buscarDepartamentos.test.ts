import { describe, expect, it } from "vitest";
import { buscarDepartamentos, separarSiglaENome } from "../buscarDepartamentos";

describe("separarSiglaENome", () => {
  it("separa sigla e nome quando existe ' - '", () => {
    expect(
      separarSiglaENome("SGPE-DTI - Departamento de Tecnologia da Informação")
    ).toEqual({
      sigla: "SGPE-DTI",
      nome: "Departamento de Tecnologia da Informação",
    });
  });

  it("mantém sigla vazia para itens históricos sem hífen", () => {
    expect(separarSiglaENome("Chefia de Gabinete")).toEqual({
      sigla: "",
      nome: "Chefia de Gabinete",
    });
  });
});

describe("buscarDepartamentos — busca por sigla e nome", () => {
  it("prioriza correspondência exata de sigla no topo", () => {
    expect(buscarDepartamentos("SAGEP")[0]?.label).toBe(
      "SAGEP - Secretaria Municipal de Administração, Gestão e Equipamentos Públicos"
    );
    expect(buscarDepartamentos("GP")[0]?.label).toBe("GP - Gabinete do Prefeito");
    expect(buscarDepartamentos("SMS")[0]?.label).toBe("SMS - Secretaria Municipal de Saúde");
  });

  it("prioriza a sigla do setor (último segmento) acima de palavras comuns", () => {
    expect(buscarDepartamentos("DTI")[0]?.label).toBe(
      "SGPE-DTI - Departamento de Tecnologia da Informação"
    );
    expect(buscarDepartamentos("PAT")[0]?.label).toBe(
      "SAGEP-AGS-DEP-DQA-PAT - Posto de Atendimento ao Trabalhador"
    );
    expect(buscarDepartamentos("DA")[0]?.sigla).toMatch(/-DA$/);
    expect(buscarDepartamentos("DRH")[0]?.label).toBe(
      "SAGEP-AGS-DRH - Departamento de Recursos Humanos"
    );
  });

  it("coloca departamentos de TI no topo ao buscar pela sigla curta 'TI'", () => {
    const top5 = buscarDepartamentos("TI")
      .slice(0, 5)
      .map((item) => item.sigla);
    expect(top5).toContain("SGPE-DTI");
  });

  it("encontra siglas compostas com espaço, sem nível intermediário ou sem hífen", () => {
    expect(buscarDepartamentos("SAGEP DRH")[0]?.label).toBe(
      "SAGEP-AGS-DRH - Departamento de Recursos Humanos"
    );
    expect(buscarDepartamentos("SAGEP-DRH")[0]?.label).toBe(
      "SAGEP-AGS-DRH - Departamento de Recursos Humanos"
    );
    expect(buscarDepartamentos("SGPE DTI")[0]?.label).toBe(
      "SGPE-DTI - Departamento de Tecnologia da Informação"
    );
    expect(buscarDepartamentos("sgpedti")[0]?.label).toBe(
      "SGPE-DTI - Departamento de Tecnologia da Informação"
    );
    expect(buscarDepartamentos("SMS UPA")[0]?.label).toBe(
      "SMS-AGS-DADMS-CMUPA - Comissão de Monitoramento - Unidade de Pronto Atendimento (UPA)"
    );
  });

  it("encontra siglas por iniciais do nome quando não há prefixo (ex.: CG → Chefia de Gabinete)", () => {
    const labels = buscarDepartamentos("CG").map((item) => item.label);
    expect(labels).toContain("Chefia de Gabinete");
  });

  it("ignora acentos e caixa ao buscar por nome", () => {
    const labels = buscarDepartamentos("saude mental").map((item) => item.label);
    expect(labels[0]).toContain("Saúde Mental");
  });
});
