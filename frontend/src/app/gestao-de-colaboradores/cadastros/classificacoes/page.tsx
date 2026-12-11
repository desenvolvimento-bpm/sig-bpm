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
          rota="/gestao-de-colaboradores/cadastros/classificacoes"
          titulo="Classificações"
          oRegistro="a classificação"
          descricao="As classificações de cada Tipo de Movimentação (os motivos padronizados de uma admissão, de uma demissão…), escolhidas ao registrar uma movimentação no Quadro de Lotação."
          comoUsar={
            <ul>
              <li>
                Use Novo, à direita do título, para criar uma classificação: o Tipo de Movimentação (Admissão, Demissão ou Atualização), a classificação e a
                descrição.
              </li>
              <li>
                No modal Nova Movimentação (Gestão de Colaboradores / Quadro de Lotação / Movimentações), a lista da Classificação traz as do Tipo de
                Movimentação da movimentação escolhida (o da aba Movimentações): numa Demissão, por exemplo, as da Demissão, em qualquer movimentação com esse
                tipo. A movimentação sem Tipo de Movimentação (como a Abertura de Vaga) fica sem classificação.
              </li>
              <li>No menu Ações de cada linha, Editar muda a classificação e Inativar a tira das listas de escolha; Reativar a devolve.</li>
              <li>
                Excluir tira a classificação do cadastro, depois da confirmação; a classificação usada em movimentações do Quadro de Lotação não se exclui (o
                motivo aparece ao passar o mouse): inative-a.
              </li>
              <li>Marque Apenas Ativas para esconder as inativas, e use os filtros nos rótulos das colunas.</li>
            </ul>
          }
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
