"use client";

import { usePermissions } from "@/context/PermissionContext";
import { plural } from "@/lib/texto";

import { AvisoLinhasDesativadas } from "../components/AvisoLinhasDesativadas";
import { ConsultaDeNovos } from "../components/ConsultaDeNovos";
import { ListaCadastroContent } from "../components/ListaCadastroContent";
import { consultasDeTarefasEProdutosService, type ProdutoDoPlannix, type ProdutosDoPlannix } from "../services/consultasDeTarefasEProdutosService";

/** O nome do produto como o SIG compara: sem diferença de maiúsculas, acentos e espaços (como na importação do Plannix). */
const chaveDoProduto = (nome: string) =>
  nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
const inteiro = (n: number) => n.toLocaleString("pt-BR");
const m3 = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const mesDe = (mes: string) => `${mes.slice(5)}/${mes.slice(0, 4)}`;

/**
 * A aba Produtos (17/12/2026, pedido do Adão; 18/12/2026, com a aparência da aba Departamentos e a consulta ao Plannix dos produtos
 * novos): cada produto do Plannix com a linha das peças dele em cada Lista Operacional da origem Plannix (Projeto, Produção, Expedição e
 * Montagem), entre as linhas vigentes.
 */
export function ProdutosContent() {
  const { hasPermission } = usePermissions();
  return (
    <ListaCadastroContent
      entidade="produtos"
      rota="/cadastros/produtos"
      titulo="Produtos"
      rotuloDoNovo="Incluir Produto"
      acoesExtras={
        hasPermission("cadastro_controladoria.produtos:editar") ? (
          <ConsultaDeNovos<ProdutosDoPlannix, ProdutoDoPlannix>
            entidade="produtos"
            rotuloDoBotao="Consultar Plannix"
            titulo="Produtos Novos no Plannix"
            descricao="Os produtos das peças que a importação do mês leria nas quatro listas do Plannix (com as regras da importação) e que ainda não estão na aba Produtos. O Plannix é só lido; o + abre a inclusão com o nome do produto."
            campoDoNome="nome"
            chaveDoNome={chaveDoProduto}
            consultar={consultasDeTarefasEProdutosService.produtosDoPlannix}
            itensDe={(d) => d.produtos}
            nomeDe={(p) => p.produto}
            colunas={[
              { chave: "produto", rotulo: "Produto", texto: (p) => p.produto },
              { chave: "projeto", rotulo: "Projeto", texto: (p) => inteiro(p.pecas.PROJETO), numero: (p) => p.pecas.PROJETO },
              { chave: "producao", rotulo: "Produção", texto: (p) => inteiro(p.pecas.PRODUCAO), numero: (p) => p.pecas.PRODUCAO },
              { chave: "expedicao", rotulo: "Expedição", texto: (p) => inteiro(p.pecas.EXPEDICAO), numero: (p) => p.pecas.EXPEDICAO },
              { chave: "montagem", rotulo: "Montagem", texto: (p) => inteiro(p.pecas.MONTAGEM), numero: (p) => p.pecas.MONTAGEM },
              { chave: "volume", rotulo: "Volume (m³)", texto: (p) => m3(p.volume), numero: (p) => p.volume },
              { chave: "unidades", rotulo: "Unidade no Plannix", texto: (p) => p.unidades.join(", ") || "—" },
            ]}
            resumo={(d, novos) =>
              `${inteiro(d.pecas)} ${plural(d.pecas, "peça", "peças")} do Plannix em ${mesDe(d.mes)} (as quatro listas, com as regras da importação; ${inteiro(d.semProduto)} sem produto); ${inteiro(d.produtos.length)} ${plural(d.produtos.length, "produto", "produtos")}, ${inteiro(novos)} ${plural(novos, "novo", "novos")}.`
            }
            consultando="Consultando o Plannix: as quatro listas do mês, uma de cada vez…"
            vazio="Nenhum produto novo: todos os produtos das peças do mês já estão na aba Produtos."
          />
        ) : null
      }
      aviso={
        <AvisoLinhasDesativadas
          entidade="produtos"
          campoDoNome="nome"
          titulo="Linhas Desativadas com Produtos"
          texto="As peças desses produtos iriam para uma linha desativada. Edite os produtos e troque a linha ou deixe a coluna em branco."
        />
      }
      comoUsar={
        <ul>
          <li>
            Cada linha é um produto do Plannix (o nome como o Plannix o chama, sem diferença de maiúsculas e acentos) com a linha das peças dele em cada
            Lista Operacional que vem do Plannix: Projeto, Produção, Expedição e Montagem. As listas do modal têm as linhas vigentes da aba Linhas,
            agrupadas pela unidade; em branco, o produto fica fora daquela lista (a SAPATA, moldada na obra, fica fora da Produção).
          </li>
          <li>
            A unidade de cada peça é a da linha (a Estrutura na Matriz; os Alveolares e as Estacas na Filial; as demais em Serviços). As regras que não
            são do produto continuam: na Produção, só as concretagens liberadas; na Expedição, só as peças expedidas; na Montagem, só as obras de venda
            global (sigla com G); nos Projetos, todas as peças, e o rateio de projeto conta só as obras de venda global.
          </li>
          <li>
            A peça numa linha de Serviços fica na unidade Serviços. No Projeto, na Produção e na Expedição, ela sai dos rateios por volume da Matriz e
            da Filial e do estoque; na Produção e na Expedição, a Receita Prévia a valoriza em Serviços pelo preço do contrato da linha (sem ele, zero,
            com aviso). Na Montagem, a lista inteira já vai para a linha Montagem nos Resultados por Linha.
          </li>
          <li>
            “Incluir Produto” abre o modal do produto novo: o nome e a linha de cada coluna. O lápis edita, e a exclusão fica dentro da edição.
          </li>
          <li>
            “Consultar Plannix” lê no Plannix as quatro listas de um mês (o anterior ao de hoje; para outro, escolha-o e clique em “Consultar”), com as
            regras da importação, e lista os produtos das peças que ainda não estão aqui, com as peças de cada lista, o volume e a unidade do Plannix
            (Unidade 01 é a Matriz, e Unidade 02, a Filial; o Plannix só a informa nos Projetos e na Produção). O “+” abre a inclusão com o nome; ao
            gravar, o produto sai da lista. O Plannix é só lido.
          </li>
          <li>
            Um produto que o Plannix mandar e não estiver aqui tem as peças recusadas na importação, e a prévia mostra o nome dele: inclua-o (pelo
            “Consultar Plannix” ou pelo “Incluir Produto”) e busque no Plannix de novo.
          </li>
          <li>
            Mudar este cadastro vale na próxima busca no Plannix (Fechamento Mensal › Importações, origem Plannix): a importação já feita guarda a linha
            de cada peça. Para levar a mudança a um mês aberto, reimporte as listas dele pelo Plannix e reapure.
          </li>
          <li>Use os filtros nos rótulos das colunas.</li>
        </ul>
      }
      descricao="Os produtos do Plannix e a linha das peças de cada um nas Listas Operacionais da origem Plannix (Projeto, Produção, Expedição e Montagem), entre as linhas vigentes; em branco, o produto fica fora da lista. Cada exercício tem a sua lista."
    />
  );
}
