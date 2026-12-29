"use client";

import { usePermissions } from "@/context/PermissionContext";
import { plural } from "@/lib/texto";

import { AvisoLinhasDesativadas } from "@/app/cadastros-gerais/components/AvisoLinhasDesativadas";
import { ConsultaDeNovos } from "@/app/cadastros-gerais/components/ConsultaDeNovos";
import { ListaCadastroContent } from "@/app/cadastros-gerais/components/ListaCadastroContent";
import { etapaDasAbas, etapaDaTabela, etapaDoEditar, etapaDoNovo } from "@/app/cadastros-gerais/components/etapasDoCadastro";
import { consultasDeTarefasEProdutosService, type ProdutoDoPlannix, type ProdutosDoPlannix } from "@/app/cadastros-gerais/services/consultasDeTarefasEProdutosService";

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
      rota="/cadastros-gerais/controladoria/produtos"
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
      tour={[
        {
          titulo: "Produtos",
          texto:
            "Os produtos do Plannix e a linha das peças de cada um nas Listas Operacionais da origem Plannix: Projeto, Produção, Expedição e Montagem. A unidade de cada peça é a da linha.",
        },
        etapaDasAbas("Controladoria"),
        {
          titulo: "Linhas Desativadas",
          alvo: '[data-tour="linhas-desativadas"]',
          texto: "O quadro vermelho lista os produtos com uma linha desativada. Edite os produtos e troque a linha ou deixe a coluna em branco.",
          semAlvo: "Nenhum produto com linha desativada.",
        },
        etapaDaTabela("Cada produto com a linha das peças em cada lista, entre as linhas vigentes; em branco, o produto fica fora daquela lista."),
        {
          titulo: "Consultar Plannix",
          acao: "Consultar Plannix",
          texto:
            "Lê no Plannix, sem mudá-lo, as quatro listas de um mês e lista os produtos das peças que ainda não estão nesta aba. O + abre a inclusão com o nome do produto.",
          soQuemEdita: true,
        },
        etapaDoNovo("Incluir Produto", "Abre o modal do produto novo: o nome, como o Plannix o chama, e a linha de cada lista."),
        etapaDoEditar("O lápis edita as linhas do produto; a exclusão fica dentro da edição."),
        {
          titulo: "Produto Fora da Lista",
          texto:
            "As peças de um produto que não está nesta aba são recusadas na importação do Plannix, e a prévia mostra o nome dele: inclua-o e busque no Plannix de novo.",
        },
        {
          titulo: "Ao Gravar",
          texto:
            "A mudança vale na próxima busca no Plannix (Fechamento Mensal › Importações). Para levá-la a um mês aberto, reimporte as listas dele pelo Plannix e reapure.",
        },
      ]}
    />
  );
}
