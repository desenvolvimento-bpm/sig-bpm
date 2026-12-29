"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { usePermissions } from "@/context/PermissionContext";

import { botaoPrimario } from "@/app/cenarios-e-projecoes/components/CenarioDialog";

import { ListaCadastroContent } from "@/app/cadastros-gerais/components/ListaCadastroContent";
import type { EtapaDoCadastro } from "@/app/cadastros-gerais/components/etapasDoCadastro";
import { AvisoRegrasRateio } from "./AvisoRegrasRateio";
import { RegraDeRateioDialog, type EntidadeDasRegras } from "./RegraDeRateioDialog";

/**
 * A lista das Regras de Rateio ou dos Rateios sem Tarefa (02/12/2026, pedido do Adão): o Novo e o lápis abrem o modal da regra
 * (o Rótulo, o Tipo e a tabela do tipo), no lugar do formulário de sempre.
 */
export function RegrasRateioContent({
  entidade,
  rota,
  titulo,
  permissao,
  tour,
}: {
  entidade: EntidadeDasRegras;
  rota: string;
  titulo: string;
  permissao: string;
  /** O Sobre Esta Tela em tour (28/12/2026). */
  tour: EtapaDoCadastro[];
}) {
  const { hasPermission } = usePermissions();
  const pode = hasPermission(`${permissao}:editar`);
  const [aberta, setAberta] = useState<{ id: string | null } | null>(null);
  return (
    <>
      <ListaCadastroContent
        entidade={entidade}
        rota={rota}
        titulo={titulo}
        apenasAtivas
        novo={
          <Button type="button" className={botaoPrimario} onClick={() => setAberta({ id: null })}>
            <Plus className="size-4" />
            {entidade === "regras-rateio" ? "Nova Regra" : "Novo Rateio"}
          </Button>
        }
        aviso={entidade === "regras-rateio" ? <AvisoRegrasRateio /> : undefined}
        tour={tour}
        aoEditar={(r) => () => setAberta({ id: r.id })}
      />
      {aberta ? <RegraDeRateioDialog entidade={entidade} id={aberta.id} pode={pode} onFechar={() => setAberta(null)} /> : null}
    </>
  );
}
