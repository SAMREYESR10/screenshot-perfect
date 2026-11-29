import { z } from "zod";

/** Shape of a saved Kipu scenario; anything that does not match is discarded on load. */

const currency = z.enum(["USD", "PEN"]);
const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const num = z.number().finite();
const text = z.string().max(800);
const id = z.string().max(40);
const balances = z.object({ USD: num, PEN: num });

const check = z.object({
  key: z.enum(["fondos", "reserva", "porcentaje", "presupuesto", "cambio"]),
  label: text,
  detail: text,
  ok: z.boolean(),
});

const quote = z.object({
  commitmentId: id,
  concept: text,
  dueDate: iso,
  deficit: num,
  from: currency,
  to: currency,
  fromAmount: num,
  toAmount: num,
  rate: num,
  balancesAfter: balances,
  checks: z.array(check).max(10),
  allowed: z.boolean(),
  coversDeficit: z.boolean(),
});

export const kipuStateSchema = z.object({
  today: iso,
  rate: num.positive(),
  referenceRate: num.positive(),
  balances,
  commitments: z
    .array(
      z.object({
        id,
        concept: text,
        amount: num,
        currency,
        dueDate: iso,
        priority: z.enum(["alta", "media", "baja"]),
      }),
    )
    .max(200),
  incomes: z
    .array(
      z.object({
        id,
        concept: text,
        amount: num,
        currency,
        expectedDate: iso,
        status: z.enum(["confirmado", "pendiente"]),
      }),
    )
    .max(200),
  rules: z.object({
    minReserveUsd: num,
    maxPctPerConversion: num,
    monthlyBudgetUsd: num,
    fxTolerancePct: num,
  }),
  monthlyUsedUsd: num,
  proposals: z
    .array(
      z.object({
        id,
        commitmentId: id,
        status: z.enum(["pendiente", "ejecutada", "rechazada", "reemplazada"]),
        customFromAmount: num.optional(),
        snapshot: quote.optional(),
      }),
    )
    .max(1000),
  history: z
    .array(
      z.object({
        id,
        date: iso,
        time: z.string().max(10),
        status: z.enum(["Ejecutada", "Rechazada", "Bloqueada"]),
        from: currency,
        to: currency,
        fromAmount: num,
        toAmount: num,
        rate: num,
        purpose: text,
        checks: z.array(check).max(10),
        explanation: text,
      }),
    )
    .max(1000),
  messages: z
    .array(
      z.object({
        id,
        role: z.enum(["kipu", "user"]),
        text: z.string().max(2000),
        proposalId: id.optional(),
        kind: z.literal("success").optional(),
      }),
    )
    .max(3000),
  seq: z.number().int().nonnegative(),
  pending: z
    .union([
      z.object({ kind: z.literal("shift_days"), direction: z.union([z.literal(1), z.literal(-1)]) }),
      z.object({ kind: z.literal("commitment_date"), concept: text, amount: num, currency }),
    ])
    .nullable(),
});
