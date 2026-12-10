/**
 * A descrição de origem de uma linha da DRE (25/11/2026, pedido do Adão: os nomes dos cadastros mudam a qualquer momento; passo
 * 3 de renomear os cadastros). O código de uma linha é a sigla do grupo, a da atribuição e a descrição com que ela nasceu, em
 * slug (ROB.RBF.RECEITA_BRUTA_DE_FRETE, DVV.GGV.FRETE_E_DESCARGA), e não muda: a Recarga dos Cadastros o mantém mesmo com
 * outra descrição na planilha. As regras da apuração, dos recortes e das telas acham as contas pela última parte dele (a
 * descrição de origem), e não pela Descrição, que muda a qualquer momento.
 */

/** O texto como as partes do código das linhas da DRE: maiúsculas, sem acentos, "_" no lugar dos espaços e dos sinais, até 40 caracteres. */
export function slugDaDRE(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

/** A descrição de origem: a última parte do código ("DVV.GGV.FRETE_E_DESCARGA" → "FRETE_E_DESCARGA"). */
export const descricaoDeOrigem = (codigo: string) => codigo.slice(codigo.lastIndexOf(".") + 1);

/** A linha é a conta que nasceu com esta descrição? (`ehAConta(l, "Impostos Operacionais")`.) */
export const ehAConta = (l: { codigo: string }, descricao: string) => descricaoDeOrigem(l.codigo) === slugDaDRE(descricao);

/** O código sem o grupo — a atribuição e a descrição de origem: liga as linhas equivalentes de outros departamentos (CPP, CSM, CSC). */
export const semOGrupo = (codigo: string) => codigo.slice(codigo.indexOf(".") + 1);

/**
 * A linha equivalente de outro grupo da DRE (CPP, CSM, CSC): a da mesma atribuição e descrição de origem (o código sem o grupo);
 * sem ela (09/12/2026, pedido do Adão: a Manutenção do Maquinário e os Equipamentos Locados do CP nos Gastos Gerais Indiretos, e os
 * de Serviços nos Variáveis), a única do grupo com a mesma descrição de origem que não tenha, ela mesma, a equivalente exata no
 * grupo da linha — assim, a parte do rateio do CP que vai a Serviços continua na conta de Serviços com o mesmo nome de origem.
 * Devolve a função `(linha, grupo) → equivalente`, com os itens da estrutura dada.
 */
export function equivalentesDaDRE<L extends { tipo: string; grupoSigla: string; codigo: string }>(linhas: readonly L[]) {
  const itens = linhas.filter((l) => l.tipo === "ITEM");
  const exata = new Map(itens.map((l) => [`${l.grupoSigla}|${semOGrupo(l.codigo)}`, l]));
  const porDescricao = new Map<string, L[]>();
  for (const l of itens) {
    const k = `${l.grupoSigla}|${descricaoDeOrigem(l.codigo)}`;
    porDescricao.set(k, [...(porDescricao.get(k) ?? []), l]);
  }
  return (l: { grupoSigla: string; codigo: string }, grupo: string): L | undefined => {
    const e = exata.get(`${grupo}|${semOGrupo(l.codigo)}`);
    if (e) return e;
    const xs = (porDescricao.get(`${grupo}|${descricaoDeOrigem(l.codigo)}`) ?? []).filter((x) => !exata.has(`${l.grupoSigla}|${semOGrupo(x.codigo)}`));
    return xs.length === 1 ? xs[0] : undefined;
  };
}

const normal = (s: string | null | undefined) => (s ?? "").trim().replace(/\s+/g, " ").toUpperCase();

/**
 * O texto de uma planilha (a descrição de uma conta: a DRE do Comercial, os créditos de impostos, a planilha dos sintéticos, a
 * conferência) casa com a linha: pela Descrição atual ou pela de origem (os arquivos com o nome de antes de uma troca).
 */
export const casaComADescricao = (l: { codigo: string; descricao: string }, texto: string) => normal(l.descricao) === normal(texto) || ehAConta(l, texto);
