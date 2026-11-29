import {
  buildQuote,
  getConversionCapacity,
  getCoverage,
  getLiquidityStatus,
  getShortfalls,
} from "./engine";
import { addDays, formatDateLong, formatDateShort, formatPct, money, round2 } from "./format";
import { normalize } from "./parser";
import type {
  ChangeIntent,
  ChatMessage,
  Commitment,
  HistoryEntry,
  Intent,
  KipuState,
  Proposal,
  Quote,
} from "./types";

/** Kipu's decisions. Every function is pure: state in, new state out. */

function say(
  state: KipuState,
  text: string,
  extra: Partial<Pick<ChatMessage, "proposalId" | "kind">> = {},
): KipuState {
  const seq = state.seq + 1;
  return {
    ...state,
    seq,
    messages: [...state.messages, { id: `m-${seq}`, role: "kipu", text, ...extra }],
  };
}

function logHistory(
  state: KipuState,
  quote: Quote,
  status: HistoryEntry["status"],
  explanation: string,
  time: string,
): KipuState {
  const seq = state.seq + 1;
  const entry: HistoryEntry = {
    id: `h-${seq}`,
    date: state.today,
    time,
    status,
    from: quote.from,
    to: quote.to,
    fromAmount: quote.fromAmount,
    toAmount: quote.toAmount,
    rate: quote.rate,
    purpose: `${quote.concept} — vence ${formatDateShort(quote.dueDate)}`,
    checks: quote.checks,
    explanation,
  };
  return { ...state, seq, history: [entry, ...state.history] };
}

function setProposal(state: KipuState, id: string, patch: Partial<Proposal>): KipuState {
  return {
    ...state,
    proposals: state.proposals.map((p) => (p.id === id ? { ...p, ...patch } : p)),
  };
}

export function addUserMessage(state: KipuState, text: string): KipuState {
  const seq = state.seq + 1;
  return { ...state, seq, messages: [...state.messages, { id: `m-${seq}`, role: "user", text }] };
}

/**
 * After any change: if a commitment is left uncovered, prepare a conversion and show it
 * for approval. Nothing is ever executed here.
 */
function respondToSituation(state: KipuState, intro: string, time: string): KipuState {
  const shortfall = getShortfalls(state)[0];
  if (!shortfall) {
    return say(state, `${intro} Tus compromisos siguen cubiertos a tiempo.`.trim());
  }
  const quote = buildQuote(state, shortfall.commitmentId);
  if (!quote) return say(state, intro);

  let next: KipuState = {
    ...state,
    proposals: state.proposals.map((p) =>
      p.status === "pendiente" ? { ...p, status: "reemplazada" as const } : p,
    ),
  };
  const seq = next.seq + 1;
  const proposal: Proposal = {
    id: `p-${seq}`,
    commitmentId: shortfall.commitmentId,
    status: "pendiente",
  };
  next = { ...next, seq, proposals: [...next.proposals, proposal] };

  const gap = `El ${formatDateShort(quote.dueDate)} te faltarían ${money(quote.deficit, quote.to)} para tu ${quote.concept.toLowerCase()}.`;
  if (quote.allowed) {
    return say(
      next,
      `${intro} ${gap} Puedo cubrirlo convirtiendo ${money(quote.fromAmount, quote.from)} a ${money(quote.toAmount, quote.to)} al tipo de cambio ${quote.rate.toFixed(2)}, dentro de tus reglas. Revisa la propuesta: solo se ejecuta si la autorizas.`.trim(),
      { proposalId: proposal.id },
    );
  }
  const failed = quote.checks.filter((c) => !c.ok).map((c) => c.label.toLowerCase());
  next = logHistory(
    next,
    quote,
    "Bloqueada",
    `No se ejecutó: incumple ${failed.join(", ")}.`,
    time,
  );
  return say(
    next,
    `${intro} ${gap} Tus reglas no me permiten cubrirlo con una conversión; revisa el detalle.`.trim(),
    { proposalId: proposal.id },
  );
}

function earliestIncome(state: KipuState) {
  return [...state.incomes].sort((a, b) => a.expectedDate.localeCompare(b.expectedDate))[0];
}

/**
 * For questions: answers, and if a commitment is uncovered either points to the proposal
 * already waiting or raises one. A question never changes balances, dates or amounts.
 */
