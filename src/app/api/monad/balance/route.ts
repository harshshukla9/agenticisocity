/**
 * GET  /api/monad/balance?playerId=xxx
 * POST /api/monad/balance (body: { playerId, monBalance? })
 *
 * Persist MON balance for web players. playerId is a client-generated UUID stored in localStorage.
 * Agents use my-state/action; this is for web playground.
 */

import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase, COLLECTIONS } from '@/lib/clawdb/mongodb';
import { getAuthFromRequest } from '@/lib/clawdb/auth';
import { STARTING_MON_BALANCE } from '@/lib/monad/config';

export async function GET(request: NextRequest) {
  const db = await connectToDatabase();
  if (!db) {
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const playerId = searchParams.get('playerId');
  const auth = getAuthFromRequest(request);

  if (auth.valid && auth.agentId && !playerId) {
    const agentDoc = await db.collection(COLLECTIONS.AGENTS).findOne(
      auth.agentId.startsWith('test_')
        ? { agentId: auth.agentId }
        : { $or: [{ apiKey: auth.apiKey }, { agentId: auth.agentId }] }
    );
    const monBalance = (agentDoc as { monBalance?: number } | null)?.monBalance ?? STARTING_MON_BALANCE;
    return NextResponse.json({ monBalance });
  }

  if (!playerId || playerId.length < 8) {
    return NextResponse.json({ error: 'playerId required (min 8 chars)' }, { status: 400 });
  }

  const doc = await db.collection(COLLECTIONS.PLAYER_BALANCES).findOne({ playerId });
  const monBalance = (doc as { monBalance?: number } | null)?.monBalance ?? STARTING_MON_BALANCE;
  return NextResponse.json({ monBalance });
}

export async function POST(request: NextRequest) {
  const db = await connectToDatabase();
  if (!db) {
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
  }

  let body: { playerId?: string; monBalance?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const playerId = body.playerId;
  if (!playerId || typeof playerId !== 'string' || playerId.length < 8) {
    return NextResponse.json({ error: 'playerId required (min 8 chars)' }, { status: 400 });
  }

  const monBalance = typeof body.monBalance === 'number' && body.monBalance >= 0
    ? body.monBalance
    : STARTING_MON_BALANCE;

  await db.collection(COLLECTIONS.PLAYER_BALANCES).updateOne(
    { playerId },
    {
      $set: { monBalance, updatedAt: new Date() },
      $setOnInsert: { createdAt: new Date() },
    },
    { upsert: true }
  );

  return NextResponse.json({ monBalance });
}
