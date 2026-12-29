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
          rota="/cadastros-auxiliares/gestao-de-colaboradores/movimentacoes"
          titulo="Movimentações"
          oRegistro="a movimentação"
          conceito="Os tipos de movimentação do Quadro de Lotação (Admissão, Reposição, Desligamento, Abertura de Vaga…), com o Tipo de Movimentação, a contagem e o modelo de aprovação de cada um."
          etapas={[
            {
              titulo: "Tipo de Movimentação",
              texto:
                "Admissão, Demissão ou Atualização; vazio nas vagas. Ele decide o que se edita ao registrar a movimentação no Quadro de Lotação e quais classificações a lista traz.",
            },
            {
              titulo: "Tipo de Contagem",
              texto: "Positiva soma um colaborador ao quadro, Negativa subtrai um, e Nula não o muda, como nas vagas e na Atualização.",
            },
            {
              titulo: "Modelo de Aprovação",
              texto: "Na Automática, a movimentação vale ao ser registrada; na Manual, fica Pendente até a decisão na aba Aprovações do Quadro de Lotação.",
            },
          ]}
          oNovo="Cria um tipo de movimentação, com o Tipo de Movimentação, a descrição, o Tipo de Contagem e o Modelo de Aprovação. O nome não leva | [ nem ], que são da escrita das fórmulas."
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
