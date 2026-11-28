import { Check, Lock, ShieldCheck, X } from "lucide-react";
import { useEffect, useState } from "react";

import { sortByPriority } from "@/lib/kipu/engine";
import { formatDateLong, formatDateShort, money, round2 } from "@/lib/kipu/format";
import { useKipu } from "@/lib/kipu/store";
import type { HistoryEntry } from "@/lib/kipu/types";
import { cn } from "@/lib/utils";

import { Card, Flag, ScreenTitle, Segmented, inputClass } from "./bits";

function RuleField({
  label,
  hint,
  unit,
  value,
  max,
  onCommit,
}: {
  label: string;
  hint: string;
  unit: string;
  value: number;
  max?: number;
  onCommit: (value: number) => void;
}) {
  const [text, setText] = useState(String(value));

  // Keeps the field in step when the value changes elsewhere (e.g. the demo is reset).
  useEffect(() => {
    setText((current) => (Number(current) === value ? current : String(value)));
  }, [value]);

  return (
    <Card>
      <label className="block">
        <span className="text-sm font-bold">{label}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>
        <span className="mt-3 flex items-center gap-2">
          <input
            className={cn(inputClass, "font-bold tabular-nums")}
            type="number"
            inputMode="decimal"
            min="0"
            {...(max !== undefined ? { max } : {})}
            step="any"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              const n = Number(e.target.value);
              if (e.target.value !== "" && Number.isFinite(n) && n >= 0 && (max === undefined || n <= max)) {
                onCommit(n);
              }
            }}
          />
          <span className="w-10 shrink-0 text-sm font-semibold text-muted-foreground">{unit}</span>
        </span>
      </label>
    </Card>
  );
}

const STATUS_STYLE: Record<HistoryEntry["status"], string> = {
  Ejecutada: "bg-success-soft text-success-foreground",
  Rechazada: "bg-muted text-muted-foreground",
  Bloqueada: "bg-destructive-soft text-destructive-strong",
};

