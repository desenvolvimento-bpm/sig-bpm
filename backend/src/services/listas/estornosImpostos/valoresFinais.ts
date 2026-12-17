import { IMPOSTOS, type ImpostoDaNota } from "./creditosDasNotas.js";

/**
 * Os valores finais da aba Estornos de Impostos (16/12/2026, pedido do Adão): de cada conta do RM com De>Para para uma conta dos
 * Créditos de Impostos, o Creditado (o ICMS, o PIS e o COFINS creditados) e o Estornado (cada imposto × (1 − o percentual de
 * aproveitamento da unidade naquele imposto)), somados por unidade e conta da DRE. São os valores que a tabela creditos_impostos
 * guarda e que o Realizado por Obra usa (na venda global e na mercantil).
 *
 * As contas Sem Estorno (os Fretes, "Exclusivo Não Cumulativo" no arquivo da Contabilidade) ficam com o crédito inteiro: Estornado zero.
 *
 * Os valores só se gravam completos: toda conta com crédito precisa de De>Para (uma conta dos créditos ou Fora dos Créditos) e cada
 * imposto creditado numa unidade (fora as contas Sem Estorno), do percentual de aproveitamento dela. O que falta sai em `pendencias`.
 */

export type ContaDoMes = { unidade: number; contaRm: string; icms: number; pis: number; cofins: number; linhaDREId: string | null; fora: boolean; semEstorno: boolean };
/** Os percentuais de aproveitamento do mês, em frações, pela chave "unidade|imposto". */
export type Aproveitamentos = ReadonlyMap<string, number>;
export const chaveDoAproveitamento = (unidade: number, imposto: ImpostoDaNota) => `${unidade}|${imposto}`;

export type ValorFinal = { unidade: number; linhaDREId: string; creditado: number; estornado: number };
export type Pendencias = { semDePara: Array<{ unidade: number; contaRm: string }>; semAproveitamento: Array<{ unidade: number; imposto: ImpostoDaNota }> };

const centavos = (x: number) => Math.round(x * 100) / 100;
const valorDe = (c: ContaDoMes, n: ImpostoDaNota) => (n === "ICMS" ? c.icms : n === "PIS" ? c.pis : c.cofins);

/** O Creditado da conta (a soma dos três impostos). */
export const creditadoDaConta = (c: ContaDoMes) => centavos(c.icms + c.pis + c.cofins);

/** O Estornado da conta sem arredondar; null quando falta o aproveitamento de um imposto creditado nela. */
function estornadoExato(c: ContaDoMes, aproveitamentos: Aproveitamentos): number | null {
  if (c.semEstorno) return 0;
  let soma = 0;
  for (const n of IMPOSTOS) {
    const valor = valorDe(c, n);
    if (valor === 0) continue;
    const p = aproveitamentos.get(chaveDoAproveitamento(c.unidade, n));
    if (p === undefined) return null;
    soma += valor * (1 - p);
  }
  return soma;
}

/** O Estornado da conta, em R$; null quando falta o aproveitamento. */
export function estornadoDaConta(c: ContaDoMes, aproveitamentos: Aproveitamentos): number | null {
  const e = estornadoExato(c, aproveitamentos);
  return e === null ? null : centavos(e);
}

/** O que falta para gravar: as contas sem De>Para e os aproveitamentos dos impostos creditados (fora os Sem Estorno) não digitados. */
export function pendenciasDoMes(contas: ContaDoMes[], aproveitamentos: Aproveitamentos): Pendencias {
  const semDePara = contas.filter((c) => !c.fora && !c.linhaDREId).map((c) => ({ unidade: c.unidade, contaRm: c.contaRm }));
  const precisam = new Set<string>();
  for (const c of contas) {
    if (c.fora || c.semEstorno) continue;
    for (const n of IMPOSTOS) if (valorDe(c, n) !== 0) precisam.add(chaveDoAproveitamento(c.unidade, n));
  }
  const semAproveitamento = [...precisam]
    .filter((k) => !aproveitamentos.has(k))
    .map((k) => {
      const [u, imposto] = k.split("|");
      return { unidade: Number(u), imposto: imposto as ImpostoDaNota };
    })
    .sort((a, b) => a.unidade - b.unidade || IMPOSTOS.indexOf(a.imposto) - IMPOSTOS.indexOf(b.imposto));
  return { semDePara, semAproveitamento };
}

export const completo = (p: Pendencias) => p.semDePara.length === 0 && p.semAproveitamento.length === 0;

/** Os valores finais por unidade e conta da DRE (as contas Fora dos Créditos e as sem De>Para ficam de fora), na ordem de entrada. */
export function valoresFinais(contas: ContaDoMes[], aproveitamentos: Aproveitamentos): ValorFinal[] {
  const somas = new Map<string, { unidade: number; linhaDREId: string; creditado: number; estornado: number }>();
  for (const c of contas) {
    if (c.fora || !c.linhaDREId) continue;
    const k = `${c.unidade}|${c.linhaDREId}`;
    const s = somas.get(k) ?? { unidade: c.unidade, linhaDREId: c.linhaDREId, creditado: 0, estornado: 0 };
    s.creditado += c.icms + c.pis + c.cofins;
    s.estornado += estornadoExato(c, aproveitamentos) ?? 0;
    somas.set(k, s);
  }
  return [...somas.values()].map((s) => ({ ...s, creditado: centavos(s.creditado), estornado: centavos(s.estornado) }));
}
