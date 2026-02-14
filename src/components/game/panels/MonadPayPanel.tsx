'use client';

import React, { useState } from 'react';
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
import { Copy, ExternalLink, Loader2 } from 'lucide-react';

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
    adminWallet,
    blockExplorer,
  } = useMonad();
  const { setActivePanel } = useGame();
  const [txHash, setTxHash] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleCopyAddress = () => {
    navigator.clipboard.writeText(adminWallet);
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
