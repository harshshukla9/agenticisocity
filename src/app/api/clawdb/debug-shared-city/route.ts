/**
 * GET /api/clawdb/debug-shared-city
 * Debug endpoint - returns detailed info about the shared city state.
 */

import { NextResponse } from 'next/server';
import { connectToDatabase, COLLECTIONS, SHARED_CITY_ID } from '@/lib/clawdb/mongodb';

export async function GET() {
  const db = await connectToDatabase();
  if (!db) {
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
  }
  
  const cityDoc = await db.collection(COLLECTIONS.CITIES).findOne({ id: SHARED_CITY_ID });
  if (!cityDoc) {
    return NextResponse.json({ error: 'Shared city not found', state: null }, { status: 404 });
  }
  
  const state = JSON.parse(cityDoc.state);
  
  // Count buildings by type
  const buildingCounts: Record<string, number> = {};
  let totalBuildings = 0;
  let nonGrassBuildings = 0;
  
  // Find tiles with agent attribution
  const agentTiles: Array<{ x: number; y: number; building: string; agentId: string; displayName?: string }> = [];
  
  if (state.grid && Array.isArray(state.grid)) {
    for (let y = 0; y < state.grid.length; y++) {
      for (let x = 0; x < (state.grid[y]?.length || 0); x++) {
        const tile = state.grid[y][x];
        if (tile?.building) {
          const type = tile.building.type || 'unknown';
          buildingCounts[type] = (buildingCounts[type] || 0) + 1;
          totalBuildings++;
          if (type !== 'grass' && type !== 'water') {
            nonGrassBuildings++;
          }
        }
        if (tile?.placedByAgentId) {
          agentTiles.push({
            x,
            y,
            building: tile.building?.type || 'unknown',
            agentId: tile.placedByAgentId,
            displayName: tile.placedByDisplayName,
          });
        }
      }
    }
  }
  
  // Get eventLog from the document
  const eventLog = (cityDoc as Record<string, unknown>).eventLog ?? [];
  const eventLogCount = Array.isArray(eventLog) ? eventLog.length : 0;
  
  return NextResponse.json({
    debug: {
      hasGrid: !!state.grid,
      gridSize: state.gridSize,
      gridIsArray: Array.isArray(state.grid),
      gridLength: state.grid?.length,
      hasServices: !!state.services,
      hasBudget: !!state.budget,
      hasStats: !!state.stats,
      population: state.stats?.population,
      money: state.stats?.money,
      totalBuildings,
      nonGrassBuildings,
      buildingCounts,
      stateKeys: Object.keys(state),
      servicesKeys: state.services ? Object.keys(state.services) : [],
      agentTileCount: agentTiles.length,
      agentTiles: agentTiles.slice(0, 20), // Show first 20
      eventLogCount,
      eventLogSample: Array.isArray(eventLog) ? eventLog.slice(-5) : [], // Show last 5
      docKeys: Object.keys(cityDoc).filter(k => k !== 'state'), // Show what top-level keys exist on the doc
    },
    updatedAt: cityDoc.updatedAt,
    // Sample a few tiles to verify building data
    sampleTiles: state.grid ? [
      state.grid[10]?.[10],
      state.grid[20]?.[20],
      state.grid[25]?.[25],
    ] : [],
  });
}
