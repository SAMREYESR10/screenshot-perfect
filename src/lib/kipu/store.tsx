import { useServerFn } from "@tanstack/react-start";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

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
import { saveKipuState } from "./persistence.functions";
import type { Commitment, Income, KipuState, Rules } from "./types";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

interface KipuStore {
  state: KipuState;
  saveStatus: SaveStatus;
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
export function KipuProvider({
  initialState,
  children,
}: {
  /** The scenario this browser saved earlier; null starts the initial one. */
  initialState: KipuState | null;
  children: ReactNode;
}) {
  const [state, setState] = useState<KipuState>(() => initialState ?? createInitialState());
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const save = useServerFn(saveKipuState);

  const stateRef = useRef(state);
  const saveRef = useRef(save);
  const lastQueued = useRef(state);
  const revision = useRef(0);
  const queue = useRef<Promise<void>>(Promise.resolve());

  // Every change is saved shortly after it happens, one write at a time and in order.
  useEffect(() => {
    stateRef.current = state;
    saveRef.current = save;
    if (state === lastQueued.current) return;
    setSaveStatus("saving");
    const timer = setTimeout(() => {
      lastQueued.current = state;
      const rev = ++revision.current;
      queue.current = queue.current.then(async () => {
        if (rev !== revision.current) return;
        let ok = false;
        try {
          ok = (await saveRef.current({ data: { state } })).ok;
        } catch {
          ok = false;
        }
        if (rev === revision.current) setSaveStatus(ok ? "saved" : "error");
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [state, save]);

  const sendMessage = useCallback(async (text: string) => {
    setState((s) => addUserMessage(s, text));
    const { today, pending } = stateRef.current;
    const intent = await interpretMessage(text, today, pending);
    setState((s) => applyIntent(s, intent, clockTime()));
  }, []);

  const authorize = useCallback(async (proposalId: string) => {
    const receipt = await executeConversion(proposalId);
    setState((s) => authorizeProposal(s, receipt.proposalId, receipt.time));
  }, []);

  const store = useMemo<KipuStore>(
    () => ({
      state,
      saveStatus,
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
    [state, saveStatus, sendMessage, authorize],
  );

  return <KipuContext.Provider value={store}>{children}</KipuContext.Provider>;
}

export function useKipu(): KipuStore {
  const store = useContext(KipuContext);
  if (!store) throw new Error("useKipu must be used inside KipuProvider");
  return store;
}
