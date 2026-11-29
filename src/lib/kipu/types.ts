export type Currency = "USD" | "PEN";
export type Priority = "alta" | "media" | "baja";
export type Balances = Record<Currency, number>;

export interface Commitment {
  id: string;
  concept: string;
  amount: number;
  currency: Currency;
  /** ISO date, YYYY-MM-DD */
  dueDate: string;
  priority: Priority;
}

export interface Income {
  id: string;
  concept: string;
  amount: number;
  currency: Currency;
  /** ISO date, YYYY-MM-DD */
  expectedDate: string;
  status: "confirmado" | "pendiente";
}

export interface Rules {
  minReserveUsd: number;
  maxPctPerConversion: number;
  monthlyBudgetUsd: number;
  fxTolerancePct: number;
}

export interface RuleCheck {
  key: "fondos" | "reserva" | "porcentaje" | "presupuesto" | "cambio";
  label: string;
  detail: string;
  ok: boolean;
}

export interface Shortfall {
  commitmentId: string;
  amount: number;
  currency: Currency;
  date: string;
}

export interface Quote {
  commitmentId: string;
  concept: string;
  dueDate: string;
  deficit: number;
  from: Currency;
  to: Currency;
  fromAmount: number;
  toAmount: number;
  rate: number;
  balancesAfter: Balances;
  checks: RuleCheck[];
  allowed: boolean;
  coversDeficit: boolean;
}

export type ProposalStatus = "pendiente" | "ejecutada" | "rechazada" | "reemplazada";

export interface Proposal {
  id: string;
  commitmentId: string;
  status: ProposalStatus;
  /** Amount in the source currency chosen by the user with "Modificar". */
  customFromAmount?: number;
  /** Frozen figures once the proposal is executed or rejected. */
  snapshot?: Quote;
}

export interface HistoryEntry {
  id: string;
  date: string;
  time: string;
  status: "Ejecutada" | "Rechazada" | "Bloqueada";
  from: Currency;
  to: Currency;
  fromAmount: number;
  toAmount: number;
  rate: number;
  purpose: string;
  checks: RuleCheck[];
  explanation: string;
}

export interface ChatMessage {
  id: string;
  role: "kipu" | "user";
  text: string;
  proposalId?: string;
  kind?: "success";
}

export interface KipuState {
  today: string;
  rate: number;
  referenceRate: number;
  balances: Balances;
  commitments: Commitment[];
  incomes: Income[];
  rules: Rules;
  monthlyUsedUsd: number;
  proposals: Proposal[];
  history: HistoryEntry[];
  messages: ChatMessage[];
  seq: number;
  /** A clarification Kipu asked and is waiting on; the next message may answer it. */
  pending: PendingQuestion | null;
}

export type PendingQuestion =
  | { kind: "shift_days"; direction: 1 | -1 }
  | { kind: "commitment_date"; concept: string; amount: number; currency: Currency };

export type Level = "verde" | "ambar" | "rojo";

export interface LiquidityStatus {
  level: Level;
  title: string;
  detail: string;
  shortfall: Shortfall | null;
  quote: Quote | null;
}

export interface DayPoint {
  date: string;
  offset: number;
  balances: Balances;
}

/** Messages that change the user's data. */
export type ChangeIntent =
  | { type: "shift_income"; days: number }
  | { type: "update_income"; amount: number | null; currency: Currency | null; date: string | null }
  | {
      type: "add_commitment";
      concept: string;
      amount: number;
      currency: Currency;
      /** null when the user gave no date: Kipu asks before registering anything. */
      dueDate: string | null;
    };

export type Intent =
  | ChangeIntent
  /** "¿Qué pasa si…?": analysed on a copy, the user's data is not touched. */
  | { type: "what_if"; change: ChangeIntent }
  | { type: "what_if_incomplete" }
  | { type: "need_days"; direction: 1 | -1 }
  | { type: "need_amount" }
  | { type: "need_income_detail" }
  | { type: "balance" }
  | { type: "rate" }
  | { type: "commitments" }
  | { type: "incomes" }
  | { type: "can_pay"; text: string }
  | { type: "max_convert" }
  | { type: "status" }
  | { type: "unsupported_action" }
  | { type: "authorize_text" }
  | { type: "reject_text" }
  | { type: "greeting" }
  | { type: "help" }
  | { type: "unknown" };
