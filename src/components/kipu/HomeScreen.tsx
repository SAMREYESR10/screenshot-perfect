import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  ChevronRight,
  Eye,
  EyeOff,
  ReceiptText,
} from "lucide-react";
import { useState } from "react";

import { getLiquidityStatus } from "@/lib/kipu/engine";
import { formatNumber, money, round2 } from "@/lib/kipu/format";
import { useKipu } from "@/lib/kipu/store";
import { cn } from "@/lib/utils";

import { Card, Flag, KipuAvatar } from "./bits";
import type { Tab } from "./tabs";

const HIDDEN = "••••••";

export function HomeScreen({
  onNavigate,
  onOpenKipu,
}: {
  onNavigate: (tab: Tab) => void;
  onOpenKipu: () => void;
}) {
  const { state } = useKipu();
  const [visible, setVisible] = useState(true);
  const [notice, setNotice] = useState(false);
  const totalUsd = round2(state.balances.USD + state.balances.PEN / state.rate);
  const status = getLiquidityStatus(state);

  const shortcuts = [
    { label: "Recibir", icon: ArrowDownLeft, onClick: () => setNotice(true) },
    { label: "Transferir", icon: ArrowUpRight, onClick: () => setNotice(true) },
    { label: "Convertir", icon: ArrowLeftRight, onClick: onOpenKipu },
    { label: "Pagar", icon: ReceiptText, onClick: () => setNotice(true) },
  ];

  return (
    <div className="space-y-4 px-5 pt-4">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-full bg-primary-soft text-base font-bold text-primary">
            $
          </span>
          <div>
            <p className="text-xs text-muted-foreground">Hola,</p>
            <p className="text-base font-bold">$freelancer</p>
          </div>
        </div>
        <span className="flex size-10 items-center justify-center rounded-full border border-border bg-card text-muted-foreground">
          <Bell className="size-5" aria-hidden="true" />
        </span>
      </header>

      <section className="rounded-3xl bg-primary p-5 text-primary-foreground shadow-float">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium opacity-80">Saldo total estimado</p>
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Ocultar saldos" : "Mostrar saldos"}
            className="flex size-9 items-center justify-center rounded-full bg-primary-foreground/15"
          >
            {visible ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
          </button>
        </div>
        <p className="mt-1 text-4xl font-extrabold tracking-tight">
          {visible ? `$${formatNumber(totalUsd)}` : HIDDEN}
        </p>
        <p className="mt-1 text-xs opacity-80">Expresado en dólares · 1 USD = {state.rate.toFixed(2)} PEN</p>
      </section>

      <div className="grid grid-cols-4 gap-2">
        {shortcuts.map(({ label, icon: Icon, onClick }) => (
          <button key={label} type="button" onClick={onClick} className="group flex flex-col items-center gap-1.5">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary transition-colors group-active:bg-primary group-active:text-primary-foreground">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span className="text-xs font-semibold">{label}</span>
          </button>
        ))}
      </div>
      {notice ? (
        <p role="status" className="rounded-2xl bg-muted px-4 py-2.5 text-xs text-muted-foreground">
          Esta acción no forma parte del prototipo. Prueba «Convertir» para hablar con Kipu.
        </p>
      ) : null}

      <Card className="space-y-3">
        <h2 className="text-sm font-bold">Tus saldos</h2>
        {(["USD", "PEN"] as const).map((c) => (
          <div key={c} className="flex items-center gap-3">
            <Flag currency={c} className="size-9" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{c === "USD" ? "Dólares" : "Soles"}</p>
              <p className="text-xs text-muted-foreground">{c}</p>
            </div>
            <p className="text-base font-bold tabular-nums">
              {visible ? money(state.balances[c], c) : HIDDEN}
            </p>
          </div>
        ))}
      </Card>

      <Card className="flex items-center justify-between">
        <div>
          <p className="text-xs text-muted-foreground">Cotización del día (simulada)</p>
          <p className="text-base font-bold">1 USD = {state.rate.toFixed(2)} PEN</p>
        </div>
        <span className="flex items-center gap-1">
          <Flag currency="USD" />
          <Flag currency="PEN" className="-ml-2 ring-2 ring-card" />
        </span>
      </Card>

      <button
        type="button"
        onClick={() => onNavigate("dinero")}
        className="flex w-full items-center gap-3 rounded-3xl bg-mint p-4 text-left text-mint-foreground"
      >
        <KipuAvatar className="size-11 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-sm font-bold">
            <span
              className={cn(
                "size-2 rounded-full",
                status.level === "verde" && "bg-success",
                status.level === "ambar" && "bg-warning",
                status.level === "rojo" && "bg-destructive",
              )}
            />
            Kipu: {status.title.toLowerCase()}
          </span>
          <span className="mt-0.5 block text-xs">Revisa tu liquidez en Mi dinero</span>
        </span>
        <ChevronRight className="size-5 shrink-0" aria-hidden="true" />
      </button>
    </div>
  );
}
