"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useAbasNaBarra } from "@/components/layout/BarraDoTopo";
import { useDentroDoModal } from "@/components/ui/dialog";
import { useDentroDoPainel } from "@/components/ui/sheet";
import { textoDe } from "@/components/ui/barra-de-icones";
import { iniciaisMaiusculas } from "@/lib/texto";

export type Aba = {
  chave: string;
  rotulo: ReactNode;
  /** O sinal da situação (o alerta, as pendências…), logo depois do rótulo. */
  sinal?: ReactNode;
  /** Com href, a aba é um link (muda a rota); sem, chama onMudar. */
  href?: string;
};

type Props = {
  abas: Aba[];
  ativa: string;
  onMudar?: (chave: string) => void;
  rotulo: string;
  /** O parâmetro do endereço com a aba aberta: "aba" (o padrão) ou, nas abas dentro de uma aba, "subaba". */
  parametro?: string;
};

/** O nome de uma aba no endereço (29/12/2026): o rótulo em minúsculas, sem acentos, com hífens ("Centros de Custo" → "centros-de-custo"). */
export function nomeNoEndereco(a: Aba): string {
  const texto = typeof a.rotulo === "string" ? a.rotulo : textoDe(a.rotulo);
  const nome = texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return nome || a.chave;
}

/** A aba de um valor do endereço: pelo nome (o de agora) ou pela chave (os endereços de antes, como ?aba=linhas). */
const abaDoValor = (abas: Aba[], valor: string) => abas.find((a) => nomeNoEndereco(a) === valor) ?? abas.find((a) => a.chave === valor);

/**
 * As abas de todas as telas (G9 do levantamento de layout). Desde 17/12/2026 (pedido do Adão, a barra do topo numa linha só), as
 * abas de uma tela vão para o caminho da barra do topo, depois do nome da tela: a aba aberta, com a lista das
 * outras; aqui fica só o marcador (escondido), que dá a ordem quando há abas dentro de uma aba. Nos modais e nos painéis laterais,
 * elas continuam no lugar: sublinhado na atual e rolagem horizontal quando não cabem. Os rótulos saem com iniciais maiúsculas, como
 * os nomes das telas. Sem números ao lado do rótulo (13/10/2026): as abas mostram só o nome (e o sinal, quando há).
 */
