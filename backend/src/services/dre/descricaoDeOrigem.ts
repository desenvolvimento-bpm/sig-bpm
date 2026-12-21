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

/** O código sem o grupo — a atribuição de nascimento e a descrição de origem. */
export const semOGrupo = (codigo: string) => codigo.slice(codigo.indexOf(".") + 1);

/** Uma linha com o código e, se houver, a sigla da atribuição do cadastro. */
type LinhaComAtribuicao = { codigo: string; atribuicaoSigla?: string | null };

/**
 * A sigla da atribuição de uma linha (10/12/2026, pedido do Adão: as regras seguem a Atribuição da Estrutura da DRE, que muda a
 * qualquer momento; o código fica com a de nascimento): a do cadastro, nas linhas com atribuição no código (GRUPO.ATRIBUIÇÃO.CONTA);
 * nas outras (P.…, S.…), a segunda parte do código. Enquanto a Atribuição não muda, as duas são iguais (conferido em 10/12/2026).
 */
export function atribuicaoDaLinha(l: LinhaComAtribuicao) {
  const partes = l.codigo.split(".");
  return partes.length >= 3 && l.atribuicaoSigla ? l.atribuicaoSigla : (partes[1] ?? "");
}

/**
 * O subtotal da atribuição de uma conta: o do grupo dela com a mesma atribuição (CPP.GGI.X → CPP.GGI.GASTOS_GERAIS_INDIRETOS), pela
 * atribuição do cadastro (10/12/2026; antes, pelo prefixo do código). Entre as linhas dadas (as de total e subtotal).
 */
export function subtotalDaAtribuicao<T extends LinhaComAtribuicao & { tipo: string }>(linhas: readonly T[], l: LinhaComAtribuicao): T | undefined {
  const grupo = l.codigo.split(".")[0];
  const a = atribuicaoDaLinha(l);
  return linhas.find((t) => t.tipo !== "ITEM" && t.tipo !== "SECAO" && t.codigo.split(".").length === 3 && t.codigo.split(".")[0] === grupo && atribuicaoDaLinha(t) === a);
}

/** A linha sem o grupo, com a atribuição do cadastro e a descrição de origem: liga as equivalentes de outros departamentos (CPP, CSM, CSC). */
export function semOGrupoDaLinha(l: LinhaComAtribuicao) {
  const partes = l.codigo.split(".");
  return partes.length >= 3 ? [atribuicaoDaLinha(l), ...partes.slice(2)].join(".") : semOGrupo(l.codigo);
}

/**
 * A linha equivalente de outro grupo da DRE (CPP, CSM, CSC): a da mesma atribuição e descrição de origem (desde 10/12/2026, a
 * atribuição do cadastro: semOGrupoDaLinha);
 * sem ela (09/12/2026, pedido do Adão: a Manutenção do Maquinário e os Equipamentos Locados do CP nos Gastos Gerais Indiretos, e os
 * de Serviços nos Variáveis), a única do grupo com a mesma descrição de origem que não tenha, ela mesma, a equivalente exata no
 * grupo da linha — assim, a parte do rateio do CP que vai a Serviços continua na conta de Serviços com o mesmo nome de origem.
 * Devolve a função `(linha, grupo) → equivalente`, com os itens da estrutura dada.
 */
export function equivalentesDaDRE<L extends { tipo: string; grupoSigla: string; codigo: string; atribuicaoSigla?: string | null }>(linhas: readonly L[]) {
  const itens = linhas.filter((l) => l.tipo === "ITEM");
  const exata = new Map(itens.map((l) => [`${l.grupoSigla}|${semOGrupoDaLinha(l)}`, l]));
  const porDescricao = new Map<string, L[]>();
  for (const l of itens) {
    const k = `${l.grupoSigla}|${descricaoDeOrigem(l.codigo)}`;
    porDescricao.set(k, [...(porDescricao.get(k) ?? []), l]);
  }
  return (l: { grupoSigla: string; codigo: string; atribuicaoSigla?: string | null }, grupo: string): L | undefined => {
    const e = exata.get(`${grupo}|${semOGrupoDaLinha(l)}`);
    if (e) return e;
    const xs = (porDescricao.get(`${grupo}|${descricaoDeOrigem(l.codigo)}`) ?? []).filter((x) => !exata.has(`${l.grupoSigla}|${semOGrupoDaLinha(x)}`));
    return xs.length === 1 ? xs[0] : undefined;
  };
}

const normal = (s: string | null | undefined) => (s ?? "").trim().replace(/\s+/g, " ").toUpperCase();

/**
 * O texto de uma planilha (a descrição de uma conta: a DRE do Comercial, os créditos de impostos, a planilha dos sintéticos, a
 * conferência) casa com a linha: pela Descrição atual ou pela de origem (os arquivos com o nome de antes de uma troca).
 */
export const casaComADescricao = (l: { codigo: string; descricao: string }, texto: string) => normal(l.descricao) === normal(texto) || ehAConta(l, texto);
