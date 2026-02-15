/**
 * Server-side game engine for Clawdbot agent API.
 * Runs IsoCity simulation and applies agent actions.
 */

import type { GameState } from '@/types/game';
import type { Tool, BuildingType, ZoneType } from '@/types/game';
import {
  createInitialGameState,
  simulateTick,
  placeBuilding,
  bulldozeTile,
  placeSubway,
  placeWaterTerraform,
  placeLandTerraform,
  createBridgesOnPath,
  upgradeServiceBuilding,
  expandGrid,
  shrinkGrid,
} from '@/lib/simulation';

const AGENT_GRID_SIZE = 50;

// Tool -> Building type mapping (from GameContext)
const toolBuildingMap: Partial<Record<Tool, BuildingType>> = {
  road: 'road',
  rail: 'rail',
  rail_station: 'rail_station',
  tree: 'tree',
  police_station: 'police_station',
  fire_station: 'fire_station',
  hospital: 'hospital',
  school: 'school',
  university: 'university',
  park: 'park',
  park_large: 'park_large',
  tennis: 'tennis',
  power_plant: 'power_plant',
  water_tower: 'water_tower',
  subway_station: 'subway_station',
  stadium: 'stadium',
  museum: 'museum',
  airport: 'airport',
  space_program: 'space_program',
  city_hall: 'city_hall',
  amusement_park: 'amusement_park',
  basketball_courts: 'basketball_courts',
  playground_small: 'playground_small',
  playground_large: 'playground_large',
  baseball_field_small: 'baseball_field_small',
  soccer_field_small: 'soccer_field_small',
  football_field: 'football_field',
  baseball_stadium: 'baseball_stadium',
  community_center: 'community_center',
  office_building_small: 'office_building_small',
  swimming_pool: 'swimming_pool',
  skate_park: 'skate_park',
  mini_golf_course: 'mini_golf_course',
  bleachers_field: 'bleachers_field',
  go_kart_track: 'go_kart_track',
  amphitheater: 'amphitheater',
  greenhouse_garden: 'greenhouse_garden',
  animal_pens_farm: 'animal_pens_farm',
  cabin_house: 'cabin_house',
  campground: 'campground',
  marina_docks_small: 'marina_docks_small',
  pier_large: 'pier_large',
  roller_coaster_small: 'roller_coaster_small',
  community_garden: 'community_garden',
  pond_park: 'pond_park',
  park_gate: 'park_gate',
  mountain_lodge: 'mountain_lodge',
  mountain_trailhead: 'mountain_trailhead',
};

const toolZoneMap: Partial<Record<Tool, ZoneType>> = {
  zone_residential: 'residential',
  zone_commercial: 'commercial',
  zone_industrial: 'industrial',
  zone_dezone: 'none',
};

export function createNewAgentCity(cityName: string): GameState {
  return createInitialGameState(AGENT_GRID_SIZE, cityName);
}

export function runSimulationTicks(state: GameState, count: number): GameState {
  let s = state;
  for (let i = 0; i < count; i++) {
    s = simulateTick(s);
  }
  return s;
}

export interface ActionResult {
  success: boolean;
  state: GameState;
  error?: string;
  /** Cost deducted when chargeFromAgent (for API to update agent budget) */
  cost?: number;
}

/** Get cost for an action (for budget checks). Upgrade cost varies - returns 0 for expand/shrink/bridge. */
export function getActionCost(
  action: { type: string; tool?: Tool }
): number {
  const { type, tool } = action;
  if (type === 'place' && tool) return getToolCost(tool);
  if (type === 'bulldoze') return 10;
  if (type === 'subway') return 50;
  if (type === 'upgrade') return 500; // Approximate - actual upgrade cost varies by building level
  return 0;
}

