import { createFileRoute } from "@tanstack/react-router";

import { KipuApp } from "@/components/kipu/KipuApp";
import { PhoneFrame } from "@/components/kipu/PhoneFrame";
import { parseTab, type Tab } from "@/components/kipu/tabs";
import { loadKipuState } from "@/lib/kipu/persistence.functions";
import { KipuProvider } from "@/lib/kipu/store";
import type { KipuState } from "@/lib/kipu/types";

const TITLE = "Kipu — Tu dinero, siempre a tiempo";
const DESCRIPTION =
  "Prototipo de Kipu, el agente de tesorería multidivisa dentro de Belo: anticipa descalces entre dólares y soles y los resuelve con tu autorización.";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { tab?: Tab } => {
    const tab = parseTab(search["tab"]);
    return tab ? { tab } : {};
  },
  // The saved scenario seeds the screen once; later changes live in KipuProvider.
  loader: async () => {
    try {
      return { saved: await loadKipuState() };
    } catch {
      return { saved: null };
    }
  },
  staleTime: Infinity,
  errorComponent: () => <RouteMessage text="No se pudo cargar Kipu. Recarga la página." />,
  notFoundComponent: () => <RouteMessage text="No encontramos esta pantalla." />,
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function RouteMessage({ text }: { text: string }) {
  return (
    <PhoneFrame>
      <p role="alert" className="m-auto px-8 text-center text-sm text-muted-foreground">
        {text}
      </p>
    </PhoneFrame>
  );
}

function Index() {
  const { tab = "inicio" } = Route.useSearch();
  const { saved } = Route.useLoaderData();
  // Saved JSON never holds explicit undefined, so it matches KipuState's optional fields.
  const initialState = saved as KipuState | null;
  return (
    <PhoneFrame>
      <KipuProvider initialState={initialState}>
        <KipuApp tab={tab} />
      </KipuProvider>
    </PhoneFrame>
  );
}
