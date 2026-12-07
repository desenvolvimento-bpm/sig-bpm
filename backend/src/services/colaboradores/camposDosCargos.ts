/**
 * Os campos da descrição dos Cargos (07/12/2026, pedido do Adão), comuns ao modal (definicoesColaboradores.ts) e à importação da
 * planilha (importacaoCadastros.ts): a Matriz de Diferenciação por Senioridade e o marcador dos parágrafos.
 */

/** O marcador do início dos parágrafos das Principais Atribuições e das Competências Comportamentais. */
export const MARCADOR = "▪";

/** O título do quadro da matriz no modal. */
export const GRUPO_DA_MATRIZ = "Matriz de Diferenciação por Senioridade";

/** Os níveis da matriz: o sufixo do campo e o rótulo. */
export const NIVEIS_DA_MATRIZ = [
  ["Junior", "Júnior"],
  ["Pleno", "Pleno"],
  ["Senior", "Sênior"],
] as const;

/** As linhas da matriz: o começo do nome dos campos, o rótulo e o tamanho do texto (curto: uma linha; médio: duas; longo: quatro). */
export const LINHAS_DA_MATRIZ = [
  { campo: "experiencia", rotulo: "Experiência Mínima Exigida", tamanho: "curto" },
  { campo: "formacao", rotulo: "Formação / Requisitos Técnicos", tamanho: "longo" },
  { campo: "autonomia", rotulo: "Autonomia na Execução", tamanho: "medio" },
  { campo: "supervisao", rotulo: "Supervisão Exercida sobre Outros", tamanho: "medio" },
  { campo: "atividadesExclusivas", rotulo: "Atividades Exclusivas do Nível", tamanho: "medio" },
] as const;

/** O nome de um campo da matriz: "experienciaJunior", "autonomiaPleno"… (as colunas do cadastro). */
export type NomeDoCampoDaMatriz = `${(typeof LINHAS_DA_MATRIZ)[number]["campo"]}${(typeof NIVEIS_DA_MATRIZ)[number][0]}`;
export type CampoDaMatriz = { nome: NomeDoCampoDaMatriz; rotulo: string; linha: string; nivel: string; tamanho: "curto" | "medio" | "longo" };

/** Os quinze campos da matriz, linha a linha (Júnior, Pleno e Sênior em cada uma); o rótulo com o nível: "Autonomia na Execução (Pleno)". */
export const CAMPOS_DA_MATRIZ: CampoDaMatriz[] = LINHAS_DA_MATRIZ.flatMap((l) =>
  NIVEIS_DA_MATRIZ.map(([sufixo, nivel]) => ({ nome: `${l.campo}${sufixo}` as NomeDoCampoDaMatriz, rotulo: `${l.rotulo} (${nivel})`, linha: l.rotulo, nivel, tamanho: l.tamanho })),
);

/**
 * O texto digitado num campo com marcadores, para gravar: sem as linhas que só têm o marcador (o parágrafo aberto e deixado em
 * branco) e sem os espaços do fim; vazio, nulo. Os parágrafos ficam como foram digitados (o Shift+Enter quebra a linha sem o
 * marcador).
 */
export function textoComMarcadores(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const linhas = String(v)
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l) => l.replace(MARCADOR, "").trim() !== "" || l === "");
  const t = linhas.join("\n").replace(/^\n+|\n+$/g, "");
  return t.trim() ? t : null;
}

/**
 * O texto de uma célula da planilha num campo com marcadores: cada parágrafo com texto começa com o marcador (um "•", "■" ou
 * "▪", ou um "-" ou "*" seguido de espaço, no começo vira o marcador); vazio, nulo.
 */
export function paragrafosComMarcador(v: string | null | undefined): string | null {
  const t = (v ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => {
      const s = l.replace(/^[ \t]*(?:[•▪■][ \t]*|[-*][ \t]+)?/, "").trimEnd();
      return s ? `${MARCADOR} ${s}` : "";
    })
    .join("\n")
    .replace(/^\n+|\n+$/g, "");
  return t ? t : null;
}

/** O dia de hoje no horário de Brasília, para uma coluna de data (sem hora). */
export function hojeNoBrasil(): Date {
  return new Date(`${new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" })}T00:00:00Z`);
}

/** A Revisão com dois dígitos: 0 → "00". */
export const textoDaRevisao = (n: number) => String(n).padStart(2, "0");

/**
 * As colunas da planilha dos Cargos (07/12/2026, pedido do Adão: o Excel do Exportar se preenche e volta pela importação): o
 * Exportar escreve todas, nesta ordem e com estes rótulos; a importação lê as que `importa` (os `antes`, os rótulos das planilhas
 * de antes, também valem). A Data de Elaboração / Revisão e a Revisão são do sistema e não se importam. `chave`: o campo da
 * importação ("funcao", o Cargo; "superior", o nome do Superior Imediato; os demais, os do cadastro). `largura`: no Excel.
 */
export type ColunaDosCargos = { chave: string; rotulo: string; antes?: string[]; importa: boolean; largura: number; multilinha?: boolean };
export const COLUNAS_DOS_CARGOS: ColunaDosCargos[] = [
  { chave: "funcao", rotulo: "Cargo", antes: ["Função"], importa: true, largura: 32 },
  { chave: "cbo", rotulo: "CBO", importa: true, largura: 14 },
  { chave: "superior", rotulo: "Superior Imediato", importa: true, largura: 32 },
  { chave: "dataElaboracao", rotulo: "Data de Elaboração / Revisão", importa: false, largura: 16 },
  { chave: "revisao", rotulo: "Revisão", importa: false, largura: 9 },
  { chave: "descricao", rotulo: "Descrição", importa: true, largura: 40 },
  { chave: "missao", rotulo: "Missão do Cargo", importa: true, largura: 50, multilinha: true },
  { chave: "competencias", rotulo: "Principais Atribuições", antes: ["Competências"], importa: true, largura: 60, multilinha: true },
  { chave: "atividades", rotulo: "Atividades", importa: true, largura: 50, multilinha: true },
  ...CAMPOS_DA_MATRIZ.map((m) => ({
    chave: m.nome,
    rotulo: m.rotulo,
    importa: true,
    largura: m.tamanho === "curto" ? 22 : m.tamanho === "medio" ? 32 : 42,
    multilinha: m.tamanho !== "curto",
  })),
  { chave: "competenciasComportamentais", rotulo: "Competências Comportamentais", importa: true, largura: 60, multilinha: true },
  { chave: "ativo", rotulo: "Ativo", antes: ["Ativa"], importa: true, largura: 9 },
];

/** O Ativo da planilha: Sim (ou vazio) e Não, sem diferença de maiúsculas e acentos; nulo, um valor que não é nenhum dos dois. */
export function ativoDaPlanilha(v: string | null | undefined): boolean | null {
  const t = (v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
  if (["", "SIM", "S", "ATIVO", "ATIVA", "VERDADEIRO", "TRUE", "1", "X"].includes(t)) return true;
  if (["NAO", "N", "INATIVO", "INATIVA", "FALSO", "FALSE", "0"].includes(t)) return false;
  return null;
}
