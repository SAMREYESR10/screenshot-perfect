import { useEffect, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Sheet that slides up from the bottom edge and stays inside the phone screen. */
export function BottomSheet({
  label,
  onClose,
  className,
  children,
}: {
  label: string;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    panel.current?.focus();
  }, []);

  return (
    <div
      className="absolute inset-0 z-40"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <button
        type="button"
        aria-label="Cerrar"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 bg-foreground/40 animate-in fade-in duration-200"
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={cn(
          "absolute inset-x-0 bottom-0 flex max-h-[92%] flex-col rounded-t-3xl bg-card shadow-device outline-hidden animate-in slide-in-from-bottom duration-300",
          className,
        )}
      >
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}
