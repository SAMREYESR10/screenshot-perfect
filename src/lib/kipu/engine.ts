import { addDays, diffDays, floor2, formatDateShort, formatPct, money, round2 } from "./format";
import type {
  Balances,
  Commitment,
  Currency,
  DayPoint,
  Income,
  KipuState,
  LiquidityStatus,
  Priority,
  Quote,
  RuleCheck,
  Rules,
  Shortfall,
} from "./types";

export const SIM_TODAY = "2026-11-28";
export const HORIZON_DAYS = 30;

const GREETING =
  "Hola, soy Kipu. Cuéntame con tus palabras cualquier cambio en tus ingresos o pagos y lo resuelvo contigo.";

export function createInitialState(): KipuState {
  return {
    today: SIM_TODAY,
    rate: 3.6,
    referenceRate: 3.6,
    balances: { USD: 1000, PEN: 400 },
    commitments: [
      {
        id: "c-1",
        concept: "Alquiler",
        amount: 1800,
        currency: "PEN",
        dueDate: "2026-12-05",
        priority: "alta",
      },
    ],
    incomes: [
      {
        id: "i-1",
        concept: "Pago cliente internacional",
        amount: 1200,
        currency: "USD",
        expectedDate: "2026-12-03",
        status: "confirmado",
      },
    ],
    rules: {
      minReserveUsd: 300,
      maxPctPerConversion: 40,
      monthlyBudgetUsd: 800,
      fxTolerancePct: 1,
    },
    monthlyUsedUsd: 0,
    proposals: [],
    history: [],
    messages: [{ id: "m-0", role: "kipu", text: GREETING }],
    seq: 1,
    pending: null,
  };
}

const PRIORITY_RANK: Record<Priority, number> = { alta: 0, media: 1, baja: 2 };

export const otherCurrency = (c: Currency): Currency => (c === "USD" ? "PEN" : "USD");

/** rate is PEN per USD. */
export function convertAmount(amount: number, from: Currency, to: Currency, rate: number): number {
  if (from === to) return amount;
  return from === "USD" ? amount * rate : amount / rate;
}

/** Order of precedence: priority first, then the closest due date. */
export function sortByPriority(commitments: Commitment[]): Commitment[] {
  return [...commitments].sort(
    (a, b) =>
      PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.dueDate.localeCompare(b.dueDate),
  );
}

/**
 * How much of each commitment the funds available today cover.
 * Expected income is never counted here: it is not available money yet.
 */
export function getCoverage(state: KipuState): Record<string, { covered: number; pct: number }> {
  const left: Balances = { ...state.balances };
  const result: Record<string, { covered: number; pct: number }> = {};
  for (const c of sortByPriority(state.commitments)) {
    const covered = round2(Math.max(0, Math.min(left[c.currency], c.amount)));
    left[c.currency] = round2(left[c.currency] - covered);
    result[c.id] = { covered, pct: c.amount > 0 ? (covered / c.amount) * 100 : 100 };
  }
  return result;
}

/**
 * Day-by-day cash flow. A commitment is paid from the balance in its own currency;
 * what is missing may come from income that has already arrived in the other currency
 * (the user's plan), never from the standing balance: touching that needs a conversion
 * the user authorises.
 */
export function simulate(
  start: Balances,
  state: Pick<KipuState, "today" | "rate" | "commitments" | "incomes">,
): { days: DayPoint[]; shortfalls: Shortfall[] } {
  const offsetOf = (iso: string) => Math.max(0, diffDays(state.today, iso));
  const last = Math.min(
    365,
    Math.max(HORIZON_DAYS, ...state.commitments.map((c) => offsetOf(c.dueDate))),
  );
  const bal: Balances = { ...start };
  const pool: Balances = { USD: 0, PEN: 0 };
  const days: DayPoint[] = [];
  const shortfalls: Shortfall[] = [];

  for (let d = 0; d <= last; d++) {
    for (const inc of state.incomes) {
      if (offsetOf(inc.expectedDate) !== d) continue;
      bal[inc.currency] = round2(bal[inc.currency] + inc.amount);
      pool[inc.currency] = round2(pool[inc.currency] + inc.amount);
    }
    const due = sortByPriority(state.commitments.filter((c) => offsetOf(c.dueDate) === d));
    for (const cm of due) {
      const cur = cm.currency;
      const other = otherCurrency(cur);
      let need = round2(cm.amount - Math.max(0, bal[cur]));
      if (need > 0) {
        const available = Math.min(pool[other], Math.max(0, bal[other]));
        const needOther = round2(convertAmount(need, cur, other, state.rate));
        const draw = Math.min(available, needOther);
        if (draw > 0) {
          const got =
            draw >= needOther ? need : round2(convertAmount(draw, other, cur, state.rate));
          bal[other] = round2(bal[other] - draw);
          pool[other] = round2(pool[other] - draw);
          bal[cur] = round2(bal[cur] + got);
          need = round2(need - got);
        }
      }
      if (need > 0.005) {
        shortfalls.push({ commitmentId: cm.id, amount: need, currency: cur, date: cm.dueDate });
      }
      bal[cur] = round2(bal[cur] - cm.amount);
      pool[cur] = Math.min(pool[cur], Math.max(0, bal[cur]));
    }
    days.push({ date: addDays(state.today, d), offset: d, balances: { ...bal } });
  }
  return { days, shortfalls };
}

