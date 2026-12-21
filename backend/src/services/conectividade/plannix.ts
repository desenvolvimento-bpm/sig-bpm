import { FONTES_PLANNIX, TIPOS_DO_PLANNIX } from "../importacoes/plannix/fontesPlannix.js";
import { enderecoDoPlannix, limites, plannixConfigurado, testarChaveDoPlannix } from "../plannix/clientePlannix.js";

/**
 * A aba Plannix da tela Externo da Central de Conectividade (17/12/2026, pedido do Adão): o endereço da API do Plannix, se a
 * chave está configurada (nunca a chave, que fica no .env do backend, PLANNIX_API_KEY), o Testar Chave (o GET /test, que não
 * entra no limite das consultas /bi) e as rotas das importações do Fechamento Mensal (a origem Plannix do Importar).
 */
export const plannix = {
  situacao() {
    return {
      endereco: enderecoDoPlannix(),
      configurado: plannixConfigurado(),
      /** A espera quando o Plannix recusa por excesso de consultas da BPM ao mesmo tempo (o guia: 125 s). */
      esperaDoLimiteSegundos: Math.round(limites.esperaDoLimiteDaBpmMs / 1000),
      tentativas: limites.tentativas,
      importacoes: TIPOS_DO_PLANNIX.map((tipo) => {
        const f = FONTES_PLANNIX[tipo];
        return { tipo, rotulo: f.rotulo, rota: f.rota, parametros: ["dataInicial", "dataFinal"], regra: f.regra };
      }),
    };
  },

  testarChave: testarChaveDoPlannix,
};
