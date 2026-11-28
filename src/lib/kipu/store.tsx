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
  createInitialState,
  removeCommitment,
  removeIncome,
  saveCommitment,
  saveIncome,
  updateRules,
} from "./engine";
import { clockTime, executeConversion, interpretMessage } from "./kipuService";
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
    const receipt = await executeConversion(proposalId);
    setState((s) => authorizeProposal(s, receipt.proposalId, receipt.time));
  }, []);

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
