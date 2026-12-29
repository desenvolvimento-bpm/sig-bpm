"use client";

import { Fragment, useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";

import { EH_DESENVOLVIMENTO, EH_TESTE } from "@/components/layout/AmbienteDeDesenvolvimento";
import { BpmLogo } from "@/components/layout/BpmLogo";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useAuth } from "@/context/AuthContext";
import { usePermissions } from "@/context/PermissionContext";
import { useQuery } from "@tanstack/react-query";

import { competenciasService } from "@/app/fechamento-mensal/services/competenciasService";
import { SinalDadosNovos } from "@/components/shared/SinalDadosNovos";
import { itemAtivo, itemPermitido, navGrupos } from "@/lib/navigation-config";
import { VERSAO_DO_SIG } from "@/lib/versao";

/**
 * "Apenas Telas Prontas" (14/10/2026): esconde do menu os processos em desenvolvimento. A escolha fica guardada neste
 * navegador (vale nas próximas sessões); sem armazenamento (janela privada), vale só nesta visita. Lida por
 * useSyncExternalStore, como as outras escolhas guardadas: no servidor, desmarcada.
 */
const CHAVE_PRONTAS = "sig.menu.apenasTelasProntas";
const ouvintesDasProntas = new Set<() => void>();
let prontasNaMemoria: boolean | null = null;
function lerApenasProntas() {
  if (prontasNaMemoria !== null) return prontasNaMemoria;
  try {
    return window.localStorage.getItem(CHAVE_PRONTAS) === "1";
  } catch {
    return false; // sem armazenamento
  }
}
function useApenasTelasProntas(): [boolean, (v: boolean) => void] {
  const valor = useSyncExternalStore(
    (avisar) => {
      ouvintesDasProntas.add(avisar);
      return () => ouvintesDasProntas.delete(avisar);
    },
    lerApenasProntas,
    () => false,
  );
  const mudar = (v: boolean) => {
    prontasNaMemoria = v;
    try {
      window.localStorage.setItem(CHAVE_PRONTAS, v ? "1" : "0");
    } catch {
      // sem armazenamento: vale só nesta visita
    }
    ouvintesDasProntas.forEach((avisar) => avisar());
  };
  return [valor, mudar];
}

/**
 * A versão do SIG no pé do menu lateral (MAIOR.MENOR.CORREÇÃO, frontend/src/lib/versao.ts). No desenvolvimento e
 * no teste, a da última publicação, com o nome do ambiente: o código deles tem também o que ainda não foi publicado.
 */
function VersaoDoSig() {
  if (!VERSAO_DO_SIG) return null;
  const ambiente = EH_TESTE ? "Teste" : EH_DESENVOLVIMENTO ? "Desenvolvimento" : null;
  const dica = ambiente
    ? `Última versão publicada: ${VERSAO_DO_SIG}. O ${ambiente.toLowerCase()} tem também as alterações ainda não publicadas.`
    : `Versão do SIG em uso: o segundo número sobe nas publicações com novidades, e o terceiro, nas só de correções. O que cada versão trouxe está nas Novidades, no menu do usuário.`;
  return (
    <p title={dica} className="truncate px-2 pb-1 text-xs text-sidebar-foreground/60">
      Versão {VERSAO_DO_SIG}
      {ambiente ? ` · ${ambiente}` : ""}
    </p>
  );
}

