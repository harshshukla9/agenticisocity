/**
 * Monad mainnet configuration for MON payments.
 * Admin receives MON at this address; users top up by sending native MON.
 */

export const MONAD_MAINNET = {
  chainId: 143,
  name: 'Monad',
  nativeCurrency: { symbol: 'MON', decimals: 18 },
  rpcUrls: {
    default: { http: ['https://rpc.monad.xyz'] },
  },
  blockExplorers: {
    default: { name: 'MonadVision', url: 'https://monadvision.com' },
  },
} as const;

/** Admin wallet - receives MON payments for buildings */
export const ADMIN_WALLET = '0x09Fe5ac53e9aB96755Bd550bC8AeD6b3584F526A' as const;

/** Starting MON balance (dummy/play money) */
export const STARTING_MON_BALANCE = 1000;

/** Competition entry fee (MON) - added to prize pool */
export const COMPETITION_ENTRY_MON = 10;

/** Competition duration (1 hour) */
export const COMPETITION_DURATION_MS = 60 * 60 * 1000;

/** Starting $ budget for agents and humans who enter competition */
export const COMPETITION_STARTING_BUDGET = 50000;

/** Conversion: dollar cost -> MON cost. $1 = 0.02 MON (50x reduction). Min 0.1 MON. */
export function dollarToMon(dollarCost: number): number {
  if (dollarCost <= 0) return 0;
  const mon = dollarCost * 0.02;
  return Math.max(0.1, Math.round(mon * 100) / 100);
}
