import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { CadastroDeColaboradores } from "../components/CadastroDeColaboradores";

/** Gestão de Colaboradores › Cadastros › Classificações (06/11/2026): as de cada Tipo de Movimentação (desde 10/12/2026). */
export default function ClassificacoesPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="colaboradores_cadastros.classificacoes:ler" fallback={<SemLeitura />}>
        <CadastroDeColaboradores
          entidade="colaboradores-classificacoes"
          aba="classificacoes"
          rota="/cadastros-auxiliares/gestao-de-colaboradores/classificacoes"
          titulo="Classificações"
          oRegistro="a classificação"
          conceito="As classificações de cada Tipo de Movimentação: os motivos padronizados de uma admissão, de uma demissão ou de uma atualização, escolhidos ao registrar uma movimentação no Quadro de Lotação."
          etapas={[
            {
              titulo: "Na Nova Movimentação",
              texto:
                "A lista da Classificação traz só as do Tipo de Movimentação da movimentação escolhida. A movimentação sem ele, como a Abertura de Vaga, fica sem classificação.",
            },
          ]}
          oNovo="Cria uma classificação: o Tipo de Movimentação (Admissão, Demissão ou Atualização), a classificação e a descrição."
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