export function AppSidebar() {
  const [apenasProntas, setApenasProntas] = useApenasTelasProntas();
  const pathname = usePathname();
  const { hasPermission } = usePermissions();
  const { user } = useAuth();
  // O menu mostra só o que o perfil do usuário alcança (Passo 22). Sem o Mês em Trabalho (13/10/2026): o mês se abre
  // em Fechamento Mensal.
  const competencias = useQuery({ queryKey: ["competencias", "todos"], queryFn: () => competenciasService.listar(), enabled: !!user });
  const itens = competencias.data?.itens ?? [];
  // Bola verde em "Competências" quando algum mês recebeu dados importados de outro mês e ainda não foi reapurado.
  const algumComDadosNovos = itens.some((c) => c.dadosNovos);
  // Os processos em desenvolvimento (15/10/2026): só o Administrador os vê, com a caixa Apenas Telas Prontas; os demais
  // perfis (também o Contador, antes Contábil) veem só as telas a que têm acesso, sem a caixa.
  const veEmDesenvolvimento = user?.perfil.codigo === "ADMINISTRADOR";
  const mostra = (i: { emDesenvolvimento?: boolean }) => !i.emDesenvolvimento || (veEmDesenvolvimento && !apenasProntas);
  // Os grupos de telas aparecem como um item só, que abre na primeira tela alcançada.
  // O menu sobreposto (16/12/2026, pedido do Adão): recolhido ao abrir o SIG, aberto pelo botão do alto por cima da tela, e
  // recolhido de novo ao clicar num processo, fora dele ou no Esc.
  const { open, setOpen, isMobile, setOpenMobile } = useSidebar();
  const recolher = () => (isMobile ? setOpenMobile(false) : setOpen(false));
  useEffect(() => {
    if (!open || isMobile) return;
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Element | null;
      if (alvo?.closest?.('[data-slot="sidebar-container"]')) return;
      setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [open, isMobile, setOpen]);
  const grupos = navGrupos
    .map((g) => ({ ...g, itens: g.itens.filter(mostra).map((i) => itemPermitido(i, hasPermission)).filter((i) => i !== null) }))
    .filter((g) => g.itens.length > 0);

  return (
    <Sidebar collapsible="icon" variant="sidebar" sobreposto>
      <SidebarHeader>
        {/*
          O alto do menu (16/12/2026, pedido do Adão): recolhido, só o botão de abrir (a seta para a direita), sem a logo; aberto, a logo e
          o nome, sem link, e à direita deles o botão de recolher (a seta para a esquerda). Sem a linha cinza abaixo (17/12/2026, pedido do
          Adão).
        */}
        {open || isMobile ? (
          <div className="flex items-center gap-2 p-1">
            <BpmLogo className="h-7 w-auto shrink-0" priority />
            <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
              <span className="truncate font-semibold">BPM Pré-Moldados</span>
              <span className="truncate text-xs text-sidebar-foreground/70">SIG · Controladoria</span>
            </div>
            {isMobile ? null : (
              <button
                type="button"
                data-tour="botao-do-menu"
                onClick={() => setOpen(false)}
                aria-label="Recolher o menu"
                title="Recolher o menu"
                className="flex size-8 shrink-0 items-center justify-center rounded-sm text-sidebar-foreground hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none"
              >
                <ArrowLeft className="size-4" />
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            data-tour="botao-do-menu"
            onClick={() => setOpen(true)}
            aria-label="Abrir o menu"
            title="Abrir o menu"
            className="flex size-8 items-center justify-center rounded-sm text-sidebar-foreground hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none"
          >
            <ArrowRight className="size-4" />
          </button>
        )}
      </SidebarHeader>

      <SidebarContent>
        {/* No menu recolhido, o separador amarelo-ouro também entre a seta de abrir e o primeiro processo (17/12/2026, pedido do Adão). */}
        <div aria-hidden className="ml-4 hidden h-px w-4 shrink-0 bg-bpm-primary group-data-[collapsible=icon]:block" />
        {grupos.map((g, k) => (
          <Fragment key={g.titulo}>
          <SidebarGroup>
            {/* No menu estendido, o destaque amarelo-ouro à esquerda do nome do grupo, na altura do texto, como nos cards
                (15/10/2026; antes, a linha abaixo do nome). O nome em caixa alta. No menu contraído, os separadores de sempre. */}
            <SidebarGroupLabel className="gap-2 font-bold uppercase">
              <span aria-hidden className="h-3 w-1 shrink-0 bg-bpm-primary" />
              {g.titulo}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {g.itens.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    {/* A tela ativa em amarelo-ouro e negrito, em todos os temas, também com o mouse em cima (14/10/2026); as demais, o realce cinza ao passar o mouse. */}
                    <SidebarMenuButton
                      isActive={itemAtivo(pathname, item)}
                      tooltip={item.title}
                      render={<Link href={item.href} />}
                      // Clicar num processo recolhe o menu (16/12/2026, pedido do Adão).
                      onClick={recolher}
                      className={
                        item.emDesenvolvimento
                          ? // Os processos em desenvolvimento (14/10/2026): o texto em cinza (15/10/2026: 40% da cor do texto do menu,
                            // antes 50% — mais claro no tema Claro, mais escuro nos demais) e o destaque amarelo-claro.
                            "text-sidebar-foreground/40 hover:text-sidebar-foreground/60 data-active:bg-yellow-100 data-active:font-bold data-active:text-gray-600 data-active:hover:bg-yellow-100 data-active:hover:text-gray-600"
                          : "data-active:bg-bpm-primary data-active:font-bold data-active:text-black data-active:hover:bg-bpm-primary data-active:hover:text-black"
                      }
                    >
                      <item.icon />
                      <span>{item.title}</span>
                      {item.href === "/fechamento-mensal" && algumComDadosNovos ? <SinalDadosNovos titulo="Há meses com entradas alteradas depois da apuração: reapure" /> : null}
                    </SidebarMenuButton>
                    {item.badge ? <SidebarMenuBadge className="bg-[color:var(--cor-contador-menu)] text-[color:var(--cor-texto-contador-menu)] peer-data-active/menu-button:text-[color:var(--cor-texto-contador-menu)] peer-hover/menu-button:text-[color:var(--cor-texto-contador-menu)]">{item.badge}</SidebarMenuBadge> : null}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
          {/* No menu recolhido (sem os nomes dos grupos), o separador fica entre os grupos, na largura do ícone; depois do
              último, não (14/10/2026). */}
          {k < grupos.length - 1 ? <div aria-hidden className="ml-4 hidden h-px w-4 shrink-0 bg-bpm-primary group-data-[collapsible=icon]:block" /> : null}
          </Fragment>
        ))}
      </SidebarContent>

      {/* Acima do indicador do Next.js (no desenvolvimento, no canto de baixo). A caixa Apenas Telas Prontas só para quem vê
          os processos em desenvolvimento; a versão do SIG para todos. */}
      <SidebarFooter className={`gap-1 border-t border-sidebar-border group-data-[collapsible=icon]:hidden ${process.env.NODE_ENV === "development" ? "pb-16" : ""}`}>
        {veEmDesenvolvimento ? (
          <label className="flex cursor-pointer items-center gap-2 px-2 py-1 text-xs text-sidebar-foreground/80">
            <input type="checkbox" checked={apenasProntas} onChange={(e) => setApenasProntas(e.target.checked)} className="size-3.5 accent-[var(--sidebar-primary)]" />
            Apenas Telas Prontas
          </label>
        ) : null}
        <VersaoDoSig />
      </SidebarFooter>

    </Sidebar>
  );
}
