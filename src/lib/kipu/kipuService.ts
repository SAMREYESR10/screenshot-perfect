import { parseMessage } from "./parser";
import type { Intent } from "./types";

/**
 * Service layer between the screens and Kipu's brain.
 *
 * Today both calls are answered locally. They are async on purpose: to connect an
 * n8n webhook or a financial MCP server later, replace the body of each function with
 * the remote call and keep the same return shape. Nothing else in the app changes.
 */

const SIMULATED_LATENCY_MS = 650;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function clockTime(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

/** Turns free text into a financial intent. Future: POST to the n8n webhook. */
export async function interpretMessage(text: string, today: string): Promise<Intent> {
  await wait(SIMULATED_LATENCY_MS);
  return parseMessage(text, today);
}

export interface ExecutionReceipt {
  proposalId: string;
  time: string;
}

/** Requests the conversion the user just authorised. Future: MCP tool call. */
export async function executeConversion(proposalId: string): Promise<ExecutionReceipt> {
  await wait(SIMULATED_LATENCY_MS);
  return { proposalId, time: clockTime() };
}


/** Remote validation of a simulated conversion; no real funds are moved. */
export async function validateDemoQuote(state: import("./types").KipuState, quote: import("./types").Quote): Promise<string> {
  const base = import.meta.env.VITE_KIPU_API_URL?.trim().replace(/\/$/, "");
  if (!base) return "Modo demostración local: backend no configurado.";
  const usd = quote.from === "USD";
  const budget = Math.max(0, state.rules.monthlyBudgetUsd - state.monthlyUsedUsd);
  const response = await fetch(base + "/api/operaciones/validar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({
      operacion: { tipo: "egreso", moneda: quote.from, monto: quote.fromAmount },
      reglas: {
        monedas_permitidas: ["USD", "PEN"],
        reservas_minimas: { USD: state.rules.minReserveUsd },
        limites_por_operacion: usd ? { USD: state.balances.USD * state.rules.maxPctPerConversion / 100 } : {},
        presupuestos_mensuales: { [quote.from]: usd ? budget : budget * quote.rate },
      },
      saldos_disponibles: state.balances,
      gastos_mes_acumulados: {},
    }),
  });
  if (!response.ok) throw new Error("Backend HTTP " + response.status);
  const result = await response.json();
  if (result.aprobada !== true) throw new Error("Validación rechazada: " + (result.motivos ?? []).join("; "));
  return "Motor Python: egreso validado. Conversión simulada; sin ejecución BELO.";
}
