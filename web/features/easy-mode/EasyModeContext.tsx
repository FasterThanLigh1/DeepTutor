"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_EASY_MODE,
  paintEasyMode,
  readStoredEasyMode,
  type EasyModePreference,
} from "@/lib/easy-mode";
import { RECOVERY_PRINCIPAL_CHANGED, recoveryPrincipal } from "@/lib/recovery-principal";
import { fetchEasyMode, saveEasyMode } from "./api";

interface EasyModeContextValue {
  preference: EasyModePreference;
  /** Shows the change at once. Resolves to false, and undoes it, if saving fails. */
  update: (changes: Partial<EasyModePreference>) => Promise<boolean>;
}

const EasyModeContext = createContext<EasyModeContextValue>({
  preference: DEFAULT_EASY_MODE,
  update: async () => false,
});

export function EasyModeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState(DEFAULT_EASY_MODE);
  const shown = useRef(preference);
  const latestRequest = useRef(0);

  const show = useCallback((next: EasyModePreference) => {
    shown.current = next;
    setPreference(next);
    paintEasyMode(next);
  }, []);

  // Before the first paint after hydration, so the full view does not flash.
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    show(readStoredEasyMode());
  }, [show]);

  useEffect(() => {
    const loadForAccount = async () => {
      const owner = recoveryPrincipal();
      if (!owner) return;
      const request = ++latestRequest.current;
      try {
        const saved = await fetchEasyMode();
        if (request === latestRequest.current && recoveryPrincipal() === owner) show(saved);
      } catch (error) {
        console.warn("Easy mode could not be loaded; keeping the last view", error);
      }
    };
    const onAccountChange = () => void loadForAccount();
    window.addEventListener(RECOVERY_PRINCIPAL_CHANGED, onAccountChange);
    void loadForAccount();
    return () => {
      latestRequest.current += 1;
      window.removeEventListener(RECOVERY_PRINCIPAL_CHANGED, onAccountChange);
    };
  }, [show]);

  const update = useCallback(
    async (changes: Partial<EasyModePreference>) => {
      const previous = shown.current;
      const request = ++latestRequest.current;
      show({ ...previous, ...changes });
      try {
        const saved = await saveEasyMode(changes);
        if (request === latestRequest.current) show(saved);
        return true;
      } catch (error) {
        console.warn("Easy mode could not be saved", error);
        if (request === latestRequest.current) show(previous);
        return false;
      }
    },
    [show],
  );

  const value = useMemo(() => ({ preference, update }), [preference, update]);
  return <EasyModeContext.Provider value={value}>{children}</EasyModeContext.Provider>;
}

export function useEasyMode(): EasyModeContextValue {
  return useContext(EasyModeContext);
}

export function useIsEasyMode(): boolean {
  return useEasyMode().preference.enabled;
}
