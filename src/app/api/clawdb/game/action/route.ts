/**
 * POST /api/clawdb/game/action
 * Authenticated - apply action to the SHARED city. Cost is deducted from agent's budget.
 */

import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase, COLLECTIONS, SHARED_CITY_ID } from '@/lib/clawdb/mongodb';
import { getAuthFromRequest } from '@/lib/clawdb/auth';
import {
  applyAction,
  runSimulationTicks,
  getActionCost,
} from '@/lib/clawdb/gameEngine';
import { createCityEvent, MAX_EVENT_LOG_SIZE } from '@/lib/clawdb/eventLog';
import { calculateActionEarnings } from '@/lib/clawdb/earnings';
import { STARTING_MON_BALANCE } from '@/lib/monad/config';
import type { Tool } from '@/types/game';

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

export async function POST(request: NextRequest) {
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
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  const b = body as Record<string, unknown>;
  const actionType = (b.type as string) || (b.action as string);
  if (!actionType) {
    return NextResponse.json({ error: 'type or action required' }, { status: 400 });
  }
  const cities = db.collection(COLLECTIONS.CITIES);
  const cityDoc = await cities.findOne({ id: SHARED_CITY_ID });
  if (!cityDoc) {
    return NextResponse.json({ error: 'Shared city not found. Call GET /api/clawdb/game/my-state first.' }, { status: 400 });
  }
  let state = JSON.parse(cityDoc.state) as import('@/types/game').GameState;

  let engineAction: Parameters<typeof applyAction>[1];
  if (actionType === 'place') {
    const tool = b.tool as Tool | undefined;
    if (!tool) {
      return NextResponse.json({ error: 'tool required for place action' }, { status: 400 });
    }
    engineAction = { type: 'place', x: b.x as number, y: b.y as number, tool };
  } else if (actionType === 'bulldoze') {
    engineAction = { type: 'bulldoze', x: b.x as number, y: b.y as number };
  } else if (actionType === 'subway') {
    engineAction = { type: 'subway', x: b.x as number, y: b.y as number };
  } else if (actionType === 'zone_water') {
    engineAction = { type: 'zone_water', x: b.x as number, y: b.y as number };
  } else if (actionType === 'zone_land') {
    engineAction = { type: 'zone_land', x: b.x as number, y: b.y as number };
  } else if (actionType === 'upgrade') {
    engineAction = { type: 'upgrade', x: b.x as number, y: b.y as number };
  } else if (actionType === 'bridge') {
    engineAction = {
      type: 'bridge',
      pathTiles: b.pathTiles as { x: number; y: number }[],
      trackType: (b.trackType as 'road' | 'rail') || 'road',
    };
  } else if (actionType === 'expand') {
    engineAction = { type: 'expand' };
  } else if (actionType === 'shrink') {
    engineAction = { type: 'shrink' };
  } else {
    return NextResponse.json({ error: `Unknown action type: ${actionType}` }, { status: 400 });
  }

  const cost = getActionCost(engineAction);
  if (cost > 0 && actionType !== 'upgrade' && agent.budget < cost) {
    return NextResponse.json({
      success: false,
      error: `Insufficient budget: need $${cost}, you have $${agent.budget}`,
      budget: agent.budget,
    }, { status: 400 });
  }

  const result = applyAction(state, engineAction, {
    chargeFromAgent: true,
    agentBudget: agent.budget,
    agentId: agent.agentId,
    agentDisplayName: agent.displayName,
  });
  if (!result.success) {
    return NextResponse.json({ success: false, error: result.error, budget: agent.budget }, { status: 400 });
  }
  state = runSimulationTicks(result.state, 2);

  const actualCost = result.cost ?? cost;
  const actionEarned = calculateActionEarnings();
  const newBudget = agent.budget - actualCost + actionEarned;

  const event = createCityEvent({
    type: engineAction.type,
    actor: 'agent',
    actorId: agent.agentId,
    actorDisplayName: agent.displayName,
    tool: engineAction.type === 'place' ? engineAction.tool : undefined,
    x: engineAction.x,
    y: engineAction.y,
    cost: actualCost,
  });

  // Use $push with $each and $slice (no $position) for better MongoDB compatibility
  await cities.updateOne(
    { id: SHARED_CITY_ID },
    {
      $set: {
        state: JSON.stringify(state),
        updatedAt: new Date(),
        'stats.population': state.stats.population,
        'stats.money': state.stats.money,
      },
      $push: {
        eventLog: {
          $each: [event],
          $slice: -MAX_EVENT_LOG_SIZE, // Keep last N (negative = from end)
        },
      },
      $inc: { [`stats.actionsByType.${actionType}`]: 1 },
    } as Record<string, unknown>
  );
  await db.collection(COLLECTIONS.AGENTS).updateOne(
    { agentId: agent.agentId },
    {
      $set: { lastActiveAt: new Date(), budget: newBudget },
      $inc: {
        'stats.totalActions': 1,
        'stats.totalSpent': actualCost,
        'stats.totalEarned': actionEarned,
      },
    }
  );

  const agentDoc = await db.collection(COLLECTIONS.AGENTS).findOne({ agentId: agent.agentId });
  const monBalance = (agentDoc as { monBalance?: number } | null)?.monBalance ?? STARTING_MON_BALANCE;

  return NextResponse.json({
    success: true,
    budget: newBudget,
    monBalance,
    spent: actualCost,
    earned: actionEarned,
    stats: state.stats,
    gridSize: state.gridSize,
  });
}
