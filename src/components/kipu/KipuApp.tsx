import { Link, useNavigate } from "@tanstack/react-router";
import { Home, LineChart, RotateCcw, ShieldCheck, Wallet } from "lucide-react";
import { useState } from "react";

import { getLiquidityStatus } from "@/lib/kipu/engine";
import { useKipu } from "@/lib/kipu/store";
import { cn } from "@/lib/utils";

import { KipuAvatar } from "./bits";
import { CommitmentForm, IncomeForm } from "./EntryForms";
import { HomeScreen } from "./HomeScreen";
import { KipuChat } from "./KipuChat";
import { MoneyScreen, type Editing } from "./MoneyScreen";
import { PROTOTYPE_NOTE } from "./PhoneFrame";
import { ProjectionScreen } from "./ProjectionScreen";
import { RulesScreen } from "./RulesScreen";
import type { Tab } from "./tabs";

const NAV: { tab: Tab; label: string; icon: typeof Home }[] = [
  { tab: "inicio", label: "Inicio", icon: Home },
  { tab: "dinero", label: "Mi dinero", icon: Wallet },
  { tab: "proyeccion", label: "Proyección", icon: LineChart },
  { tab: "reglas", label: "Reglas", icon: ShieldCheck },
];

export function KipuApp({ tab }: { tab: Tab }) {
  const { state, saveStatus, reset, greetOnOpen } = useKipu();
  const navigate = useNavigate();
  const [chatOpen, setChatOpen] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const needsAttention = getLiquidityStatus(state).shortfall !== null;

  const goTo = (next: Tab) => {
    setChatOpen(false);
    void navigate({ to: "/", search: { tab: next } });
  };
  const openKipu = () => {
    greetOnOpen();
    setChatOpen(true);
  };

  return (
    <>
      <div className="flex shrink-0 items-center gap-2 px-4 py-1.5">
        <p className="min-w-0 flex-1 text-[10px] leading-tight text-muted-foreground">
          {PROTOTYPE_NOTE}
          {saveStatus !== "idle" ? (
            <span role="status" className="block">
              {saveStatus === "saving"
                ? "Guardando cambios…"
                : saveStatus === "saved"
                  ? "Cambios guardados (datos simulados)"
                  : "No se pudieron guardar los cambios"}
            </span>
          ) : null}
        </p>
        <button
          type="button"
          aria-label="Reiniciar demo"
          onClick={reset}
          className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      <main key={tab} className="min-h-0 flex-1 overflow-y-auto pb-24">
        {tab === "inicio" ? <HomeScreen onNavigate={goTo} onOpenKipu={openKipu} /> : null}
        {tab === "dinero" ? <MoneyScreen onEdit={setEditing} onOpenKipu={openKipu} /> : null}
        {tab === "proyeccion" ? <ProjectionScreen /> : null}
        {tab === "reglas" ? <RulesScreen /> : null}
      </main>

      {!chatOpen ? (
        <button
          type="button"
          onClick={openKipu}
          aria-label={needsAttention ? "Abrir Kipu: requiere tu atención" : "Abrir Kipu"}
          className="absolute right-4 bottom-20 z-30 size-14 rounded-full shadow-float transition-transform active:scale-95"
        >
          {needsAttention ? (
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-full bg-primary/50 motion-safe:animate-ping"
            />
          ) : null}
          <KipuAvatar className="relative size-14" />
          {needsAttention ? (
            <span
              aria-hidden="true"
              className="absolute top-0 right-0 size-4 rounded-full border-2 border-background bg-warning"
            />
          ) : null}
        </button>
      ) : null}

      <nav
        aria-label="Navegación principal"
        className="absolute inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-border bg-card px-2 pt-1.5 pb-2"
      >
        {NAV.map(({ tab: id, label, icon: Icon }) => (
          <Link
            key={id}
            to="/"
            search={{ tab: id }}
            aria-current={tab === id ? "page" : undefined}
            className={cn(
              "flex flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[11px] font-semibold transition-colors",
              tab === id ? "text-primary" : "text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                tab === id && "bg-primary-soft",
              )}
            >
              <Icon className="size-5" aria-hidden="true" />
            </span>
            {label}
          </Link>
        ))}
      </nav>

      {chatOpen ? (
        <KipuChat
          onClose={() => setChatOpen(false)}
          onOpenRules={() => goTo("reglas")}
          onSeeProjection={() => goTo("proyeccion")}
        />
      ) : null}
      {editing?.kind === "commitment" ? (
        <CommitmentForm item={editing.item} onClose={() => setEditing(null)} />
      ) : null}
      {editing?.kind === "income" ? (
        <IncomeForm item={editing.item} onClose={() => setEditing(null)} />
      ) : null}
    </>
  );
}
