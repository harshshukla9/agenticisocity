/**
 * POST /api/prize-pool/verify-deposit
 * Verify a deposit tx to the PrizePool contract and link wallet to playerId.
 * Body: { txHash: string, playerId?: string }
 */

import { NextRequest, NextResponse } from 'next/server';
import { createPublicClient, http, defineChain } from 'viem';
import { connectToDatabase, COLLECTIONS } from '@/lib/clawdb/mongodb';
import {
  PRIZE_POOL_ADDRESS,
  PRIZE_POOL_ABI,
  DEPOSIT_AMOUNT_WEI,
} from '@/lib/monad/prizePool';

const MONAD_RPC = process.env.MONAD_RPC_URL || 'https://rpc.monad.xyz';

const monadChain = defineChain({
  id: 143,
  name: 'Monad',
  nativeCurrency: { name: 'Monad', symbol: 'MON', decimals: 18 },
  rpcUrls: { default: { http: [MONAD_RPC] } },
  blockExplorers: { default: { name: 'MonadVision', url: 'https://monadvision.com' } },
});

const client = createPublicClient({
  chain: monadChain,
  transport: http(MONAD_RPC),
});

const DEPOSIT_SELECTOR = '0xd0e30db0'; // deposit()

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { txHash, playerId } = body as { txHash?: string; playerId?: string };

    if (!txHash || typeof txHash !== 'string') {
      return NextResponse.json({ error: 'Missing txHash' }, { status: 400 });
    }

    const db = await connectToDatabase();
    const deposits = db?.collection(COLLECTIONS.PRIZE_POOL_DEPOSITS);

    const tx = await client.getTransaction({ hash: txHash as `0x${string}` });
    if (!tx) {
      return NextResponse.json(
        { error: 'Transaction not found. It may still be pending.' },
        { status: 404 }
      );
    }

    const receipt = await client.getTransactionReceipt({
      hash: txHash as `0x${string}`,
    });
    if (!receipt || receipt.status !== 'success') {
      return NextResponse.json(
        { error: 'Transaction failed or not yet confirmed.' },
        { status: 400 }
      );
    }

    const toAddr = (tx.to ?? '').toLowerCase();
    const poolAddr = PRIZE_POOL_ADDRESS.toLowerCase();
    if (toAddr !== poolAddr) {
      return NextResponse.json(
        { error: 'Transaction was not sent to the PrizePool contract.' },
        { status: 400 }
      );
    }

    if (tx.value !== DEPOSIT_AMOUNT_WEI) {
      return NextResponse.json(
        { error: `Must deposit exactly 10 MON. Sent ${Number(tx.value) / 1e18} MON.` },
        { status: 400 }
      );
    }

    const data = (tx.input as string) || '';
    if (!data.startsWith(DEPOSIT_SELECTOR)) {
      return NextResponse.json(
        { error: 'Transaction is not a deposit() call.' },
        { status: 400 }
      );
    }

    const fromAddr = (tx.from ?? '').toLowerCase();
    const hasDeposited = await client.readContract({
      address: PRIZE_POOL_ADDRESS,
      abi: PRIZE_POOL_ABI,
      functionName: 'hasDeposited',
      args: [fromAddr as `0x${string}`],
    });
    if (!hasDeposited) {
      return NextResponse.json(
        { error: 'Contract does not show this address as deposited. Transaction may have reverted.' },
        { status: 400 }
      );
    }

    if (deposits) {
      const existing = await deposits.findOne({ walletAddress: fromAddr });
      if (existing) {
        return NextResponse.json({
          success: true,
          alreadyRecorded: true,
          walletAddress: fromAddr,
          playerId: (existing as { playerId?: string }).playerId ?? playerId,
          message: 'Deposit already verified.',
        });
      }

      await deposits.insertOne({
        walletAddress: fromAddr,
        txHash: txHash.toLowerCase(),
        playerId: typeof playerId === 'string' && playerId.length >= 8 ? playerId : null,
        verifiedAt: new Date(),
      });
    }

    return NextResponse.json({
      success: true,
      walletAddress: fromAddr,
      playerId: typeof playerId === 'string' && playerId.length >= 8 ? playerId : null,
      txHash,
      message: 'Deposit verified. You can now participate in the city.',
    });
  } catch (e) {
    console.error('Verify deposit error:', e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Verification failed' },
      { status: 500 }
    );
  }
}
