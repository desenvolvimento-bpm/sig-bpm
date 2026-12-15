import { hashKey, QueryClient } from "@tanstack/react-query";

import { exercicioDaTelaAberta } from "./exercicioDaRota";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
      // O exercício dos Cadastros Gerais da tela aberta na chave de cada consulta (14/12/2026, os Exercícios): as chamadas levam o
      // exercício no cabeçalho X-Exercicio (lib/api.ts), e os dados de um exercício não se misturam com os de outro na memória.
      queryKeyHashFn: (chave) => `${hashKey(chave)}|${exercicioDaTelaAberta() ?? "-"}`,
    },
  },
});
