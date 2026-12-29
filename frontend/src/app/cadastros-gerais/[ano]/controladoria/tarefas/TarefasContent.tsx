"use client";

import { usePermissions } from "@/context/PermissionContext";
import { plural } from "@/lib/texto";

import { AvisoLinhasDesativadas } from "@/app/cadastros-gerais/components/AvisoLinhasDesativadas";
import { ConsultaDeNovos } from "@/app/cadastros-gerais/components/ConsultaDeNovos";
import { ListaCadastroContent } from "@/app/cadastros-gerais/components/ListaCadastroContent";
import { etapaDasAbas, etapaDaTabela, etapaDoEditar, etapaDoNovo } from "@/app/cadastros-gerais/components/etapasDoCadastro";
import { consultasDeTarefasEProdutosService, type TarefaDoRm, type TarefasDoRm } from "@/app/cadastros-gerais/services/consultasDeTarefasEProdutosService";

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
      rota="/cadastros-gerais/controladoria/tarefas"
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
      tour={[
        {
          titulo: "Tarefas",
          texto:
            "Cada tarefa das requisições e das notas fiscais com a linha de cada unidade e departamento do custo. Nos centros de custo de obra, a tarefa escolhe a linha do custo; a unidade e a conta não mudam.",
        },
        etapaDasAbas("Controladoria"),
        {
          titulo: "Linhas Desativadas",
          alvo: '[data-tour="linhas-desativadas"]',
          texto:
            "O quadro vermelho lista as tarefas com uma linha desativada: os custos delas entram pelo Rateio sem Tarefa. Edite as tarefas e troque a linha ou deixe a coluna em branco.",
          semAlvo: "Nenhuma tarefa com linha desativada.",
        },
        etapaDaTabela(
          "As colunas Produção (Matriz), Produção (Filial), DVV (Matriz), DVV (Filial), DVV (Serviços) e Serviços têm a linha da tarefa em cada uma, entre as linhas da unidade dela; em branco, a tarefa não tem linha ali.",
        ),
        {
          titulo: "Consultar RM",
          acao: "Consultar RM",
          texto:
            "Lê no TOTVS RM, sem mudá-lo, as requisições e as notas fiscais de um mês nos centros de obra e lista as tarefas que ainda não estão nesta aba. O + abre a inclusão com o nome da tarefa.",
          soQuemEdita: true,
        },
        etapaDoNovo("Incluir Tarefa", "Abre o modal da tarefa nova: o nome, como o RM o manda, e a linha de cada coluna. O nome não muda depois de gravado."),
        etapaDoEditar("O lápis edita as linhas da tarefa; a exclusão fica dentro da edição."),
        {
          titulo: "Sem Tarefa",
          texto:
            "Nos centros de obra, o documento com a tarefa vazia, o lançamento sem documento e a tarefa sem linha na coluna do custo vão pelo Rateio sem Tarefa (aba Rateios sem Tarefa).",
        },
        {
          titulo: "Ao Gravar",
          texto:
            "Vale na próxima apuração e na próxima carga do realizado de um cenário analítico. Com uma competência apurada e ainda não fechada, a mensagem depois de gravar diz quais reapurar.",
        },
      ]}
    />
  );
}
