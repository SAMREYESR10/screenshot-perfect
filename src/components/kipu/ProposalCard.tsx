import { ArrowRight, Check, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { useState } from "react";

import { buildQuote } from "@/lib/kipu/engine";
import { formatDateShort, money } from "@/lib/kipu/format";
import { useKipu } from "@/lib/kipu/store";
import type { Quote } from "@/lib/kipu/types";
import { cn } from "@/lib/utils";

import { Flag, inputClass, primaryButton, secondaryButton } from "./bits";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="text-right font-semibold tabular-nums">{children}</dd>
    </div>
  );
}

function Figures({ quote }: { quote: Quote }) {
  return (
    <>
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-muted p-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
            <Flag currency={quote.from} className="size-4" /> Conviertes
          </p>
          <p className="mt-0.5 text-base font-extrabold tabular-nums">
            {money(quote.fromAmount, quote.from)}
          </p>
        </div>
        <ArrowRight className="size-4 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0 text-right">
          <p className="flex items-center justify-end gap-1.5 text-[11px] font-semibold text-muted-foreground">
            Recibes <Flag currency={quote.to} className="size-4" />
          </p>
          <p className="mt-0.5 text-base font-extrabold tabular-nums">
            {money(quote.toAmount, quote.to)}
          </p>
        </div>
      </div>
      <dl className="space-y-1.5">
        <Row label="Tipo de cambio">{quote.rate.toFixed(2)} PEN/USD</Row>
        <Row label="Comisiones">Sin comisiones ocultas</Row>
        <Row label="Saldo USD después">{money(quote.balancesAfter.USD, "USD")}</Row>
        <Row label="Saldo PEN después">{money(quote.balancesAfter.PEN, "PEN")}</Row>
      </dl>
    </>
  );
}

export function ProposalCard({
  proposalId,
  onSeeProjection,
}: {
  proposalId: string;
  onSeeProjection: () => void;
}) {
  const { state, authorize, reject, modify } = useKipu();
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState(false);
  const [editing, setEditing] = useState(false);
  const [custom, setCustom] = useState("");

  const proposal = state.proposals.find((p) => p.id === proposalId);
  if (!proposal) return null;

  const shell = "mt-2 space-y-3 rounded-3xl border border-border bg-card p-4 shadow-card";

  if (proposal.status !== "pendiente") {
    const label =
      proposal.status === "ejecutada"
        ? "Conversión simulada ejecutada"
        : proposal.status === "rechazada"
          ? "Propuesta rechazada"
          : "Propuesta reemplazada por una más reciente";
    return (
      <section aria-label={label} className={cn(shell, proposal.status !== "ejecutada" && "opacity-70")}>
        <p
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold",
            proposal.status === "ejecutada"
              ? "bg-success-soft text-success-foreground"
              : "bg-muted text-muted-foreground",
          )}
        >
          {proposal.status === "ejecutada" ? <Check className="size-3.5" aria-hidden="true" /> : null}
          {label}
        </p>
        {proposal.snapshot ? <Figures quote={proposal.snapshot} /> : null}
      </section>
    );
  }

  const quote = buildQuote(state, proposal.commitmentId, proposal.customFromAmount);
  if (!quote) {
    return (
      <section aria-label="Propuesta de conversión" className={cn(shell, "opacity-70")}>
        <p className="text-sm text-muted-foreground">
          Este compromiso ya está cubierto. La conversión dejó de ser necesaria.
        </p>
      </section>
    );
  }

  const failed = quote.checks.filter((c) => !c.ok);

  return (
    <section aria-label="Propuesta de conversión" className={shell}>
      <div>
        <p className="text-[11px] font-bold tracking-wide text-primary uppercase">Protege</p>
        <p className="text-base font-extrabold">
          {quote.concept} — vence {formatDateShort(quote.dueDate)}
        </p>
        <p className="mt-0.5 text-sm font-semibold text-warning-foreground">
          Faltan {money(quote.deficit, quote.to)}
        </p>
      </div>

      <Figures quote={quote} />

      {quote.allowed ? (
        <p className="flex items-center gap-2 rounded-2xl bg-success-soft px-3 py-2 text-xs font-bold text-success-foreground">
          <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
          {quote.coversDeficit
            ? "Cumple tu reserva mínima y tus límites"
            : "Cumple tus reglas, pero no cubre todo el faltante"}
        </p>
      ) : (
        <div className="rounded-2xl bg-destructive-soft px-3 py-2 text-xs text-destructive-strong">
          <p className="flex items-center gap-2 font-bold">
            <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
            Bloqueada por tus reglas
          </p>
          <ul className="mt-1.5 space-y-1">
            {failed.map((c) => (
              <li key={c.key}>
                <strong>{c.label}:</strong> {c.detail}
              </li>
            ))}
          </ul>
        </div>
      )}

      {details ? (
        <div className="space-y-2 rounded-2xl border border-border p-3">
          {quote.checks.map((c) => (
            <p key={c.key} className="flex gap-2 text-xs">
              {c.ok ? (
                <Check className="mt-0.5 size-3.5 shrink-0 text-success-foreground" aria-hidden="true" />
              ) : (
                <X className="mt-0.5 size-3.5 shrink-0 text-destructive-strong" aria-hidden="true" />
              )}
              <span>
                <strong>{c.label}.</strong> {c.detail}
              </span>
            </p>
          ))}
          <button
            type="button"
            onClick={onSeeProjection}
            className="text-xs font-bold text-primary underline underline-offset-4"
          >
            Ver proyección a 30 días
          </button>
        </div>
      ) : null}

      {editing ? (
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(custom);
            if (n > 0) {
              modify(proposal.id, n);
              setEditing(false);
            }
          }}
        >
          <label className="min-w-0 flex-1 space-y-1">
            <span className="text-xs font-semibold text-muted-foreground">
              Importe a convertir ({quote.from})
            </span>
            <input
              className={inputClass}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
            />
          </label>
          <button type="submit" className={cn(secondaryButton, "h-12 w-auto")}>
            Aplicar
          </button>
        </form>
      ) : null}

      <div className="space-y-2">
        <button
          type="button"
          disabled={!quote.allowed || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await authorize(proposal.id);
            } finally {
              setBusy(false);
            }
          }}
          className={primaryButton}
        >
          {busy ? "Convirtiendo…" : "Autorizar conversión"}
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => reject(proposal.id)}
            className={secondaryButton}
          >
            Rechazar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setCustom(String(quote.fromAmount));
              setEditing((v) => !v);
            }}
            className={secondaryButton}
          >
            Modificar
          </button>
        </div>
        <button
          type="button"
          onClick={() => setDetails((v) => !v)}
          aria-expanded={details}
          className="w-full py-1 text-center text-xs font-bold text-primary"
        >
          {details ? "Ocultar análisis" : "Ver desglose del análisis"}
        </button>
      </div>
    </section>
  );
}