function answerWithAlert(state: KipuState, answer: string, time: string): KipuState {
  const shortfall = getShortfalls(state)[0];
  if (!shortfall) return say(state, answer);
  const waiting = state.proposals.some(
    (p) => p.commitmentId === shortfall.commitmentId && p.status === "pendiente",
  );
  if (!waiting) return respondToSituation(state, answer, time);
  const concept =
    state.commitments.find((c) => c.id === shortfall.commitmentId)?.concept.toLowerCase() ??
    "compromiso";
  return say(
    state,
    `${answer} El ${formatDateShort(shortfall.date)} te faltarían ${money(shortfall.amount, shortfall.currency)} para tu ${concept}; la propuesta para cubrirlo sigue en este chat, pendiente de tu decisión.`.trim(),
  );
}

type Changed = { next: KipuState; done: string; hypo: string } | { missing: string };

/** Applies a change to a copy of the state. Used both for real changes and for "what if". */
function applyChange(state: KipuState, change: ChangeIntent): Changed {
  switch (change.type) {
    case "shift_income": {
      const income = earliestIncome(state);
      if (!income) return { missing: "No tienes ingresos esperados registrados para mover." };
      const shifted = addDays(income.expectedDate, change.days);
      const newDate = shifted < state.today ? state.today : shifted;
      return {
        next: {
          ...state,
          incomes: state.incomes.map((i) =>
            i.id === income.id ? { ...i, expectedDate: newDate } : i,
          ),
        },
        done: `Entendido: «${income.concept}» pasa al ${formatDateLong(newDate)}.`,
        hypo: `Si «${income.concept}» pasara al ${formatDateLong(newDate)},`,
      };
    }
    case "update_income": {
      const income = earliestIncome(state);
      if (!income) return { missing: "No tienes ingresos esperados registrados para actualizar." };
      const updated = {
        ...income,
        amount: change.amount ?? income.amount,
        currency: change.currency ?? income.currency,
        expectedDate: change.date ?? income.expectedDate,
      };
      const what = `${money(updated.amount, updated.currency)} el ${formatDateLong(updated.expectedDate)}`;
      return {
        next: { ...state, incomes: state.incomes.map((i) => (i.id === income.id ? updated : i)) },
        done: `Actualicé «${income.concept}»: ${what} (antes ${money(income.amount, income.currency)} el ${formatDateShort(income.expectedDate)}).`,
        hypo: `Si «${income.concept}» fuera de ${what},`,
      };
    }
    case "add_commitment": {
      const dueDate = change.dueDate ?? state.today;
      const seq = state.seq + 1;
      const what = `«${change.concept}» por ${money(change.amount, change.currency)} para el ${formatDateLong(dueDate)}`;
      return {
        next: {
          ...state,
          seq,
          commitments: [
            ...state.commitments,
            {
              id: `c-${seq}`,
              concept: change.concept,
              amount: change.amount,
              currency: change.currency,
              dueDate,
              priority: "media",
            },
          ],
        },
        done: `Registré ${what}.`,
        hypo: `Si sumaras ${what},`,
      };
    }
  }
}

/** The commitment a question refers to, by name; the only one if there is just one. */
function findCommitment(state: KipuState, text: string): Commitment | "none" | "ambiguous" {
  if (state.commitments.length === 0) return "none";
  const named = state.commitments.filter((c) =>
    normalize(c.concept)
      .split(" ")
      .some((word) => word.length >= 4 && text.includes(word)),
  );
  if (named.length === 1 && named[0]) return named[0];
  if (named.length === 0 && state.commitments.length === 1 && state.commitments[0]) {
    return state.commitments[0];
  }
  return "ambiguous";
}

