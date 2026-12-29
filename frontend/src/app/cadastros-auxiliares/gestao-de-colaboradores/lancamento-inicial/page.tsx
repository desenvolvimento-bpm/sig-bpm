import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { CadastroDeColaboradores } from "../components/CadastroDeColaboradores";

/** Gestão de Colaboradores › Cadastros › Lançamento Inicial (06/11/2026): a carga inicial dos colaboradores. */
export default function LancamentoInicialPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="colaboradores_cadastros.lancamento_inicial:ler" fallback={<SemLeitura />}>
        <CadastroDeColaboradores
          entidade="colaboradores-lancamento-inicial"
          aba="lancamento_inicial"
          rota="/cadastros-auxiliares/gestao-de-colaboradores/lancamento-inicial"
          titulo="Lançamento Inicial"
          oRegistro="o colaborador do Lançamento Inicial"
          importar="lancamento-inicial"
          lancamentoInicial
          conceito="O quadro de lotação do início de uma competência, um colaborador por linha, com a unidade, o tipo, a matrícula, o cargo e o centro de custo. As movimentações do Quadro de Lotação contam a partir dele."
          etapas={[
            {
              titulo: "Totais",
              alvo: '[data-tour="faixa-de-indicadores"]',
              texto: "O Total de colaboradores e os de cada unidade e departamento, com o percentual do total. Os totais seguem os filtros dos rótulos da tabela.",
              semAlvo: "Nenhum colaborador no Lançamento Inicial.",
            },
          ]}
          oNovo="Inclui um colaborador no Lançamento Inicial já importado, com a unidade, o tipo, a Matrícula (opcional: um número inteiro, que não se repete), o cargo e o centro de custo."
          oImportar="Substitui o Lançamento Inicial pelo quadro de uma planilha (.xlsx), como o Excel do Exportar, na competência escolhida. A prévia confere cada linha com os cadastros, e uma linha inválida cancela a importação."
          etapasDoFim={[
            {
              titulo: "Exercício",
              texto: "As unidades e os centros de custo são os dos Cadastros Gerais do exercício do ano da competência: o Novo e o Importar só aceitam esses.",
            },
            {
              titulo: "Competências Fechadas",
              texto:
                "Com alguma competência fechada no Quadro de Lotação, o Lançamento Inicial não se edita: o Novo, o Importar e o menu Ações somem. Para mudá-lo, reabra as competências fechadas.",
            },
          ]}
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
