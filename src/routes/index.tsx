import { createFileRoute } from "@tanstack/react-router";

import { KipuApp } from "@/components/kipu/KipuApp";
import { PhoneFrame } from "@/components/kipu/PhoneFrame";
import { parseTab, type Tab } from "@/components/kipu/tabs";
import { KipuProvider } from "@/lib/kipu/store";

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

function Index() {
  const { tab = "inicio" } = Route.useSearch();
  return (
    <PhoneFrame>
      <KipuProvider>
        <KipuApp tab={tab} />
      </KipuProvider>
    </PhoneFrame>
  );
}
