"use client"

import * as React from "react"
import { BarraDeIcones } from "@/components/ui/barra-de-icones"
import { ListaDeAcoes } from "@/components/ui/lista-de-acoes"
import { Dialog as SheetPrimitive } from "@base-ui/react/dialog"

import { iniciaisMaiusculas } from "@/lib/texto"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { XIcon } from "lucide-react"

/**
 * O cabeçalho fixo dos painéis (11/10/2026): o SheetHeader fica no topo ao rolar o painel, com o botão de fechar dentro
 * dele; sem cabeçalho, o botão fica no canto do painel, como antes. Num painel com espaçamento, o cabeçalho desconta o
 * espaçamento no topo (-top-6 com p-6), porque o Firefox prende o sticky dentro dele.
 */
const CabecalhoDoPainel = React.createContext<{ fechar: boolean; registrar: () => () => void } | null>(null)
/** Se o componente está dentro de um painel lateral (17/12/2026: as abas dele ficam nele, e não vão para a barra do topo). */
function useDentroDoPainel() {
  return React.useContext(CabecalhoDoPainel) !== null
}

function BotaoFechar() {
  return (
    <SheetPrimitive.Close
      data-slot="sheet-close"
      render={
        <Button
          variant="ghost"
          className="absolute top-3 right-3"
          size="icon"
        />
      }
    >
      <XIcon
      />
      <span className="sr-only">Fechar</span>
    </SheetPrimitive.Close>
  )
}

function Sheet({ ...props }: SheetPrimitive.Root.Props) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />
}

function SheetTrigger({ ...props }: SheetPrimitive.Trigger.Props) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetClose({ ...props }: SheetPrimitive.Close.Props) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />
}

function SheetPortal({ ...props }: SheetPrimitive.Portal.Props) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />
}

function SheetOverlay({ className, ...props }: SheetPrimitive.Backdrop.Props) {
  return (
    <SheetPrimitive.Backdrop
      data-slot="sheet-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-black/40 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0",
        className
      )}
      {...props}
    />
  )
}

function SheetContent({
  className,
  children,
  side = "right",
  showCloseButton = true,
  ...props
}: SheetPrimitive.Popup.Props & {
  side?: "top" | "right" | "bottom" | "left"
  showCloseButton?: boolean
}) {
  const [cabecalhos, setCabecalhos] = React.useState(0)
  const contexto = React.useMemo(
    () => ({
      fechar: showCloseButton,
      registrar: () => {
        setCabecalhos((n) => n + 1)
        return () => setCabecalhos((n) => n - 1)
      },
    }),
    [showCloseButton]
  )
  return (
    <SheetPortal>
      {/* O fundo escuro também no painel aberto sobre um modal (30/10/2026), como nos modais aninhados. */}
      <SheetOverlay forceRender />
      <SheetPrimitive.Popup
        data-slot="sheet-content"
        data-side={side}
        className={cn(
          "fixed z-50 flex flex-col gap-4 bg-popover bg-clip-padding text-sm text-popover-foreground shadow-lg transition duration-200 ease-in-out data-ending-style:opacity-0 data-starting-style:opacity-0 data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:border-t data-[side=bottom]:data-ending-style:translate-y-[2.5rem] data-[side=bottom]:data-starting-style:translate-y-[2.5rem] data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=left]:data-ending-style:translate-x-[-2.5rem] data-[side=left]:data-starting-style:translate-x-[-2.5rem] data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:border-l data-[side=right]:data-ending-style:translate-x-[2.5rem] data-[side=right]:data-starting-style:translate-x-[2.5rem] data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:border-b data-[side=top]:data-ending-style:translate-y-[-2.5rem] data-[side=top]:data-starting-style:translate-y-[-2.5rem] data-[side=left]:sm:max-w-sm data-[side=right]:sm:max-w-sm",
          className
        )}
        {...props}
      >
        {/* O painel aberto a partir da lista das ações ou de uma barra suspensa (18/12/2026) volta ao normal. */}
        <ListaDeAcoes.Provider value={false}>
          <BarraDeIcones.Provider value={false}>
            <CabecalhoDoPainel.Provider value={contexto}>{children}</CabecalhoDoPainel.Provider>
          </BarraDeIcones.Provider>
        </ListaDeAcoes.Provider>
        {showCloseButton && cabecalhos === 0 && <BotaoFechar />}
      </SheetPrimitive.Popup>
    </SheetPortal>
  )
}

function SheetHeader({ className, children, ...props }: React.ComponentProps<"div">) {
  const painel = React.useContext(CabecalhoDoPainel)
  const registrar = painel?.registrar
  React.useLayoutEffect(() => registrar?.(), [registrar])
  return (
    <div
      data-slot="sheet-header"
      className={cn("sticky top-0 z-10 flex flex-col gap-0.5 bg-popover p-4", painel?.fechar && "pr-14", className)}
      {...props}
    >
      {children}
      {painel?.fechar && <BotaoFechar />}
    </div>
  )
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex flex-col gap-2 p-4", className)}
      {...props}
    />
  )
}

/** O título com iniciais maiúsculas, como os nomes das telas (11/10/2026); os textos de dados também. */
function SheetTitle({ className, children, ...props }: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn(
        "font-heading text-base font-medium text-foreground",
        className
      )}
      {...props}
    >
      {React.Children.map(children, (c) => (typeof c === "string" ? iniciaisMaiusculas(c) : c))}
    </SheetPrimitive.Title>
  )
}

function SheetDescription({
  className,
  ...props
}: SheetPrimitive.Description.Props) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  useDentroDoPainel,
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
}
