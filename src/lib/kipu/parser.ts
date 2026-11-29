import { addDays, toISO } from "./format";
import type { ChangeIntent, Currency, Intent, PendingQuestion } from "./types";

/** Local natural-language engine: keyword and pattern matching, no network calls. */

const NUMBER_WORDS: Record<string, number> = {
  un: 1,
  una: 1,
  uno: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  veinte: 20,
  treinta: 30,
};

const MONTH_INDEX: Record<string, number> = {
  ene: 1,
  feb: 2,
  mar: 3,
  abr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  ago: 8,
  sep: 9,
  set: 9,
  oct: 10,
  nov: 11,
  dic: 12,
};

export function normalize(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

interface Span {
  index: number;
  length: number;
}

const cut = (t: string, span: Span): string =>
  `${t.slice(0, span.index)} ${t.slice(span.index + span.length)}`;

function findDuration(t: string): ({ days: number } & Span) | null {
  const words = Object.keys(NUMBER_WORDS).join("|");
  const m = new RegExp(`\\b(\\d+|${words})\\s+(dias?|semanas?|mes(?:es)?)\\b`).exec(t);
  if (!m) return null;
  const rawN = m[1] ?? "";
  const n = /^\d+$/.test(rawN) ? Number(rawN) : (NUMBER_WORDS[rawN] ?? 0);
  const unit = m[2] ?? "";
  const factor = unit.startsWith("semana") ? 7 : unit.startsWith("mes") ? 30 : 1;
  if (n <= 0) return null;
  return { days: n * factor, index: m.index, length: m[0].length };
}

function findDate(t: string, today: string): ({ date: string } & Span) | null {
  const full =
    /\b(\d{1,2})\s*(?:de\s+)?(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)\b/.exec(
      t,
    );
  const year = Number(today.slice(0, 4));
  if (full) {
    const day = Number(full[1]);
    const month = MONTH_INDEX[(full[2] ?? "").slice(0, 3)];
    if (!month || day < 1 || day > 31) return null;
    let date = toISO(year, month, day);
    if (date < today) date = toISO(year + 1, month, day);
    return { date, index: full.index, length: full[0].length };
  }
  const relative = /\b(pasado manana|manana|hoy)\b/.exec(t);
  if (relative) {
    const days = relative[1] === "hoy" ? 0 : relative[1] === "manana" ? 1 : 2;
    return { date: addDays(today, days), index: relative.index, length: relative[0].length };
  }
  // "el 10", "el día 10": the next time that day of the month comes around.
  const dayOnly =
    /\b(?:el|al)\s+(?:dia\s+)?(\d{1,2})\b(?!\s*(?:dias?|semanas?|mes(?:es)?|soles|sol|dolares|dolar|usd|pen|%|[.,]\d))/.exec(
      t,
    );
  if (dayOnly) {
    const day = Number(dayOnly[1]);
    if (day < 1 || day > 31) return null;
    const month = Number(today.slice(5, 7));
    let date = toISO(year, month, day);
    if (date < today) date = toISO(year, month + 1, day);
    return { date, index: dayOnly.index, length: dayOnly[0].length };
  }
  return null;
}

function findAmount(t: string): { amount: number; currency: Currency | null } | null {
  const re =
    /(usd|us\$|\$|s\/\.?|pen)?\s*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(dolares|dolar|usd|soles|sol|pen)?\b/g;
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
  const m =
    /(?:soles|sol|dolares|dolar|pen|usd)\s+(?:de|del|por|para)\s+(?:la |el |mi |los |las )?([a-z ]+?)(?:\s+(?:el|para el|que vence|vence|antes del?|hasta el|en)\b|[.,]|$)/.exec(
      t,
    );
  const concept = (m?.[1] ?? "").trim();
  if (concept) return concept.charAt(0).toUpperCase() + concept.slice(1);
  if (/gasto (adicional|extra|imprevisto)/.test(t)) return "Gasto adicional";
  return "Nuevo compromiso";
}

/**
 * Turns a message into an intent. Order matters: an answer to a question Kipu asked,
 * then changes to the data, then questions (which never change anything), then requests
 * to execute.
 */
export function parseMessage(
  raw: string,
  today: string,
  pending: PendingQuestion | null = null,
): Intent {
  const t = normalize(raw).replace(/^[¿¡\s]+/, "");
  if (!t) return { type: "unknown" };

  const duration = findDuration(t);
  let rest = duration ? cut(t, duration) : t;
  const date = findDate(rest, today);
  if (date) rest = cut(rest, date);
  // "USD 800 en lugar de USD 1,200": the figure being replaced is not the new amount.
  rest = rest.replace(/\b(en lugar de|en vez de)\b[^.;?!]*/g, " ");
  const amount = findAmount(rest);

  const isDelay =
    /(retras|atras|demor|tardar|\btarda\b|pospon|postpon|posterg|aplaz|despues de lo (previsto|esperado|acordado)|mas tarde|(dias?|semanas?) despues)/.test(
      t,
    );
  const isAdvance =
    /(adelant|anticip|antes de lo (previsto|esperado|planeado|acordado)|mas temprano|(dias?|semanas?) antes)/.test(
      t,
    );
  const commitmentCue =
    /(\bdebo\b|tengo que pagar|tendre que pagar|\bgastos?\b|nuevo (compromiso|pago)|nueva (deuda|obligacion|cuenta)|agrega|anade|registra)/.test(
      t,
    );
  const incomeCue = /(cliente|ingreso|cobr|me pag|recibir|factura|deposit|transferencia)/.test(t);
  const leadingQuestion =
    /^(cuanto|cuanta|cuantos|cuantas|cuando|cual|cuales|como|que|puedo|podre|podria|a como|a cuanto|me alcanza|hay|es|esta)\b/.test(
      t,
    );
  const hypothetical =
    /\b(que pasa(ria)? si|que sucede(ria)? si|y si|supon|suponiendo|imagina|en caso de que|si (mi|el|la|un|una|me|se|llega|recibo|tengo|debo))\b/.test(
      t,
    );
  const hasCue = isDelay || isAdvance || commitmentCue || incomeCue;

  if (pending && !hasCue && !leadingQuestion && !hypothetical) {
    if (pending.kind === "shift_days") {
      const bare = /^(\d{1,3})$/.exec(t);
      const days = duration?.days ?? (bare ? Number(bare[1]) : 0);
      if (days > 0) return { type: "shift_income", days: days * pending.direction };
      if (date) return { type: "update_income", amount: null, currency: null, date: date.date };
    } else {
      const dueDate = date?.date ?? (duration ? addDays(today, duration.days) : null);
      if (dueDate) {
        return {
          type: "add_commitment",
          concept: pending.concept,
          amount: pending.amount,
          currency: pending.currency,
          dueDate,
        };
      }
    }
  }

  const change = (): ChangeIntent | Intent | null => {
    if ((isDelay || isAdvance) && !commitmentCue) {
      if (duration) return { type: "shift_income", days: isDelay ? duration.days : -duration.days };
      if (date) return { type: "update_income", amount: null, currency: null, date: date.date };
      return { type: "need_days", direction: isDelay ? 1 : -1 };
    }
    if (commitmentCue) {
      if (amount) {
        return {
          type: "add_commitment",
          concept: findConcept(t),
          amount: amount.amount,
          currency: amount.currency ?? "PEN",
          dueDate: date?.date ?? (duration ? addDays(today, duration.days) : null),
        };
      }
      if (!leadingQuestion) return { type: "need_amount" };
    }
    if (incomeCue && (amount || date)) {
      return {
        type: "update_income",
        amount: amount?.amount ?? null,
        currency: amount?.currency ?? null,
        date: date?.date ?? null,
      };
    }
    if (incomeCue && /(cambi|otro monto|menos de lo|mas de lo|distint)/.test(t)) {
      return { type: "need_income_detail" };
    }
    return null;
  };

  if (hypothetical) {
    const c = change();
    if (c) {
      const concrete =
        c.type === "shift_income" ||
        c.type === "update_income" ||
        (c.type === "add_commitment" && c.dueDate !== null);
      return concrete ? { type: "what_if", change: c } : { type: "what_if_incomplete" };
    }
  } else if (!leadingQuestion) {
    const c = change();
    if (c) return c;
  }

  if (/(cuanto .*(convertir|cambiar)|maximo .*(convertir|cambiar)|puedo convertir)/.test(t)) {
    return { type: "max_convert" };
  }
  if (
    /(tipo de cambio|cotizacion|\btasa\b|(cuanto|como|a como|a cuanto) (esta|vale|cuesta|anda|va) el (dolar|sol)|precio del dolar|dolar hoy)/.test(
      t,
    )
  ) {
    return { type: "rate" };
  }
  if (
    /(compromiso|vencimiento|que (tengo que|debo) pagar|cuanto (tengo que|debo) pagar|proximos pagos|mis pagos|mis deudas|que pagos)/.test(
      t,
    )
  ) {
    return { type: "commitments" };
  }
  if (/(cuando .*(pag|cobr|llega|recib)|ingresos? (esperad|pendiente)|proximos? ingresos?|mis ingresos)/.test(t)) {
    return { type: "incomes" };
  }
  if (/(puedo pagar|podre pagar|podria pagar|me alcanza|alcanza para|llego a pagar|puedo cubrir)/.test(t)) {
    return { type: "can_pay", text: t };
  }
  if (
    /(cuanto (dinero |plata |saldo )?tengo(?! que)|\bsaldos?\b|cuantos (dolares|soles) tengo|que tengo en (mi|la) cuenta|cuanto hay en)/.test(
      t,
    )
  ) {
    return { type: "balance" };
  }
  if (/\b(transfiere|transferir|envia|enviale|manda|mandale|deposita|retira)\b/.test(t)) {
    return { type: "unsupported_action" };
  }
  if (/(rechaz|cancel|no quiero|no conviertas|no lo hagas)/.test(t)) return { type: "reject_text" };
  if (/(autoriz|aprueb|apruebo|confirm|hazlo|conviert|procede|ejecuta|adelante)/.test(t)) {
    return { type: "authorize_text" };
  }
  if (/(como (estoy|voy|va|ando)|estado|resumen|liquidez|cubiert|me falta|deficit|situacion)/.test(t)) {
    return { type: "status" };
  }
  if (/^(hola|buenas|buenos|hey|que tal)/.test(t)) return { type: "greeting" };
  if (/(ayuda|que puedes|que haces|como funciona)/.test(t)) return { type: "help" };
  return { type: "unknown" };
}
