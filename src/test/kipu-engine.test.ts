import { describe, expect, it } from "vitest";

import { addUserMessage, applyIntent, authorizeProposal, rejectProposal } from "@/lib/kipu/agent";
import {
  buildQuote,
  createInitialState,
  getCoverage,
  getLiquidityStatus,
  getProjection,
  getShortfalls,
  updateRules,
} from "@/lib/kipu/engine";
import { parseMessage } from "@/lib/kipu/parser";

const TODAY = "2026-11-28";

function afterDelay() {
  const initial = createInitialState();
  const intent = parseMessage("Mi cliente se retrasa 8 días", TODAY);
  return applyIntent(addUserMessage(initial, "Mi cliente se retrasa 8 días"), intent, "09:41");
}

describe("escenario inicial", () => {
  it("el alquiler está cubierto al 22.2% con fondos propios y la situación es estable", () => {
    const state = createInitialState();
    const coverage = getCoverage(state)["c-1"];
    expect(coverage?.covered).toBe(400);
    expect(coverage?.pct).toBeCloseTo(22.2, 1);
    expect(getShortfalls(state)).toEqual([]);
    expect(getLiquidityStatus(state).level).toBe("verde");
  });

  it("los ingresos esperados no se suman al saldo disponible", () => {
    expect(createInitialState().balances).toEqual({ USD: 1000, PEN: 400 });
  });
});

describe("lenguaje natural", () => {
  it("entiende un retraso en días", () => {
    expect(parseMessage("Mi cliente se retrasa 8 días", TODAY)).toEqual({
      type: "shift_income",
      days: 8,
    });
    expect(parseMessage("el pago se atrasa una semana", TODAY)).toEqual({
      type: "shift_income",
      days: 7,
    });
  });

  it("pide reformular lo que no reconoce", () => {
    expect(parseMessage("cuéntame un chiste", TODAY).type).toBe("unknown");
  });
});

describe("retraso de 8 días", () => {
  it("mueve el ingreso al 11 de diciembre y detecta un déficit de PEN 1,400", () => {
    const state = afterDelay();
    expect(state.incomes[0]?.expectedDate).toBe("2026-12-11");
    expect(getShortfalls(state)).toEqual([
      { commitmentId: "c-1", amount: 1400, currency: "PEN", date: "2026-12-05" },
    ]);
    expect(getLiquidityStatus(state).level).toBe("ambar");
  });

  it("propone convertir USD 388.89 a 3.60 y cumple las tres reglas", () => {
    const state = afterDelay();
    const quote = buildQuote(state, "c-1");
    expect(quote?.fromAmount).toBe(388.89);
    expect(quote?.toAmount).toBe(1400);
    expect(quote?.rate).toBe(3.6);
    expect(quote?.balancesAfter).toEqual({ USD: 611.11, PEN: 1800 });
    expect(quote?.allowed).toBe(true);
    expect(quote?.checks.every((c) => c.ok)).toBe(true);
  });

  it("nunca ejecuta sin autorización: proponer no mueve saldos", () => {
    const state = afterDelay();
    expect(state.balances).toEqual({ USD: 1000, PEN: 400 });
    expect(state.history).toEqual([]);
    expect(state.proposals.at(-1)?.status).toBe("pendiente");
    const typed = applyIntent(state, parseMessage("sí, autorizo", TODAY), "09:42");
    expect(typed.balances).toEqual({ USD: 1000, PEN: 400 });
  });

  it("al autorizar deja USD 611.11, PEN 1,800, cobertura 100% y USD 411.11 de presupuesto", () => {
    const pending = afterDelay();
    const id = pending.proposals.at(-1)?.id ?? "";
    const state = authorizeProposal(pending, id, "09:42");
    expect(state.balances).toEqual({ USD: 611.11, PEN: 1800 });
    expect(getCoverage(state)["c-1"]?.pct).toBe(100);
    expect(state.rules.monthlyBudgetUsd - state.monthlyUsedUsd).toBeCloseTo(411.11, 2);
    expect(state.history[0]?.status).toBe("Ejecutada");
    expect(getLiquidityStatus(state).level).toBe("verde");
    expect(state.messages.at(-1)?.text).toBe(
      "Convertí USD 388.89 a tasa 3.60. Tu alquiler está 100% respaldado y mantienes USD 311.11 por encima de tu reserva mínima.",
    );
  });

  it("al rechazar no mueve dinero y lo registra", () => {
    const pending = afterDelay();
    const state = rejectProposal(pending, pending.proposals.at(-1)?.id ?? "", "09:42");
    expect(state.balances).toEqual({ USD: 1000, PEN: 400 });
    expect(state.history[0]?.status).toBe("Rechazada");
  });

  it("la proyección sin intervención cae a déficit y con Kipu se mantiene", () => {
    const pending = afterDelay();
    const state = authorizeProposal(pending, pending.proposals.at(-1)?.id ?? "", "09:42");
    const { without, withKipu } = getProjection(state);
    expect(Math.min(...without.map((d) => d.balances.PEN))).toBe(-1400);
    expect(Math.min(...withKipu.map((d) => d.balances.PEN))).toBe(0);
  });
});

