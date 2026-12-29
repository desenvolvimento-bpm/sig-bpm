import { Bookmark, Calculator, FileSpreadsheet, Star } from "lucide-react";

import { ROTULO_DO_TIPO, rotuloMarcacao, type MarcacaoCenario, type TipoCenario } from "../services/cenariosService";

/**
 * As etiquetas dos cenários (14/10/2026), depois da etiqueta da versão: "Vigente" (a versão mais recente da família),
 * com a estrela, como um favorito, e a da marcação, com o símbolo de marcação (o do botão Marcar Cenário). `classe`: o
 * contorno da etiqueta em cada tela.
 */
export function EtiquetaVigente({ classe }: { classe: string }) {
  return (
    <span className={`inline-flex items-center gap-1 ${classe}`} title="A versão mais recente do cenário">
      <Star className="size-3 shrink-0 fill-current" />
      Vigente
    </span>
  );
}

/** O ícone de cada tipo: a calculadora no analítico (a DRE calculada pelas premissas) e a planilha no sintético (a DRE importada ou digitada). */
const ICONE_DO_TIPO = { ANALITICO: Calculator, SINTETICO: FileSpreadsheet } as const;

/** A etiqueta compacta, nas listas e nos modais. */
const ETIQUETA_COMPACTA = "rounded-sm border border-gray-300 bg-white px-1.5 py-px text-xs font-medium whitespace-nowrap text-gray-700";

/**
 * A etiqueta do tipo do cenário (28/12/2026, o processo Cenários e Projeções: as listas com os dois tipos juntos). Desde 29/12/2026 (pedido
 * do Adão), com a aparência das outras etiquetas (branca, com a borda cinza) e um ícone que distingue os tipos. `classe`: o contorno da
 * etiqueta em cada tela (na barra do topo, o das outras etiquetas dela).
 */
export function EtiquetaTipo({ tipo, classe = ETIQUETA_COMPACTA }: { tipo: TipoCenario; classe?: string }) {
  const Icone = ICONE_DO_TIPO[tipo];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 align-middle ${classe}`}
      title={tipo === "ANALITICO" ? "Cenário analítico: a DRE calculada pelas premissas" : "Cenário sintético: a DRE importada ou digitada"}
    >
      <Icone className="size-3 shrink-0" />
      {ROTULO_DO_TIPO[tipo]}
    </span>
  );
}

export function EtiquetaMarcacao({ marcacao, classe }: { marcacao: MarcacaoCenario | null; classe: string }) {
  if (!marcacao) return null;
  return (
    <span className={`inline-flex items-center gap-1 ${classe}`}>
      <Bookmark className="size-3 shrink-0 fill-current" />
      {rotuloMarcacao(marcacao)}
    </span>
  );
}
