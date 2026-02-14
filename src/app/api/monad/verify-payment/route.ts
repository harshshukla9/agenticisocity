/**
 * POST /api/monad/verify-payment
 * Verifies a Monad mainnet tx: native MON sent to admin wallet.
 * Credits agent or player balance in DB. Replay protection via verified_payments.
 */

import { NextRequest, NextResponse } from 'next/server';
import { createPublicClient, http, defineChain } from 'viem';
import { connectToDatabase, COLLECTIONS } from '@/lib/clawdb/mongodb';
import { getAuthFromRequest } from '@/lib/clawdb/auth';
import { ADMIN_WALLET } from '@/lib/monad/config';
import { getToolCostMon } from '@/lib/monad/costs';
import { STARTING_MON_BALANCE } from '@/lib/monad/config';
import type { Tool } from '@/types/game';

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

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { txHash, buildingType, x, y, playerId } = body as {
      txHash?: string;
      buildingType?: Tool;
      x?: number;
      y?: number;
      playerId?: string;
    };

    if (!txHash || typeof txHash !== 'string') {
      return NextResponse.json(
        { error: 'Missing or invalid txHash' },
        { status: 400 }
      );
    }

    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
    }

    const verified = db.collection(COLLECTIONS.VERIFIED_PAYMENTS);
    const existing = await verified.findOne({ txHash: txHash.toLowerCase() });
    if (existing) {
      return NextResponse.json(
        { error: 'Transaction already used for credit.' },
        { status: 400 }
      );
    }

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
    const adminAddr = ADMIN_WALLET.toLowerCase();
    if (toAddr !== adminAddr) {
      return NextResponse.json(
        { error: 'Transaction was not sent to the admin wallet.' },
        { status: 400 }
      );
    }

    const valueWei = tx.value;
    const valueMon = Number(valueWei) / 1e18;
    if (valueMon <= 0) {
      return NextResponse.json(
        { error: 'Transaction must send native MON (value > 0).' },
        { status: 400 }
      );
    }

    const requiredMon = buildingType
      ? getToolCostMon(buildingType)
      : valueMon;
    if (valueMon < requiredMon) {
      return NextResponse.json(
        {
          error: `Insufficient MON: sent ${valueMon.toFixed(2)}, need at least ${requiredMon.toFixed(2)} for this building.`,
        },
        { status: 400 }
      );
    }

    const creditMon = Math.round(Math.min(valueMon, requiredMon * 1.5) * 100) / 100;
    const auth = getAuthFromRequest(request);

    if (auth.valid && auth.agentId) {
      const agents = db.collection(COLLECTIONS.AGENTS);
      const agentDoc = await agents.findOne(
        auth.agentId.startsWith('test_')
          ? { agentId: auth.agentId }
          : { $or: [{ apiKey: auth.apiKey }, { agentId: auth.agentId }] }
      );
      if (agentDoc) {
        const currentMon = (agentDoc as { monBalance?: number }).monBalance ?? STARTING_MON_BALANCE;
        const newMon = currentMon + creditMon;
        await agents.updateOne(
          auth.agentId.startsWith('test_')
            ? { agentId: auth.agentId }
            : { $or: [{ apiKey: auth.apiKey }, { agentId: auth.agentId }] },
          { $set: { monBalance: newMon, lastActiveAt: new Date() } }
        );
        await verified.insertOne({
          txHash: txHash.toLowerCase(),
          agentId: agentDoc.agentId,
          credited: creditMon,
          creditedAt: new Date(),
        });
        return NextResponse.json({
          success: true,
          credited: creditMon,
          monBalance: newMon,
          txHash,
          placement:
            buildingType != null && typeof x === 'number' && typeof y === 'number'
              ? { buildingType, x, y }
              : null,
        });
      }
    }

    const pid = typeof playerId === 'string' && playerId.length >= 8 ? playerId : null;
    if (pid) {
      const balances = db.collection(COLLECTIONS.PLAYER_BALANCES);
      const playerDoc = await balances.findOne({ playerId: pid });
      const currentMon = playerDoc ? (playerDoc as { monBalance?: number }).monBalance ?? STARTING_MON_BALANCE : STARTING_MON_BALANCE;
      const newMon = currentMon + creditMon;
      await balances.updateOne(
        { playerId: pid },
        {
          $set: {
            monBalance: newMon,
            updatedAt: new Date(),
            ...(!playerDoc && { createdAt: new Date() }),
          },
        },
        { upsert: true }
      );
      await verified.insertOne({
        txHash: txHash.toLowerCase(),
        playerId: pid,
        credited: creditMon,
        creditedAt: new Date(),
      });
      return NextResponse.json({
        success: true,
        credited: creditMon,
        monBalance: newMon,
        txHash,
        placement:
          buildingType != null && typeof x === 'number' && typeof y === 'number'
            ? { buildingType, x, y }
            : null,
      });
    }

    return NextResponse.json({
      success: true,
      credited: creditMon,
      txHash,
      placement:
        buildingType != null && typeof x === 'number' && typeof y === 'number'
          ? { buildingType, x, y }
          : null,
      message: 'Credit applied. Pass Authorization header (agent) or playerId in body to persist balance in DB.',
    });
  } catch (e) {
    console.error('verify-payment error:', e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Verification failed' },
      { status: 500 }
    );
  }
}
