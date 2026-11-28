import { AlertTriangle, CalendarClock, CheckCircle2, CircleAlert, Pencil, Plus } from "lucide-react";

import { getCoverage, getLiquidityStatus, getShortfalls, sortByPriority } from "@/lib/kipu/engine";
import { formatDateLong, formatPct, money, moneyShort } from "@/lib/kipu/format";
import { useKipu } from "@/lib/kipu/store";
import type { Commitment, Income } from "@/lib/kipu/types";
import { cn } from "@/lib/utils";

import { Card, Flag, ScreenTitle } from "./bits";

const PRIORITY_LABEL = { alta: "Prioridad alta", media: "Prioridad media", baja: "Prioridad baja" };

export type Editing =
  | { kind: "commitment"; item: Commitment | null }
  | { kind: "income"; item: Income | null };

export function MoneyScreen({
  onEdit,
  onOpenKipu,
}: {
  onEdit: (editing: Editing) => void;
  onOpenKipu: () => void;
}) {
  const { state } = useKipu();
  const status = getLiquidityStatus(state);
  const coverage = getCoverage(state);
  const shortfalls = getShortfalls(state);
  const StatusIcon =
    status.level === "verde" ? CheckCircle2 : status.level === "ambar" ? AlertTriangle : CircleAlert;

  return (
    <div className="pb-4">
      <ScreenTitle title="Mi dinero" subtitle={`Hoy, ${formatDateLong(state.today)}`} />

      <div className="space-y-5 px-5">
        <section
          aria-label="Estado de liquidez"
          className={cn(
            "rounded-3xl p-4",
            status.level === "verde" && "bg-success-soft text-success-foreground",
            status.level === "ambar" && "bg-warning-soft text-warning-foreground",
            status.level === "rojo" && "bg-destructive-soft text-destructive-strong",
          )}
        >
          <div className="flex items-start gap-3">
            <StatusIcon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-bold">{status.title}</p>
              <p className="mt-0.5 text-sm">{status.detail}</p>
              {status.shortfall ? (
                <button
                  type="button"
                  onClick={onOpenKipu}
                  className="mt-2 text-sm font-bold underline underline-offset-4"
                >
                  Ver la solución de Kipu
                </button>
              ) : null}
            </div>
          </div>
        </section>

        <section aria-label="Saldos disponibles">
          <h2 className="mb-2 text-sm font-bold">Saldos disponibles</h2>
          <div className="grid grid-cols-2 gap-3">
            {(["USD", "PEN"] as const).map((c) => (
              <Card key={c} className="p-3.5">
                <div className="flex items-center gap-2">
                  <Flag currency={c} className="size-5" />
                  <span className="text-xs font-semibold text-muted-foreground">{c}</span>
                </div>
                <p className="mt-2 text-lg font-extrabold tracking-tight tabular-nums">
                  {money(state.balances[c], c)}
                </p>
              </Card>
            ))}
          </div>
        </section>

        <section aria-label="Mis compromisos">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-bold">Mis compromisos</h2>
            <button
              type="button"
              onClick={() => onEdit({ kind: "commitment", item: null })}
              className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-3 py-1.5 text-xs font-bold text-primary"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Registrar
            </button>
          </div>
          <div className="space-y-3">
            {state.commitments.length === 0 ? (
              <Card className="text-sm text-muted-foreground">
                No tienes compromisos registrados.
              </Card>
            ) : null}
            {sortByPriority(state.commitments).map((c) => {
              const cov = coverage[c.id] ?? { covered: 0, pct: 0 };
              const gap = shortfalls.find((s) => s.commitmentId === c.id);
              const full = cov.pct >= 99.995;
              return (
                <Card key={c.id}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold">{c.concept}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
                        Vence el {formatDateLong(c.dueDate)}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Editar ${c.concept}`}
                      onClick={() => onEdit({ kind: "commitment", item: c })}
                      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="mt-3 flex items-end justify-between gap-2">
                    <p className="text-xl font-extrabold tracking-tight tabular-nums">
                      {money(c.amount, c.currency)}
                    </p>
                    <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
                      {PRIORITY_LABEL[c.priority]}
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={`Cobertura de ${c.concept}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(cov.pct)}
                    className="mt-3 h-2.5 overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className={cn(
                        "h-full rounded-full transition-[width] duration-700",
                        full ? "bg-success" : gap ? "bg-warning" : "bg-primary",
                      )}
                      style={{ width: `${Math.min(100, cov.pct)}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {moneyShort(cov.covered, c.currency)} de {moneyShort(c.amount, c.currency)}{" "}
                    disponibles — <strong className="text-foreground">{formatPct(cov.pct)} cubierto</strong>
                  </p>
                  <p
                    className={cn(
                      "mt-3 inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold",
                      full && "bg-success-soft text-success-foreground",
                      !full && gap && "bg-warning-soft text-warning-foreground",
                      !full && !gap && "bg-primary-soft text-primary",
                    )}
                  >
                    {full
                      ? "Cubierto · aún no pagado"
                      : gap
                        ? `Faltan ${money(gap.amount, gap.currency)}`
                        : "Respaldado por un ingreso a tiempo"}
                  </p>
                </Card>
              );
            })}
          </div>
        </section>

        <section aria-label="Ingresos esperados">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-bold">Ingresos esperados</h2>
            <button
              type="button"
              onClick={() => onEdit({ kind: "income", item: null })}
              className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-3 py-1.5 text-xs font-bold text-primary"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Registrar
            </button>
          </div>
          <div className="space-y-3">
            {state.incomes.length === 0 ? (
              <Card className="text-sm text-muted-foreground">No tienes ingresos esperados.</Card>
            ) : null}
            {[...state.incomes]
              .sort((a, b) => a.expectedDate.localeCompare(b.expectedDate))
              .map((i) => (
                <Card key={i.id}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold">{i.concept}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
                        Se espera el {formatDateLong(i.expectedDate)}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Editar ${i.concept}`}
                      onClick={() => onEdit({ kind: "income", item: i })}
                      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="mt-3 flex items-end justify-between gap-2">
                    <p className="flex items-center gap-2 text-xl font-extrabold tracking-tight tabular-nums">
                      <Flag currency={i.currency} className="size-5" />
                      {money(i.amount, i.currency)}
                    </p>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-1 text-[11px] font-bold",
                        i.status === "confirmado"
                          ? "bg-success-soft text-success-foreground"
                          : "bg-warning-soft text-warning-foreground",
                      )}
                    >
                      {i.status === "confirmado" ? "Confirmado" : "Pendiente"}
                    </span>
                  </div>
                </Card>
              ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Los ingresos esperados no se suman a tu saldo disponible hasta que llegan.
          </p>
        </section>
      </div>
    </div>
  );
}
