import { DEPARTAMENTOS } from "./agendamentoOpcoes";

export interface DepartamentoEntry {
  label: string;
  sigla: string;
  nome: string;
  siglaNorm: string;
  siglaCompact: string;
  siglaSegments: string[];
  nomeNorm: string;
  nomeWords: string[];
  nomeInitials: string;
  fullNorm: string;
}

const STOPWORDS = new Set([
  "de",
  "da",
  "do",
  "das",
  "dos",
  "e",
  "a",
  "o",
  "as",
  "os",
  "em",
  "no",
  "na",
  "nos",
  "nas",
  "para",
  "com",
  "ao",
  "aos",
  "a",
]);

/** Remove acentos e normaliza caixa (ex.: "Saúde" → "saude"). */
export function normalizarBusca(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");
}

function splitTokens(textoNorm: string): string[] {
  return textoNorm
    .split(/[^a-z0-9]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/**
 * Divide um item de `DEPARTAMENTOS` em `{ sigla, nome }`.
 * Itens históricos sem `" - "` ficam com `sigla: ""` e `nome: label`.
 */
export function separarSiglaENome(label: string): { sigla: string; nome: string } {
  const sepIndex = label.indexOf(" - ");
  if (sepIndex === -1) {
    return { sigla: "", nome: label };
  }
  return {
    sigla: label.slice(0, sepIndex).trim(),
    nome: label.slice(sepIndex + 3).trim(),
  };
}

const DEPARTAMENTOS_INDEXADOS: DepartamentoEntry[] = DEPARTAMENTOS.map((label) => {
  const { sigla, nome } = separarSiglaENome(label);
  const siglaNorm = normalizarBusca(sigla);
  const siglaSegments = splitTokens(siglaNorm);
  const siglaCompact = siglaNorm.replace(/[^a-z0-9]/g, "");
  const nomeNorm = normalizarBusca(nome);
  const nomeWords = splitTokens(nomeNorm);
  const nomeInitials = nomeWords
    .filter((w) => !STOPWORDS.has(w))
    .map((w) => w[0])
    .join("");

  return {
    label,
    sigla,
    nome,
    siglaNorm,
    siglaCompact,
    siglaSegments,
    nomeNorm,
    nomeWords,
    nomeInitials,
    fullNorm: normalizarBusca(label),
  };
});

function tokenMatchesSigla(entry: DepartamentoEntry, token: string): boolean {
  if (!entry.siglaSegments.length) return false;
  return entry.siglaSegments.some(
    (seg) => seg === token || seg.startsWith(token) || (token.length >= 2 && seg.endsWith(token))
  );
}

function tokenMatchesEntry(entry: DepartamentoEntry, token: string): boolean {
  if (tokenMatchesSigla(entry, token)) return true;
  if (entry.nomeWords.some((word) => word.startsWith(token))) return true;
  if (entry.fullNorm.includes(token)) return true;
  return false;
}

/**
 * Calcula a prioridade de um departamento para a busca (menor = mais relevante).
 * Retorna `null` quando não há correspondência.
 */
function scoreDepartamento(
  entry: DepartamentoEntry,
  qNorm: string,
  qCompact: string,
  tokens: string[]
): number | null {
  const lastSegment = entry.siglaSegments[entry.siglaSegments.length - 1] ?? "";

  // Tier 0: correspondência exata com a sigla inteira (ex.: "SAGEP", "GP", "SGPE-DTI", "SGPE DTI")
  if (
    entry.siglaNorm &&
    (entry.siglaNorm === qNorm || (qCompact.length >= 2 && entry.siglaCompact === qCompact))
  ) {
    return 0;
  }

  // Tier 1: correspondência exata com o último segmento da sigla — a sigla própria do setor
  // (ex.: "DTI" → SGPE-DTI, "DRH" → SAGEP-AGS-DRH, "PAT" → ...-PAT, "DA" → ...-DA, "RH" → ...-RH)
  if (tokens.length === 1 && lastSegment === tokens[0]) {
    return 1;
  }

  // Tier 2: sigla começa exatamente pelo termo (ou todos os tokens casam em segmentos da sigla,
  // inclusive pulando níveis intermediários como "SAGEP DRH" / "SAGEP-DRH" → SAGEP-AGS-DRH)
  if (tokens.length === 1 && entry.siglaSegments.includes(tokens[0])) {
    return 2;
  }
  if (
    tokens.length >= 2 &&
    entry.siglaSegments.length > 0 &&
    tokens.every((t) => entry.siglaSegments.includes(t))
  ) {
    return 2;
  }

  // Tier 3: todos os tokens casam em segmentos da sigla (prefixo/sufixo, ex.: "SGPE TI", "SMS UPA")
  // ou a sigla compacta começa/contém a busca compacta (ex.: "sgpedti")
  if (
    tokens.length >= 2 &&
    entry.siglaSegments.length > 0 &&
    tokens.every((t) => tokenMatchesSigla(entry, t))
  ) {
    return 3;
  }
  if (
    tokens.length === 1 &&
    entry.siglaSegments.some((seg) => seg.startsWith(tokens[0]))
  ) {
    return 3;
  }
  if (
    tokens.length === 1 &&
    tokens[0].length >= 2 &&
    entry.siglaSegments.some((seg) => seg.endsWith(tokens[0]))
  ) {
    return 3.5;
  }
  if (qCompact.length >= 2 && entry.siglaCompact.includes(qCompact)) {
    return 3.5;
  }

  // Tier 4: iniciais exatas do nome (ex.: "CG" → Chefia de Gabinete, "DA" → Dívida Ativa)
  // ou palavra exata no nome (ex.: "PROCON", "TI", "UPA")
  if (tokens.length === 1 && qCompact.length >= 2 && entry.nomeInitials === qCompact) {
    return 4;
  }
  if (tokens.length === 1 && entry.nomeWords.includes(tokens[0])) {
    return 4;
  }

  // Tier 5: todos os tokens casam em palavras/sigla (ex.: "SAUDE MENTAL", "SAGEP ALMOXARIFADO")
  if (tokens.length >= 2 && tokens.every((t) => tokenMatchesEntry(entry, t))) {
    return 5;
  }

  // Tier 6: alguma palavra do nome começa pelo termo (ex.: "Almoxarifado", "Saude", "Licitacao")
  if (tokens.length === 1 && entry.nomeWords.some((word) => word.startsWith(tokens[0]))) {
    return 6;
  }

  // Tier 7: correspondência genérica por substring
  if (entry.fullNorm.includes(qNorm)) {
    return 7;
  }

  return null;
}

/**
 * Filtra e ordena os departamentos priorizando correspondências por sigla
 * (exata, segmento final, sigla composta com/sem hífen, prefixo/sufixo) e
 * depois por nome sem diferenciar acentos ou caixa.
 */
export function buscarDepartamentos(query: string): DepartamentoEntry[] {
  const qNorm = normalizarBusca(query.trim());
  if (!qNorm) return DEPARTAMENTOS_INDEXADOS;

  const tokens = splitTokens(qNorm);
  const qCompact = qNorm.replace(/[^a-z0-9]/g, "");
  if (tokens.length === 0) return DEPARTAMENTOS_INDEXADOS;

  const scored: Array<{ entry: DepartamentoEntry; score: number; index: number }> = [];

  for (let i = 0; i < DEPARTAMENTOS_INDEXADOS.length; i++) {
    const entry = DEPARTAMENTOS_INDEXADOS[i];
    const score = scoreDepartamento(entry, qNorm, qCompact, tokens);
    if (score !== null) {
      scored.push({ entry, score, index: i });
    }
  }

  scored.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    // Em empate dentro do mesmo tier de sigla, prefere siglas mais curtas (ex.: setor-pai antes dos subsetores)
    if (a.score <= 3.5 && a.entry.sigla.length !== b.entry.sigla.length) {
      return a.entry.sigla.length - b.entry.sigla.length;
    }
    return a.index - b.index;
  });

  return scored.map((item) => item.entry);
}
