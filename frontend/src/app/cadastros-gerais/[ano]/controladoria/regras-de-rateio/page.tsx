import { ProtectedLayout } from "@/components/layout/ProtectedLayout";
import { PermissionGuard } from "@/components/shared/PermissionGuard";
import { SemLeitura } from "@/components/shared/SemLeitura";

import { ETAPA_DO_REAPURAR, etapaApenasAtivas, etapaDasAbas, etapaDaTabela, etapaDoEditar, etapaDoNovo } from "@/app/cadastros-gerais/components/etapasDoCadastro";
import { RegrasRateioContent } from "./RegrasRateioContent";

export default function RegrasRateioPage() {
  return (
    <ProtectedLayout>
      <PermissionGuard permission="cadastro_controladoria.regras_rateio:ler" fallback={<SemLeitura />}>
        <RegrasRateioContent
          entidade="regras-rateio"
          rota="/cadastros-gerais/controladoria/regras-de-rateio"
          titulo="Regras de Rateio"
          permissao="cadastro_controladoria.regras_rateio"
          tour={[
            {
              titulo: "Regras de Rateio",
              texto:
                "As regras com que os custos dos centros de custo e das contas vão às unidades e às linhas da DRE. Cada centro e cada conta escolhe a sua regra nas abas Centros de Custo e Contas de Resultado; as regras valem no exercício aberto, em todos os meses dele.",
            },
            etapaDasAbas("Controladoria"),
            {
              titulo: "Verificação das Regras",
              alvo: '[data-tour="verificacao-das-regras"]',
              texto:
                "O quadro vermelho avisa as chaves sem regra ativa no exercício e as regras fixas que não somam 100%. Sem a regra ativa de uma chave, as competências do ano não se abrem nem se fecham.",
              semAlvo: "Nenhum aviso: todas as chaves têm regra ativa, e os percentuais fixos somam 100%.",
            },
            etapaDaTabela("Cada regra com o Rótulo, o Tipo e, nas colunas Centros e Contas, quantos centros de custo e quantas contas a escolheram."),
            {
              titulo: "Tipos",
              texto:
                "Paramétrico divide pelo volume da chave nos destinos das Listas Operacionais; Resultados, pela receita de cada unidade e linha; Fixo, pelos percentuais digitados; Unidade, pela filial do movimento e pela tarefa.",
            },
            etapaDoNovo("Nova Regra", "Abre o modal da regra: o Rótulo, o Tipo e a tabela do tipo."),
            etapaDoEditar("O lápis abre a regra para editar; a exclusão fica dentro do modal. A regra usada em apurações não se exclui: inative-a."),
            {
              titulo: "Chaves de Sempre",
              texto:
                "Cada chave de sempre (Projeto, Produção, Metalurgia, Armadura, Acompanhamento e Logística) tem uma regra ativa no exercício. Para trocar, marque Ativa na outra regra da chave: os centros e as contas passam a ela.",
            },
            etapaApenasAtivas("Ligada, a tabela esconde as regras inativas."),
            {
              titulo: "Cenários",
              texto: "Os cenários analíticos têm a cópia das regras deles: editar uma regra nesta tela não muda os cenários. O Trazer Novos do cenário traz as regras novas.",
            },
            ETAPA_DO_REAPURAR,
          ]}
        />
      </PermissionGuard>
    </ProtectedLayout>
  );
}