export function Abas({ abas, ativa, onMudar, rotulo, parametro = "aba" }: Props) {
  const noModal = useDentroDoModal();
  const noPainel = useDentroDoPainel();
  const pathname = usePathname();
  // A aba aberta no endereço (29/12/2026, pedido do Adão: "Coloque todas as abas no endereço"): nas abas que trocam o conteúdo da tela
  // (sem href; as de link já mudam a rota), fora dos modais e dos painéis. O endereço manda ao abrir e ao voltar ou avançar no
  // navegador; a troca feita pelo usuário entra no histórico (o Voltar volta à aba anterior); a primeira marcação, não.
  const noEndereco = !!onMudar && !noModal && !noPainel && abas.length > 0 && abas.every((a) => !a.href);
  const ultimas = useRef({ abas, ativa, onMudar });
  useLayoutEffect(() => {
    ultimas.current = { abas, ativa, onMudar };
  });
  const peloUsuario = useRef(false);
  // A aba e as abas da última passada pelo endereço: dizem se a aba trocou (pelo usuário ou pela tela) ou se as abas chegaram.
  const anterior = useRef<{ ativa: string; chaves: string } | null>(null);
  const mudarPeloUsuario = onMudar
    ? (chave: string) => {
        if (chave !== ultimas.current.ativa) peloUsuario.current = true;
        onMudar(chave);
      }
    : undefined;
  const chaves = abas.map((a) => a.chave).join("|");
  // Ao voltar ou avançar no navegador, a aba do endereço abre (também quando a tela não se redesenha).
  useEffect(() => {
    if (!noEndereco) return;
    const aplicar = () => {
      const valor = new URLSearchParams(window.location.search).get(parametro);
      const { abas: lista, ativa: aberta, onMudar: mudar } = ultimas.current;
      const pedida = valor ? abaDoValor(lista, valor) : undefined;
      if (pedida && pedida.chave !== aberta) mudar?.(pedida.chave);
    };
    window.addEventListener("popstate", aplicar);
    return () => window.removeEventListener("popstate", aplicar);
  }, [noEndereco, parametro]);
  // As abas que saem da tela (as de dentro de uma aba, ao trocar a de fora) tiram o nome delas do endereço; depois de uma ida a outra
  // tela, não mexem mais nele.
  const naTela = useRef(false);
  const comEndereco = useRef({ noEndereco, parametro });
  useLayoutEffect(() => {
    comEndereco.current = { noEndereco, parametro };
  });
  useEffect(() => {
    naTela.current = true;
    const caminho = window.location.pathname;
    return () => {
      naTela.current = false;
      const { noEndereco: marcava, parametro: nomeDoParametro } = comEndereco.current;
      if (!marcava) return;
      window.setTimeout(() => {
        if (naTela.current) return;
        const endereco = new URL(window.location.href);
        if (endereco.pathname !== caminho || !endereco.searchParams.has(nomeDoParametro)) return;
        endereco.searchParams.delete(nomeDoParametro);
        window.history.replaceState(null, "", endereco);
      }, 0);
    };
  }, []);
  // A aba aberta e o endereço: quando a aba troca (pelo usuário ou pela tela, com as mesmas abas), ela vai para o endereço, com o nome
  // dela (a troca do usuário entra no histórico do navegador); nas outras vezes (ao abrir, ao voltar ou avançar, quando as abas chegam),
  // o endereço manda: a aba dele abre, e um valor que ainda não é uma aba (as abas carregando) fica no endereço.
  useEffect(() => {
    if (!noEndereco) return;
    const atual = abas.find((a) => a.chave === ativa);
    if (!atual) return;
    const antes = anterior.current;
    anterior.current = { ativa, chaves };
    const doUsuario = peloUsuario.current;
    peloUsuario.current = false;
    const endereco = new URL(window.location.href);
    const valor = endereco.searchParams.get(parametro);
    const nome = nomeNoEndereco(atual);
    if (valor === nome) return;
    const trocou = doUsuario || (antes !== null && antes.ativa !== ativa && antes.chaves === chaves);
    if (!trocou && valor !== null) {
      const pedida = abaDoValor(abas, valor);
      if (!pedida) return;
      if (pedida.chave !== ativa) {
        onMudar?.(pedida.chave);
        return;
      }
    }
    endereco.searchParams.set(parametro, nome);
    if (doUsuario && valor !== null) window.history.pushState(null, "", endereco);
    else window.history.replaceState(null, "", endereco);
  }, [noEndereco, parametro, ativa, abas, chaves, onMudar, pathname]);
  const { marcador, naBarra } = useAbasNaBarra(noModal || noPainel ? null : { rotulo, abas, ativa, onMudar: mudarPeloUsuario });
  if (naBarra) return <>{marcador}</>;
  return (
    <div role="tablist" aria-label={rotulo} data-tour="abas" className="flex min-w-0 gap-1 overflow-x-auto overflow-y-hidden border-b border-gray-200">
      {abas.map((a) => {
        const atual = a.chave === ativa;
        const classe = `-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-sm whitespace-nowrap ${
          atual ? "border-black font-bold text-gray-900" : "border-transparent text-gray-600 hover:border-gray-300 hover:text-gray-900"
        }`;
        const conteudo = (
          <>
            {typeof a.rotulo === "string" ? iniciaisMaiusculas(a.rotulo) : a.rotulo}
            {a.sinal}
          </>
        );
        return a.href ? (
          <Link key={a.chave} href={a.href} role="tab" aria-selected={atual} className={classe}>
            {conteudo}
          </Link>
        ) : (
          <button key={a.chave} type="button" role="tab" aria-selected={atual} onClick={() => mudarPeloUsuario?.(a.chave)} className={classe}>
            {conteudo}
          </button>
        );
      })}
    </div>
  );
}
