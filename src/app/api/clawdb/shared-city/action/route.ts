/**
 * POST /api/clawdb/shared-city/action
 * Public - allows web users to place buildings in the shared city (just like agents).
 * No authentication required for human players.
 */

import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase, COLLECTIONS, SHARED_CITY_ID } from '@/lib/clawdb/mongodb';
import { applyAction, runSimulationTicks, getActionCost } from '@/lib/clawdb/gameEngine';
import { createCityEvent, MAX_EVENT_LOG_SIZE } from '@/lib/clawdb/eventLog';
import type { Tool } from '@/types/game';

export async function POST(request: NextRequest) {
  const db = await connectToDatabase();
  if (!db) {
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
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
    return NextResponse.json({ error: 'Shared city not found' }, { status: 400 });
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
  // Human players use the shared city budget, not their own
  if (cost > 0 && actionType !== 'upgrade' && state.stats.money < cost) {
    return NextResponse.json({
      success: false,
      error: `Insufficient city budget: need $${cost}, city has $${state.stats.money}`,
      money: state.stats.money,
    }, { status: 400 });
  }

  const result = applyAction(state, engineAction, {
    chargeFromAgent: false, // Use city budget
  });

  if (!result.success) {
    return NextResponse.json({ 
      success: false, 
      error: result.error, 
      money: state.stats.money 
    }, { status: 400 });
  }

  state = runSimulationTicks(result.state, 2);

  const event = createCityEvent({
    type: engineAction.type,
    actor: 'human',
    tool: engineAction.type === 'place' ? engineAction.tool : undefined,
    x: engineAction.x,
    y: engineAction.y,
    cost: cost > 0 ? cost : undefined,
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

  return NextResponse.json({
    success: true,
    money: state.stats.money,
    stats: state.stats,
    gridSize: state.gridSize,
  });
}
