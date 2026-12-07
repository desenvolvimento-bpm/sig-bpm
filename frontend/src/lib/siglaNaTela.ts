/**
 * A sigla dos grupos da DRE nas telas (03/12/2026, pedido do Adão): os custos de produção aparecem como CP, como o grupo se chama
 * (CUSTOS DE PRODUÇÃO (CP)). Só na exibição: o dado continua CPP (a Sigla do Grupo da Estrutura da DRE, os Departamentos da DRE, a
 * sigla do departamento dos centros, os códigos "CPP.…") e todo o código que depende dele. O mesmo mapa do servidor
 * (backend/src/lib/siglaNaTela.ts), que já manda os rótulos prontos ("CP › MOD › Remunerações CLT").
 */
const NA_TELA: Record<string, string> = { CPP: "CP" };

/** A sigla como a tela a mostra (CPP → CP); as demais, e o vazio, como estão. */
export function siglaNaTela<T extends string | null | undefined>(sigla: T): T {
  return (sigla ? (NA_TELA[sigla] ?? sigla) : sigla) as T;
}
