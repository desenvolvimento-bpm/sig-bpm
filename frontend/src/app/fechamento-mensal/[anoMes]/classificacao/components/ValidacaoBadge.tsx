import type { Validacao } from "../services/classificacaoService";

/**
 * A verificação do lançamento, com o mesmo código que a planilha mostra na
 * coluna LANÇ. OK? — é o vocabulário que o Contábil já conhece. Sem código
 * (OK e, desde 20/10/2026, o centro sem cadastro), a etiqueta é só o rótulo.
 */
export const VALIDACOES: Record<
  Validacao,
  { rotulo: string; codigo: string; explicacao: string; classe: string }
> = {
  OK: {
    rotulo: "OK",
    codigo: "",
    explicacao: "Centro e conta coerentes.",
    classe: "border-green-200 bg-green-50 text-green-700",
  },
  ERRO_PARAMETRIZACAO: {
    rotulo: "Parametrização",
    codigo: "<ERRO!>",
    explicacao: "O centro tem departamento ou atribuição, e a conta não (só o que o Tipo de Verificação da conta confere); no Por Unidade, o centro numa unidade e a conta sem Regra de Rateio.",
    classe: "border-red-200 bg-red-50 text-red-700",
  },
  ERRO_DEPARTAMENTO: {
    rotulo: "Departamento",
    codigo: "<DEP.!>",
    explicacao: "O departamento do centro é diferente do departamento da conta (nas contas de Tipo de Verificação Departamento e Atribuição ou Só Departamento).",
    classe: "border-red-200 bg-red-50 text-red-700",
  },
  ERRO_ATRIBUICAO: {
    rotulo: "Atribuição",
    codigo: "<ATR.!>",
    explicacao:
      "Centro de atribuição direta com conta de Mão de Obra Indireta ou Gastos Gerais Indiretos, ou centro indireto com Mão de Obra Direta ou Gastos Gerais Diretos (nas contas de Tipo de Verificação Departamento e Atribuição ou Só Atribuição).",
    classe: "border-red-200 bg-red-50 text-red-700",
  },
  // 14/12/2026: o Tipo de Verificação Por Unidade.
  ERRO_UNIDADE: {
    rotulo: "Unidade",
    codigo: "<UNI.!>",
    explicacao:
      "Na conta de Tipo de Verificação Por Unidade, a unidade da Regra de Rateio do centro (Matriz, Filial, Serviços, Despesas, RN, Extra-Operacional ou Leben; a regra Unidade, pela filial do movimento) é diferente da unidade da Regra de Rateio da conta.",
    classe: "border-red-200 bg-red-50 text-red-700",
  },
  SEM_DESTINO: {
    rotulo: "Sem Destino na DRE",
    codigo: "sem linha",
    explicacao: "A conta analítica não está vinculada a nenhuma linha da DRE.",
    classe: "border-red-200 bg-red-50 text-red-700",
  },
  CENTRO_NAO_CADASTRADO: {
    rotulo: "Centro de Custo Sem Cadastro",
    codigo: "",
    explicacao:
      "O código do centro de custo não está no cadastro. Os centros de obra (1.98 e 1.99) não entram nesta verificação.",
    classe: "border-yellow-200 bg-yellow-50 text-yellow-800",
  },
  // 21/10/2026: a combinação que nenhuma aba de resultado soma (o valor ficaria fora do resultado).
  SEM_ABA: {
    rotulo: "Sem Aba de Resultado",
    codigo: "",
    explicacao:
      "Nenhuma aba de resultado soma a linha da DRE da conta com o rateio do centro (ex.: conta de Montagem num centro de rateio COMPLEMENTAR sem a linha equivalente nos Complementares, ou conta de custo de produção num centro de rateio DESPESAS): o valor ficaria fora do resultado. Corrija o rateio do centro ou a conta no cadastro.",
    classe: "border-red-200 bg-red-50 text-red-700",
  },
};

export function ValidacaoBadge({ validacao }: { validacao: Validacao }) {
  const v = VALIDACOES[validacao];
  return (
    <span
      title={v.explicacao}
      className={`inline-block whitespace-nowrap rounded-sm border px-2 py-0.5 text-xs font-medium ${v.classe}`}
    >
      {v.codigo ? `${v.codigo} ${v.rotulo}` : v.rotulo}
    </span>
  );
}
