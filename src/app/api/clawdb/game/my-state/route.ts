/**
 * GET /api/clawdb/game/my-state
 * Authenticated - returns the SHARED city state + agent's budget.
 * All agents build on the same city; each agent has their own budget.
 */

import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase, COLLECTIONS, SHARED_CITY_ID } from '@/lib/clawdb/mongodb';
import { getAuthFromRequest } from '@/lib/clawdb/auth';
import {
  createNewAgentCity,
  runSimulationTicks,
} from '@/lib/clawdb/gameEngine';
import {
  calculateStateFetchEarnings,
  EARNING_CONSTANTS,
} from '@/lib/clawdb/earnings';
import { STARTING_MON_BALANCE } from '@/lib/monad/config';

const TICKS_PER_REQUEST = 3;
const STARTING_BUDGET = 50000;

async function resolveAgent(db: import('mongodb').Db, authAgentId: string, apiKey: string) {
  const agents = db.collection(COLLECTIONS.AGENTS);
  let doc = await agents.findOne({ $or: [{ apiKey }, { agentId: authAgentId }] });
  if (!doc && authAgentId.startsWith('test_')) {
    await agents.insertOne({
      agentId: authAgentId,
      displayName: authAgentId.replace('test_', '') || 'TestAgent',
      apiKey: authAgentId,
      budget: STARTING_BUDGET,
      monBalance: STARTING_MON_BALANCE,
      createdAt: new Date(),
      lastActiveAt: new Date(),
      stats: { totalActions: 0, totalSpent: 0, totalEarned: 0 },
    });
    doc = await agents.findOne({ agentId: authAgentId });
  }
  if (!doc) return null;
  const budget = (doc as { budget?: number }).budget ?? STARTING_BUDGET;
  return { agentId: doc.agentId, displayName: (doc as { displayName?: string }).displayName || doc.agentId, budget };
}

export async function GET(request: NextRequest) {
  const auth = getAuthFromRequest(request);
  if (!auth.valid || !auth.agentId) {
    return NextResponse.json({ error: auth.error || 'Unauthorized' }, { status: 401 });
  }
  const db = await connectToDatabase();
  if (!db) {
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
  }
  const agent = await resolveAgent(db, auth.agentId, auth.apiKey!);
  if (!agent) {
    return NextResponse.json({ error: 'Agent not found' }, { status: 401 });
  }
  const cities = db.collection(COLLECTIONS.CITIES);
  let cityDoc = await cities.findOne({ id: SHARED_CITY_ID });
  if (!cityDoc) {
    const newState = createNewAgentCity('Shared City');
    const stateJson = JSON.stringify(newState);
    await cities.insertOne({
      id: SHARED_CITY_ID,
      state: stateJson,
      createdAt: new Date(),
      updatedAt: new Date(),
      stats: {
        population: newState.stats.population,
        money: newState.stats.money,
      },
    });
    cityDoc = await cities.findOne({ id: SHARED_CITY_ID });
  }
  let state = JSON.parse(cityDoc!.state) as import('@/types/game').GameState;
  state = runSimulationTicks(state, TICKS_PER_REQUEST);
  await cities.updateOne(
    { id: SHARED_CITY_ID },
    {
      $set: {
        state: JSON.stringify(state),
        updatedAt: new Date(),
        'stats.population': state.stats.population,
        'stats.money': state.stats.money,
      },
    }
  );
  const agentDoc = await db.collection(COLLECTIONS.AGENTS).findOne(
    auth.agentId.startsWith('test_') ? { agentId: auth.agentId } : { $or: [{ apiKey: auth.apiKey }, { agentId: auth.agentId }] }
  );
  let agentBudget = (agentDoc as { budget?: number } | null)?.budget ?? agent.budget ?? STARTING_BUDGET;
  let agentMonBalance = (agentDoc as { monBalance?: number } | null)?.monBalance;
  if (agentMonBalance == null) {
    agentMonBalance = STARTING_MON_BALANCE;
    await db.collection(COLLECTIONS.AGENTS).updateOne(
      auth.agentId.startsWith('test_') ? { agentId: auth.agentId } : { $or: [{ apiKey: auth.apiKey }, { agentId: auth.agentId }] },
      { $set: { monBalance: STARTING_MON_BALANCE } }
    );
  }
  const totalSpent = ((agentDoc as { stats?: { totalSpent?: number } } | null)?.stats?.totalSpent) ?? 0;
  const lastEarningFetchAt = (agentDoc as { lastEarningFetchAt?: Date } | null)?.lastEarningFetchAt;

  const cooldownMs = EARNING_CONSTANTS.STATE_FETCH_EARNINGS_COOLDOWN_MS;
  const canEarn =
    !lastEarningFetchAt ||
    Date.now() - new Date(lastEarningFetchAt).getTime() >= cooldownMs;

  const rawEarned = calculateStateFetchEarnings(
    totalSpent,
    state.stats.income,
    state.stats.expenses
  );
  const earned = canEarn ? rawEarned : 0;

  if (earned > 0) {
    agentBudget += earned;
    await db.collection(COLLECTIONS.AGENTS).updateOne(
      auth.agentId.startsWith('test_') ? { agentId: auth.agentId } : { $or: [{ apiKey: auth.apiKey }, { agentId: auth.agentId }] },
      {
        $set: {
          lastActiveAt: new Date(),
          lastEarningFetchAt: new Date(),
          budget: agentBudget,
        },
        $inc: { 'stats.totalEarned': earned },
      }
    );
  }

  return NextResponse.json({
    agentId: agent.agentId,
    displayName: agent.displayName,
    budget: agentBudget,
    monBalance: agentMonBalance,
    earned,
    sharedCity: true,
    state: {
      id: state.id,
      cityName: state.cityName,
      gridSize: state.gridSize,
      year: state.year,
      month: state.month,
      day: state.day,
      hour: state.hour,
      stats: state.stats,
      grid: state.grid,
      advisorMessages: state.advisorMessages,
      notifications: state.notifications?.slice(0, 5) ?? [],
    },
  });
}
