import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

import {
  addUserMessage,
  applyIntent,
  authorizeProposal,
  modifyProposal,
  openConversation,
  rejectProposal,
} from "./agent";
import {
  buildQuote,
  createInitialState,
  removeCommitment,
  removeIncome,
  saveCommitment,
  saveIncome,
  updateRules,
} from "./engine";
import { clockTime, executeConversion, interpretMessage, validateDemoQuote } from "./kipuService";
import type { Commitment, Income, KipuState, Rules } from "./types";

interface KipuStore {
  state: KipuState;
  sendMessage: (text: string) => Promise<void>;
  authorize: (proposalId: string) => Promise<void>;
  reject: (proposalId: string) => void;
  modify: (proposalId: string, fromAmount: number) => void;
  greetOnOpen: () => void;
  saveCommitment: (data: Omit<Commitment, "id">, id: string | null) => void;
  removeCommitment: (id: string) => void;
  saveIncome: (data: Omit<Income, "id">, id: string | null) => void;
  removeIncome: (id: string) => void;
  updateRules: (patch: Partial<Rules>) => void;
  reset: () => void;
}

const KipuContext = createContext<KipuStore | null>(null);

/** Single source of truth: every screen reads and writes this state. */
export function KipuProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<KipuState>(createInitialState);

  const sendMessage = useCallback(async (text: string) => {
    setState((s) => addUserMessage(s, text));
    const intent = await interpretMessage(text, createInitialState().today);
    setState((s) => applyIntent(s, intent, clockTime()));
  }, []);

  const authorize = useCallback(async (proposalId: string) => {
    const proposal = state.proposals.find((p) => p.id === proposalId && p.status === "pendiente");
    if (!proposal) return;
    const quote = buildQuote(state, proposal.commitmentId, proposal.customFromAmount);
    if (!quote || !quote.allowed) {
      setState((s) => authorizeProposal(s, proposalId, clockTime()));
      return;
    }
    try {
      const validation = await validateDemoQuote(state, quote);
      const receipt = await executeConversion(proposalId);
      setState((s) => {
        const current = s.proposals.find((p) => p.id === proposalId && p.status === "pendiente");
        if (!current) return s;
        const latest = buildQuote(s, current.commitmentId, current.customFromAmount);
        if (JSON.stringify(latest) !== JSON.stringify(quote)) return s;
        const next = authorizeProposal(s, receipt.proposalId, receipt.time);
        return { ...next, seq: next.seq + 1, messages: [...next.messages, { id: `m-${next.seq + 1}`, role: "kipu", text: validation }] };
      });
    } catch (error) {
      setState((s) => ({ ...s, seq: s.seq + 1, messages: [...s.messages, { id: `m-${s.seq + 1}`, role: "kipu", text: "No se ejecutó la simulación: " + (error instanceof Error ? error.message : "Error de conexión") }] }));
    }
  }, [state]);

  const store = useMemo<KipuStore>(
    () => ({
      state,
      sendMessage,
      authorize,
      reject: (id) => setState((s) => rejectProposal(s, id, clockTime())),
      modify: (id, amount) => setState((s) => modifyProposal(s, id, amount)),
      greetOnOpen: () => setState((s) => openConversation(s, clockTime())),
      saveCommitment: (data, id) => setState((s) => saveCommitment(s, data, id)),
      removeCommitment: (id) => setState((s) => removeCommitment(s, id)),
      saveIncome: (data, id) => setState((s) => saveIncome(s, data, id)),
      removeIncome: (id) => setState((s) => removeIncome(s, id)),
      updateRules: (patch) => setState((s) => updateRules(s, patch)),
      reset: () => setState(createInitialState()),
    }),
    [state, sendMessage, authorize],
  );

  return <KipuContext.Provider value={store}>{children}</KipuContext.Provider>;
}

export function useKipu(): KipuStore {
  const store = useContext(KipuContext);
  if (!store) throw new Error("useKipu must be used inside KipuProvider");
  return store;
}
