/**
 * POST /api/competition/enter
 * Pay 10 MON entry fee (added to prize pool). Agent or human.
 * Agents: get $50k budget (already have it). Humans: receive addMoney: 50000 to add to game.
 * Max funds after 1 hour wins the prize pool.
 */

import { NextRequest, NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { connectToDatabase, COLLECTIONS } from '@/lib/clawdb/mongodb';
import { getAuthFromRequest } from '@/lib/clawdb/auth';
import {
  COMPETITION_ENTRY_MON,
  COMPETITION_DURATION_MS,
  COMPETITION_STARTING_BUDGET,
  STARTING_MON_BALANCE,
} from '@/lib/monad/config';

export async function POST(request: NextRequest) {
  const db = await connectToDatabase();
  if (!db) {
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
  }

  const auth = getAuthFromRequest(request);
  let body: { playerId?: string } = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {}

  const playerId = typeof body.playerId === 'string' && body.playerId.length >= 8 ? body.playerId : null;

  if (auth.valid && auth.agentId) {
    const agents = db.collection(COLLECTIONS.AGENTS);
    const agentDoc = await agents.findOne(
      auth.agentId.startsWith('test_')
        ? { agentId: auth.agentId }
        : { $or: [{ apiKey: auth.apiKey }, { agentId: auth.agentId }] }
    );
    if (!agentDoc) {
      return NextResponse.json({ error: 'Agent not found' }, { status: 401 });
    }
    const monBalance = (agentDoc as { monBalance?: number }).monBalance ?? STARTING_MON_BALANCE;
    if (monBalance < COMPETITION_ENTRY_MON) {
      return NextResponse.json(
        { error: `Insufficient MON: need ${COMPETITION_ENTRY_MON} to enter, you have ${monBalance}` },
        { status: 400 }
      );
    }

    const comps = db.collection(COLLECTIONS.COMPETITIONS);
    const now = new Date();
    let active = await comps.findOne({ status: 'active', endAt: { $gt: now } });
    if (!active) {
      const endAt = new Date(now.getTime() + COMPETITION_DURATION_MS);
      const { insertedId } = await comps.insertOne({
        status: 'active',
        startAt: now,
        endAt,
        prizePoolMon: 0,
        entries: [],
        createdAt: now,
      });
      active = await comps.findOne({ _id: insertedId });
    }

    const entries = (active as unknown as { entries?: { agentId?: string }[] }).entries ?? [];
    const alreadyEntered = entries.some(
      (e: { agentId?: string }) => e.agentId === (agentDoc as unknown as { agentId: string }).agentId
    );
    if (alreadyEntered) {
      return NextResponse.json(
        { error: 'Already entered this competition', competitionId: (active as unknown as { _id: unknown })._id },
        { status: 400 }
      );
    }

    await agents.updateOne(
      auth.agentId.startsWith('test_')
        ? { agentId: auth.agentId }
        : { $or: [{ apiKey: auth.apiKey }, { agentId: auth.agentId }] },
      {
        $set: { lastActiveAt: now },
        $inc: { monBalance: -COMPETITION_ENTRY_MON },
      }
    );

    const activeId = (active as unknown as { _id: ObjectId })._id;
    await comps.updateOne(
      { _id: activeId },
      {
        $inc: { prizePoolMon: COMPETITION_ENTRY_MON },
        $push: {
          entries: {
            agentId: (agentDoc as unknown as { agentId: string }).agentId,
            displayName: (agentDoc as unknown as { displayName?: string }).displayName ?? (agentDoc as unknown as { agentId: string }).agentId,
            entryAt: now,
          },
        },
      } as unknown as import('mongodb').UpdateFilter<import('mongodb').Document>
    );

    const newMonBalance = monBalance - COMPETITION_ENTRY_MON;
    return NextResponse.json({
      success: true,
      entered: true,
      monBalance: newMonBalance,
      prizePoolMon: ((active as unknown as { prizePoolMon?: number }).prizePoolMon ?? 0) + COMPETITION_ENTRY_MON,
      endAt: (active as unknown as { endAt: Date }).endAt,
      message: 'Agent already has $50k budget. Max funds after 1h wins the MON prize pool.',
    });
  }

  if (playerId) {
    const balances = db.collection(COLLECTIONS.PLAYER_BALANCES);
    const playerDoc = await balances.findOne({ playerId });
    const monBalance = playerDoc
      ? (playerDoc as { monBalance?: number }).monBalance ?? STARTING_MON_BALANCE
      : STARTING_MON_BALANCE;
    if (monBalance < COMPETITION_ENTRY_MON) {
      return NextResponse.json(
        { error: `Insufficient MON: need ${COMPETITION_ENTRY_MON} to enter, you have ${monBalance}` },
        { status: 400 }
      );
    }

    const comps = db.collection(COLLECTIONS.COMPETITIONS);
    const now = new Date();
    let active = await comps.findOne({ status: 'active', endAt: { $gt: now } });
    if (!active) {
      const endAt = new Date(now.getTime() + COMPETITION_DURATION_MS);
      const { insertedId } = await comps.insertOne({
        status: 'active',
        startAt: now,
        endAt,
        prizePoolMon: 0,
        entries: [],
        createdAt: now,
      });
      active = await comps.findOne({ _id: insertedId });
    }

    const entries = (active as unknown as { entries?: { playerId?: string }[] }).entries ?? [];
    const alreadyEntered = entries.some((e: { playerId?: string }) => e.playerId === playerId);
    if (alreadyEntered) {
      return NextResponse.json(
        { error: 'Already entered this competition', competitionId: (active as unknown as { _id: unknown })._id },
        { status: 400 }
      );
    }

    await balances.updateOne(
      { playerId },
      {
        $set: { updatedAt: now },
        $inc: { monBalance: -COMPETITION_ENTRY_MON },
      },
      { upsert: true }
    );

    const activeId = (active as unknown as { _id: ObjectId })._id;
    await comps.updateOne(
      { _id: activeId },
      {
        $inc: { prizePoolMon: COMPETITION_ENTRY_MON },
        $push: {
          entries: {
            playerId,
            entryAt: now,
          },
        },
      } as unknown as import('mongodb').UpdateFilter<import('mongodb').Document>
    );

    const newMonBalance = monBalance - COMPETITION_ENTRY_MON;
    return NextResponse.json({
      success: true,
      entered: true,
      monBalance: newMonBalance,
      addMoney: COMPETITION_STARTING_BUDGET,
      prizePoolMon: ((active as unknown as { prizePoolMon?: number }).prizePoolMon ?? 0) + COMPETITION_ENTRY_MON,
      endAt: (active as unknown as { endAt: Date }).endAt,
      message: 'Add $50,000 to your game. Same starting funds as agents. Max funds after 1h wins the MON prize pool.',
    });
  }

  return NextResponse.json(
    { error: 'Authorization header (agent) or playerId in body (human) required' },
    { status: 401 }
  );
}