export function getShortfalls(state: KipuState): Shortfall[] {
  return simulate(state.balances, state).shortfalls;
}

/**
 * The conversion that would cover a commitment's deficit, checked against the mandate.
 * Returns null when the commitment has no deficit.
 */
export function buildQuote(
  state: KipuState,
  commitmentId: string,
  customFromAmount?: number,
): Quote | null {
  const shortfall = getShortfalls(state).find((s) => s.commitmentId === commitmentId);
  const commitment = state.commitments.find((c) => c.id === commitmentId);
  if (!shortfall || !commitment) return null;

  const to = commitment.currency;
  const from = otherCurrency(to);
  const deficit = shortfall.amount;
  const fromAmount =
    customFromAmount !== undefined
      ? round2(customFromAmount)
      : round2(convertAmount(deficit, to, from, state.rate));
  const toAmount =
    customFromAmount !== undefined
      ? round2(convertAmount(fromAmount, from, to, state.rate))
      : deficit;
  const usdAmount = from === "USD" ? fromAmount : toAmount;
  const balancesAfter: Balances = { ...state.balances };
  balancesAfter[from] = round2(balancesAfter[from] - fromAmount);
  balancesAfter[to] = round2(balancesAfter[to] + toAmount);

  const { rules } = state;
  const checks: RuleCheck[] = [];
  if (fromAmount <= 0 || fromAmount > state.balances[from]) {
    checks.push({
      key: "fondos",
      label: "Fondos disponibles",
      detail:
        fromAmount <= 0
          ? "El importe a convertir debe ser mayor a cero."
          : `Necesitas ${money(fromAmount, from)} y tienes ${money(state.balances[from], from)}.`,
      ok: false,
    });
  }
  if (from === "USD") {
    const pct = state.balances.USD > 0 ? (fromAmount / state.balances.USD) * 100 : Infinity;
    checks.push({
      key: "reserva",
      label: "Reserva mínima",
      detail: `Quedarían ${money(balancesAfter.USD, "USD")}; tu reserva es ${money(rules.minReserveUsd, "USD")}.`,
      ok: balancesAfter.USD >= rules.minReserveUsd,
    });
    checks.push({
      key: "porcentaje",
      label: "Límite por conversión",
      detail: `Usa el ${Number.isFinite(pct) ? pct.toFixed(2) : "100"}% de tu saldo; el tope es ${formatPct(rules.maxPctPerConversion)}.`,
      ok: pct <= rules.maxPctPerConversion + 1e-9,
    });
  }
  const budgetLeft = round2(rules.monthlyBudgetUsd - state.monthlyUsedUsd);
  checks.push({
    key: "presupuesto",
    label: "Presupuesto mensual",
    detail: `Usa ${money(usdAmount, "USD")} de ${money(Math.max(0, budgetLeft), "USD")} disponibles este mes.`,
    ok: usdAmount <= budgetLeft + 1e-9,
  });
  const deviation = (Math.abs(state.rate - state.referenceRate) / state.referenceRate) * 100;
  checks.push({
    key: "cambio",
    label: "Tolerancia cambiaria",
    detail: `Desvío de ${deviation.toFixed(2)}% frente a la referencia; toleras ${formatPct(rules.fxTolerancePct)}.`,
    ok: deviation <= rules.fxTolerancePct + 1e-9,
  });

  return {
    commitmentId,
    concept: commitment.concept,
    dueDate: commitment.dueDate,
    deficit,
    from,
    to,
    fromAmount,
    toAmount,
    rate: state.rate,
    balancesAfter,
    checks,
    allowed: checks.every((c) => c.ok),
    coversDeficit: toAmount >= deficit - 0.005,
  };
}

export interface ConversionCapacity {
  /** Most USD that can be converted to PEN right now without breaking any rule. */
  maxUsd: number;
  /** The rule that sets that ceiling. */
  limit: "reserva" | "porcentaje" | "presupuesto" | "cambio";
  byReserve: number;
  byPct: number;
  byBudget: number;
}

/** Same rules as buildQuote's checks, solved for the largest amount that passes them. */
export function getConversionCapacity(state: KipuState): ConversionCapacity {
  const { rules, balances } = state;
  const usd = Math.max(0, balances.USD);
  const byReserve = round2(Math.max(0, usd - rules.minReserveUsd));
  const byPct = floor2((usd * rules.maxPctPerConversion) / 100);
  const byBudget = round2(Math.max(0, rules.monthlyBudgetUsd - state.monthlyUsedUsd));
  const deviation = (Math.abs(state.rate - state.referenceRate) / state.referenceRate) * 100;
  if (deviation > rules.fxTolerancePct + 1e-9) {
    return { maxUsd: 0, limit: "cambio", byReserve, byPct, byBudget };
  }
  let limit: ConversionCapacity["limit"] = "reserva";
  let maxUsd = byReserve;
  if (byPct < maxUsd) {
    limit = "porcentaje";
    maxUsd = byPct;
  }
  if (byBudget < maxUsd) {
    limit = "presupuesto";
    maxUsd = byBudget;
  }
  return { maxUsd: floor2(maxUsd), limit, byReserve, byPct, byBudget };
}

