import { getPrismaClient } from "../../config/prisma.js";
import { CHAVES_DE_RATEIO, NOME_DA_CHAVE } from "./rateiosService.js";
import { nomeDoBalde } from "../cadastros/nomesDasUnidades.js";

/**
 * A Verificação das Regras de Rateio das chaves (14/10/2026; desde 14/12/2026, os Exercícios, sem vigência), o quadro acima da tabela
 * da aba Regras de Rateio, no exercício aberto: as chaves sem regra ativa, as regras de percentual fixo cujos destinos não somam 100% e
 * as sem os percentuais por linha. A tela Percentuais Fixos (14/10/2026) saiu em 02/12/2026, com as Regras de Rateio unificadas.
 */

// Os destinos na ordem das telas; a Matriz e a Filial com o nome do cadastro (25/11/2026).
const DESTINOS_NA_ORDEM = ["MATRIZ", "FILIAL", "MONTAGEM", "COMPLEMENTAR"];
const nomeDoDestino = (d: string) => nomeDoBalde(d) ?? ({ MONTAGEM: "Montagem", COMPLEMENTAR: "Complementar" } as Record<string, string>)[d] ?? d;
const nomeDaChave = (c: string) => NOME_DA_CHAVE[c] ?? c;

export const percentuaisFixosService = {
  /** Os avisos das regras das chaves no exercício da vez. */
  async verificacao() {
    const rs = await getPrismaClient().regraRateio.findMany({
      where: { rateio: { ativo: true } },
      select: { chave: true, destino: true, percentualFixo: true, rateio: { select: { nome: true } }, linhas: { select: { linhaId: true } } },
    });
    const avisos: string[] = [];
    for (const chave of CHAVES_DE_RATEIO)
      if (!rs.some((r) => r.chave === chave))
        avisos.push(`${nomeDaChave(chave)}: nenhuma regra ativa neste exercício. Os lançamentos de rateio dela não vão para nenhuma unidade.`);
    const somas = new Map<string, { soma: number; nome: string }>();
    for (const r of rs.filter((x) => x.percentualFixo !== null)) {
      const k = r.chave;
      somas.set(k, { soma: (somas.get(k)?.soma ?? 0) + Number(r.percentualFixo), nome: r.rateio?.nome ?? nomeDaChave(r.chave) });
    }
    for (const [chave, { soma, nome }] of somas)
      if (Math.abs(soma - 1) > 0.00005)
        avisos.push(`${nomeDaChave(chave)}: os percentuais fixos da regra ${nome} somam ${(soma * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%, e não 100%.`);
    // As regras fixas sem os percentuais por linha (26/10/2026; as de antes deles): nos destinos com percentual, a parte de rateio vai
    // às linhas pela base por linha até a regra ser editada.
    const semLinhas = new Map<string, string[]>();
    for (const r of rs.filter((x) => x.percentualFixo !== null && Number(x.percentualFixo) > 0 && !x.linhas.length))
      semLinhas.set(r.chave, [...(semLinhas.get(r.chave) ?? []), nomeDoDestino(r.destino) ?? r.destino]);
    const ordem = DESTINOS_NA_ORDEM.map(nomeDoDestino);
    for (const [chave, nomes] of semLinhas) {
      const destinos = nomes.sort((a, b) => ordem.indexOf(a) - ordem.indexOf(b));
      const lista = destinos.length === 1 ? destinos[0] : `${destinos.slice(0, -1).join(", ")} e ${destinos[destinos.length - 1]}`;
      avisos.push(`${nomeDaChave(chave)}: os percentuais fixos não têm os percentuais por linha (${lista}): nas linhas, essa parte segue a base por linha do Rateio até a regra ser editada.`);
    }
    return { avisos };
  },
};
