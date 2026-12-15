import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { env } from "./env.js";
import {
  comOExercicio,
  definirLeitorDosExercicios,
  exercicioAtual,
  MODELOS_COM_O_MESMO_ID,
  MODELOS_DO_EXERCICIO,
  OPERACOES_FILTRADAS,
} from "../lib/exercicio.js";

// O adaptador do PostgreSQL (23/10/2026; antes, o do SQLite em arquivo): o DATABASE_URL é a URL postgresql:// do
// banco (sig_bpm_dev no desenvolvimento, sig_bpm na produção).

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * O filtro dos Exercícios (14/12/2026, os Exercícios dos Cadastros Gerais; lib/exercicio.ts): as leituras e as alterações em massa dos
 * Cadastros Gerais ficam no exercício da vez, sem cada consulta dizer o ano. As consultas pelo id (a linha de qualquer exercício) e as
 * que já dizem o exercício ou a identidade passam como vieram; as criações dizem o exercício (o campo é obrigatório no modelo).
 */
function comOsExercicios(base: PrismaClient): PrismaClient {
  definirLeitorDosExercicios(async () => (await base.exercicio.findMany({ select: { ano: true } })).map((e) => e.ano));
  return base.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!MODELOS_DO_EXERCICIO.has(model)) return query(args);
          if (OPERACOES_FILTRADAS.has(operation)) {
            const a = (args ?? {}) as { where?: Record<string, unknown> };
            return query({ ...a, where: comOExercicio(a.where, await exercicioAtual(), MODELOS_COM_O_MESMO_ID.has(model)) } as typeof args);
          }
          // As criações sem o exercício (o motor de edição monta os dados sem o tipo do modelo) ficam no da vez.
          if (operation === "create" || operation === "createMany" || operation === "createManyAndReturn" || operation === "upsert") {
            const a = { ...(args as Record<string, unknown>) };
            const campo = operation === "upsert" ? "create" : "data";
            const ano = await exercicioAtual();
            // Com as relações por connect (a forma "checked" do Prisma), o exercício também vai por connect.
            const porConnect = (d: object) => Object.values(d).some((v) => v && typeof v === "object" && ("connect" in v || "connectOrCreate" in v));
            const comAno = (d: unknown) =>
              d && typeof d === "object" && !("exercicio" in d) && !("doExercicio" in d)
                ? porConnect(d)
                  ? { ...d, doExercicio: { connect: { ano } } }
                  : { ...d, exercicio: ano }
                : d;
            a[campo] = Array.isArray(a[campo]) ? (a[campo] as unknown[]).map(comAno) : comAno(a[campo]);
            return query(a as typeof args);
          }
          return query(args);
        },
      },
    },
  }) as unknown as PrismaClient;
}

function createPrismaClient() {
  if (!env.DATABASE_URL) {
    return null;
  }

  // O esquema do banco (30/10/2026): o parâmetro schema da URL, como no `prisma migrate` (o teste usa o seu, com a cópia
  // da produção, no banco do desenvolvimento); sem ele, o public.
  const schema = new URL(env.DATABASE_URL).searchParams.get("schema") ?? undefined;
  const adapter = new PrismaPg({ connectionString: env.DATABASE_URL }, { schema });

  return comOsExercicios(new PrismaClient({ adapter }));
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production" && prisma) {
  globalForPrisma.prisma = prisma;
}

export function getPrismaClient(): PrismaClient {
  if (!prisma) {
    throw new Error("DATABASE_URL não configurada");
  }
  return prisma;
}