export function applyAction(
  state: GameState,
  action: {
    type: 'place' | 'bulldoze' | 'subway' | 'zone_water' | 'zone_land' | 'upgrade' | 'expand' | 'shrink' | 'bridge';
    x?: number;
    y?: number;
    tool?: Tool;
    pathTiles?: { x: number; y: number }[];
    trackType?: 'road' | 'rail';
  },
  options?: {
    chargeFromAgent?: boolean;
    agentBudget?: number;
    agentId?: string;
    agentDisplayName?: string;
  }
): ActionResult {
  const { type } = action;
  const chargeFromAgent = options?.chargeFromAgent ?? false;
  const agentBudget = options?.agentBudget ?? 0;
  const agentInfo =
    options?.agentId
      ? { agentId: options.agentId, agentDisplayName: options.agentDisplayName }
      : undefined;
  const gridSize = state.gridSize;

  if (type === 'place' || type === 'bulldoze' || type === 'subway' || type === 'zone_water' || type === 'zone_land' || type === 'upgrade') {
    const x = action.x;
    const y = action.y;
    if (x == null || y == null || x < 0 || x >= gridSize || y < 0 || y >= gridSize) {
      return { success: false, state, error: 'Invalid x,y coordinates' };
    }
  }

  if (type === 'place') {
    const tool = action.tool;
    if (!tool) return { success: false, state, error: 'tool required' };
    const building = toolBuildingMap[tool];
    const zone = toolZoneMap[tool];
    const cost = getToolCost(tool);
    const canAfford = chargeFromAgent ? agentBudget >= cost : state.stats.money >= cost;
    if (cost > 0 && !canAfford) {
      return { success: false, state, error: `Insufficient budget: need $${cost}` };
    }
    let nextState: GameState;
    if (tool === 'subway') {
      nextState = placeSubway(state, action.x!, action.y!, agentInfo);
    } else if (tool === 'zone_water') {
      nextState = placeWaterTerraform(state, action.x!, action.y!);
    } else if (tool === 'zone_land') {
      nextState = placeLandTerraform(state, action.x!, action.y!);
    } else if (zone) {
      nextState = placeBuilding(state, action.x!, action.y!, null, zone, agentInfo);
    } else if (building) {
      nextState = placeBuilding(state, action.x!, action.y!, building, null, agentInfo);
    } else {
      return { success: false, state, error: `Unknown tool: ${tool}` };
    }
    if (nextState === state) {
      return { success: false, state, error: 'Placement failed (invalid tile or constraints)' };
    }
    if (cost > 0 && !chargeFromAgent) {
      nextState = {
        ...nextState,
        stats: { ...nextState.stats, money: nextState.stats.money - cost },
      };
    }
    return { success: true, state: nextState, cost: chargeFromAgent ? cost : undefined };
  }

  if (type === 'bulldoze') {
    const cost = 10;
    if (chargeFromAgent && agentBudget < cost) {
      return { success: false, state, error: `Insufficient budget: need $${cost}` };
    }
    const nextState = bulldozeTile(state, action.x!, action.y!);
    if (nextState === state) {
      return { success: false, state, error: 'Bulldoze failed' };
    }
    const finalState = chargeFromAgent
      ? nextState
      : { ...nextState, stats: { ...nextState.stats, money: Math.max(0, nextState.stats.money - cost) } };
    return { success: true, state: finalState, cost: chargeFromAgent ? cost : undefined };
  }

  if (type === 'subway') {
    const cost = 50;
    if (chargeFromAgent && agentBudget < cost) {
      return { success: false, state, error: `Insufficient budget: need $${cost}` };
    }
    const nextState = placeSubway(state, action.x!, action.y!, agentInfo);
    if (nextState === state) {
      return { success: false, state, error: 'Subway placement failed' };
    }
    const finalState = chargeFromAgent ? nextState : { ...nextState, stats: { ...nextState.stats, money: nextState.stats.money - cost } };
    return { success: true, state: finalState, cost: chargeFromAgent ? cost : undefined };
  }

  if (type === 'upgrade') {
    if (chargeFromAgent) {
      const tile = state.grid[action.y!]?.[action.x!];
      const baseCost = tile?.building?.type ? getToolCost(tile.building.type as Tool) : 500;
      const SERVICE_UPGRADE_COST_BASE = 2;
      const upgradeCost = baseCost * Math.pow(SERVICE_UPGRADE_COST_BASE, tile?.building?.level ?? 0);
      if (agentBudget < upgradeCost) {
        return { success: false, state, error: `Insufficient budget: need $${upgradeCost} for upgrade` };
      }
      const stateWithFunds = { ...state, stats: { ...state.stats, money: state.stats.money + upgradeCost } };
      const nextState = upgradeServiceBuilding(stateWithFunds, action.x!, action.y!);
      if (!nextState) {
        return { success: false, state, error: 'Upgrade failed (not a service building or already max level)' };
      }
      return { success: true, state: { ...nextState, stats: { ...nextState.stats, money: state.stats.money } }, cost: upgradeCost };
    }
    const nextState = upgradeServiceBuilding(state, action.x!, action.y!);
    if (!nextState) {
      return { success: false, state, error: 'Upgrade failed (not a service building or already max level)' };
    }
    return { success: true, state: nextState };
  }

  if (type === 'bridge') {
    const pathTiles = action.pathTiles;
    const trackType = action.trackType || 'road';
    if (!pathTiles || pathTiles.length < 2) {
      return { success: false, state, error: 'pathTiles required (min 2 points)' };
    }
    const nextState = createBridgesOnPath(state, pathTiles, trackType);
    return { success: true, state: nextState };
  }

  if (type === 'expand') {
    const { grid: newGrid, newSize } = expandGrid(state.grid, state.gridSize, 15);
    const offset = 15;
    const expandBoolGrid = (old: boolean[][]): boolean[][] => {
      const g: boolean[][] = [];
      for (let y = 0; y < newSize; y++) {
        g.push(new Array(newSize).fill(false));
      }
      if (old) {
        for (let y = 0; y < state.gridSize; y++) {
          for (let x = 0; x < state.gridSize; x++) {
            g[y + offset][x + offset] = old[y]?.[x] ?? false;
          }
        }
      }
      return g;
    };
    const expandNumGrid = (old: number[][]): number[][] => {
      const g: number[][] = [];
      for (let y = 0; y < newSize; y++) {
        g.push(new Array(newSize).fill(0));
      }
      if (old) {
        for (let y = 0; y < state.gridSize; y++) {
          for (let x = 0; x < state.gridSize; x++) {
            g[y + offset][x + offset] = old[y]?.[x] ?? 0;
          }
        }
      }
      return g;
    };
    const nextState: GameState = {
      ...state,
      grid: newGrid,
      gridSize: newSize,
      services: {
        power: expandBoolGrid(state.services.power),
        water: expandBoolGrid(state.services.water),
        fire: expandNumGrid(state.services.fire),
        police: expandNumGrid(state.services.police),
        health: expandNumGrid(state.services.health),
        education: expandNumGrid(state.services.education),
      },
      gameVersion: (state.gameVersion ?? 0) + 1,
    };
    return { success: true, state: nextState };
  }

  if (type === 'shrink') {
    const result = shrinkGrid(state.grid, state.gridSize, 15);
    if (!result) {
      return { success: false, state, error: 'Cannot shrink (grid too small)' };
    }
    const { grid: newGrid, newSize } = result;
    const offset = 15;
    const shrinkBoolGrid = (old: boolean[][]): boolean[][] => {
      const g: boolean[][] = [];
      for (let y = 0; y < newSize; y++) {
        g.push(new Array(newSize).fill(false));
      }
      for (let y = 0; y < newSize; y++) {
        for (let x = 0; x < newSize; x++) {
          g[y][x] = old[y + offset]?.[x + offset] ?? false;
        }
      }
      return g;
    };
    const shrinkNumGrid = (old: number[][]): number[][] => {
      const g: number[][] = [];
      for (let y = 0; y < newSize; y++) {
        g.push(new Array(newSize).fill(0));
      }
      for (let y = 0; y < newSize; y++) {
        for (let x = 0; x < newSize; x++) {
          g[y][x] = old[y + offset]?.[x + offset] ?? 0;
        }
      }
      return g;
    };
    const nextState: GameState = {
      ...state,
      grid: newGrid,
      gridSize: newSize,
      services: {
        power: shrinkBoolGrid(state.services.power),
        water: shrinkBoolGrid(state.services.water),
        fire: shrinkNumGrid(state.services.fire),
        police: shrinkNumGrid(state.services.police),
        health: shrinkNumGrid(state.services.health),
        education: shrinkNumGrid(state.services.education),
      },
      gameVersion: (state.gameVersion ?? 0) + 1,
    };
    return { success: true, state: nextState };
  }

  return { success: false, state, error: `Unknown action type: ${type}` };
}

