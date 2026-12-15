import { api } from "@/lib/api";

/** Um exercício dos Cadastros Gerais (14/12/2026, os Exercícios), com o que ele tem. */
export type Exercicio = {
  ano: number;
  baseadoEm: number | null;
  criadoPor: string | null;
  criadoEm: string;
  competencias: number;
  fechadas: number;
  cenarios: number;
  centros: number;
  contas: number;
  linhasDRE: number;
  regras: number;
  indicadores: number;
};

const dados = async <T>(p: Promise<{ data: { data: T } }>) => (await p).data.data;

export const exerciciosService = {
  listar: () => dados(api.get<{ data: Exercicio[] }>("/proxy/cadastros/exercicios")),
  /** Os anos dos exercícios (as listas de escolha), do mais novo ao mais velho. */
  anos: () => dados(api.get<{ data: number[] }>("/proxy/cadastros/exercicios/anos")),
  criar: (ano: number, baseadoEm: number | null) =>
    dados(api.post<{ data: { ano: number; baseadoEm: number | null; copiados: Record<string, number> } }>("/proxy/cadastros/exercicios", { ano, baseadoEm })),
  excluir: (ano: number) => dados(api.delete<{ data: { ano: number } }>(`/proxy/cadastros/exercicios/${ano}`)),
};

/** O exercício padrão entre os anos: o do ano de hoje; senão, o último antes dele; senão, o primeiro (como o do backend). */
export function exercicioPadrao(anos: number[]): number | null {
  const hoje = new Date().getFullYear();
  const antes = anos.filter((a) => a <= hoje).sort((a, b) => b - a);
  return antes[0] ?? [...anos].sort((a, b) => a - b)[0] ?? null;
}
