/**
 * Os agrupadores S/ Centro de Custo (a aba S/ Centro de Custo dos Resultados, 14/10/2026): os códigos e os nomes, num módulo sem
 * dependências, para o catálogo dos indicadores e o montador das fórmulas (17/12/2026: o item [DREC|sem:grupo|código]) os usarem sem
 * importar o serviço da aba (semCentroService, que os reexporta).
 */
export const GRUPOS_SEM_CENTRO = [
  { codigo: "PRODUCAO_MATRIZ", nome: "Produção (Matriz)" },
  { codigo: "PRODUCAO_FILIAL", nome: "Produção (Filial)" },
  { codigo: "DVV_MATRIZ", nome: "Despesas Variáveis de Venda (Matriz)" },
  { codigo: "DVV_FILIAL", nome: "Despesas Variáveis de Venda (Filial)" },
  { codigo: "SERVICOS", nome: "Serviços" },
  { codigo: "LOGISTICA", nome: "Logística" },
  { codigo: "TECNICO", nome: "Técnico" },
  { codigo: "COMERCIAL", nome: "Comercial" },
  { codigo: "ADMINISTRATIVO", nome: "Administrativo" },
] as const;

/** O agrupador no item [DREC]: "sem:" e o código do grupo (sem:PRODUCAO_MATRIZ…). */
export const PREFIXO_SEM_CENTRO = "sem:";
const SUFIXO_SEM_CENTRO: Record<string, string> = {
  PRODUCAO_MATRIZ: "MATRIZ",
  PRODUCAO_FILIAL: "FILIAL",
  DVV_MATRIZ: "DVV MATRIZ",
  DVV_FILIAL: "DVV FILIAL",
  SERVICOS: "SERVIÇOS",
  LOGISTICA: "LOGÍSTICA",
  TECNICO: "TÉCNICO",
  COMERCIAL: "COMERCIAL",
  ADMINISTRATIVO: "ADMINISTRATIVO",
};
/** Os agrupadores no montador, com o nome como as listas dos Resultados o mostram (S/ CENTRO DE CUSTO (MATRIZ)). */
export const AGRUPADORES_SEM_CENTRO = GRUPOS_SEM_CENTRO.map((g) => ({
  valor: `${PREFIXO_SEM_CENTRO}${g.codigo}`,
  rotulo: `S/ CENTRO DE CUSTO (${SUFIXO_SEM_CENTRO[g.codigo] ?? g.nome.toUpperCase()})`,
}));
/** O agrupamento do item [DREC] por extenso: o nome do agrupador S/ Centro de Custo ou o do agrupamento de centros. */
export const rotuloDoAgrupamento = (g: string) => AGRUPADORES_SEM_CENTRO.find((a) => a.valor === g)?.rotulo ?? g;
