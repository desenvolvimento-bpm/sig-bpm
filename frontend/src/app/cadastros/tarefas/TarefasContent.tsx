"use client";

import { usePermissions } from "@/context/PermissionContext";
import { plural } from "@/lib/texto";

import { AvisoLinhasDesativadas } from "../components/AvisoLinhasDesativadas";
import { ConsultaDeNovos } from "../components/ConsultaDeNovos";
import { ListaCadastroContent } from "../components/ListaCadastroContent";
import { consultasDeTarefasEProdutosService, type TarefaDoRm, type TarefasDoRm } from "../services/consultasDeTarefasEProdutosService";

/** O nome da tarefa como o SIG compara (sem diferença de maiúsculas e de espaços). */
const nomeDaTarefa = (t: string) => t.trim().replace(/\s+/g, " ").toUpperCase();
const inteiro = (n: number) => n.toLocaleString("pt-BR");
const reais = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const mesDe = (mes: string) => `${mes.slice(5)}/${mes.slice(0, 4)}`;

/**
 * A aba Tarefas (18/12/2026, pedido do Adão: a Correspondência Tarefa × Linha, que era um modal da aba Linhas, numa aba de Cadastros
 * Gerais › Controladoria, depois de Produtos, com a aparência da aba Departamentos e a consulta ao RM das tarefas novas): cada tarefa
 * das requisições e das notas fiscais com a linha de cada unidade e departamento do custo — Produção (Matriz), Produção (Filial), DVV
 * (Matriz), DVV (Filial), DVV (Serviços) e Serviços —, cada coluna com as linhas da unidade dela.
 */
