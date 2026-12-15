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
          rota="/gestao-de-colaboradores/cadastros/lancamento-inicial"
          titulo="Lançamento Inicial"
          oRegistro="o colaborador do Lançamento Inicial"
          importar="lancamento-inicial"
          lancamentoInicial
          descricao="A carga inicial dos colaboradores: o quadro de lotação do início de uma competência, um colaborador por linha, com a unidade, o tipo (CLT, PJ, Aprendiz ou Estagiário), a matrícula, o cargo e o centro de custo. É o saldo inicial do indicador Quadro de Lotação; as movimentações contam a partir dele."
          comoUsar={
            <ul>
              <li>
                Use Novo, à direita do título, para incluir um colaborador no Lançamento Inicial já importado (na mesma competência), com a unidade, o tipo, a
                Matrícula (opcional: um número inteiro, sem pontos, que não se repete no Lançamento Inicial), o cargo e o centro de custo. A tabela traz as mesmas
                colunas do modal.
              </li>
              <li>
                Use Importar, depois do Novo, para trazer o quadro de uma planilha (.xlsx) com as colunas Unidade, Tipo (CLT, PJ, Aprendiz ou Estagiário), Matrícula
                (opcional), Cargo e Centro de Custo (o código ou o nome do cadastro), um colaborador por linha. O Excel do Exportar da aba já vem com essas
                colunas e volta pelo Importar. Escolha no modal a competência do quadro: a planilha é o quadro do início
                desse mês.
              </li>
              <li>
                A prévia confere cada linha com os cadastros: uma unidade, cargo ou centro de custo não cadastrado (ou inativo), um tipo fora dos quatro ou uma
                matrícula que não é um número inteiro (ou que se repete na planilha) torna a linha inválida e cancela a importação. As outras colunas da planilha (como as de salário e de benefícios) não se importam. Os rótulos da tabela da
                prévia filtram, como nas outras tabelas. A importação apaga o Lançamento Inicial anterior inteiro e grava as linhas da planilha. A importação dos
                Cargos que exclui um cargo usado aqui também apaga o Lançamento Inicial: importe-o de novo em seguida.
              </li>
              <li>No menu Ações de cada linha, Editar muda o colaborador e Excluir o tira do Lançamento Inicial, depois da confirmação.</li>
              <li>
                As unidades e os centros de custo são os dos Cadastros Gerais do exercício do ano da competência do Lançamento Inicial (Cadastros Gerais
                / Exercícios): o modal e a importação só aceitam esses. Na edição, o colaborador que já tem uma unidade ou um centro de fora do
                exercício pode mantê-los.
              </li>
              <li>
                Com alguma competência fechada no Quadro de Lotação, o Lançamento Inicial não se edita: o Novo, o Importar e o menu Ações somem (para mudar o
                quadro inicial, reabra as competências fechadas no Quadro de Lotação). A importação dos Cargos que apagaria o Lançamento Inicial também é recusada.
              </li>
              <li>
                Acima da tabela, um card de destaque com os totais numa linha: o Total de colaboradores e os de cada unidade e de cada departamento, com o
                percentual do total ao lado (parado sobre um número, a dica traz os colaboradores e o percentual). A unidade é a do colaborador;
                o departamento, o do cadastro Departamentos (Cadastros Gerais / Controladoria) com o grupo da DRE do centro de custo (Produção, Montagem,
                Administrativo…). O card segue os filtros dos rótulos das colunas.
              </li>
            </ul>
          }
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
