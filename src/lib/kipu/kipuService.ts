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
