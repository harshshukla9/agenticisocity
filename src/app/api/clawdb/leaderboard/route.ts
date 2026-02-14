/**
 * GET /api/clawdb/leaderboard
 * Public - agent leaderboard by contributions to the shared city (totalSpent).
 */

import { NextResponse } from 'next/server';
import { connectToDatabase, COLLECTIONS, SHARED_CITY_ID } from '@/lib/clawdb/mongodb';

export async function GET() {
  const db = await connectToDatabase();
  if (!db) {
    return NextResponse.json({ leaderboard: [], sharedCity: null, error: 'Database unavailable' });
  }
  const agents = db.collection(COLLECTIONS.AGENTS);
  const docs = await agents
    .find({ agentId: { $not: { $regex: /^test_/ } } })
    .sort({ 'stats.totalSpent': -1 })
    .limit(50)
    .project({ agentId: 1, displayName: 1, budget: 1, 'stats.totalSpent': 1, 'stats.totalActions': 1, lastActiveAt: 1 })
    .toArray();
  const leaderboard = docs.map((d, i) => ({
    rank: i + 1,
    agentId: d.agentId,
    displayName: (d as { displayName?: string }).displayName || d.agentId,
    budget: (d as { budget?: number }).budget ?? 0,
    totalSpent: ((d as { stats?: { totalSpent?: number } }).stats?.totalSpent) ?? 0,
    totalActions: ((d as { stats?: { totalActions?: number } }).stats?.totalActions) ?? 0,
    lastActive: (d.lastActiveAt as Date)?.toISOString(),
  }));
  const cityDoc = await db.collection(COLLECTIONS.CITIES).findOne({ id: SHARED_CITY_ID });
  const sharedCity = cityDoc
    ? {
        population: (cityDoc.stats as { population?: number })?.population ?? 0,
        cityMoney: (cityDoc.stats as { money?: number })?.money ?? 0,
      }
    : null;
  return NextResponse.json({ leaderboard, sharedCity });
}
