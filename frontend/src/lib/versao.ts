import dados from "../../../versao.json";

/**
 * A versão do SIG, no versionamento semântico (MAIOR.MENOR.CORREÇÃO, "1.8.0"): a publicação com novidades para os
 * usuários sobe o segundo número, a só de correções sobe o terceiro, e o primeiro só muda numa reformulação, por decisão
 * do Adão. A 1.0.0 é a publicação de 26/11/2026 (a troca para o GitHub). Vem do versao.json na raiz do repositório, que
 * muda só no commit de cada publicação (Docs/PRODUCAO-E-DESENVOLVIMENTO.md), e entra nas telas na compilação; no
 * desenvolvimento e no teste, é a da última publicação. O backend lê o mesmo arquivo (backend/src/config/versao.ts) e a
 * devolve no /health.
 */
export const VERSAO_DO_SIG: string = dados.versao;
