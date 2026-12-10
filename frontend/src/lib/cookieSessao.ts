import type { NextRequest } from "next/server";

/**
 * O cookie da sessão (15/10/2026). Um nome por ambiente: o navegador não separa os cookies pela porta, e a versão de
 * produção (porta 3000) e a de desenvolvimento (porta 3100), no mesmo computador, derrubariam a sessão uma da outra.
 */
// O teste (21/10/2026, porta 3200), a base teste Pré-Contestações (16/11/2026, porta 3300) e a Custos de Serviços Agrupados
// (01/12/2026, porta 3400) e a Reformulação dos Indicadores (07/12/2026, porta 3500) têm o deles: o mesmo banco do
// desenvolvimento (cada um no seu esquema), mas outra compilação.
const COOKIE_DO_AMBIENTE: Record<string, string> = {
  teste: "bpm_token_teste",
  "pre-contestacoes": "bpm_token_pre_contestacoes",
  "servicos-agrupados": "bpm_token_servicos_agrupados",
  indicadores: "bpm_token_indicadores",
  // A base teste Manutenção e Locação em GGI (09/12/2026, porta 3600).
  ggi: "bpm_token_ggi",
};
export const COOKIE_SESSAO =
  COOKIE_DO_AMBIENTE[process.env.NEXT_PUBLIC_AMBIENTE ?? ""] ?? (process.env.NODE_ENV === "production" ? "bpm_token" : "bpm_token_dev");

/**
 * O cookie só "seguro" (enviado só por https) quando o pedido chegou por https — direto ou por um proxy na frente
 * (x-forwarded-proto), como num servidor com certificado. No acesso por http na rede interna (http://192.168…), um
 * cookie seguro não seria guardado pelo navegador, e o login não entraria.
 */
export const cookieSeguro = (request: NextRequest) =>
  (request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? request.nextUrl.protocol.replace(":", "")) === "https";
