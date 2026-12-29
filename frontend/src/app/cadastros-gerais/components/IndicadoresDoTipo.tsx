import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ListaCadastroContent } from "./ListaCadastroContent";
import { ETAPA_DO_REAPURAR, etapaApenasAtivas, etapaDasAbas, etapaDaTabela, etapaDoEditar, etapaDoNovo } from "./etapasDoCadastro";

/**
 * Uma aba de Cadastros Gerais / Analítico (07/12/2026, pedido do Adão: a Reformulação dos Indicadores): os indicadores de um tipo —
 * Resultados, Operação, Performance, Eficiência ou Precificação (a ordem das abas, desde 17/12/2026) —, cada aba com o mesmo cadastro (a entidade do tipo, o modal, o
 * Testar e o arrastar das linhas para reordenar dentro do departamento).
 */
export type AbaDoIndicador = "resultados" | "performance" | "eficiencia" | "operacao" | "precificacao";

/** O nome da aba e o que os indicadores dela medem (o texto da tela). */
const DO_TIPO: Record<AbaDoIndicador, { nome: string; mede: string }> = {
  resultados: {
    nome: "Resultados",
    mede: "os resultados da empresa e de cada departamento: receitas, custos sobre a receita, margens, EBITDA, Resultado Financeiro e Resultado Líquido",
  },
  performance: {
    nome: "Performance",
    mede: "o desempenho de cada departamento: os volumes, a receita, os custos e a margem por m³, as despesas variáveis de venda e as vendas",
  },
  eficiencia: {
    nome: "Eficiência",
    mede: "a produção, a montagem e a receita líquida (a Eficiência da Operação) por colaborador, pelo Quadro de Lotação",
  },
  operacao: {
    nome: "Operação",
    mede: "a operação de cada departamento: os volumes, as liberações de projetos, os quadros de lotação e os indicadores do Comercial e do Administrativo",
  },
  precificacao: {
    nome: "Precificação",
    mede: "os custos de produção e de serviços que formam o preço, por dia de trabalho (R$/dia) e por m³ (R$/m³)",
  },
};

export function IndicadoresDoTipo({ aba }: { aba: AbaDoIndicador }) {
  const { nome, mede } = DO_TIPO[aba];
  return (
    <ProtectedLayout>
      <PermissionGuard permission={`cadastro_analitico.${aba}:ler`} fallback={<SemLeitura />}>
        <ListaCadastroContent
          entidade={`indicadores-${aba}`}
          rota={`/cadastros-gerais/analitico/${aba}`}
          titulo={`Indicadores de ${nome}`}
          apenasAtivas
          tour={[
            {
              titulo: `Indicadores de ${nome}`,
              texto: `Os indicadores de ${nome}: ${mede}. Eles formam a aba ${nome} dos Painéis de Bordo e entram nos cards das Apresentações de Resultados.`,
            },
            etapaDasAbas("Analítico"),
            etapaDaTabela("Os indicadores por Departamento (o Consolidado primeiro) e, dentro de cada um, pela Ordem. A Metodologia mostra a fórmula de cada indicador."),
            {
              titulo: "Mudar a Ordem",
              alvo: '[data-tour="alca-de-arrastar"]',
              texto:
                "Arraste a linha pela alça e solte sobre outra do mesmo departamento: a ordem grava na hora. Com um filtro ou a ordem de uma coluna, a alça fica apagada: limpe-os antes.",
              semAlvo: "A alça aparece no início de cada linha da tabela.",
              soQuemEdita: true,
            },
            etapaDoNovo(
              "Novo",
              "Abre o modal do indicador: o Nome, o Departamento, a Ordem, a Unidade de Medida, a Metodologia, o Acumulado e a Descrição, que o botão Metodologia do card mostra.",
            ),
            etapaDoEditar(
              "O lápis edita o indicador; a exclusão fica dentro da edição. Um indicador com valores importados ou digitados, ou usado por outro, não se exclui: inative-o.",
            ),
            {
              titulo: "Metodologia",
              texto:
                "No modal, a fórmula se monta com itens (linhas da DRE, Listas Operacionais, metas do Orçamento, outros indicadores, Quadro de Lotação), operadores e números. O Testar mostra o valor na competência fechada mais recente, sem gravar.",
            },
            etapaApenasAtivas("Ligada, a tabela esconde os indicadores inativos, que saem dos Painéis de Bordo."),
            {
              titulo: "Nome",
              texto:
                "O Nome é único entre os indicadores de todas as abas e muda a qualquer momento: as fórmulas, os cards e os cenários mostram o nome novo. As importações recusam o nome antigo: mude-o também nas planilhas.",
            },
            { ...ETAPA_DO_REAPURAR, texto: `${ETAPA_DO_REAPURAR.texto} Trocar o nome, a Descrição ou a ordem não pede reapurar.` },
          ]}
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