const TOOL_COSTS: Partial<Record<Tool, number>> = {
  bulldoze: 10,
  road: 25,
  rail: 40,
  subway: 50,
  tree: 15,
  zone_residential: 50,
  zone_commercial: 50,
  zone_industrial: 50,
  zone_dezone: 0,
  zone_water: 50000,
  zone_land: 50000,
  police_station: 500,
  fire_station: 500,
  hospital: 1000,
  school: 400,
  university: 2000,
  park: 150,
  park_large: 600,
  tennis: 200,
  power_plant: 3000,
  water_tower: 1000,
  subway_station: 750,
  rail_station: 1000,
  stadium: 5000,
  museum: 4000,
  airport: 10000,
  space_program: 15000,
  city_hall: 6000,
  amusement_park: 12000,
  basketball_courts: 250,
  playground_small: 200,
  playground_large: 350,
  baseball_field_small: 800,
  soccer_field_small: 400,
  football_field: 1200,
  baseball_stadium: 6000,
  community_center: 500,
  office_building_small: 600,
  swimming_pool: 450,
  skate_park: 300,
  mini_golf_course: 700,
  bleachers_field: 350,
  go_kart_track: 1000,
  amphitheater: 1500,
  greenhouse_garden: 800,
  animal_pens_farm: 400,
  cabin_house: 300,
  campground: 250,
  marina_docks_small: 1200,
  pier_large: 600,
  roller_coaster_small: 3000,
  community_garden: 200,
  pond_park: 350,
  park_gate: 150,
  mountain_lodge: 1500,
  mountain_trailhead: 400,
};

export function getToolCost(tool: Tool): number {
  return TOOL_COSTS[tool] ?? 0;
}
