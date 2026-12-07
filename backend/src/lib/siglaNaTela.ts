/**
 * A sigla dos grupos da DRE nas telas (03/12/2026, pedido do Adão): os custos de produção aparecem como CP, como o grupo se chama
 * (CUSTOS DE PRODUÇÃO (CP)), nos cadastros, nas listas dos modais, nos rótulos das contas ("CP › MOD › Remunerações CLT") e nas
 * mensagens. Só na exibição: o dado continua CPP (a Sigla do Grupo da Estrutura da DRE, os Departamentos da DRE, a sigla do
 * departamento dos centros, os códigos "CPP.…") e todo o código que depende dele. O mesmo mapa do frontend (lib/siglaNaTela).
 */
const NA_TELA: Record<string, string> = { CPP: "CP" };
const NO_DADO: Record<string, string> = Object.fromEntries(Object.entries(NA_TELA).map(([dado, tela]) => [tela, dado]));

/** A sigla como a tela a mostra (CPP → CP); as demais, e o vazio, como estão. */
export function siglaNaTela<T extends string | null | undefined>(sigla: T): T {
  return (sigla ? (NA_TELA[sigla] ?? sigla) : sigla) as T;
}

/** A sigla lida de uma planilha (a Recarga dos cadastros), como o dado a guarda: a da tela (CP) vira a do dado (CPP); as demais ficam. */
export function siglaDoDado<T extends string | null | undefined>(sigla: T): T {
  return (sigla ? (NO_DADO[sigla.trim().toUpperCase()] ?? sigla) : sigla) as T;
}
