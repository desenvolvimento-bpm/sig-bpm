"use client";

import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";

/**
 * O quadro da Verificação das Regras (14/10/2026; sem a vigência desde 14/12/2026), acima da tabela das Regras de Rateio: as chaves sem
 * regra ativa no exercício aberto, os percentuais fixos que não somam 100% e os sem os percentuais por linha.
 */
export function AvisoRegrasRateio() {
  const consulta = useQuery({
    queryKey: ["edicao", "regras-rateio", "verificacao"],
    queryFn: async () => (await api.get<{ data: { avisos: string[] } }>("/proxy/cadastros/regras-rateio/verificacao")).data.data,
  });
  const avisos = consulta.data?.avisos ?? [];
  if (!avisos.length) return null;
  return (
    <div data-tour="verificacao-das-regras" className="mb-4 rounded-sm border border-l-4 border-gray-200 border-l-red-600 bg-white px-4 py-3 text-sm text-gray-700">
      <p className="font-medium text-gray-900">Verificação das Regras</p>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {avisos.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
    </div>
  );
}
