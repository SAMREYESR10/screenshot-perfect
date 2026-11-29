import { addDays, toISO } from "./format";
import type { Currency, Intent } from "./types";

/** Local natural-language engine: keyword and pattern matching, no network calls. */

const NUMBER_WORDS: Record<string, number> = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7,
  ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14,
  quince: 15, veinte: 20, treinta: 30,
};

const MONTH_INDEX: Record<string, number> = {
  ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9,
  set: 9, oct: 10, nov: 11, dic: 12,
};

export function normalize(raw: string): string {
  return raw.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
}

function findDuration(t: string): { days: number; match: string } | null {
  const words = Object.keys(NUMBER_WORDS).join("|");
  const m = new RegExp(`\\b(\\d+|${words})\\s+(dias?|semanas?|mes(?:es)?)\\b`).exec(t);
  if (!m) return null;
  const rawN = m[1] ?? "";
  const n = /^\d+$/.test(rawN) ? Number(rawN) : (NUMBER_WORDS[rawN] ?? 0);
  const unit = m[2] ?? "";
  const factor = unit.startsWith("semana") ? 7 : unit.startsWith("mes") ? 30 : 1;
  if (n <= 0) return null;
  return { days: n * factor, match: m[0] };
}

function findDate(t: string, today: string): { date: string; match: string } | null {
  const m = /\b(\d{1,2})\s*(?:de\s+)?(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)\b/.exec(t);
  if (!m) return null;
  const day = Number(m[1]);
  const month = MONTH_INDEX[(m[2] ?? "").slice(0, 3)];
  if (!month || day < 1 || day > 31) return null;
  const year = Number(today.slice(0, 4));
  let date = toISO(year, month, day);
  if (date < today) date = toISO(year + 1, month, day);
  return { date, match: m[0] };
}

function findAmount(t: string): { amount: number; currency: Currency | null } | null {
  const re = /(usd|us\$|\$|s\/\.?|pen)?\s*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(dolares|dolar|usd|soles|sol|pen)?\b/g;
  let fallback: { amount: number; currency: Currency | null } | null = null;
  for (const m of t.matchAll(re)) {
    const amount = Number((m[2] ?? "").replace(/,/g, ""));
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const marker = m[1] ?? m[3];
    if (marker) {
      const usd = /usd|\$|dolar/.test(marker) && !marker.startsWith("s/");
      return { amount, currency: usd ? "USD" : "PEN" };
    }
    fallback ??= { amount, currency: null };
  }
  return fallback;
}

function findConcept(t: string): string {
  const m = /(?:soles|sol|dolares|dolar|pen|usd)\s+(?:de|del|por|para)\s+(?:la |el |mi |los |las )?([a-z ]+?)(?:\s+(?:el|para el|que vence|vence|antes del?|hasta el|en)\b|[.,]|$)/.exec(t);
  const concept = (m?.[1] ?? "").trim();
  if (!concept) return "Nuevo compromiso";
  return concept.charAt(0).toUpperCase() + concept.slice(1);
}

export function parseMessage(raw: string, today: string): Intent {
  const t = normalize(raw);
  if (!t) return { type: "unknown" };

  const duration = findDuration(t);
  const date = findDate(t, today);
  let rest = t;
  if (duration) rest = rest.replace(duration.match, " ");
  if (date) rest = rest.replace(date.match, " ");
  const amount = findAmount(rest);

  const isDelay = /(retras|atras|demor|tardar|\btarda\b|pospon|postpon|posterg|aplaz)/.test(t);
  const isAdvance = /(adelant|anticip)/.test(t);
  const commitmentCue = /(\bdebo\b|tengo que pagar|tendre que pagar|nuevo (gasto|compromiso|pago)|nueva (deuda|obligacion|cuenta)|agrega|anade|registra)/.test(t);
  const incomeCue = /(cliente|ingreso|cobr|me pag|recibir|factura|deposit|transferencia)/.test(t);
  const mutationCue = isDelay || isAdvance || commitmentCue || (incomeCue && (amount || date));

  // Read-only questions must be recognized before the generic "saldo/status" fallback.
  // They never modify balances, incomes, commitments, or proposals.
  if (!mutationCue && /(dolar|usd|tipo de cambio|cotizacion|a como esta|precio del dolar|cuanto vale el dolar)/.test(t)) {
    return { type: "exchange_rate" };
  }
  if (!mutationCue && /(cuanto tengo|cuanto dinero tengo|mi saldo|mis saldos|saldo disponible|dinero en mi cuenta|en mi cuenta|fondos disponibles)/.test(t)) {
    return { type: "balances" };
  }

  if ((isDelay || isAdvance) && !commitmentCue) {
    if (duration) return { type: "shift_income", days: isDelay ? duration.days : -duration.days };
    if (date) return { type: "update_income", amount: null, currency: null, date: date.date };
    return { type: "need_days" };
  }

  if (commitmentCue && amount) {
    return {
      type: "add_commitment",
      concept: findConcept(t),
      amount: amount.amount,
      currency: amount.currency ?? "PEN",
      dueDate: date?.date ?? addDays(today, duration?.days ?? 7),
    };
  }

  if (incomeCue && (amount || date)) {
    return {
      type: "update_income",
      amount: amount?.amount ?? null,
      currency: amount?.currency ?? null,
      date: date?.date ?? null,
    };
  }

  if (/(rechaz|cancel|no quiero|no conviertas|no lo hagas)/.test(t)) return { type: "reject_text" };
  if (/(autoriz|aprueb|apruebo|confirm|hazlo|conviert|procede|ejecuta|adelante)/.test(t)) return { type: "authorize_text" };
  if (/(como (estoy|voy|va)|estado|resumen|liquidez|saldo|cubiert|alcanza|me falta|deficit)/.test(t)) return { type: "status" };
  if (/^(hola|buenas|buenos|hey|que tal)/.test(t)) return { type: "greeting" };
  if (/(ayuda|que puedes|que haces|como funciona)/.test(t)) return { type: "help" };
  return { type: "unknown" };
}
