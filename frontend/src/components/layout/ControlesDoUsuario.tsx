"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { podeSair } from "@/lib/alteracoesPendentes";
import { useTema, type Tema } from "@/lib/tema";
import { useAcessibilidade, type Acessibilidade } from "@/lib/acessibilidade";
import { useZoom, ZOOMS, type Zoom } from "@/lib/zoom";
import { Bell, ChevronRight, Eye, House, Info, KeyRound, LogOut, Palette, ZoomIn } from "lucide-react";

import {
  Avatar,
  AvatarFallback,
} from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/context/AuthContext";
import { usePermissions } from "@/context/PermissionContext";
import { gravarTelaInicial, lerTelaInicial, processosAcessiveis } from "@/lib/telaInicial";
import type { Novidade } from "@/lib/novidades";


import { abrirSobreDaTela, useTemSobreDaTela } from "@/lib/sobreDaTela";
import { NovidadesDialog, telasCom, useNovidades } from "./Novidades";
import { TrocarSenhaDialog } from "./TrocarSenhaDialog";
import { UsuariosOnline } from "./UsuariosOnline";

function getInitials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/** Os temas no menu do usuário: Padrão (o retângulo dividido, preto | branco), Claro (branco) e Escuro (preto). */
const TEMAS: Array<{ tema: Tema; rotulo: string; fundo: string }> = [
  { tema: "padrao", rotulo: "Padrão", fundo: "bg-[linear-gradient(90deg,#111111_50%,#ffffff_50%)]" },
  { tema: "claro", rotulo: "Claro", fundo: "bg-[#ffffff]" },
  { tema: "escuro", rotulo: "Escuro", fundo: "bg-[#111111]" },
];

/**
 * A acessibilidade no menu do usuário (16/10/2026): Padrão (os destaques bons em verde) ou Daltonismo (em azul). Desde 22/11/2026
 * (pedido do Adão), cada opção mostra as cores dos destaques — vermelho, amarelo e verde, ou vermelho, amarelo e azul —, as dos
 * sinais dos Painéis de Bordo.
 */
const ACESSIBILIDADES: Array<{ valor: Acessibilidade; rotulo: string; dica: string; cores: string[] }> = [
  { valor: "padrao", rotulo: "Padrão", dica: "Padrão: os destaques bons em verde", cores: ["bg-red-600", "bg-yellow-500", "bg-green-600"] },
  { valor: "daltonismo", rotulo: "Daltonismo", dica: "Daltonismo: os destaques bons em azul, no lugar do verde", cores: ["bg-red-600", "bg-yellow-500", "bg-blue-600"] },
];

/**
 * Uma linha de opções do menu do usuário (22/11/2026, pedido do Adão), da Tela Inicial ao Zoom: o ícone e o nome à esquerda e as
 * opções à direita, todas com a mesma largura, a partir da metade da largura do menu.
 */
const LINHA_DE_OPCOES = "grid grid-cols-2 items-center px-1.5 py-1 text-sm";
const ROTULO_DA_LINHA = "flex min-w-0 items-center gap-1.5 pr-2";
/** Na lista da Tela Inicial (22/11/2026, pedido do Adão), a tela escolhida em amarelo e em negrito, também com o mouse em cima. */
const escolhida = (sim: boolean) => (sim ? "bg-bpm-primary font-bold text-black focus:bg-bpm-primary focus:text-black focus:**:text-black" : undefined);

/**
 * Uma lista suspensa do menu do usuário (16/12/2026, pedido do Adão: o Tema, a Acessibilidade e o Zoom como a Tela Inicial): o ícone e o
 * nome à esquerda; à direita, o nome da opção escolhida num retângulo que abre a lista, com a escolhida em amarelo e em negrito.
 */
