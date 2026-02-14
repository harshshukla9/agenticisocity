/**
 * GET /api/clawdb/status
 * Public - server status for Clawdbot agents.
 */

import { NextResponse } from 'next/server';
import { connectToDatabase, COLLECTIONS } from '@/lib/clawdb/mongodb';

export async function GET() {
  const db = await connectToDatabase();
  let agentCount = 0;
  let cityCount = 0;
  if (db) {
    try {
      agentCount = await db.collection(COLLECTIONS.AGENTS).countDocuments();
      cityCount = await db.collection(COLLECTIONS.CITIES).countDocuments();
    } catch {
      // Ignore
    }
  }
  return NextResponse.json({
    serverTime: Date.now(),
    game: 'IsoCity',
    version: '1.0',
    apiBase: '/api/clawdb',
    endpoints: {
      status: 'GET /api/clawdb/status',
      skill: 'GET /api/clawdb/skill',
      register: 'POST /api/clawdb/auth/register',
      myState: 'GET /api/clawdb/game/my-state',
      action: 'POST /api/clawdb/game/action',
      leaderboard: 'GET /api/clawdb/leaderboard',
      agentStats: 'GET /api/clawdb/agent-stats',
    },
    database: db ? 'connected' : 'disconnected',
    stats: { agentCount, hasSharedCity: cityCount > 0 },
  });
}
