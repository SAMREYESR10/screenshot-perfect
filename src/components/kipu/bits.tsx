import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { Currency } from "@/lib/kipu/types";

export function KipuAvatar({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="32" className="fill-primary" />
      <line
        x1="32"
        y1="11"
        x2="32"
        y2="19"
        className="stroke-mint"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <circle cx="32" cy="10" r="3.5" className="fill-mint" />
      <rect x="14" y="19" width="36" height="29" rx="11" className="fill-mint" />
      <circle cx="25.5" cy="32" r="4" className="fill-primary" />
      <circle cx="38.5" cy="32" r="4" className="fill-primary" />
      <path
        d="M26 40c3.5 3 8.500 3 12 0"
        fill="none"
        className="stroke-primary"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Flag colours are the countries' own, so they are fixed rather than themed. */
export function Flag({ currency, className }: { currency: Currency; className?: string }) {
  const label = currency === "USD" ? "Estados Unidos" : "Perú";
  return (
    <svg
      viewBox="0 0 24 24"
      role="img"
      aria-label={label}
      className={cn("size-6 shrink-0 rounded-full", className)}
    >
      <defs>
        <clipPath id={`flag-clip-${currency}`}>
          <circle cx="12" cy="12" r="12" />
        </clipPath>
      </defs>
      {currency === "PEN" ? (
        <g clipPath="url(#flag-clip-PEN)">
          <rect width="24" height="24" fill="#fff" />
          <rect width="8" height="24" fill="#D91023" />
          <rect x="16" width="8" height="24" fill="#D91023" />
        </g>
      ) : (
        <g clipPath="url(#flag-clip-USD)">
          <rect width="24" height="24" fill="#fff" />
          {[0, 2, 4, 6].map((i) => (
            <rect key={i} y={(i * 24) / 7} width="24" height={24 / 7} fill="#B22234" />
          ))}
          <rect width="12" height={(24 / 7) * 4} fill="#3C3B6E" />
        </g>
      )}
    </svg>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("rounded-3xl border border-border bg-card p-4 shadow-card", className)}>
      {children}
    </div>
  );
}

export function ScreenTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="px-5 pt-4 pb-3">
      <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
      {subtitle ? <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p> : null}
    </header>
  );
}

export const inputClass =
  "h-12 w-full rounded-2xl border border-input bg-card px-3.5 text-base text-foreground outline-hidden transition-shadow focus-visible:ring-3 focus-visible:ring-ring/30";

export const primaryButton =
  "inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-[15px] font-bold text-primary-foreground transition-colors hover:bg-primary-strong active:bg-primary-strong disabled:opacity-50";

export const secondaryButton =
  "inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-border bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted active:bg-muted disabled:opacity-50";

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="grid auto-cols-fr grid-flow-col rounded-2xl bg-muted p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-9 rounded-xl text-sm font-semibold transition-colors",
            value === o.value ? "bg-card text-primary shadow-card" : "text-muted-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
