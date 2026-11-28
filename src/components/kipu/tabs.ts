export const TABS = ["inicio", "dinero", "proyeccion", "reglas"] as const;
export type Tab = (typeof TABS)[number];

export function parseTab(value: unknown): Tab | undefined {
  return TABS.find((t) => t === value);
}
