'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useRef,
} from 'react';
import {
  ADMIN_WALLET,
  MONAD_MAINNET,
  STARTING_MON_BALANCE,
} from '@/lib/monad/config';
import { getToolCostMon, getActionCostMon } from '@/lib/monad/costs';
import type { Tool } from '@/types/game';

const STORAGE_KEY = 'isocity-mon-balance';
const PLAYER_ID_KEY = 'isocity-mon-player-id';

function getOrCreatePlayerId(): string {
  if (typeof window === 'undefined') return '';
  try {
    let id = localStorage.getItem(PLAYER_ID_KEY);
    if (!id || id.length < 8) {
      id = `p_${crypto.randomUUID?.()?.replace(/-/g, '') ?? Math.random().toString(36).slice(2, 18)}`;
      localStorage.setItem(PLAYER_ID_KEY, id);
    }
    return id;
  } catch {
    return '';
  }
}

type MonadContextValue = {
  monBalance: number;
  playerId: string;
  useMonPayments: boolean;
  setUseMonPayments: (v: boolean) => void;
  addMon: (amount: number) => void;
  deductMon: (amount: number) => boolean;
  syncBalance: () => Promise<void>;
  getToolCostMon: (tool: Tool) => number;
  getActionCostMon: (
    type: 'place' | 'bulldoze' | 'subway' | 'upgrade',
    tool?: Tool
  ) => number;
  canAfford: (costMon: number) => boolean;
  adminWallet: string;
  chainId: number;
  rpcUrl: string;
  blockExplorer: string;
};

const MonadContext = createContext<MonadContextValue | null>(null);

export function MonadProvider({ children }: { children: React.ReactNode }) {
  const [monBalance, setMonBalance] = useState(STARTING_MON_BALANCE);
  const [useMonPayments, setUseMonPaymentsState] = useState(false);
  const playerIdRef = useRef<string>('');
  const [playerId, setPlayerId] = useState('');
  const persistTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const pid = getOrCreatePlayerId();
    playerIdRef.current = pid;
    setPlayerId(pid);
    fetch(`/api/monad/balance?playerId=${encodeURIComponent(pid)}`)
      .then((r) => r.json())
      .then((data) => {
        const b = data?.monBalance;
        if (typeof b === 'number' && b >= 0) setMonBalance(b);
      })
      .catch(() => {});
  }, []);

  const persistBalance = useCallback((balance: number) => {
    const pid = playerIdRef.current;
    if (!pid) return;
    clearTimeout(persistTimeoutRef.current ?? undefined);
    persistTimeoutRef.current = setTimeout(() => {
      fetch('/api/monad/balance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId: pid, monBalance: balance }),
      }).catch(() => {});
    }, 500);
  }, []);

  useEffect(() => {
    persistBalance(monBalance);
  }, [monBalance, persistBalance]);

  const setUseMonPayments = useCallback((v: boolean) => {
    setUseMonPaymentsState(v);
  }, []);

  const addMon = useCallback((amount: number) => {
    if (amount <= 0) return;
    setMonBalance((prev) => prev + amount);
  }, []);

  const syncBalance = useCallback(async () => {
    const pid = playerIdRef.current;
    if (!pid) return;
    try {
      const r = await fetch(`/api/monad/balance?playerId=${encodeURIComponent(pid)}`);
      const data = await r.json();
      const b = data?.monBalance;
      if (typeof b === 'number' && b >= 0) setMonBalance(b);
    } catch {}
  }, []);

  const deductMon = useCallback((amount: number): boolean => {
    if (amount <= 0) return true;
    let couldDeduct = false;
    setMonBalance((prev) => {
      if (prev < amount) return prev;
      couldDeduct = true;
      return prev - amount;
    });
    return couldDeduct;
  }, []);

  const canAfford = useCallback(
    (costMon: number) => monBalance >= costMon,
    [monBalance]
  );

  const value: MonadContextValue = {
    monBalance,
    playerId,
    useMonPayments,
    setUseMonPayments,
    addMon,
    deductMon,
    syncBalance,
    getToolCostMon,
    getActionCostMon,
    canAfford,
    adminWallet: ADMIN_WALLET,
    chainId: MONAD_MAINNET.chainId,
    rpcUrl: MONAD_MAINNET.rpcUrls.default.http[0],
    blockExplorer: MONAD_MAINNET.blockExplorers.default.url,
  };

  return (
    <MonadContext.Provider value={value}>{children}</MonadContext.Provider>
  );
}

export function useMonad() {
  const ctx = useContext(MonadContext);
  if (!ctx) throw new Error('useMonad must be used within MonadProvider');
  return ctx;
}

export function useMonadOptional() {
  return useContext(MonadContext);
}