describe("reglas del mandato", () => {
  it("bloquea la conversión si rompe la reserva mínima", () => {
    const state = updateRules(afterDelay(), { minReserveUsd: 700 });
    const quote = buildQuote(state, "c-1");
    expect(quote?.allowed).toBe(false);
    expect(quote?.checks.find((c) => c.key === "reserva")?.ok).toBe(false);
    expect(getLiquidityStatus(state).level).toBe("rojo");
    const tried = authorizeProposal(state, state.proposals.at(-1)?.id ?? "", "09:42");
    expect(tried.balances).toEqual({ USD: 1000, PEN: 400 });
    expect(tried.history[0]?.status).toBe("Bloqueada");
  });

  it("bloquea si supera el 40% por conversión o el presupuesto mensual", () => {
    const base = afterDelay();
    expect(buildQuote(updateRules(base, { maxPctPerConversion: 30 }), "c-1")?.allowed).toBe(false);
    expect(buildQuote(updateRules(base, { monthlyBudgetUsd: 300 }), "c-1")?.allowed).toBe(false);
  });
});

describe("consultas de solo lectura en el chat", () => {
  it("reconoce preguntas sobre el tipo de cambio", () => {
    expect(parseMessage("¿Cuánto está el dólar?", TODAY)).toEqual({ type: "exchange_rate" });
    expect(parseMessage("A cómo está el USD", TODAY)).toEqual({ type: "exchange_rate" });
  });

  it("reconoce preguntas sobre los saldos", () => {
    expect(parseMessage("¿Cuánto tengo en mi cuenta?", TODAY)).toEqual({ type: "balances" });
    expect(parseMessage("Muéstrame mis saldos disponibles", TODAY)).toEqual({ type: "balances" });
  });

  it("responde consultas sin modificar las finanzas", () => {
    const initial = createInitialState();
    const rateAnswer = applyIntent(initial, parseMessage("¿Cuánto está el dólar?", TODAY), "09:41");
    expect(rateAnswer.messages.at(-1)?.text).toContain("1 USD = 3.60 PEN");
    expect(rateAnswer.messages.at(-1)?.text).toContain("no es una cotización en tiempo real");
    expect(rateAnswer.balances).toEqual(initial.balances);
    expect(rateAnswer.incomes).toEqual(initial.incomes);

    const balanceAnswer = applyIntent(initial, parseMessage("¿Cuánto tengo en mi cuenta?", TODAY), "09:42");
    expect(balanceAnswer.messages.at(-1)?.text).toContain("USD 1,000.00");
    expect(balanceAnswer.messages.at(-1)?.text).toContain("PEN 400.00");
    expect(balanceAnswer.balances).toEqual(initial.balances);
  });
});
