import { gunzipSync, gzipSync } from "node:zlib";

import type { TipoImportacao } from "../../../generated/prisma/enums.js";
import type { LinhaRm } from "./fontesRm.js";

/**
 * O retrato de uma busca no TOTVS RM (14/12/2026): as linhas que cada sentença devolveu para o mês e que entram na
 * importação, em JSON comprimido (gzip). É guardado como o arquivo enviado (pelo hash, na pasta das importações), e é a
 * prova do que foi importado: a prévia e o processamento leem as linhas dele e as levam direto aos registros do SIG, sem
 * passar por uma aba de planilha. O arquivo Excel é reconhecido pelo início do zip ("PK"); o retrato, pelo do gzip.
 *
 * Desde 17/12/2026, o mesmo retrato guarda também as buscas na API do Plannix (os Projetos, a Produção, a Expedição e a
 * Montagem; formato "SIG · Plannix"): a sentença é a rota do Plannix, e as linhas, as peças que entram, com os campos que o
 * SIG usa (importacoes/plannix/fontesPlannix.ts).
 */

export type ParteDoRetrato = {
  /** A sentença do RM; no Plannix, a rota (pecasProjetadas, producao, cargasexpedidas, pecasMontadas). */
  sentenca: string;
  /** De onde veio: o Plannix (17/12/2026); sem ele, o TOTVS RM. */
  origem?: "PLANNIX";
  /** Os parâmetros da sentença (a data de corte do estoque, o período…); no balancete, os do primeiro dia. */
  parametros?: Record<string, string | number>;
  /** As linhas da sentença que entram na importação (as dos tipos de movimento e das contas que a importação usa). */
  linhas: LinhaRm[];
  /** Todas as linhas que a sentença devolveu (no balancete, a soma dos dias). */
  lidas: number;
  /** O que ficou fora, com o motivo (os tipos de movimento que a planilha não usava, as contas patrimoniais…). */
  fora: Array<{ motivo: string; linhas: number }>;
};

export type RetratoDoRm = {
  formato: "SIG · TOTVS RM" | "SIG · Plannix";
  versao: 1;
  /** A competência buscada, aaaa-mm. */
  competencia: string;
  buscadoEm: string;
  tipos: Partial<Record<TipoImportacao, ParteDoRetrato>>;
};

export function gravarRetrato(retrato: RetratoDoRm): Buffer {
  return gzipSync(Buffer.from(JSON.stringify(retrato), "utf8"));
}

/** O conteúdo guardado é um retrato do RM ou do Plannix (gzip), e não um arquivo Excel. */
export const ehRetratoDoRm = (conteudo: Uint8Array) => conteudo.length > 2 && conteudo[0] === 0x1f && conteudo[1] === 0x8b;

/** Os retratos lidos, pelo hash (o conteúdo guardado não muda): os cinco tipos de uma busca leem o mesmo. */
const lidos = new Map<string, RetratoDoRm>();

export function lerRetrato(conteudo: Uint8Array, hash?: string): RetratoDoRm {
  const guardado = hash ? lidos.get(hash) : undefined;
  if (guardado) return guardado;
  const retrato = JSON.parse(gunzipSync(conteudo).toString("utf8")) as RetratoDoRm;
  if (retrato.formato !== "SIG · TOTVS RM" && retrato.formato !== "SIG · Plannix") throw new Error("O conteúdo guardado não é um retrato do TOTVS RM nem do Plannix.");
  if (hash) {
    lidos.set(hash, retrato);
    // Os três últimos bastam: a prévia e a fila de uma busca.
    if (lidos.size > 3) lidos.delete(lidos.keys().next().value!);
  }
  return retrato;
}

/** A descrição da origem nas mensagens e no resumo da importação: "TOTVS RM (BPM.CONTR.004)", "Plannix (producao)". */
export const origemDoRetrato = (parte: ParteDoRetrato) => `${parte.origem === "PLANNIX" ? "Plannix" : "TOTVS RM"} (${parte.sentenca})`;

/** O resumo da importação diz que ela veio de um retrato (o RM ou o Plannix): "TOTVS RM (…)" ou "Plannix (…)". */
export const ehOrigemDeRetrato = (aba: string) => aba.startsWith("TOTVS RM (") || aba.startsWith("Plannix (");
