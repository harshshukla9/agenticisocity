'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { createWalletClient, custom, http, createPublicClient, defineChain } from 'viem';
import { Button } from '@/components/ui/button';
import {
  PRIZE_POOL_ADDRESS,
  PRIZE_POOL_ABI,
  DEPOSIT_AMOUNT_WEI,
} from '@/lib/monad/prizePool';
import { MONAD_MAINNET } from '@/lib/monad/config';
import { Wallet, Loader2, CheckCircle2, ArrowLeft } from 'lucide-react';

const monadChain = defineChain({
  id: MONAD_MAINNET.chainId,
  name: 'Monad',
  nativeCurrency: { name: 'Monad', symbol: 'MON', decimals: 18 },
  rpcUrls: { default: { http: [process.env.NEXT_PUBLIC_MONAD_RPC || 'https://rpc.monad.xyz'] } },
  blockExplorers: { default: { name: 'MonadVision', url: 'https://monadvision.com' } },
});

interface DepositGateProps {
  onDeposited: () => void;
  onBack?: () => void;
  playerId?: string;
}

export function DepositGate({ onDeposited, onBack, playerId }: DepositGateProps) {
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [hasDeposited, setHasDeposited] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);

  const checkDeposit = useCallback(async (address: string) => {
    try {
      const res = await fetch(
        `/api/prize-pool/check?address=${encodeURIComponent(address)}`
      );
      const data = await res.json();
      if (data.hasDeposited) {
        setHasDeposited(true);
        return true;
      }
      setHasDeposited(false);
      return false;
    } catch {
      setHasDeposited(false);
      return false;
    }
  }, []);

  const connectWallet = useCallback(async () => {
    setError(null);
    const ethereum = (typeof window !== 'undefined' && (window as unknown as { ethereum?: unknown }).ethereum) as
      | { request: (args: { method: string; params?: unknown[] }) => Promise<string[]> }
      | undefined;
    if (!ethereum) {
      setError('No wallet found. Install MetaMask or another Web3 wallet.');
      return;
    }
    setLoading(true);
    try {
      const accounts = await ethereum.request({ method: 'eth_requestAccounts' });
      const addr = accounts?.[0];
      if (!addr) {
        setError('No account selected.');
        setLoading(false);
        return;
      }
      setWalletAddress(addr);
      const deposited = await checkDeposit(addr);
      if (deposited) {
        onDeposited();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to connect wallet');
    } finally {
      setLoading(false);
    }
  }, [checkDeposit, onDeposited]);

  const deposit = useCallback(async () => {
    if (!walletAddress) {
      setError('Connect wallet first.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const ethereum = (window as unknown as { ethereum?: unknown }).ethereum as
        | { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> }
        | undefined;
      if (!ethereum) {
        setError('No wallet found.');
        setLoading(false);
        return;
      }
      const walletClient = createWalletClient({
        chain: monadChain,
        transport: custom(ethereum),
        account: walletAddress as `0x${string}`,
      });
      const hash = await walletClient.writeContract({
        address: PRIZE_POOL_ADDRESS,
        abi: PRIZE_POOL_ABI,
        functionName: 'deposit',
        value: DEPOSIT_AMOUNT_WEI,
      });
      if (hash) {
        setTxHash(hash);
        const verifyRes = await fetch('/api/prize-pool/verify-deposit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ txHash: hash, playerId }),
        });
        const verifyData = await verifyRes.json();
        if (verifyData.success) {
          setHasDeposited(true);
          onDeposited();
        } else {
          setError(verifyData.error || 'Verification failed');
        }
      } else {
        setError('Transaction failed');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Deposit failed');
    } finally {
      setLoading(false);
    }
  }, [walletAddress, playerId, onDeposited]);

  useEffect(() => {
    if (walletAddress && hasDeposited === null) {
      checkDeposit(walletAddress);
    }
  }, [walletAddress, hasDeposited, checkDeposit]);

  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] p-8 text-center">
      <div className="max-w-md space-y-6">
        <div className="flex justify-center">
          <div className="rounded-full bg-monad-purple/20 p-4">
            <Wallet className="w-12 h-12 text-monad-purple" />
          </div>
        </div>
        <h2 className="text-xl font-semibold text-white">
          Deposit 10 MON to Participate
        </h2>
        <p className="text-sm text-white/70">
          To take part in the shared city, deposit 10 MON to the prize pool. The game runs for 1 hour—whoever has the highest city revenue wins the prize pot.
        </p>
        <div className="text-xs text-white/50">
          Contract: <code className="bg-white/10 px-1 rounded">{PRIZE_POOL_ADDRESS.slice(0, 10)}...{PRIZE_POOL_ADDRESS.slice(-8)}</code>
        </div>

        {error && (
          <div className="rounded-lg bg-red-500/20 border border-red-500/50 px-4 py-2 text-sm text-red-200">
            {error}
          </div>
        )}

        <div className="flex flex-col gap-3">
          {!walletAddress ? (
            <Button
              onClick={connectWallet}
              disabled={loading}
              className="w-full py-6 text-lg bg-monad-purple hover:bg-monad-purple/90"
            >
              {loading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <>
                  <Wallet className="w-5 h-5 mr-2" />
                  Connect Wallet
                </>
              )}
            </Button>
          ) : hasDeposited ? (
            <div className="flex items-center justify-center gap-2 text-green-400 py-4">
              <CheckCircle2 className="w-6 h-6" />
              <span>Deposit verified. Loading game...</span>
            </div>
          ) : (
            <>
              <p className="text-sm text-white/60">
                Connected: {walletAddress.slice(0, 6)}...{walletAddress.slice(-4)}
              </p>
              <Button
                onClick={deposit}
                disabled={loading}
                className="w-full py-6 text-lg bg-monad-purple hover:bg-monad-purple/90"
              >
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  'Deposit 10 MON'
                )}
              </Button>
            </>
          )}
        </div>

        {txHash && (
          <a
            href={`https://monadvision.com/tx/${txHash}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-monad-cyan hover:underline"
          >
            View transaction on MonadVision
          </a>
        )}

        {onBack && (
          <Button
            variant="ghost"
            onClick={onBack}
            className="w-full mt-4 text-white/60 hover:text-white hover:bg-white/10"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
        )}
      </div>
    </div>
  );
}
