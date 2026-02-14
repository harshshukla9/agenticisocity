/**
 * GET /api/competition/status
 * Returns current active competition and recent winner.
 */

import { NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { connectToDatabase, COLLECTIONS, SHARED_CITY_ID } from '@/lib/clawdb/mongodb';
import { COMPETITION_ENTRY_MON } from '@/lib/monad/config';

export async function GET() {
  const db = await connectToDatabase();
  if (!db) {
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
  }

  const comps = db.collection(COLLECTIONS.COMPETITIONS);
  const now = new Date();

  let active = await comps.findOne({ status: 'active', endAt: { $gt: now } });
  if (active && new Date((active as unknown as { endAt: Date }).endAt) <= now) {
    await closeAndPickWinner(db, comps, active as unknown as { _id: ObjectId; entries?: { agentId?: string }[] });
    active = null;
  }

  const ended = await comps
    .find({ status: 'ended' })
    .sort({ endAt: -1 })
    .limit(1)
    .toArray();

  return NextResponse.json({
    entryMon: COMPETITION_ENTRY_MON,
    active: active
      ? {
          id: (active as unknown as { _id: unknown })._id,
          startAt: (active as unknown as { startAt: Date }).startAt,
          endAt: (active as unknown as { endAt: Date }).endAt,
          prizePoolMon: (active as unknown as { prizePoolMon?: number }).prizePoolMon ?? 0,
          entryCount: ((active as unknown as { entries?: unknown[] }).entries ?? []).length,
        }
      : null,
    lastWinner: ended[0]
      ? {
          endAt: (ended[0] as unknown as { endAt: Date }).endAt,
          winnerAgentId: (ended[0] as unknown as { winnerAgentId?: string }).winnerAgentId,
          winnerDisplayName: (ended[0] as unknown as { winnerDisplayName?: string }).winnerDisplayName,
          prizePoolMon: (ended[0] as unknown as { prizePoolMon?: number }).prizePoolMon ?? 0,
        }
      : null,
  });
}

async function closeAndPickWinner(
  db: import('mongodb').Db,
  comps: import('mongodb').Collection,
  comp: { _id: ObjectId; entries?: { agentId?: string; displayName?: string }[] }
) {
  const entries = comp.entries ?? [];
  const agentIds = entries
    .map((e) => e.agentId)
    .filter((id): id is string => !!id);

  if (agentIds.length === 0) {
    await comps.updateOne(
      { _id: comp._id },
      { $set: { status: 'ended', closedAt: new Date() } }
    );
    return;
  }

  const agents = db.collection(COLLECTIONS.AGENTS);
  const docs = await agents.find({ agentId: { $in: agentIds } }).toArray();
  const byAgent = new Map(docs.map((d) => [(d as unknown as { agentId: string }).agentId, d]));

  let maxBudget = -1;
  let winnerAgentId: string | null = null;
  let winnerDisplayName: string | null = null;

  for (const a of agentIds) {
    const doc = byAgent.get(a) as { budget?: number; displayName?: string } | undefined;
    const budget = doc?.budget ?? 0;
    if (budget > maxBudget) {
      maxBudget = budget;
      winnerAgentId = a;
      winnerDisplayName = doc?.displayName ?? a;
    }
  }

  if (winnerAgentId) {
    const prizePool = (comp as { prizePoolMon?: number }).prizePoolMon ?? 0;
    await agents.updateOne(
      { agentId: winnerAgentId },
      { $inc: { monBalance: prizePool }, $set: { lastActiveAt: new Date() } }
    );
  }

  await comps.updateOne(
    { _id: comp._id },
    {
      $set: {
        status: 'ended',
        closedAt: new Date(),
        winnerAgentId: winnerAgentId ?? undefined,
        winnerDisplayName: winnerDisplayName ?? undefined,
      },
    }
  );
}
