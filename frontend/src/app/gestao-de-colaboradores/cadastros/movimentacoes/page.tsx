import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { CadastroDeColaboradores } from "../components/CadastroDeColaboradores";

/** Gestão de Colaboradores › Cadastros › Movimentações (06/11/2026): os tipos de movimentação do Quadro de Lotação. */
export default function MovimentacoesPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="colaboradores_cadastros.movimentacoes:ler" fallback={<SemLeitura />}>
        <CadastroDeColaboradores
          entidade="colaboradores-movimentacoes"
          aba="movimentacoes"
          rota="/gestao-de-colaboradores/cadastros/movimentacoes"
          titulo="Movimentações"
          oRegistro="a movimentação"
          descricao="Os tipos de movimentação do Quadro de Lotação (Admissão, Reposição, Desligamento, Abertura de Vaga, Encerramento de Vaga…), com o Tipo de Movimentação (Admissão, Demissão ou Atualização), a contagem e o modelo de aprovação de cada um."
          comoUsar={
            <ul>
              <li>
                Use Novo, à direita do título, para criar uma movimentação: o nome (Movimentação) e, ao lado, o Tipo de Movimentação, a descrição, o Tipo de
                Contagem e o Modelo de Aprovação.
              </li>
              <li>
                Tipo de Movimentação: Admissão, Demissão ou Atualização; vazio nas demais (como a Abertura e o Encerramento de Vaga). Na Demissão, o registro da
                movimentação no Quadro de Lotação pede a Origem e a Data de Admissão do colaborador; nas outras, os dois campos ficam desabilitados. No registro,
                o centro de custo, o tipo e o cargo vêm da matrícula e ficam bloqueados, salvo na Atualização, em que se editam: ela muda o centro, o tipo ou o
                cargo de um colaborador do quadro, com a contagem sempre Nula (o SIG grava Nula), e tira o colaborador da linha anterior para pô-lo na nova. As
                Classificações (aba Classificações) são do Tipo de Movimentação: o registro lista as do tipo da movimentação.
              </li>
              <li>
                Tipo de Contagem: Positiva soma um colaborador ao Quadro de Lotação (Admissão, Reposição), Negativa subtrai um (Desligamento) e Nula não muda o
                quadro (Abertura e Encerramento de Vaga).
              </li>
              <li>
                Modelo de Aprovação: na Automática, a movimentação vale assim que é registrada; na Manual, fica Pendente até o gestor do centro de custo aprová-la
                ou recusá-la.
              </li>
              <li>No menu Ações de cada linha, Editar muda a movimentação e Inativar a tira das listas de escolha; Reativar a devolve.</li>
              <li>
                O nome muda a qualquer momento (sem | [ ou ], que são da escrita das fórmulas): a Metodologia dos indicadores que contam a movimentação
                (Cadastros Gerais / Analítico, na aba do tipo do indicador) passa a mostrar o nome novo e continua com os mesmos valores.
              </li>
              <li>
                Excluir só vale para a movimentação sem registros no Quadro de Lotação e fora da Metodologia dos indicadores; nas demais, o motivo aparece ao
                passar o mouse.
              </li>
              <li>Marque Apenas Ativas para esconder as inativas, e use os filtros nos rótulos das colunas.</li>
            </ul>
          }
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
