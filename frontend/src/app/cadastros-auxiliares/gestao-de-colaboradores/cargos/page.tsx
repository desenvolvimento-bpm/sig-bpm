import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { CadastroDeColaboradores } from "../components/CadastroDeColaboradores";

/** Gestão de Colaboradores › Cadastros › Cargos (06/11/2026; Cargos desde 07/12/2026, a rota e a permissão continuam "funcoes"). */
export default function FuncoesPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="colaboradores_cadastros.funcoes:ler" fallback={<SemLeitura />}>
        <CadastroDeColaboradores
          entidade="colaboradores-funcoes"
          aba="funcoes"
          rota="/cadastros-auxiliares/gestao-de-colaboradores/cargos"
          titulo="Cargos"
          oRegistro="o cargo"
          importar="funcoes"
          exportarCargos
          conceito="Os cargos permitidos no Quadro de Lotação, com a descrição de cada um: o CBO, o Superior Imediato, a Missão do Cargo, as Principais Atribuições, as Atividades, a Matriz de Diferenciação por Senioridade e as Competências Comportamentais."
          etapas={[
            {
              titulo: "Revisões",
              texto:
                "A Data de Elaboração / Revisão e a Revisão são gravadas pelo SIG: o cargo novo nasce na Revisão 00. No Editar, Gravar como Revisão grava as alterações com a revisão seguinte; Gravar, sem mudar a revisão.",
            },
          ]}
          oNovo="Cria um cargo, com os campos da descrição. Nas Principais Atribuições e nas Competências Comportamentais, cada parágrafo começa com o marcador ▪; o Shift+Enter quebra a linha sem ele."
          oImportar="Substitui o cadastro inteiro pelos cargos de uma planilha (.xlsx), como o Excel do Exportar: os cargos que não estão nela saem do cadastro. A prévia mostra cada linha como Nova, Alterada, Igual ou Inválida, e uma linha inválida cancela a importação."
          etapasDoFim={[
            {
              titulo: "Exportar",
              acao: "Exportar",
              texto:
                "Leva os cargos da tabela, com todos os campos, a um arquivo Excel, que serve de planilha para o Importar, ou a um PDF, com uma ficha por cargo.",
            },
          ]}
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
