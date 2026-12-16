import { env } from "../../config/env.js";
import { FONTES_RM, TIPOS_DO_RM, linhasDoResultado } from "../importacoes/rm/fontesRm.js";
import { realizarConsultaSql } from "../totvs/consultaSql.js";
import { SENTENCA_CENTROS_CUSTO } from "../totvs/centrosCustoSync.js";
import { SENTENCA_CONTAS_CONTABEIS } from "../totvs/contaContabilSync.js";
import { SENTENCA_FORNECEDORES } from "../totvs/fornecedoresSync.js";
import { SENTENCA_PRODUTOS } from "../totvs/produtosSync.js";
import { SENTENCA_TIPOS_MOVIMENTO } from "../totvs/tiposMovimentoSync.js";

/**
 * A aba TOTVS RM da tela Externo da Central de Conectividade (14/12/2026, pedido do Adão): as informações da conexão do SIG
 * com o TOTVS RM e as sentenças que ele usa. A conexão fica no .env do backend (TOTVS_CONSULTA_SQL_URL, TOTVS_USER,
 * TOTVS_PASSWORD, TOTVS_CODCOLIGADA e TOTVS_CODSISTEMA), como a chave da Ferramenta de Planejamento: a senha nunca vai ao
 * banco, às telas, ao git ou ao log — a tela só diz se ela está configurada. O Testar Conexão roda uma sentença leve.
 */

/** A sentença do Testar Conexão: as devoluções de um dia (leve, só leitura). */
const SENTENCA_DO_TESTE = "BPM.CONTR.005";

/** O erro do RM no formato da tela (nunca 401, que no SIG desconecta o usuário). */
export class TotvsRmError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message);
  }
}

const parametrosDaFonte = (tipo: (typeof TIPOS_DO_RM)[number]) => Object.keys(FONTES_RM[tipo].parametros("01/01/2027", "31/01/2027", env.TOTVS_CODCOLIGADA));

export const totvsRm = {
  /** A conexão (sem a senha) e as sentenças: as das importações do Fechamento Mensal e as das sincronizações dos cadastros. */
  situacao() {
    return {
      endereco: env.TOTVS_CONSULTA_SQL_URL ?? null,
      // O wsDataServer (a leitura de um movimento, o botão Itens): o mesmo servidor, outro serviço.
      enderecoDataServer: env.TOTVS_CONSULTA_SQL_URL ? env.TOTVS_CONSULTA_SQL_URL.replace("/wsConsultaSQL/IwsConsultaSQL", "/wsDataServer/IwsDataServer") : null,
      usuario: env.TOTVS_USER ?? null,
      senhaConfigurada: Boolean(env.TOTVS_PASSWORD),
      configurado: Boolean(env.TOTVS_CONSULTA_SQL_URL && env.TOTVS_USER && env.TOTVS_PASSWORD),
      coligada: env.TOTVS_CODCOLIGADA,
      sistema: env.TOTVS_CODSISTEMA,
      importacoes: TIPOS_DO_RM.map((tipo) => {
        const f = FONTES_RM[tipo];
        return {
          tipo,
          rotulo: f.rotulo,
          sentenca: f.sentenca,
          sistema: f.codSistema,
          coligadaDaChave: f.codColigada ?? env.TOTVS_CODCOLIGADA,
          parametros: parametrosDaFonte(tipo),
          porDia: Boolean(f.porDia),
        };
      }),
      cadastros: [
        { rotulo: "Contas Contábeis", sentenca: SENTENCA_CONTAS_CONTABEIS, ativa: env.CONTA_CONTABIL_SYNC_ATIVO },
        { rotulo: "Centros de Custo", sentenca: SENTENCA_CENTROS_CUSTO, ativa: env.CENTRO_CUSTO_SYNC_ATIVO },
        { rotulo: "Fornecedores", sentenca: SENTENCA_FORNECEDORES, ativa: env.FORNECEDOR_SYNC_ATIVO },
        { rotulo: "Produtos", sentenca: SENTENCA_PRODUTOS, ativa: env.PRODUTO_SYNC_ATIVO },
        { rotulo: "Tipos de Movimento", sentenca: SENTENCA_TIPOS_MOVIMENTO, ativa: env.TIPO_MOVIMENTO_SYNC_ATIVO },
      ],
    };
  },

  /** O Testar Conexão: as devoluções de hoje (BPM.CONTR.005), para conferir o endereço, o usuário, a senha e a licença. */
  async testarConexao() {
    if (!this.situacao().configurado) throw new TotvsRmError("A conexão com o TOTVS RM não está configurada neste servidor (o .env do backend).", 400);
    const hoje = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(new Date());
    const inicio = Date.now();
    try {
      const xml = await realizarConsultaSql(SENTENCA_DO_TESTE, {
        codSistema: FONTES_RM.DEVOLUCAO.codSistema,
        parametros: FONTES_RM.DEVOLUCAO.parametros(hoje, hoje, env.TOTVS_CODCOLIGADA),
        timeoutMs: 60_000,
      });
      return { sentenca: SENTENCA_DO_TESTE, dia: hoje, linhas: linhasDoResultado(xml).length, ms: Date.now() - inicio };
    } catch (error) {
      const motivo = error instanceof Error ? error.message.replace(/^TOTVS RM: /, "") : String(error);
      throw new TotvsRmError(`O TOTVS RM não atendeu: ${motivo}`);
    }
  },
};
