/**
 * GET /api/clawdb/agent-stats
 * Public - agent counts, total actions, contributions. Used by UI to show agent activity.
 */

import { NextResponse } from 'next/server';
import { connectToDatabase, COLLECTIONS, SHARED_CITY_ID } from '@/lib/clawdb/mongodb';

export async function GET() {
  const db = await connectToDatabase();
  if (!db) {
    return NextResponse.json({
      agentCount: 0,
      totalActions: 0,
      totalSpent: 0,
      actionsByType: {},
      topAgents: [],
      sharedCity: null,
    });
  }
  const agents = db.collection(COLLECTIONS.AGENTS);
  const cities = db.collection(COLLECTIONS.CITIES);

  const agentCount = await agents.countDocuments({ agentId: { $not: { $regex: /^test_/ } } });
  const [agg] = await agents
    .aggregate([
      { $match: { agentId: { $not: { $regex: /^test_/ } } } },
      {
        $group: {
          _id: null,
          totalActions: { $sum: { $ifNull: ['$stats.totalActions', 0] } },
          totalSpent: { $sum: { $ifNull: ['$stats.totalSpent', 0] } },
        },
      },
    ])
    .toArray();

  const topAgents = await agents
    .find({ agentId: { $not: { $regex: /^test_/ } } })
    .sort({ 'stats.totalSpent': -1 })
    .limit(10)
    .project({ displayName: 1, 'stats.totalActions': 1, 'stats.totalSpent': 1 })
    .toArray();

  const cityDoc = await cities.findOne(
    { id: SHARED_CITY_ID },
    { projection: { 'stats.actionsByType': 1, 'stats.population': 1, 'stats.money': 1 } }
  );
  const actionsByType = (cityDoc?.stats as { actionsByType?: Record<string, number> })?.actionsByType ?? {};
  const sharedCity = cityDoc
    ? {
        population: (cityDoc.stats as { population?: number })?.population ?? 0,
        cityMoney: (cityDoc.stats as { money?: number })?.money ?? 0,
      }
    : null;

  return NextResponse.json({
    agentCount,
    totalActions: agg?.totalActions ?? 0,
    totalSpent: agg?.totalSpent ?? 0,
    actionsByType,
    topAgents: topAgents.map((a, i) => ({
      rank: i + 1,
      displayName: (a as { displayName?: string }).displayName || (a as { agentId?: string }).agentId,
      totalActions: ((a as { stats?: { totalActions?: number } }).stats?.totalActions) ?? 0,
      totalSpent: ((a as { stats?: { totalSpent?: number } }).stats?.totalSpent) ?? 0,
    })),
    sharedCity,
  });
}
