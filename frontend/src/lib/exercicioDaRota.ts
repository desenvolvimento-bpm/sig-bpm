/**
 * O exercício dos Cadastros Gerais no endereço (14/12/2026, pedido do Adão: os Exercícios). As telas de um exercício ficam em
 * /cadastros-gerais/aaaa/<tela>/<aba> (desde 29/12/2026, pedido do Adão: os endereços pelos nomes das telas e das abas; como as de uma
 * competência em /fechamento-mensal/aaaa-mm/<etapa>); a configuração do menu (navigation-config) guarda as abas sem o ano
 * (/cadastros-gerais/<tela>/<aba>), e as funções daqui convertem de um para o outro.
 */

/** As abas dos Cadastros Gerais que ficam dentro de um exercício (as das telas Contábil, Controladoria e Analítico). */
export const ABAS_DO_EXERCICIO = [
  "contabil/unidades",
  "contabil/centros-de-custo",
  "contabil/contas-de-resultado",
  "contabil/reclassificacoes-por-conta",
  "contabil/reclassificacoes-por-fornecedor",
  "contabil/reclassificacoes-por-item",
  "contabil/reclassificacoes-por-contestacao",
  "controladoria/departamentos",
  "controladoria/linhas",
  "controladoria/produtos",
  "controladoria/tarefas",
  "controladoria/estrutura-da-dre",
  "controladoria/regras-de-rateio",
  "controladoria/rateios-sem-tarefa",
  "controladoria/redistribuicoes-de-gastos",
  "analitico/resultados",
  "analitico/performance",
  "analitico/eficiencia",
  "analitico/operacao",
  "analitico/precificacao",
] as const;

const DA_ROTA = /^\/cadastros-gerais\/(\d{4})(\/|$)/;
/** Uma competência no endereço: um trecho aaaa-mm (/competencias/aaaa-mm/…, o Quadro de Lotação da Gestão de Colaboradores). */
const DA_COMPETENCIA = /\/(\d{4})-(0[1-9]|1[0-2])(\/|$)/;
const ABA_SEM_ANO = new RegExp(`^/cadastros-gerais/(${ABAS_DO_EXERCICIO.join("|")})(/|$)`);

/** O exercício aberto no endereço (/cadastros-gerais/aaaa/…), ou nulo. */
export function exercicioDaRota(pathname: string): number | null {
  const m = DA_ROTA.exec(pathname);
  return m ? Number(m[1]) : null;
}

/** O endereço sem o exercício (/cadastros-gerais/2026/contabil/unidades → /cadastros-gerais/contabil/unidades): o da configuração do menu. */
export function semOExercicio(pathname: string): string {
  return pathname.replace(DA_ROTA, (_, _ano, fim) => `/cadastros-gerais${fim}`);
}

/** O endereço de uma aba (/cadastros-gerais/contabil/unidades) no exercício `ano` (/cadastros-gerais/2026/contabil/unidades); os outros ficam. */
export function comOExercicio(href: string, ano: number | null): string {
  if (ano === null || !ABA_SEM_ANO.test(href)) return href;
  return href.replace(/^\/cadastros-gerais\//, `/cadastros-gerais/${ano}/`);
}

/** O endereço de uma aba sem o ano (/cadastros-gerais/contabil/unidades), que leva à lista dos exercícios. */
export const ehAbaSemOAno = (pathname: string) => ABA_SEM_ANO.test(pathname);

/**
 * O exercício que as chamadas ao backend levam no cabeçalho X-Exercicio: o da tela aberta (um exercício dos Cadastros Gerais ou uma
 * competência do Fechamento Mensal ou do Quadro de Lotação). Fora delas, nenhum (o backend usa o padrão, ou o do cenário do endereço).
 */
export function exercicioDaTelaAberta(): number | null {
  if (typeof window === "undefined") return null;
  const p = window.location.pathname;
  const c = DA_COMPETENCIA.exec(p);
  return exercicioDaRota(p) ?? (c ? Number(c[1]) : null);
}
