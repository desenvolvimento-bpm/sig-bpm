import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * A versão do SIG, no versionamento semântico (MAIOR.MENOR.CORREÇÃO, "1.8.0"): a publicação com novidades para os
 * usuários sobe o segundo número (1.8.0 → 1.9.0), a só de correções sobe o terceiro (1.9.0 → 1.9.1), e o primeiro só muda
 * numa reformulação, por decisão do Adão (2.0.0); os da direita voltam a 0. A 1.0.0 é a publicação de 26/11/2026 (a troca
 * para o GitHub). Vem do versao.json na raiz do repositório, que muda só no commit de cada publicação
 * (Docs/PRODUCAO-E-DESENVOLVIMENTO.md); no desenvolvimento e no teste, é a da última publicação. As telas leem o mesmo
 * arquivo (frontend/src/lib/versao.ts).
 */
export const FORMATO_DA_VERSAO = /^\d+\.\d+\.\d+$/;

/** O versao.json fica três pastas acima deste arquivo: backend/src/config, backend/dist/config ou /app/backend/dist/config. */
export function lerVersao(caminho = fileURLToPath(new URL("../../../versao.json", import.meta.url))): string | null {
  try {
    const dados = JSON.parse(readFileSync(caminho, "utf8")) as { versao?: unknown };
    return typeof dados.versao === "string" && FORMATO_DA_VERSAO.test(dados.versao) ? dados.versao : null;
  } catch {
    return null;
  }
}

/** A versão em uso (lida uma vez, na subida do backend); null sem o arquivo ou fora do formato. */
export const VERSAO_DO_SIG = lerVersao();