export function getLiquidityStatus(state: KipuState): LiquidityStatus {
  const shortfall = getShortfalls(state)[0] ?? null;
  if (shortfall) {
    const quote = buildQuote(state, shortfall.commitmentId);
    const concept = quote?.concept ?? "tu compromiso";
    const base = `Faltan ${money(shortfall.amount, shortfall.currency)} para ${concept} el ${formatDateShort(shortfall.date)}.`;
    if (quote?.allowed) {
      return {
        level: "ambar",
        title: "Atención: descalce detectado",
        detail: `${base} Kipu tiene una solución lista para tu autorización.`,
        shortfall,
        quote,
      };
    }
    return {
      level: "rojo",
      title: "Déficit sin solución autorizada",
      detail: `${base} Tus reglas actuales no permiten cubrirlo con una conversión.`,
      shortfall,
      quote,
    };
  }

  if (state.commitments.length === 0) {
    return {
      level: "verde",
      title: "Todo en orden",
      detail: "No tienes compromisos pendientes.",
      shortfall: null,
      quote: null,
    };
  }

  const coverage = getCoverage(state);
  for (const c of sortByPriority(state.commitments)) {
    if ((coverage[c.id]?.pct ?? 100) >= 99.995) continue;
    const onTime = state.incomes
      .filter((i) => i.expectedDate <= c.dueDate)
      .sort((a, b) => a.expectedDate.localeCompare(b.expectedDate));
    const pending = onTime.find((i) => i.status === "pendiente");
    if (pending) {
      return {
        level: "ambar",
        title: "Dependes de un ingreso pendiente",
        detail: `${c.concept} depende de «${pending.concept}» del ${formatDateShort(pending.expectedDate)}, que aún no está confirmado.`,
        shortfall: null,
        quote: null,
      };
    }
    const first = onTime[0];
    if (first) {
      return {
        level: "verde",
        title: "Situación estable",
        detail: `${c.concept} se cubre con tu ingreso confirmado del ${formatDateShort(first.expectedDate)}, antes de su vencimiento.`,
        shortfall: null,
        quote: null,
      };
    }
  }
  return {
    level: "verde",
    title: "Situación estable",
    detail: "Tus compromisos están cubiertos con tus fondos disponibles.",
    shortfall: null,
    quote: null,
  };
}

/** 30-day comparison: without Kipu's conversions vs with them. */
export function getProjection(state: KipuState): {
  without: DayPoint[];
  withKipu: DayPoint[];
  differs: boolean;
} {
  const base: Balances = { ...state.balances };
  let differs = false;
  for (const p of state.proposals) {
    if (p.status !== "ejecutada" || !p.snapshot) continue;
    base[p.snapshot.from] = round2(base[p.snapshot.from] + p.snapshot.fromAmount);
    base[p.snapshot.to] = round2(base[p.snapshot.to] - p.snapshot.toAmount);
    differs = true;
  }
  const protectedStart: Balances = { ...state.balances };
  const pending = state.proposals.find((p) => p.status === "pendiente");
  if (pending) {
    const quote = buildQuote(state, pending.commitmentId, pending.customFromAmount);
    if (quote?.allowed) {
      protectedStart.USD = quote.balancesAfter.USD;
      protectedStart.PEN = quote.balancesAfter.PEN;
      differs = true;
    }
  }
  const slice = (days: DayPoint[]) => days.slice(0, HORIZON_DAYS + 1);
  return {
    without: slice(simulate(base, state).days),
    withKipu: slice(simulate(protectedStart, state).days),
    differs,
  };
}

/* ---------- Data edits made from the screens ---------- */

export function saveCommitment(
  state: KipuState,
  data: Omit<Commitment, "id">,
  id: string | null,
): KipuState {
  if (id) {
    return {
      ...state,
      commitments: state.commitments.map((c) => (c.id === id ? { ...data, id } : c)),
    };
  }
  const seq = state.seq + 1;
  return { ...state, seq, commitments: [...state.commitments, { ...data, id: `c-${seq}` }] };
}

export function removeCommitment(state: KipuState, id: string): KipuState {
  return { ...state, commitments: state.commitments.filter((c) => c.id !== id) };
}

export function saveIncome(state: KipuState, data: Omit<Income, "id">, id: string | null): KipuState {
  if (id) {
    return { ...state, incomes: state.incomes.map((i) => (i.id === id ? { ...data, id } : i)) };
  }
  const seq = state.seq + 1;
  return { ...state, seq, incomes: [...state.incomes, { ...data, id: `i-${seq}` }] };
}

export function removeIncome(state: KipuState, id: string): KipuState {
  return { ...state, incomes: state.incomes.filter((i) => i.id !== id) };
}

export function updateRules(state: KipuState, patch: Partial<Rules>): KipuState {
  return { ...state, rules: { ...state.rules, ...patch } };
}
