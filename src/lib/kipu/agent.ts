import { buildQuote, getCoverage, getLiquidityStatus, getShortfalls } from "./engine";
import { addDays, formatDateLong, formatDateShort, formatPct, money, round2 } from "./format";
import type { ChatMessage, HistoryEntry, Intent, KipuState, Proposal, Quote } from "./types";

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
      `${intro} ${gap} Puedo cubrirlo convirtiendo ${money(quote.fromAmount, quote.from)}, dentro de tus reglas.`.trim(),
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

export function applyIntent(state: KipuState, intent: Intent, time: string): KipuState {
  switch (intent.type) {
    case "shift_income": {
      const income = earliestIncome(state);
      if (!income) return say(state, "No tienes ingresos esperados registrados para mover.");
      const newDate = addDays(income.expectedDate, intent.days);
      const next: KipuState = {
        ...state,
        incomes: state.incomes.map((i) =>
          i.id === income.id ? { ...i, expectedDate: newDate } : i,
        ),
      };
      return respondToSituation(
        next,
        `Entendido: «${income.concept}» pasa al ${formatDateLong(newDate)}.`,
        time,
      );
    }
    case "need_days":
      return say(state, "¿Cuántos días cambia la fecha? Dime el número y recalculo tu flujo.");
    case "update_income": {
      const income = earliestIncome(state);
      if (!income) return say(state, "No tienes ingresos esperados registrados para actualizar.");
      const updated = {
        ...income,
        amount: intent.amount ?? income.amount,
        currency: intent.currency ?? income.currency,
        expectedDate: intent.date ?? income.expectedDate,
      };
      const next: KipuState = {
        ...state,
        incomes: state.incomes.map((i) => (i.id === income.id ? updated : i)),
      };
      return respondToSituation(
        next,
        `Actualicé «${income.concept}»: ${money(updated.amount, updated.currency)} el ${formatDateLong(updated.expectedDate)}.`,
        time,
      );
    }
    case "add_commitment": {
      const seq = state.seq + 1;
      const next: KipuState = {
        ...state,
        seq,
        commitments: [
          ...state.commitments,
          {
            id: `c-${seq}`,
            concept: intent.concept,
            amount: intent.amount,
            currency: intent.currency,
            dueDate: intent.dueDate,
            priority: "media",
          },
        ],
      };
      return respondToSituation(
        next,
        `Registré «${intent.concept}» por ${money(intent.amount, intent.currency)} para el ${formatDateLong(intent.dueDate)}.`,
        time,
      );
    }
    case "status": {
      const status = getLiquidityStatus(state);
      if (status.shortfall) return respondToSituation(state, "", time);
      return say(state, `${status.title}. ${status.detail}`);
    }
    case "authorize_text":
      return say(
        state,
        state.proposals.some((p) => p.status === "pendiente")
          ? "Por seguridad no ejecuto nada desde el chat. Pulsa «Autorizar conversión» en la tarjeta para confirmar."
          : "No hay ninguna conversión pendiente de autorizar.",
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
        "Vigilo tus pagos e ingresos. Si me cuentas un retraso o un gasto nuevo, recalculo y te propongo una conversión que tú autorizas.",
      );
    case "unknown":
      return say(
        state,
        "No identifiqué un cambio en tus finanzas. Reformúlalo indicando qué pago o ingreso cambia, y su fecha o monto.",
      );
  }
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
