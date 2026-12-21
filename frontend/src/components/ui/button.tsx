"use client";

import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { Children, type ComponentProps } from "react";

import { BOTAO_DA_BARRA, textoDe, useNaBarraDeIcones } from "@/components/ui/barra-de-icones";
import { ITEM_DA_LISTA, useNaListaDeAcoes } from "@/components/ui/lista-de-acoes";
import { iniciaisMaiusculas } from "@/lib/texto";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-sm border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        outline:
          "border-border bg-background hover:bg-muted hover:text-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/90",
        ghost: "hover:bg-muted hover:text-foreground",
        destructive: "bg-destructive text-white hover:bg-destructive/90",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 gap-1.5 px-4",
        sm: "h-8 gap-1 px-3 text-xs",
        lg: "h-10 gap-2 px-6",
        icon: "size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

type ButtonProps = ComponentProps<typeof ButtonPrimitive> &
  VariantProps<typeof buttonVariants>;

/**
 * Os textos dos botões saem com iniciais maiúsculas (padrão de nomes do SPEC). Na lista suspensa das ações (18/12/2026), o botão é um
 * item dela: na largura da lista, com o ícone e o nome à esquerda, sem a cor de fundo. Na barra suspensa de uma tabela (18/12/2026,
 * BarraDaTabela), só o ícone, com o nome na dica (antes da dica própria do botão, quando ele tem uma).
 */
function Button({ className, variant = "default", size = "default", children, title, ...props }: ButtonProps) {
  const naLista = useNaListaDeAcoes();
  const naBarra = useNaBarraDeIcones();
  const nome = naBarra && typeof children !== "function" ? iniciaisMaiusculas(textoDe(children).trim()) : "";
  const dica = naBarra && nome ? (title ? `${nome}: ${title}` : nome) : title;
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }), naLista && ITEM_DA_LISTA, naBarra && BOTAO_DA_BARRA)}
      title={dica}
      aria-label={naBarra && nome ? nome : undefined}
      {...props}
    >
      {typeof children === "function" ? children : Children.map(children, (c) => (typeof c === "string" ? iniciaisMaiusculas(c) : c))}
    </ButtonPrimitive>
  );
}

export { Button, buttonVariants };