function Rules() {
  const { state, updateRules } = useKipu();
  const { rules } = state;
  const left = round2(Math.max(0, rules.monthlyBudgetUsd - state.monthlyUsedUsd));
  const usedPct =
    rules.monthlyBudgetUsd > 0
      ? Math.min(100, (state.monthlyUsedUsd / rules.monthlyBudgetUsd) * 100)
      : 100;

  return (
    <div className="space-y-3">
      <RuleField
        label="Reserva mínima en dólares"
        hint="Monto intangible que Kipu nunca puede tocar."
        unit="USD"
        value={rules.minReserveUsd}
        onCommit={(v) => updateRules({ minReserveUsd: v })}
      />
      <RuleField
        label="Porcentaje máximo por conversión"
        hint={`Sobre tu saldo en dólares. Hoy equivale a ${money(round2((state.balances.USD * rules.maxPctPerConversion) / 100), "USD")}.`}
        unit="%"
        max={100}
        value={rules.maxPctPerConversion}
        onCommit={(v) => updateRules({ maxPctPerConversion: v })}
      />
      <RuleField
        label="Presupuesto mensual para conversiones"
        hint="Límite acumulado de lo que Kipu puede convertir en el mes."
        unit="USD"
        value={rules.monthlyBudgetUsd}
        onCommit={(v) => updateRules({ monthlyBudgetUsd: v })}
      />
      <Card>
        <div className="flex items-center justify-between text-sm">
          <span className="font-bold">Presupuesto del mes</span>
          <span className="font-bold text-primary tabular-nums">Quedan {money(left, "USD")}</span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary" style={{ width: `${usedPct}%` }} />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Consumido: {money(state.monthlyUsedUsd, "USD")} de {money(rules.monthlyBudgetUsd, "USD")}
        </p>
      </Card>
      <RuleField
        label="Tolerancia cambiaria adversa"
        hint={`Desvío máximo frente a la cotización de referencia (${state.referenceRate.toFixed(2)} PEN/USD).`}
        unit="%"
        max={100}
        value={rules.fxTolerancePct}
        onCommit={(v) => updateRules({ fxTolerancePct: v })}
      />

      <Card>
        <h2 className="text-sm font-bold">Prioridad de compromisos</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Orden en que Kipu protege tus obligaciones. Cámbialo editando la prioridad de cada
          compromiso.
        </p>
        <ol className="mt-3 space-y-2">
          {state.commitments.length === 0 ? (
            <li className="text-sm text-muted-foreground">Sin compromisos registrados.</li>
          ) : null}
          {sortByPriority(state.commitments).map((c, i) => (
            <li key={c.id} className="flex items-center gap-3 text-sm">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 truncate font-semibold">{c.concept}</span>
              <span className="text-xs text-muted-foreground capitalize">
                {c.priority} · {formatDateShort(c.dueDate)}
              </span>
            </li>
          ))}
        </ol>
      </Card>

      <Card className="bg-mint text-mint-foreground">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <ShieldCheck className="size-4" aria-hidden="true" />
          Permisos activos
        </h2>
        <ul className="mt-3 space-y-2 text-sm">
          {[
            "Monitorear tus saldos, compromisos e ingresos",
            "Proponer conversiones entre tus propias cuentas",
            "Convertir solo con tu autorización expresa",
          ].map((p) => (
            <li key={p} className="flex gap-2">
              <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {p}
            </li>
          ))}
          {["Enviar dinero a terceros", "Operar sin tu aprobación"].map((p) => (
            <li key={p} className="flex gap-2 opacity-70">
              <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                <span className="sr-only">No permitido: </span>
                {p}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function History() {
  const { state } = useKipu();
  if (state.history.length === 0) {
    return (
      <Card className="text-sm text-muted-foreground">
        Aún no hay operaciones. Cuando Kipu proponga una conversión, quedará registrada aquí con las
        reglas que verificó.
      </Card>
    );
  }
  return (
    <ul className="space-y-3">
      {state.history.map((h) => (
        <li key={h.id}>
          <Card>
            <div className="flex items-center justify-between gap-2">
              <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold", STATUS_STYLE[h.status])}>
                {h.status}
              </span>
              <span className="text-xs text-muted-foreground">
                {formatDateLong(h.date)} · {h.time}
              </span>
            </div>
            <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-extrabold tabular-nums">
              <Flag currency={h.from} className="size-5" />
              {money(h.fromAmount, h.from)}
              <span className="text-muted-foreground">→</span>
              <Flag currency={h.to} className="size-5" />
              {money(h.toAmount, h.to)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Tasa {h.rate.toFixed(2)} PEN/USD · {h.purpose}
            </p>
            <p className="mt-3 text-sm">{h.explanation}</p>
            <ul className="mt-3 space-y-1.5 border-t border-border pt-3">
              {h.checks.map((c) => (
                <li key={c.key} className="flex gap-2 text-xs">
                  {c.ok ? (
                    <Check className="mt-0.5 size-3.5 shrink-0 text-success-foreground" aria-hidden="true" />
                  ) : (
                    <X className="mt-0.5 size-3.5 shrink-0 text-destructive-strong" aria-hidden="true" />
                  )}
                  <span>
                    <strong>{c.label}:</strong> {c.ok ? "cumple" : "no cumple"}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </li>
      ))}
    </ul>
  );
}

export function RulesScreen() {
  const [view, setView] = useState<"reglas" | "historial">("reglas");
  return (
    <div className="pb-4">
      <ScreenTitle title="Reglas e historial" subtitle="Lo que Kipu puede hacer y lo que ha hecho" />
      <div className="space-y-4 px-5">
        <Segmented
          label="Sección"
          value={view}
          onChange={setView}
          options={[
            { value: "reglas", label: "Mis reglas" },
            { value: "historial", label: "Historial" },
          ]}
        />
        {view === "reglas" ? <Rules /> : <History />}
      </div>
    </div>
  );
}