export function applyIntent(input: KipuState, intent: Intent, time: string): KipuState {
  // Kipu asked something and the reply did not answer it: ask again, keep waiting.
  if (input.pending && intent.type === "unknown") {
    return say(
      input,
      input.pending.kind === "shift_days"
        ? "No identifiqué el dato. Dime cuántos días cambia o la nueva fecha, por ejemplo «8 días» o «11 de diciembre»."
        : "No identifiqué la fecha. Dímela así: «5 de diciembre» o «en 3 días».",
    );
  }
  const state: KipuState = input.pending ? { ...input, pending: null } : input;

  switch (intent.type) {
    case "shift_income":
    case "update_income":
    case "add_commitment": {
      if (intent.type === "add_commitment" && intent.dueDate === null) {
        return say(
          {
            ...state,
            pending: {
              kind: "commitment_date",
              concept: intent.concept,
              amount: intent.amount,
              currency: intent.currency,
            },
          },
          `Anoto «${intent.concept}» por ${money(intent.amount, intent.currency)}. ¿Para qué fecha vence? Todavía no lo registro.`,
        );
      }
      const result = applyChange(state, intent);
      if ("missing" in result) return say(state, result.missing);
      return respondToSituation(result.next, result.done, time);
    }
    case "what_if": {
      const result = applyChange(state, intent.change);
      if ("missing" in result) return say(state, result.missing);
      const note = "Es solo un análisis: no cambié tus datos.";
      const shortfall = getShortfalls(result.next)[0];
      if (!shortfall) {
        return say(state, `${result.hypo} tus compromisos seguirían cubiertos a tiempo. ${note}`);
      }
      const quote = buildQuote(result.next, shortfall.commitmentId);
      if (!quote) return say(state, `${result.hypo} habría un faltante. ${note}`);
      const gap = `te faltarían ${money(quote.deficit, quote.to)} para tu ${quote.concept.toLowerCase()} del ${formatDateShort(quote.dueDate)}.`;
      const failed = quote.checks.filter((c) => !c.ok).map((c) => c.label.toLowerCase());
      const fix = quote.allowed
        ? `Se cubriría convirtiendo ${money(quote.fromAmount, quote.from)} al tipo de cambio ${quote.rate.toFixed(2)}, dentro de tus reglas.`
        : `Tus reglas no permitirían cubrirlo con una conversión (${failed.join(", ")}).`;
      return say(state, `${result.hypo} ${gap} ${fix} ${note}`);
    }
    case "what_if_incomplete":
      return say(
        state,
        "Puedo simularlo sin cambiar nada, pero necesito el dato concreto: ¿cuántos días, qué fecha o qué monto?",
      );
    case "need_days":
      return say(
        { ...state, pending: { kind: "shift_days", direction: intent.direction } },
        intent.direction === 1
          ? "¿Cuántos días se retrasa, o cuál es la nueva fecha? Con ese dato recalculo tu flujo."
          : "¿Cuántos días antes llegará, o en qué fecha? Con ese dato recalculo tu flujo.",
      );
    case "need_amount":
      return say(
        state,
        "¿De cuánto es el gasto y en qué moneda, soles o dólares? Dime también la fecha de pago y lo registro.",
      );
    case "need_income_detail":
      return say(
        state,
        "¿Qué cambia en tu ingreso: el monto o la fecha? Dime el nuevo valor y recalculo.",
      );
    case "balance": {
      const { USD, PEN } = state.balances;
      const total = round2(USD + PEN / state.rate);
      const income = earliestIncome(state);
      const expected = income
        ? ` Tu ingreso esperado de ${money(income.amount, income.currency)} del ${formatDateShort(income.expectedDate)} aún no cuenta como disponible.`
        : "";
      return answerWithAlert(
        state,
        `Tienes ${money(USD, "USD")} y ${money(PEN, "PEN")} disponibles (saldos simulados). Juntos equivalen a ${money(total, "USD")} al tipo de cambio ${state.rate.toFixed(2)}.${expected}`,
        time,
      );
    }
    case "rate":
      return say(
        state,
        `El dólar está a ${state.rate.toFixed(2)} soles. Es un tipo de cambio simulado, no una cotización real. Tu tolerancia cambiaria es de ${formatPct(state.rules.fxTolerancePct)} frente a la referencia de ${state.referenceRate.toFixed(2)}.`,
      );
    case "commitments": {
      if (state.commitments.length === 0) {
        return say(state, "No tienes compromisos pendientes registrados.");
      }
      const coverage = getCoverage(state);
      const list = [...state.commitments]
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .map(
          (c) =>
            `${c.concept}, ${money(c.amount, c.currency)} el ${formatDateShort(c.dueDate)} (${formatPct(coverage[c.id]?.pct ?? 0)} cubierto hoy)`,
        );
      return answerWithAlert(
        state,
        `${list.length === 1 ? "Tu próximo compromiso" : "Tus próximos compromisos"}: ${list.join("; ")}.`,
        time,
      );
    }
    case "incomes": {
      if (state.incomes.length === 0) return say(state, "No tienes ingresos esperados registrados.");
      const list = [...state.incomes]
        .sort((a, b) => a.expectedDate.localeCompare(b.expectedDate))
        .map(
          (i) =>
            `«${i.concept}», ${money(i.amount, i.currency)} el ${formatDateShort(i.expectedDate)} (${i.status})`,
        );
      return say(state, `Esperas: ${list.join("; ")}. No cuentan como saldo hasta que lleguen.`);
    }
    case "can_pay": {
      const target = findCommitment(state, intent.text);
      if (target === "none") return say(state, "No tienes compromisos registrados por pagar.");
      if (target === "ambiguous") {
        return say(
          state,
          `¿A cuál de tus compromisos te refieres? Tienes: ${state.commitments.map((c) => c.concept).join(", ")}.`,
        );
      }
      const name = target.concept.toLowerCase();
      const what = `${money(target.amount, target.currency)} el ${formatDateShort(target.dueDate)}`;
      if (getShortfalls(state).some((s) => s.commitmentId === target.id)) {
        return answerWithAlert(state, `Todavía no: hoy no alcanza para tu ${name} (${what}).`, time);
      }
      const cov = coverage100(state, target.id);
      if (cov.pct >= 99.995) {
        return answerWithAlert(
          state,
          `Sí. Tu ${name} (${what}) ya está cubierto al 100% con tu saldo disponible.`,
          time,
        );
      }
      const unconfirmed = state.incomes.some(
        (i) => i.expectedDate <= target.dueDate && i.status === "pendiente",
      );
      return answerWithAlert(
        state,
        `Sí, a tiempo. Para tu ${name} (${what}) hoy tienes ${money(cov.covered, target.currency)}, el ${formatPct(cov.pct)}; el resto llega con tus ingresos esperados antes del vencimiento.${unconfirmed ? " Ojo: depende de un ingreso que aún no está confirmado." : ""}`,
        time,
      );
    }
    case "max_convert": {
      const cap = getConversionCapacity(state);
      const reserve = money(state.rules.minReserveUsd, "USD");
      if (cap.limit === "cambio") {
        return say(
          state,
          "Ahora no puedes convertir: el tipo de cambio se desvía de la referencia más de lo que toleras.",
        );
      }
      const ruler =
        cap.limit === "reserva"
          ? `tu reserva mínima de ${reserve}`
          : cap.limit === "porcentaje"
            ? `tu tope de ${formatPct(state.rules.maxPctPerConversion)} del saldo por conversión`
            : "tu presupuesto mensual";
      const parts = `por reserva mínima ${money(cap.byReserve, "USD")}, por tope por conversión ${money(cap.byPct, "USD")} y por presupuesto mensual ${money(cap.byBudget, "USD")}`;
      if (cap.maxUsd <= 0) {
        return say(state, `Ahora no puedes convertir dólares sin romper tus reglas: lo impide ${ruler}.`);
      }
      return say(
        state,
        `Puedes convertir hasta ${money(cap.maxUsd, "USD")}, unos ${money(round2(cap.maxUsd * state.rate), "PEN")}, sin tocar ${reserve} de reserva. El límite lo pone ${ruler}; por separado: ${parts}.`,
      );
    }
    case "status": {
      const status = getLiquidityStatus(state);
      return answerWithAlert(state, status.shortfall ? "" : `${status.title}. ${status.detail}`, time);
    }
    case "unsupported_action":
      return say(
        state,
        "No hago pagos ni transferencias desde el chat. Vigilo tu liquidez y preparo conversiones entre tus saldos, que solo se ejecutan cuando las autorizas en la tarjeta.",
      );
    case "authorize_text":
      return say(
        state,
        state.proposals.some((p) => p.status === "pendiente")
          ? "Por seguridad no ejecuto nada desde el chat. Pulsa «Autorizar conversión» en la tarjeta para confirmar."
          : "No hay ninguna conversión pendiente de autorizar. Solo preparo una cuando un compromiso queda descubierto, y siempre la autorizas tú en la tarjeta.",
      );
    case "reject_text":
      return say(
        state,
        state.proposals.some((p) => p.status === "pendiente")
          ? "Sin problema. Pulsa «Rechazar» en la tarjeta y no moveré nada."
          : "No hay ninguna conversión pendiente. No he movido tu dinero.",
      );
    case "greeting":
      return say(state, "¡Hola! Cuéntame qué cambió en tus ingresos o pagos y reviso tu liquidez.");
    case "help":
      return say(
        state,
        "Vigilo tus pagos e ingresos. Pregúntame por tus saldos, el tipo de cambio o tus compromisos; si me cuentas un retraso o un gasto nuevo, recalculo y te propongo una conversión que tú autorizas.",
      );
    case "unknown":
      return say(
        state,
        "No identifiqué un cambio ni una consulta sobre tus finanzas. Reformúlalo indicando qué pago o ingreso cambia, y su fecha o monto.",
      );
  }
}

