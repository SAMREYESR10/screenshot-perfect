import { ArrowDownLeft, ArrowUpRight, Info } from "lucide-react";
import { useState } from "react";

import { HORIZON_DAYS, getProjection } from "@/lib/kipu/engine";
import { diffDays, formatDateShort, formatNumber, money } from "@/lib/kipu/format";
import { useKipu } from "@/lib/kipu/store";
import type { Currency, DayPoint } from "@/lib/kipu/types";
import { cn } from "@/lib/utils";

import { Card, ScreenTitle, Segmented } from "./bits";

const W = 340;
const H = 200;
const PAD = { l: 48, r: 8, t: 12, b: 22 };

function Chart({
  without,
  withKipu,
  currency,
}: {
  without: DayPoint[];
  withKipu: DayPoint[];
  currency: Currency;
}) {
  const values = [...without, ...withKipu].map((d) => d.balances[currency]);
  const rawMin = Math.min(0, ...values);
  const rawMax = Math.max(1, ...values);
  const span = rawMax - rawMin;
  const min = rawMin < 0 ? rawMin - span * 0.08 : 0;
  const max = rawMax + span * 0.08;
  const x = (offset: number) => PAD.l + (offset / HORIZON_DAYS) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + ((max - v) / (max - min)) * (H - PAD.t - PAD.b);
  const path = (days: DayPoint[]) =>
    days
      .map((d, i) => {
        const px = x(d.offset).toFixed(1);
        const py = y(d.balances[currency]).toFixed(1);
        return i === 0 ? `M${px},${py}` : `H${px}V${py}`;
      })
      .join("");
  const ticks = [rawMin, rawMin + span / 3, rawMin + (span * 2) / 3, rawMax];
  if (rawMin < 0) ticks.push(0);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Proyección de saldo en ${currency} a 30 días`}
      className="w-full"
    >
      {rawMin < 0 ? (
        <rect
          x={PAD.l}
          y={y(0)}
          width={W - PAD.l - PAD.r}
          height={H - PAD.b - y(0)}
          className="fill-destructive-soft"
          opacity="0.6"
        />
      ) : null}
      {ticks.map((t) => (
        <g key={t}>
          <line
            x1={PAD.l}
            x2={W - PAD.r}
            y1={y(t)}
            y2={y(t)}
            className={t === 0 ? "stroke-foreground/40" : "stroke-border"}
            strokeWidth="1"
          />
          <text x={PAD.l - 6} y={y(t) + 3} textAnchor="end" className="fill-muted-foreground text-[9px]">
            {formatNumber(t, 0)}
          </text>
        </g>
      ))}
      {[0, 7, 14, 21, 28].map((o) => (
        <text
          key={o}
          x={x(o)}
          y={H - 6}
          textAnchor={o === 0 ? "start" : "middle"}
          className="fill-muted-foreground text-[9px]"
        >
          {formatDateShort(without[o]?.date ?? "")}
        </text>
      ))}
      <path
        d={path(without)}
        fill="none"
        className="stroke-destructive"
        strokeWidth="2"
        strokeDasharray="5 4"
        strokeLinejoin="round"
      />
      <path
        d={path(withKipu)}
        fill="none"
        className="stroke-primary"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ProjectionScreen() {
  const { state } = useKipu();
  const [currency, setCurrency] = useState<Currency>("PEN");
  const { without, withKipu, differs } = getProjection(state);
  const minWithout = Math.min(...without.map((d) => d.balances[currency]));
  const minWith = Math.min(...withKipu.map((d) => d.balances[currency]));

  const events = [
    ...state.incomes.map((i) => ({
      id: i.id,
      date: i.expectedDate,
      label: i.concept,
      amount: money(i.amount, i.currency),
      income: true,
    })),
    ...state.commitments.map((c) => ({
      id: c.id,
      date: c.dueDate,
      label: c.concept,
      amount: money(c.amount, c.currency),
      income: false,
    })),
  ]
    .filter((e) => diffDays(state.today, e.date) <= HORIZON_DAYS)
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="pb-4">
      <ScreenTitle title="Proyección" subtitle="Tu liquidez en los próximos 30 días" />
      <div className="space-y-4 px-5">
        <Segmented
          label="Moneda de visualización"
          value={currency}
          onChange={setCurrency}
          options={[
            { value: "PEN", label: "Soles (PEN)" },
            { value: "USD", label: "Dólares (USD)" },
          ]}
        />

        <Card className="p-3">
          <Chart without={without} withKipu={withKipu} currency={currency} />
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs">
            <span className="flex items-center gap-1.5">
              <span className="w-5 border-t-2 border-dashed border-destructive" />
              Sin intervención
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-5 border-t-[3px] border-primary" />
              Protegido con Kipu
            </span>
          </div>
          {!differs ? (
            <p className="mt-2 px-1 text-xs text-muted-foreground">
              Hoy ambos escenarios coinciden: no hay descalces que resolver.
            </p>
          ) : null}
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <Card className="p-3.5">
            <p className="text-xs text-muted-foreground">Saldo mínimo sin intervención</p>
            <p
              className={cn(
                "mt-1 text-base font-extrabold tabular-nums",
                minWithout < 0 && "text-destructive-strong",
              )}
            >
              {money(minWithout, currency)}
            </p>
          </Card>
          <Card className="p-3.5">
            <p className="text-xs text-muted-foreground">Saldo mínimo con Kipu</p>
            <p
              className={cn(
                "mt-1 text-base font-extrabold tabular-nums",
                minWith < 0 ? "text-destructive-strong" : "text-primary",
              )}
            >
              {money(minWith, currency)}
            </p>
          </Card>
        </div>

        <p className="flex gap-2 rounded-2xl bg-muted p-3 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Un déficit proyectado es una obligación que no estaría cubierta a tiempo. No es un
          sobregiro bancario.
        </p>

        <section aria-label="Movimientos previstos">
          <h2 className="mb-2 text-sm font-bold">Movimientos previstos</h2>
          <Card className="divide-y divide-border p-0">
            {events.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">Sin movimientos en este periodo.</p>
            ) : null}
            {events.map((e) => (
              <div key={e.id} className="flex items-center gap-3 p-3.5">
                <span
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-full",
                    e.income ? "bg-success-soft text-success-foreground" : "bg-primary-soft text-primary",
                  )}
                >
                  {e.income ? (
                    <ArrowDownLeft className="size-4" aria-hidden="true" />
                  ) : (
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{e.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {e.income ? "Ingreso" : "Vencimiento"} · {formatDateShort(e.date)}
                  </p>
                </div>
                <p className="text-sm font-bold tabular-nums">
                  {e.income ? "+" : "−"}
                  {e.amount}
                </p>
              </div>
            ))}
          </Card>
        </section>
      </div>
    </div>
  );
}
