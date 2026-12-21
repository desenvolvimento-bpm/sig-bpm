// Carrega o .env do modo (.env.development ou .env.production) e o .env comum antes de qualquer leitura de
// process.env (15/10/2026; antes, só o .env). Sem isto, todas as variáveis caem no valor padrão — inclusive
// DATABASE_URL e JWT_SECRET.
import "./ambiente.js";

import { z } from "zod";

const WEAK_SECRETS = new Set([
  "altere-em-producao",
  "change-me",
  "secret",
  "jwt-secret",
  "use-uma-string-aleatoria-com-pelo-menos-32-caracteres", // o do .env.example
]);

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    PORT: z.coerce.number().default(3001),
    DATABASE_URL: z.string().optional(),
    JWT_SECRET: z.string().default("altere-em-producao"),
    JWT_EXPIRES_IN: z.string().default("7d"),
    REDIS_URL: z.string().optional(),
    CORS_ORIGIN: z.string().default("http://localhost:3000"),
    MSSQL_SERVER: z.string().optional(),
    MSSQL_DATABASE: z.string().optional(),
    MSSQL_USER: z.string().optional(),
    MSSQL_PASSWORD: z.string().optional(),
    // "true"/"false", "1"/"0", "sim"... — z.coerce.boolean() tomaria "false" por verdadeiro.
    ENABLE_SWAGGER: z.stringbool().optional(),
    ENABLE_AUDIT: z.stringbool().optional(),
    /**
     * A API da Biblioteca de APIs (24/10/2026), que só o TI liga (o arquivo .env): "desligada" (o padrão da produção)
     * recusa todo pedido, antes de conferir a senha; "https" aceita só o pedido que o proxy HTTPS do TI marca como
     * HTTPS (a regra do TI, Docs/projeto/anexos/RNF-API-SEGURA.md) — o proxy reescreve o X-Forwarded-Proto e acrescenta
     * o X-Forwarded-For, e a porta do SIG não fica acessível sem ele; "http" aceita também o HTTP (o padrão fora da
     * produção). Um valor errado desliga a API, sem derrubar o SIG.
     */
    API_EXTERNA: z.enum(["desligada", "https", "http"]).optional().catch("desligada"),
    TOTVS_WSDL_URL: z.string().optional(),
    TOTVS_USER: z.string().optional(),
    TOTVS_PASSWORD: z.string().optional(),
    /** Onde os arquivos importados ficam guardados, nomeados pelo hash. */
    UPLOAD_DIR: z.string().default("./uploads"),
    UPLOAD_MAX_MB: z.coerce.number().positive().default(50),
    /** Sincronização dos fornecedores (FCFO) pelo wsConsultaSQL do TOTVS RM — somente leitura. */
    TOTVS_CONSULTA_SQL_URL: z.string().optional(),
    TOTVS_CODCOLIGADA: z.coerce.number().int().default(1),
    TOTVS_CODSISTEMA: z.string().default("T"),
    FORNECEDOR_SYNC_ATIVO: z.stringbool().default(true),
    CENTRO_CUSTO_SYNC_ATIVO: z.stringbool().default(true),
    CONTA_CONTABIL_SYNC_ATIVO: z.stringbool().default(true),
    PRODUTO_SYNC_ATIVO: z.stringbool().default(true),
    TIPO_MOVIMENTO_SYNC_ATIVO: z.stringbool().default(true),
    /** Intervalo do ciclo de cadastros do TOTVS: 2 horas (7.200.000 ms). */
    FORNECEDOR_SYNC_INTERVAL_MS: z.coerce.number().int().positive().default(7_200_000),
    /**
     * A Ferramenta de Planejamento (27/11/2026, Central de Conectividade / Externo; regras do TI, Eduardo, 30/11/2026): a API do
     * Resultado Vendido pelo endereço oficial, em HTTPS com certificado válido e só da rede interna (nunca a porta do backend
     * dela, nem o http://planejamento.bpm.interno, que só redireciona), com a chave de API da conta de serviço do SIG. A chave
     * fica só no .env do backend: nunca no banco, no frontend, no git ou no log. Sem ela, a integração fica sem configuração.
     */
    PLANEJAMENTO_API_URL: z.string().url().default("https://planejamento.bpm.com.br/api/v1"),
    PLANEJAMENTO_API_KEY: z.string().trim().optional(),
    /** O X-Origem das chamadas: "teste" (o padrão) fora da produção; "sig" só pelo docker-compose.yml da produção. */
    PLANEJAMENTO_API_ORIGEM: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{1,40}$/)
      .default("teste"),
    /**
     * A API do Plannix (17/12/2026, pedido do Adão; guia do Davi Dagostim, do Planejamento, de 16/12/2026): os Projetos, a
     * Produção, a Expedição e a Montagem do Fechamento Mensal (a origem Plannix do Importar). Só leitura. A chave fica só no .env
     * do backend: nunca no banco, no frontend, no git ou no log. Sem ela, a origem Plannix fica sem configuração.
     */
    PLANNIX_API_URL: z.string().url().default("https://api.plannix.com.br/public/v1"),
    PLANNIX_API_KEY: z.string().trim().optional(),
    /**
     * A consulta das 4h do Acompanhamento da Operação (21/12/2026, pedido do Adão: "Desligue a consulta das 4h na teste"): "desligada"
     * no .env da teste; as abas consultam o Plannix ao serem abertas, nos dois casos. Sem a chave do Plannix, fica desligada.
     */
    ACOMPANHAMENTO_CONSULTA_DAS_4H: z.enum(["ligada", "desligada"]).default("ligada"),
    /**
     * A busca diária do Acompanhamento dos Gastos no RM (21/12/2026, pedido do Adão: "buscando diretamente do RM toda manhã"): a hora
     * de Brasília (0 a 23; o padrão, 5h) ou "desligada". Na teste, 6h: as duas buscas do mês (uns 7 minutos cada) não correm juntas.
     */
    ACOMPANHAMENTO_GASTOS_HORA: z
      .string()
      .trim()
      .regex(/^(desligada|\d{1,2})$/)
      .refine((v) => v === "desligada" || Number(v) <= 23)
      .default("5"),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV !== "production") return;

    if (WEAK_SECRETS.has(data.JWT_SECRET) || data.JWT_SECRET.length < 32) {
      ctx.addIssue({
        code: "custom",
        message:
          "JWT_SECRET deve ter pelo menos 32 caracteres e não pode ser valor padrão em produção",
        path: ["JWT_SECRET"],
      });
    }
  });

const parsed = envSchema.parse(process.env);
if (process.env.API_EXTERNA && process.env.API_EXTERNA !== parsed.API_EXTERNA) {
  console.warn(`API_EXTERNA="${process.env.API_EXTERNA}" não é desligada, https nem http: as APIs da Central de Conectividade ficam desligadas.`);
}

export const env = {
  ...parsed,
  enableSwagger: parsed.ENABLE_SWAGGER ?? parsed.NODE_ENV !== "production",
  enableAudit: parsed.ENABLE_AUDIT ?? true,
  apiExterna: parsed.API_EXTERNA ?? (parsed.NODE_ENV === "production" ? "desligada" : "http"),
  totvsConfigured: Boolean(parsed.TOTVS_WSDL_URL),
  /** A sincronização de fornecedores só roda com URL, usuário e senha do TOTVS. */
  fornecedorSyncConfigurada: Boolean(parsed.TOTVS_CONSULTA_SQL_URL && parsed.TOTVS_USER && parsed.TOTVS_PASSWORD),
};