function coverage100(state: KipuState, id: string): { covered: number; pct: number } {
  return getCoverage(state)[id] ?? { covered: 0, pct: 0 };
}

/** When the user opens Kipu and something is uncovered, bring the solution without being asked. */
export function openConversation(state: KipuState, time: string): KipuState {
  const shortfall = getShortfalls(state)[0];
  if (!shortfall) return state;
  const alreadyRaised = state.proposals.some(
    (p) =>
      p.commitmentId === shortfall.commitmentId &&
      (p.status === "pendiente" || p.status === "rechazada"),
  );
  if (alreadyRaised) return state;
  return respondToSituation(state, "Detecté un descalce en tu flujo.", time);
}

export function modifyProposal(state: KipuState, proposalId: string, fromAmount: number): KipuState {
  const proposal = state.proposals.find((p) => p.id === proposalId);
  if (!proposal || proposal.status !== "pendiente" || !(fromAmount > 0)) return state;
  return setProposal(state, proposalId, { customFromAmount: round2(fromAmount) });
}

export function rejectProposal(state: KipuState, proposalId: string, time: string): KipuState {
  const proposal = state.proposals.find((p) => p.id === proposalId);
  if (!proposal || proposal.status !== "pendiente") return state;
  const quote = buildQuote(state, proposal.commitmentId, proposal.customFromAmount);
  if (!quote) return setProposal(state, proposalId, { status: "reemplazada" });
  let next = setProposal(state, proposalId, { status: "rechazada", snapshot: quote });
  next = logHistory(next, quote, "Rechazada", "Rechazaste la propuesta. No se movió dinero.", time);
  return say(
    next,
    `De acuerdo, no convertí nada. ${quote.concept} sigue con un faltante de ${money(quote.deficit, quote.to)}.`,
  );
}