function ListaDoMenu({
  icone,
  rotulo,
  valor,
  opcoes,
  onEscolher,
}: {
  icone: ReactNode;
  rotulo: string;
  valor: string;
  opcoes: Array<{ valor: string; rotulo: string; dica?: string; amostra?: ReactNode }>;
  onEscolher: (valor: string) => void;
}) {
  const atual = opcoes.find((o) => o.valor === valor)?.rotulo ?? "Padrão";
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className={`${LINHA_DE_OPCOES} gap-0 [&>svg:last-child]:hidden`} title={`${rotulo}: ${atual}`}>
        <span className={ROTULO_DA_LINHA}>
          {icone}
          {rotulo}
        </span>
        <span className="flex h-6 w-full min-w-0 items-center justify-end gap-0.5 rounded-sm border border-gray-300 pr-1 pl-1.5 text-xs text-gray-700">
          <span className="min-w-0 truncate">{atual}</span>
          <ChevronRight className="size-3.5" />
        </span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-48">
        <DropdownMenuRadioGroup value={valor} onValueChange={(v) => onEscolher(String(v))}>
          {opcoes.map((o) => (
            <DropdownMenuRadioItem key={o.valor} value={o.valor} title={o.dica} className={escolhida(o.valor === valor)}>
              <span className="flex min-w-0 flex-1 items-center gap-2">
                {o.amostra}
                {o.rotulo}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

/**
 * Os controles do usuário (17/12/2026: na barra do topo, antes do botão Ações; antes, no cabeçalho de cima, com o caminho da tela):
 * quantos usuários estão online (só o Administrador) e as iniciais, que abrem o menu do usuário (com as Novidades; o sino da barra saiu em
 * 29/12/2026, pedido do Adão).
 */
export function ControlesDoUsuario() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [trocandoSenha, setTrocandoSenha] = useState(false);
  const temSobre = useTemSobreDaTela();
  // As Novidades (24/10/2026): as das telas do usuário; ao abrir, as não vistas ganham a etiqueta Nova e ficam vistas.
  const novidades = useNovidades();
  const [vendoNovidades, setVendoNovidades] = useState<Novidade[] | null>(null);
  const abrirNovidades = () => {
    setVendoNovidades(novidades.novas);
    novidades.marcar();
  };
  const [tema, escolherTema] = useTema();
  // A Tela Inicial (13/11/2026): a escolhida (guardada no navegador) e os processos que o perfil alcança (abaixo).
  const [telaInicial, setTelaInicial] = useState<string | null>(null);
  useEffect(() => {
    if (user) setTelaInicial(lerTelaInicial(user.id));
  }, [user]);
  const [acessibilidade, escolherAcessibilidade] = useAcessibilidade();
  const [zoom, escolherZoom] = useZoom();
  const { hasPermission } = usePermissions();
  const processos = processosAcessiveis(hasPermission);
  async function handleLogout() {
    if (!podeSair()) return;
    await logout();
    router.push("/auth/login");
    router.refresh();
  }

  return (
    <div className="flex items-center gap-2">
        {/* Quantos usuários estão online (24/10/2026): só para o Administrador. */}
        <UsuariosOnline />
        {/* As iniciais abrem o menu do usuário (17/12/2026, a barra do topo; antes, o nome e a engrenagem ao lado delas). */}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button
                type="button"
                className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-gray-400"
                aria-label="Menu do usuário"
                title={`Menu do usuário${user?.nome ? ` (${user.nome})` : ""}`}
                data-tour="menu-do-usuario"
              />
            }
          >
            <Avatar size="sm">
              <AvatarFallback className="bg-bpm-primary text-xs font-semibold text-black">
                {getInitials(user?.nome ?? "U")}
              </AvatarFallback>
            </Avatar>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="font-normal">
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium">{user?.nome}</span>
                  <span className="text-xs text-muted-foreground">{user?.email}</span>
                  {user?.perfil ? <span className="text-xs text-muted-foreground">Perfil: {user.perfil.nome}</span> : null}
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            {/*
              A Tela Inicial (13/11/2026, pedido do Adão), logo antes do Tema: o processo que o SIG abre ao entrar, entre os que o
              perfil alcança (por grupo, como no menu lateral); Padrão, o início de sempre.
            */}
            <DropdownMenuSub>
              {/*
                O nome da tela escolhida (22/11/2026, pedido do Adão), abreviado se não couber (inteiro na dica), num retângulo que abre a
                lista das telas, no lugar da seta do submenu.
              */}
              <DropdownMenuSubTrigger className={`${LINHA_DE_OPCOES} gap-0 [&>svg:last-child]:hidden`} title={`Tela Inicial: ${telaInicial ?? "Padrão"}`}>
                <span className={ROTULO_DA_LINHA}>
                  <House className="size-4 shrink-0" />
                  Tela Inicial
                </span>
                <span className="flex h-6 w-full min-w-0 items-center justify-end gap-0.5 rounded-sm border border-gray-300 pr-1 pl-1.5 text-xs text-gray-700">
                  <span className="min-w-0 truncate">{telaInicial ?? "Padrão"}</span>
                  <ChevronRight className="size-3.5" />
                </span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-[70vh] w-64 overflow-y-auto">
                <DropdownMenuRadioGroup
                  value={telaInicial ?? ""}
                  onValueChange={(v) => {
                    if (!user) return;
                    const escolhido = String(v) || null;
                    gravarTelaInicial(user.id, escolhido);
                    setTelaInicial(escolhido);
                  }}
                >
                  <DropdownMenuRadioItem value="" className={escolhida(telaInicial === null)}>
                    Padrão
                  </DropdownMenuRadioItem>
                  {processos.map((g) => (
                    <DropdownMenuGroup key={g.grupo}>
                      {/*
                        O grupo com o destaque amarelo à esquerda, em negrito e caixa alta, como no menu lateral (22/11/2026), com meia linha
                        de espaço antes (mt-2; 08/12/2026, pedido do Adão).
                      */}
                      <DropdownMenuLabel className="mt-2 flex items-center gap-2 text-xs font-bold text-gray-700 uppercase">
                        <span aria-hidden className="h-3 w-1 shrink-0 bg-bpm-primary" />
                        {g.grupo}
                      </DropdownMenuLabel>
                      {g.processos.map((p) => (
                        <DropdownMenuRadioItem key={p.titulo} value={p.titulo} className={escolhida(telaInicial === p.titulo)}>
                          {p.titulo}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuGroup>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            {/*
              O Tema, a Acessibilidade e o Zoom (16/12/2026, pedido do Adão): listas suspensas como a da Tela Inicial — o nome da opção
              escolhida no retângulo, que abre a lista; cada opção com a amostra dela (o retângulo do tema, as cores dos destaques, A↓ A A↑).
            */}
            <ListaDoMenu
              icone={<Palette className="size-4 shrink-0" />}
              rotulo="Tema"
              valor={tema}
              onEscolher={(v) => escolherTema(v as Tema)}
              opcoes={TEMAS.map((t) => ({ valor: t.tema, rotulo: t.rotulo, amostra: <span className={`h-3.5 w-6 shrink-0 rounded-[2px] border border-gray-400 ${t.fundo}`} /> }))}
            />
            {/* Com Daltonismo, os destaques bons dos Painéis de Bordo e dos Relatórios Executivos ficam azuis no lugar do verde. */}
            <ListaDoMenu
              icone={<Eye className="size-4 shrink-0" />}
              rotulo="Acessibilidade"
              valor={acessibilidade}
              onEscolher={(v) => escolherAcessibilidade(v as Acessibilidade)}
              opcoes={ACESSIBILIDADES.map((a) => ({
                valor: a.valor,
                rotulo: a.rotulo,
                dica: a.dica,
                amostra: (
                  <span className="flex shrink-0 items-center gap-0.5">
                    {a.cores.map((cor) => (
                      <span key={cor} className={`size-3 rounded-[2px] ${cor}`} />
                    ))}
                  </span>
                ),
              }))}
            />
            {/* O Zoom: o tamanho das telas — Menor (85%), Padrão (100%) ou Máximo (125%), guardado neste navegador (lib/zoom.ts). */}
            <ListaDoMenu
              icone={<ZoomIn className="size-4 shrink-0" />}
              rotulo="Zoom"
              valor={zoom}
              onEscolher={(v) => escolherZoom(v as Zoom)}
              opcoes={ZOOMS.map((z) => ({ valor: z.valor, rotulo: z.rotulo, dica: z.dica, amostra: <span className="w-6 shrink-0 text-center text-xs font-bold">{z.icone}</span> }))}
            />
            <DropdownMenuSeparator />
            {/* As Novidades (24/10/2026), só com alguma das telas do usuário; o número: as telas com novidades não vistas. */}
            {novidades.lista.length ? (
              <DropdownMenuItem onClick={abrirNovidades}>
                <Bell />
                Novidades
                {novidades.novas.length ? (
                  <span className="ml-auto rounded-sm bg-bpm-primary px-1.5 text-[10px] font-bold text-black">{telasCom(novidades.novas)}</span>
                ) : null}
              </DropdownMenuItem>
            ) : null}
            {/*
              O Sobre Esta Tela (28/12/2026, pedido do Adão: no lugar da Introdução ao SIG): o mesmo do ícone de informação da barra do topo,
              o tour da tela aberta; some nas telas sem ele.
            */}
            {temSobre ? (
              <DropdownMenuItem onClick={abrirSobreDaTela}>
                <Info />
                Sobre Esta Tela
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onClick={() => setTrocandoSenha(true)}>
              <KeyRound />
              Trocar senha
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => void handleLogout()}>
              <LogOut />
              Sair
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      {trocandoSenha ? <TrocarSenhaDialog onFechar={() => setTrocandoSenha(false)} /> : null}
      {vendoNovidades ? <NovidadesDialog lista={novidades.lista} novas={vendoNovidades} onFechar={() => setVendoNovidades(null)} /> : null}
    </div>
  );
}
