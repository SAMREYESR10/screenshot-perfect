import { ChevronDown, PartyPopper, RotateCcw, SendHorizontal, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { useKipu } from "@/lib/kipu/store";
import { cn } from "@/lib/utils";

import { BottomSheet } from "./BottomSheet";
import { KipuAvatar } from "./bits";
import { ProposalCard } from "./ProposalCard";

const headerButton =
  "flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted";

export function KipuChat({
  onClose,
  onOpenRules,
  onSeeProjection,
}: {
  onClose: () => void;
  onOpenRules: () => void;
  onSeeProjection: () => void;
}) {
  const { state, sendMessage, reset } = useKipu();
  const [text, setText] = useState("");
  const [thinking, setThinking] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const lastId = state.messages.at(-1)?.id;
  const proposalsKey = state.proposals.map((p) => p.status).join();

  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lastId, thinking, proposalsKey]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = text.trim();
    if (!value || thinking) return;
    setText("");
    setThinking(true);
    try {
      await sendMessage(value);
    } finally {
      setThinking(false);
    }
  }

  return (
    <BottomSheet label="Kipu" onClose={onClose} className="h-[88%]">
      <header className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-2.5">
        <KipuAvatar className="size-10 shrink-0" />
        <div className="min-w-0 flex-1">
          <h2 className="text-base leading-tight font-extrabold">Kipu</h2>
          <p className="truncate text-xs text-muted-foreground">Tu dinero, siempre a tiempo</p>
        </div>
        <button type="button" aria-label="Mis reglas" onClick={onOpenRules} className={headerButton}>
          <SlidersHorizontal className="size-4" aria-hidden="true" />
        </button>
        <button type="button" aria-label="Reiniciar escenario" onClick={reset} className={headerButton}>
          <RotateCcw className="size-4" aria-hidden="true" />
        </button>
        <button type="button" aria-label="Minimizar" onClick={onClose} className={headerButton}>
          <ChevronDown className="size-5" aria-hidden="true" />
        </button>
      </header>

      <div
        ref={list}
        role="log"
        aria-label="Conversación con Kipu"
        className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-background px-4 py-4"
      >
        {state.messages.map((m) =>
          m.kind === "success" ? (
            <p
              key={m.id}
              className="flex items-center justify-center gap-2 rounded-2xl bg-mint px-4 py-3 text-center text-sm font-extrabold text-mint-foreground animate-in zoom-in-95 duration-300"
            >
              <PartyPopper className="size-4 shrink-0" aria-hidden="true" />
              {m.text}
            </p>
          ) : (
            <div key={m.id} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
              <div className={cn(m.role === "user" ? "max-w-[82%]" : "w-full max-w-[94%]")}>
                {m.text ? (
                  <p
                    className={cn(
                      "inline-block rounded-2xl px-3.5 py-2.5 text-sm leading-snug",
                      m.role === "user"
                        ? "rounded-br-md bg-primary text-primary-foreground"
                        : "rounded-bl-md border border-border bg-card",
                    )}
                  >
                    {m.text}
                  </p>
                ) : null}
                {m.proposalId ? (
                  <ProposalCard proposalId={m.proposalId} onSeeProjection={onSeeProjection} />
                ) : null}
              </div>
            </div>
          ),
        )}
        {thinking ? (
          <p
            role="status"
            className="inline-block rounded-2xl rounded-bl-md border border-border bg-card px-3.5 py-2.5 text-sm text-muted-foreground"
          >
            Kipu está recalculando…
          </p>
        ) : null}
      </div>

      <form onSubmit={submit} className="flex shrink-0 items-center gap-2 border-t border-border bg-card p-3">
        <input
          aria-label="Mensaje para Kipu"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Escribe a Kipu…"
          maxLength={280}
          autoComplete="off"
          className="h-12 min-w-0 flex-1 rounded-full border border-input bg-background px-4 text-base outline-hidden focus-visible:ring-3 focus-visible:ring-ring/30"
        />
        <button
          type="submit"
          aria-label="Enviar"
          disabled={!text.trim() || thinking}
          className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity disabled:opacity-40"
        >
          <SendHorizontal className="size-5" aria-hidden="true" />
        </button>
      </form>
    </BottomSheet>
  );
}