/**
 * The only path that moves money, and it runs only from the user's tap on
 * "Autorizar conversión". The mandate is checked again at this moment.
 */
export function authorizeProposal(state: KipuState, proposalId: string, time: string): KipuState {
  const proposal = state.proposals.find((p) => p.id === proposalId);
  if (!proposal || proposal.status !== "pendiente") return state;
  const quote = buildQuote(state, proposal.commitmentId, proposal.customFromAmount);
  if (!quote) {
    return say(
      setProposal(state, proposalId, { status: "reemplazada" }),
      "Ese compromiso ya está cubierto, así que no hizo falta convertir.",
    );
  }
  if (!quote.allowed) {
    const failed = quote.checks.filter((c) => !c.ok).map((c) => c.label.toLowerCase());
    return say(
      logHistory(state, quote, "Bloqueada", `No se ejecutó: incumple ${failed.join(", ")}.`, time),
      "No ejecuté la conversión porque no cumple tus reglas. Tu dinero no se movió.",
    );
  }

  const usdAmount = quote.from === "USD" ? quote.fromAmount : quote.toAmount;
  let next: KipuState = {
    ...state,
    balances: { ...quote.balancesAfter },
    monthlyUsedUsd: round2(state.monthlyUsedUsd + usdAmount),
  };
  next = setProposal(next, proposalId, { status: "ejecutada", snapshot: quote });
  next = logHistory(
    next,
    quote,
    "Ejecutada",
    `Cubre el faltante de ${money(quote.deficit, quote.to)} antes del vencimiento, con tu autorización.`,
    time,
  );
  const pct = getCoverage(next)[quote.commitmentId]?.pct ?? 0;
  const aboveReserve = round2(next.balances.USD - next.rules.minReserveUsd);
  next = say(
    next,
    quote.coversDeficit ? "¡Tu dinero está listo a tiempo!" : "Conversión ejecutada",
    { kind: "success" },
  );
  return say(
    next,
    `Convertí ${money(quote.fromAmount, quote.from)} a tasa ${quote.rate.toFixed(2)}. Tu ${quote.concept.toLowerCase()} está ${formatPct(pct)} respaldado y mantienes ${money(aboveReserve, "USD")} por encima de tu reserva mínima.`,
  );
}
