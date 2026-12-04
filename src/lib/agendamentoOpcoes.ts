/**
 * Opções de sala e departamento compartilhadas entre o formulário e a API.
 *
 * Os valores espelham os enums `Sala` e `Departamento` do contrato Prisma
 * (`src/prisma/contract.prisma`). Mantê-los em um único lugar evita que o front
 * envie um valor que o banco (enum/CHECK) rejeitaria — o que, contra o Postgres
 * real, retornaria 500 em vez do 400 tratado pela rota.
 */

export const SALAS = ["Sala Azul", "Sala Verde", "Sala Amarela"] as const;

export const DEPARTAMENTOS = [
  "Chefia de Gabinete",
  "Secretaria Municipal de Governo e Planejamento Estratégico",
  "Secretaria Municipal de Assuntos Jurídicos",
  "Secretaria Municipal de Administração, Gestão e Equipamentos Públicos",
  "Secretaria Municipal Fazenda, Desenvolvimento Econômico e Finanças",
  "Secretaria Municipal Turismo, Juventude e Empreendedorismo",
  "Secretaria Municipal Obras Públicas",
  "Secretaria Municipal Planejamento Urbano e Habitação",
  "Dívida Ativa",
  "Comitê",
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
] as const;

export type Sala = (typeof SALAS)[number];
export type Departamento = (typeof DEPARTAMENTOS)[number];

/**
 * Os guards abaixo são *type predicates*: além de validarem em runtime, eles
 * estreitam `string` para a união literal do enum. É o que permite passar os
 * valores do corpo da requisição para o cliente tipado do Prisma 8.
 */
export function isSalaValida(valor: string): valor is Sala {
  return (SALAS as readonly string[]).includes(valor);
}

export function isDepartamentoValido(valor: string): valor is Departamento {
  return (DEPARTAMENTOS as readonly string[]).includes(valor);
}
