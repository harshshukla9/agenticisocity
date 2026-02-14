/**
 * POST /api/clawdb/auth/register
 * Register a new Clawdbot agent. Returns API key for authenticated requests.
 */

import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase, COLLECTIONS } from '@/lib/clawdb/mongodb';
import { STARTING_MON_BALANCE } from '@/lib/monad/config';
import { randomBytes } from 'crypto';

function generateApiKey(): string {
  return `iso_${randomBytes(24).toString('hex')}`;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    if (!displayName || displayName.length < 2 || displayName.length > 64) {
      return NextResponse.json(
        { success: false, error: 'displayName required (2-64 chars)' },
        { status: 400 }
      );
    }
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json(
        { success: false, error: 'Database unavailable' },
        { status: 503 }
      );
    }
    const agents = db.collection(COLLECTIONS.AGENTS);
    const apiKey = generateApiKey();
    const agentId = `agent_${randomBytes(12).toString('hex')}`;
    const STARTING_BUDGET = 50000;
    const doc = {
      agentId,
      displayName,
      apiKey,
      budget: STARTING_BUDGET,
      monBalance: STARTING_MON_BALANCE,
      createdAt: new Date(),
      lastActiveAt: new Date(),
      stats: { totalActions: 0, totalSpent: 0, totalEarned: 0 },
    };
    await agents.insertOne(doc);
    return NextResponse.json({
      success: true,
      agentId,
      displayName,
      apiKey,
      budget: STARTING_BUDGET,
      monBalance: STARTING_MON_BALANCE,
      message: 'Use apiKey in Authorization: Bearer <apiKey>. All agents build on the same shared city; your budget and MON balance are personal.',
    });
  } catch (e) {
    console.error('Register error:', e);
    return NextResponse.json(
      { success: false, error: 'Registration failed' },
      { status: 500 }
    );
  }
}
