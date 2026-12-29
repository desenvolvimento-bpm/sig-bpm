import dados from "./enderecosAntigos.json";

/**
 * Os endereços antigos das telas (29/12/2026, pedido do Adão: os endereços das telas pelos nomes atuais dos processos, das telas e das abas,
 * como o caminho da barra do topo, sem o grupo do menu lateral). A tabela (enderecosAntigos.json) é uma só: o next.config.mjs a usa nos
 * redirecionamentos permanentes (um favorito ou um link antigo abre a tela no endereço novo), e as funções daqui, nos endereços guardados
 * antes da troca — os acessos da Auditoria e as larguras das colunas guardadas no navegador. Vale a primeira regra que casa.
 */
type Regra = { de: string; para: string };

/** O padrão do Next (":mes", ":tipo(a|b)", ":resto*") numa expressão, com os nomes dos parâmetros na ordem. */
function compilar(de: string): { re: RegExp; nomes: string[] } {
  const nomes: string[] = [];
  let fonte = "^";
  for (const parte of de.split("/").slice(1)) {
    const m = /^:([a-zA-Z]+)(?:\((.+)\))?(\*)?$/.exec(parte);
    if (!m) {
      fonte += "/" + parte.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      continue;
    }
    nomes.push(m[1]);
    fonte += m[3] ? "(?:/(.*))?" : `/(${m[2] ?? "[^/]+"})`;
  }
  return { re: new RegExp(`${fonte}$`), nomes };
}

const REGRAS = (dados.regras as Regra[]).map((r) => ({ ...compilar(r.de), para: r.para }));

/** O endereço novo de um endereço antigo de tela (a busca, ?…, fica); um endereço que não é antigo volta igual. */
export function enderecoAtual(endereco: string): string {
  const q = endereco.indexOf("?");
  const caminho = q < 0 ? endereco : endereco.slice(0, q);
  const busca = q < 0 ? "" : endereco.slice(q + 1);
  for (const r of REGRAS) {
    const m = r.re.exec(caminho);
    if (!m) continue;
    let destino = r.para;
    r.nomes.forEach((nome, i) => {
      destino = destino.replace(new RegExp(`:${nome}\\*?`), m[i + 1] ?? "");
    });
    const [semBusca, buscaDaRegra = ""] = destino.split("?");
    const limpo = semBusca.replace(/\/{2,}/g, "/").replace(/(.)\/$/, "$1");
    const juntas = [buscaDaRegra, busca].filter(Boolean).join("&");
    return juntas ? `${limpo}?${juntas}` : limpo;
  }
  return endereco;
}

/** Se o endereço é de antes da troca (casa com alguma regra). */
export const ehEnderecoAntigo = (endereco: string) => REGRAS.some((r) => r.re.test(endereco.split("?")[0]));
