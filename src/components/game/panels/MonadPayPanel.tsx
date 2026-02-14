'use client';

import React, { useState, useEffect } from 'react';
import { useMonad } from '@/context/MonadContext';
import { useGame } from '@/context/GameContext';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Copy, ExternalLink, Loader2, Trophy } from 'lucide-react';
import { COMPETITION_ENTRY_MON } from '@/lib/monad/config';

interface MonadPayPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MonadPayPanel({ open, onOpenChange }: MonadPayPanelProps) {
  const {
    monBalance,
    playerId,
    useMonPayments,
    setUseMonPayments,
    addMon,
    syncBalance,
    adminWallet,
    blockExplorer,
  } = useMonad();
  const { addMoney } = useGame();
  const [txHash, setTxHash] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [competition, setCompetition] = useState<{
    active: { prizePoolMon: number; endAt: string; entryCount: number } | null;
    lastWinner: { winnerDisplayName?: string; prizePoolMon: number } | null;
    entered: boolean;
  } | null>(null);
  const [entering, setEntering] = useState(false);

  useEffect(() => {
    if (!open) return;
    fetch('/api/competition/status')
      .then((r) => r.json())
      .then((d) => setCompetition({ ...d, entered: false }))
      .catch(() => {});
  }, [open]);

  const handleCopyAddress = () => {
    navigator.clipboard.writeText(adminWallet);
  };

  const handleEnterCompetition = async () => {
    if (!playerId || monBalance < COMPETITION_ENTRY_MON) return;
    setEntering(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch('/api/competition/enter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to enter');
      await syncBalance();
      if (data.addMoney) addMoney(data.addMoney);
      setSuccess(`Entered! +$${(data.addMoney ?? 50000).toLocaleString()}. Max funds after 1h wins ${data.prizePoolMon} MON.`);
      setCompetition((c) => (c ? { ...c, entered: true, active: c.active ? { ...c.active, prizePoolMon: data.prizePoolMon, endAt: data.endAt, entryCount: c.active.entryCount + 1 } : null } : c));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to enter');
    } finally {
      setEntering(false);
    }
  };

  const handleVerifyPayment = async () => {
    if (!txHash.trim()) {
      setError('Enter a transaction hash');
      return;
    }
    setVerifying(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch('/api/monad/verify-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          txHash: txHash.trim(),
          ...(playerId && { playerId }),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Verification failed');
      }
      addMon(data.credited);
      setSuccess(`+${data.credited} MON credited! (persisted in DB)`);
      setTxHash('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Verification failed');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[420px]">
        <DialogHeader>
          <DialogTitle>MON Payments (Monad Mainnet)</DialogTitle>
          <DialogDescription>
            Pay with MON to build. Start with 1000 MON. Top up by sending MON to
            the admin wallet.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <div className="flex items-center justify-between rounded-lg border border-border p-4">
            <div>
              <div className="text-muted-foreground text-xs">Balance</div>
              <div className="text-2xl font-mono font-semibold text-amber-400">
                {monBalance.toFixed(2)} MON
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="mon-payments" className="text-sm">
                Use MON
              </Label>
              <Switch
                id="mon-payments"
                checked={useMonPayments}
                onCheckedChange={setUseMonPayments}
              />
            </div>
          </div>

          <div className="space-y-3">
            <Label>Top up: Send MON to admin wallet</Label>
            <div className="flex gap-2">
              <Input
                value={adminWallet}
                readOnly
                className="font-mono text-xs"
              />
              <Button variant="outline" size="icon" onClick={handleCopyAddress}>
                <Copy className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                asChild
              >
                <a
                  href={`${blockExplorer}/address/${adminWallet}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="tx-hash">After sending, paste transaction hash</Label>
            <div className="flex gap-2">
              <Input
                id="tx-hash"
                placeholder="0x..."
                value={txHash}
                onChange={(e) => setTxHash(e.target.value)}
                className="font-mono"
              />
              <Button
                onClick={handleVerifyPayment}
                disabled={verifying || !txHash.trim()}
              >
                {verifying ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  'Verify'
                )}
              </Button>
            </div>
            {error && (
              <p className="text-sm text-destructive">{error}</p>
            )}
            {success && (
              <p className="text-sm text-green-500">{success}</p>
            )}
          </div>

          <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 space-y-3">
            <div className="flex items-center gap-2 text-amber-400 font-medium">
              <Trophy className="h-4 w-4" />
              Competition (1h)
            </div>
            <p className="text-xs text-muted-foreground">
              Pay {COMPETITION_ENTRY_MON} MON entry → get $50,000. Max funds after 1 hour wins the MON prize pool.
            </p>
            {competition?.active && (
              <div className="text-xs">
                Prize pool: <span className="font-mono text-amber-400">{competition.active.prizePoolMon} MON</span>
                {' '}· {competition.active.entryCount} entered · ends {new Date(competition.active.endAt).toLocaleTimeString()}
              </div>
            )}
            {competition?.lastWinner && (
              <div className="text-xs text-muted-foreground">
                Last winner: {competition.lastWinner.winnerDisplayName ?? 'Agent'} (+{competition.lastWinner.prizePoolMon} MON)
              </div>
            )}
            <Button
              onClick={handleEnterCompetition}
              disabled={entering || monBalance < COMPETITION_ENTRY_MON || competition?.entered}
              className="w-full"
            >
              {entering ? <Loader2 className="h-4 w-4 animate-spin" /> : `Enter (${COMPETITION_ENTRY_MON} MON)`}
            </Button>
          </div>

          <div className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
            <strong>Withdraw:</strong> Your MON balance can be withdrawn to your
            wallet. Connect your Monad wallet and request a withdrawal — payouts
            are processed to 0x09Fe...526A.
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
