"use client";

import { createContext, useContext } from "react";

import { servicoDosSlides, type RotaDosSlides, type ServicoDosSlides } from "../services/relatoriosExecutivosService";

/**
 * O processo dos slides (31/10/2026, pedido do Adão: os Painéis de Bordo, feitos a partir dos Relatórios Executivos, com
 * todas as melhorias e correções deles): a edição, a apresentação, o PDF e os blocos são os mesmos nos dois processos; o
 * processo diz a rota da API (e das imagens e dos vídeos), as chaves das consultas e os nomes que mudam. Sem o provedor,
 * os Relatórios Executivos.
 */
export type ProcessoDosSlides = {
  /** A rota da API e a pasta dos arquivos; também o início das chaves das consultas. */
  rota: RotaDosSlides;
  /** A tela da lista (a volta depois de excluir). */
  tela: string;
  /** O nome do documento, no topo dos slides e no PDF: "Relatório Executivo" ou "Apresentação de Resultados". */
  nome: string;
  /** O documento nos textos, sem o artigo: "relatório" ou "apresentação". */
  documento: string;
  /** O documento e o grupo são femininos (28/12/2026: a apresentação): os artigos dos textos (comArtigo, doDocumento, aoGrupo…). */
  feminino: boolean;
  /** Há mais de um grupo (as abas dos relatórios): os botões de grupo da apresentação e o Grupo Atual do PDF. */
  comGrupos: boolean;
  /** Quem muda as Configurações, para quem não muda. */
  semEdicao: string;
  /** O nome do conjunto de páginas nos modais (“Aplicar ao Grupo”; na apresentação, “Aplicar à Apresentação”). */
  grupo: string;
  servico: ServicoDosSlides;
};

export const RELATORIOS_EXECUTIVOS: ProcessoDosSlides = {
  rota: "relatorios-executivos",
  tela: "/apresentacoes-de-resultados",
  nome: "Relatório Executivo",
  documento: "relatório",
  feminino: false,
  comGrupos: true,
  semEdicao: "Só quem edita os Relatórios Executivos muda as configurações.",
  grupo: "Grupo",
  servico: servicoDosSlides("relatorios-executivos"),
};

/**
 * As Apresentações de Resultados (28/12/2026; antes, os Painéis de Bordo, 31/10/2026): uma tela só (um grupo), a Apresentação; quem a
 * criou (ou o Administrador) e os editores que ele convida a alteram e finalizam cada slide.
 */
export const PAINEIS_DE_BORDO: ProcessoDosSlides = {
  rota: "paineis-de-bordo",
  tela: "/apresentacoes-de-resultados",
  nome: "Apresentação de Resultados",
  documento: "apresentação",
  feminino: true,
  comGrupos: false,
  semEdicao: "Só quem edita a apresentação — quem a criou, os editores convidados e os Administradores — muda os comparativos.",
  grupo: "Apresentação",
  servico: servicoDosSlides("paineis-de-bordo"),
};

/** O documento com o artigo ("o relatório", "a apresentação") e com "do"/"da" (28/12/2026). */
export const comArtigo = (p: Pick<ProcessoDosSlides, "feminino" | "documento">) => `${p.feminino ? "a" : "o"} ${p.documento}`;
export const doDocumento = (p: Pick<ProcessoDosSlides, "feminino" | "documento">) => `${p.feminino ? "da" : "do"} ${p.documento}`;
/** O conjunto de páginas nos modais: "Aplicar ao Grupo" ou "Aplicar à Apresentação"; "Em Todo o Grupo" ou "Em Toda a Apresentação". */
export const aoGrupo = (p: Pick<ProcessoDosSlides, "feminino" | "grupo">) => `${p.feminino ? "à" : "ao"} ${p.grupo}`;
export const emTodoOGrupo = (p: Pick<ProcessoDosSlides, "feminino" | "grupo">) => `Em ${p.feminino ? "Toda a" : "Todo o"} ${p.grupo}`;
export const doGrupo = (p: Pick<ProcessoDosSlides, "feminino" | "grupo">) => `${p.feminino ? "da" : "do"} ${p.grupo.toLowerCase()}`;

const Contexto = createContext<ProcessoDosSlides>(RELATORIOS_EXECUTIVOS);
export const ProvedorDoProcesso = Contexto.Provider;
export const useProcesso = () => useContext(Contexto);
