import { BatteryFull, Signal, Wifi } from "lucide-react";
import type { ReactNode } from "react";

export const PROTOTYPE_NOTE = "Prototipo interactivo — Operaciones simuladas para Hackathon 30X";

/** On a phone the app fills the screen; on larger screens it sits inside a device frame. */
export function PhoneFrame({ children }: { children: ReactNode }) {
  return (
    <div className="bg-backdrop sm:flex sm:min-h-dvh sm:flex-col sm:items-center sm:justify-center sm:py-6">
      <div className="relative mx-auto flex h-dvh w-full flex-col overflow-hidden bg-background sm:h-[min(864px,calc(100dvh-5rem))] sm:w-[410px] sm:rounded-[3rem] sm:border-[10px] sm:border-device sm:shadow-device">
        <div
          aria-hidden="true"
          className="hidden h-11 shrink-0 items-center justify-between px-7 pt-1 text-sm font-semibold sm:flex"
        >
          <span>9:41</span>
          <span className="flex items-center gap-1.5">
            <Signal className="size-4" />
            <Wifi className="size-4" />
            <BatteryFull className="size-5" />
          </span>
        </div>
        <div className="relative flex min-h-0 flex-1 flex-col">{children}</div>
        <div aria-hidden="true" className="hidden h-6 shrink-0 items-center justify-center sm:flex">
          <span className="h-1 w-32 rounded-full bg-foreground/80" />
        </div>
      </div>
    </div>
  );
}
