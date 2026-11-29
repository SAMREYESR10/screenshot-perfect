import { parseMessage } from "./parser";
import type { Intent, PendingQuestion } from "./types";

/**
 * Service layer between the screens and Kipu's brain.
 *
 * Today both calls are answered locally and every operation is SIMULATED: no Belo account,
 * Belo MCP server or n8n webhook is connected. They are async on purpose: to connect one
 * later, replace the body of each function with a call to a server function (credentials
 * stay in server secrets, never in browser code) and keep the same return shape.
 */

/** Shown wherever an operation is described, so simulated is never mistaken for real. */
export const KIPU_MODE: "simulado" | "real" = "simulado";

const SIMULATED_LATENCY_MS = 650;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function clockTime(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

/** Turns free text into a financial intent. Future: POST to the n8n webhook. */
export async function interpretMessage(
  text: string,
  today: string,
  pending: PendingQuestion | null,
): Promise<Intent> {
  await wait(SIMULATED_LATENCY_MS);
  return parseMessage(text, today, pending);
}

export interface ExecutionReceipt {
  proposalId: string;
  time: string;
  /** true while no real provider is connected: balances change only inside the demo. */
  simulated: boolean;
}

/** Requests the conversion the user just authorised. Future: Belo MCP tool call, made from the server. */
export async function executeConversion(proposalId: string): Promise<ExecutionReceipt> {
  await wait(SIMULATED_LATENCY_MS);
  return { proposalId, time: clockTime(), simulated: KIPU_MODE === "simulado" };
}
