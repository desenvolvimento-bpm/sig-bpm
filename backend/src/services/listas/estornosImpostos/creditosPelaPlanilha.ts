import { env } from "../../../config/env.js";

/** O TOTVS RM configurado neste servidor: o endereço do wsConsultaSQL, o usuário e a senha no .env. */
export const rmConfigurado = () => Boolean(env.TOTVS_CONSULTA_SQL_URL && env.TOTVS_USER && env.TOTVS_PASSWORD);

/**
 * Os Créditos de Impostos pela importação da aba Impostos (Lista) nas Importações (16/12/2026, decisão do Adão): só enquanto o
 * TOTVS RM não está configurado no servidor. Com ele, os créditos vêm da busca na aba Estornos de Impostos das Listas.
 */
export const creditosPelaPlanilha = () => !rmConfigurado();

/** A recusa da importação dos Créditos de Impostos com o TOTVS RM configurado. */
export const CREDITOS_PELO_RM = "Com o TOTVS RM configurado neste servidor, os Créditos de Impostos não se importam: busque-os em Listas › Estornos de Impostos.";

/** O motivo de os Créditos de Impostos não se importarem neste servidor, ou null quando se importam. */
export const recusaDosCreditos = () => (creditosPelaPlanilha() ? null : CREDITOS_PELO_RM);
