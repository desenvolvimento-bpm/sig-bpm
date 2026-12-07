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
          rota="/gestao-de-colaboradores/cadastros/funcoes"
          titulo="Cargos"
          oRegistro="o cargo"
          importar="funcoes"
          exportarCargos
          comoExportar="Nos Cargos, o Excel traz todos os campos do modal, uma coluna por campo (na Matriz, o nome do campo com o nível entre parênteses), e serve de planilha para o Importar: preencha ou altere as células e importe o arquivo; a Data de Elaboração / Revisão e a Revisão, em amarelo, não se importam. O PDF traz uma ficha por cargo, com todos os campos e a Matriz em tabela."
          descricao="Os cargos dos colaboradores permitidos no Quadro de Lotação, com a descrição de cada um: o CBO, o Superior Imediato, a Data de Elaboração / Revisão e a Revisão, a Missão do Cargo, as Principais Atribuições, as Atividades, a Matriz de Diferenciação por Senioridade (Júnior, Pleno e Sênior) e as Competências Comportamentais."
          comoUsar={
            <ul>
              <li>
                Use Novo, à direita do título, para criar um cargo: o nome (que não se repete), o CBO, o Superior Imediato (um dos cargos ativos), a Descrição, a Missão
                do Cargo, as Principais Atribuições, as Atividades, a Matriz de Diferenciação por Senioridade (a Experiência Mínima Exigida, a Formação / Requisitos
                Técnicos, a Autonomia na Execução, a Supervisão Exercida sobre Outros e as Atividades Exclusivas do Nível, cada um para Júnior, Pleno e Sênior) e as
                Competências Comportamentais.
              </li>
              <li>
                A Data de Elaboração / Revisão e a Revisão são gravadas pelo sistema: ao criar o cargo, o dia e a Revisão 00. No modal do Editar, Gravar como Revisão,
                ao lado do Gravar, grava as alterações com a revisão seguinte (01, 02…) e o dia; Gravar as grava sem mudar a revisão.
              </li>
              <li>
                Nas Principais Atribuições e nas Competências Comportamentais, cada parágrafo começa com o marcador ▪: o Enter abre o parágrafo seguinte com ele, o
                Shift+Enter quebra a linha sem ele, e o texto colado ganha o marcador em cada linha. Para tirar o marcador de um parágrafo, apague-o.
              </li>
              <li>
                Use Importar, depois do Novo, para trazer os cargos de uma planilha (.xlsx) com a coluna Cargo e, se quiser, as colunas com os nomes dos campos do
                modal (na Matriz, o nome do campo com o nível entre parênteses, como Experiência Mínima Exigida (Júnior); no Superior Imediato, o nome de outro cargo
                da planilha; no Ativo, Sim ou Não). O Excel do Exportar já vem com essas colunas: preencha-o e importe-o. A coluna que a planilha não tem deixa o
                campo dos cargos já cadastrados como está (sem a coluna Ativo, os cargos da planilha ficam ativos). A prévia mostra cada linha como Nova, Alterada (o
                cargo já cadastrado, com outro conteúdo), Igual ou Inválida; os rótulos da tabela da prévia filtram, como nas outras tabelas. Uma linha inválida (o
                mesmo cargo repetido na planilha, um Superior Imediato que não está nela ou que está inativo nela, ou um Ativo que não é Sim nem Não) cancela a
                importação. Na planilha com várias abas, vale a que tem mais
                dessas colunas.
              </li>
              <li>
                A importação substitui o cadastro inteiro (para importar o Excel do Exportar, exporte sem filtros e sem Apenas Ativas): os cargos que não estão na
                planilha são excluídos (a prévia lista quais), e os da planilha são cadastrados
                de novo — o já cadastrado com o mesmo nome fica com os dados da planilha e com a revisão, e continua ligado ao Lançamento Inicial, às movimentações e
                aos cenários; o novo fica com a data de hoje e a Revisão 00. Se o Lançamento Inicial usa um cargo excluído, ele é apagado junto (importe-o de novo em
                seguida); um cargo excluído que está em movimentações do Quadro de Lotação ou nos cenários cancela a importação.
              </li>
              <li>No menu Ações de cada linha, Editar muda o cargo e Inativar o tira das listas de escolha; Reativar o devolve.</li>
              <li>
                Excluir só vale para o cargo que o Lançamento Inicial, as movimentações e os cenários não usam e que não é o Superior Imediato de outro; nos demais, o
                motivo aparece ao passar o mouse.
              </li>
              <li>Marque Apenas Ativas para esconder os cargos inativos, e use os filtros nos rótulos das colunas.</li>
            </ul>
          }
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