export function TarefasContent() {
  const { hasPermission } = usePermissions();
  return (
    <ListaCadastroContent
      entidade="tarefas"
      rota="/cadastros/tarefas"
      titulo="Tarefas"
      rotuloDoNovo="Incluir Tarefa"
      acoesExtras={
        hasPermission("cadastro_controladoria.tarefas:editar") ? (
          <ConsultaDeNovos<TarefasDoRm, TarefaDoRm>
            entidade="tarefas"
            rotuloDoBotao="Consultar RM"
            titulo="Tarefas Novas no TOTVS RM"
            descricao="As tarefas das requisições e das notas fiscais do mês nos centros de custo de obra, com os tipos de movimento da importação, que ainda não estão na aba Tarefas. O RM é só lido; o + abre a inclusão com o nome da tarefa."
            campoDoNome="tarefa"
            chaveDoNome={nomeDaTarefa}
            consultar={consultasDeTarefasEProdutosService.tarefasDoRm}
            itensDe={(d) => d.tarefas}
            nomeDe={(t) => t.tarefa}
            colunas={[
              { chave: "tarefa", rotulo: "Tarefa", texto: (t) => t.tarefa },
              { chave: "requisicoes", rotulo: "Requisições", texto: (t) => inteiro(t.requisicoes), numero: (t) => t.requisicoes },
              { chave: "notas", rotulo: "Notas Fiscais", texto: (t) => inteiro(t.notas), numero: (t) => t.notas },
              { chave: "valor", rotulo: "Valor (R$)", texto: (t) => reais(t.valor), numero: (t) => t.valor },
              { chave: "centros", rotulo: "Centros de Obra", texto: (t) => inteiro(t.centros), numero: (t) => t.centros },
            ]}
            resumo={(d, novas) =>
              `${inteiro(d.lidas)} ${plural(d.lidas, "linha", "linhas")} do RM em ${mesDe(d.mes)} (sentenças ${d.sentencas.join(" e ")}), ${inteiro(d.deObra)} nos centros de obra (${inteiro(d.semTarefa)} sem tarefa); ${inteiro(d.tarefas.length)} ${plural(d.tarefas.length, "tarefa", "tarefas")}, ${inteiro(novas)} ${plural(novas, "nova", "novas")}.`
            }
            consultando="Consultando o TOTVS RM: as requisições e as notas fiscais do mês (pode levar alguns minutos)…"
            vazio="Nenhuma tarefa nova: todas as tarefas do mês nos centros de obra já estão na aba Tarefas."
          />
        ) : null
      }
      aviso={
        <AvisoLinhasDesativadas
          entidade="tarefas"
          campoDoNome="tarefa"
          titulo="Linhas Desativadas com Tarefas"
          texto="Os custos dessas tarefas não vão para a linha: entram pelo Rateio sem Tarefa. Edite as tarefas e troque a linha ou deixe a coluna em branco."
        />
      }
      comoUsar={
        <ul>
          <li>
            Cada linha da tabela é uma tarefa das requisições e das notas fiscais, com a linha de cada coluna: Produção (Matriz), Produção (Filial),
            DVV (Matriz), DVV (Filial), DVV (Serviços) e Serviços. Cada coluna lista só as linhas da unidade dela; em branco, a tarefa não tem linha ali.
            A tarefa escolhe a linha do custo na coluna dele: os custos de produção na de Produção, as despesas variáveis de venda na de DVV e os custos
            de serviços (CSM e CSC) na de Serviços.
          </li>
          <li>
            “Incluir Tarefa” abre o modal da tarefa nova: o nome (como o RM o manda) e a linha de cada coluna; nas colunas da Matriz, a Estrutura (a
            única linha dela) já vem escolhida. Toda tarefa precisa de ao menos uma linha. O lápis edita as linhas da tarefa, e a exclusão fica dentro
            da edição. O nome não muda depois: para corrigi-lo, exclua a tarefa e inclua de novo.
          </li>
          <li>
            “Consultar RM” lê no TOTVS RM as requisições e as notas fiscais de um mês (o anterior ao de hoje; para outro, escolha-o e clique em
            “Consultar”), com os tipos de movimento da importação e só nos centros de custo de obra, e lista as tarefas que ainda não estão aqui, com as
            requisições, as notas, o valor e os centros de obra de cada uma. O “+” abre a inclusão com o nome; ao gravar, a tarefa sai da lista. O RM
            é só lido, e a consulta pode levar alguns minutos.
          </li>
          <li>Use os filtros nos rótulos das colunas.</li>
          <li>
            Se uma linha desativada ainda tiver tarefas, um aviso vermelho as lista acima da tabela (a linha aparece como Desativada): edite as tarefas e
            troque a linha ou deixe a coluna em branco, porque os custos delas não vão para a linha.
          </li>
          <li>
            Vale na próxima apuração (a etapa Linhas) e na próxima carga do resultado realizado de um cenário analítico. Mudar as tarefas com uma
            competência apurada e ainda não fechada pede reapurar: até lá, ela não fecha, e a tela Resultados do mês mostra o aviso. Ao gravar, a
            mensagem diz quais competências reapurar.
          </li>
        </ul>
      }
      descricao="Cada tarefa das Requisições e das Notas Fiscais com a linha de cada unidade e departamento do custo: Produção (Matriz), Produção (Filial), DVV (Matriz), DVV (Filial), DVV (Serviços) e Serviços, cada coluna com as linhas da unidade dela. A unidade e a conta do custo não mudam: a tarefa escolhe a linha dele. Só os movimentos dos centros de custo das obras pedem tarefa; os dos demais centros vão às linhas pela Regra de Rateio de cada centro. Nos centros de obra, o documento com a tarefa vazia, o lançamento sem documento e a tarefa sem linha na coluna do custo vão pelo Rateio sem Tarefa (Cadastros Gerais › Controladoria › Rateios sem Tarefa). Nos Resultados por Linha, o custo vai à linha da tarefa na coluna dele. A referência realizada dos Cenários Analíticos divide os custos de cada conta entre as linhas na proporção dos documentos com a tarefa de cada uma, pela mesma coluna; o que não tem tarefa, ou tem uma tarefa fora da lista, vai pelo volume das linhas (em Serviços, pelos dias de acompanhamento, como nos Resultados por Linha: a linha sem acompanhamentos, como a Vedação, fica só com a tarefa). Cada exercício tem a sua lista."
    />
  );
}
