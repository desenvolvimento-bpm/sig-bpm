/**
 * O exercício dos Cadastros Gerais no endereço (14/12/2026, pedido do Adão: os Exercícios). As telas de um exercício ficam em
 * /cadastros/aaaa/<aba> (como as de uma competência em /competencias/aaaa-mm/<etapa>); a configuração do menu (navigation-config) guarda
 * as abas sem o ano (/cadastros/<aba>), e as funções daqui convertem de um para o outro.
 */

/** As abas dos Cadastros Gerais que ficam dentro de um exercício (as das telas Contábil, Controladoria e Analítico). */
export const ABAS_DO_EXERCICIO = [
  "unidades",
  "centros-custo",
  "contas-resultado",
  "reclassificacoes",
  "reclassificacoes-fornecedor",
  "reclassificacoes-item",
  "reclassificacoes-contestacao",
  "departamentos",
  "linhas",
  "produtos",
  "tarefas",
  "estrutura-dre",
  "regras-rateio",
  "rateios-sem-tarefa",
  "redistribuicoes-gastos",
  "indicadores-resultados",
  "indicadores-performance",
  "indicadores-eficiencia",
  "indicadores-operacao",
  "indicadores-precificacao",
] as const;

const DA_ROTA = /^\/cadastros\/(\d{4})(\/|$)/;
/** Uma competência no endereço: um trecho aaaa-mm (/competencias/aaaa-mm/…, o Quadro de Lotação da Gestão de Colaboradores). */
const DA_COMPETENCIA = /\/(\d{4})-(0[1-9]|1[0-2])(\/|$)/;
const ABA_SEM_ANO = new RegExp(`^/cadastros/(${ABAS_DO_EXERCICIO.join("|")})(/|$)`);

/** O exercício aberto no endereço (/cadastros/aaaa/…), ou nulo. */
export function exercicioDaRota(pathname: string): number | null {
  const m = DA_ROTA.exec(pathname);
  return m ? Number(m[1]) : null;
}

/** O endereço sem o exercício (/cadastros/2026/unidades → /cadastros/unidades): o da configuração do menu. */
export function semOExercicio(pathname: string): string {
  return pathname.replace(DA_ROTA, (_, _ano, fim) => `/cadastros${fim}`);
}

/** O endereço de uma aba (/cadastros/unidades) no exercício `ano` (/cadastros/2026/unidades); os outros endereços ficam como estão. */
export function comOExercicio(href: string, ano: number | null): string {
  if (ano === null || !ABA_SEM_ANO.test(href)) return href;
  return href.replace(/^\/cadastros\//, `/cadastros/${ano}/`);
}

/** O endereço de uma aba sem o ano (/cadastros/unidades): o caminho antigo, que leva à lista dos exercícios. */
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
