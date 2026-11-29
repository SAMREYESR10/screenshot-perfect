<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Kipu's money logic lives in `src/lib/kipu/` as pure functions (`engine.ts` liquidity and mandate checks, `parser.ts` natural language, `agent.ts` decisions); screens only render and call the store. Why: one source of truth keeps every screen in sync and the rules testable (`src/test/kipu-engine.test.ts`).
- Money moves only in `authorizeProposal`, reached from the user's tap on the proposal card; it re-checks the mandate. Why: human approval is mandatory, never execute from chat text or automatically.
- UI talks to Kipu through the async functions in `src/lib/kipu/kipuService.ts`. Why: they are the swap point for a future n8n webhook or Belo MCP server.
- Screens render inside the phone frame; sheets use `components/kipu/BottomSheet.tsx` (absolute, not portalled). Why: portalled dialogs escape the device frame on desktop.
- The active tab is the `tab` search param on `/`. App state lives in `KipuProvider`, seeded by the `/` loader and saved after each change through `src/lib/kipu/persistence.functions.ts` into `kipu_sessions`, one row per browser keyed by an http-only cookie the server issues. Why: changes must survive a reload without accounts; the table is server-only (RLS, no policies).
- Questions in the chat never change balances, dates or amounts, and "what if" messages run on a copy of the state; a change missing its date or amount asks first and waits in `state.pending`. Why: informational queries must not modify data and ambiguous instructions need clarification.
- Every operation is simulated (`KIPU_MODE` in `kipuService.ts`); a real Belo MCP call goes in a server function with credentials in secrets. Why: never present simulated operations as real or expose tokens in the browser.
- All UI copy is in Spanish; the chat never shows suggested prompts or reply chips. Why: product requirement.
