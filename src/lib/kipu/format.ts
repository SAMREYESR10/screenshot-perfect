import type { Currency } from "./types";

export const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

/** Rounds down to cents, so a computed ceiling never exceeds the limit it comes from. */
export const floor2 = (n: number): number => Math.floor(n * 100 + 1e-6) / 100;

export function formatNumber(n: number, decimals = 2): string {
  const fixed = Math.abs(n).toFixed(decimals);
  const parts = fixed.split(".");
  const int = (parts[0] ?? "0").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const dec = parts[1];
  return `${n < 0 ? "-" : ""}${int}${dec ? `.${dec}` : ""}`;
}

export const money = (n: number, c: Currency): string => `${c} ${formatNumber(n)}`;

export const moneyShort = (n: number, c: Currency): string =>
  c === "USD" ? `$${formatNumber(n)}` : `S/ ${formatNumber(n)}`;

/** 22.2 -> "22.2%", 100 -> "100%" */
export function formatPct(pct: number): string {
  const r = Math.round(pct * 10) / 10;
  return `${Number.isInteger(r) ? r.toFixed(0) : r.toFixed(1)}%`;
}

const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

const DAY_MS = 86_400_000;

function toUtc(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

export function toISO(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  return new Date(toUtc(iso) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Days from a to b (positive when b is later). */
export function diffDays(a: string, b: string): number {
  return Math.round((toUtc(b) - toUtc(a)) / DAY_MS);
}

export function formatDateLong(iso: string): string {
  const d = new Date(toUtc(iso));
  return `${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()] ?? ""} de ${d.getUTCFullYear()}`;
}

export function formatDateShort(iso: string): string {
  const d = new Date(toUtc(iso));
  return `${d.getUTCDate()} ${(MONTHS[d.getUTCMonth()] ?? "").slice(0, 3)}`;
}
