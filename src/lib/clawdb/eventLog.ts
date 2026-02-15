/**
 * City event log - stored on the city document in MongoDB.
 * Records every action (place, bulldoze, etc.) for display in the UI.
 */

import type { Tool } from '@/types/game';

export interface CityEvent {
  id: string;
  timestamp: string; // ISO string
  type: 'place' | 'bulldoze' | 'subway' | 'zone_water' | 'zone_land' | 'upgrade' | 'expand' | 'shrink' | 'bridge';
  actor: 'agent' | 'human';
  actorId?: string;
  actorDisplayName?: string;
  tool?: Tool;
  x?: number;
  y?: number;
  cost?: number;
  description: string;
}

const TOOL_LABELS: Record<string, string> = {
  road: 'road',
  rail: 'rail',
  rail_station: 'rail station',
  tree: 'tree',
  police_station: 'police station',
  fire_station: 'fire station',
  hospital: 'hospital',
  school: 'school',
  university: 'university',
  park: 'park',
  park_large: 'large park',
  tennis: 'tennis court',
  power_plant: 'power plant',
  water_tower: 'water tower',
  subway_station: 'subway station',
  stadium: 'stadium',
  museum: 'museum',
  airport: 'airport',
  space_program: 'space program',
  city_hall: 'city hall',
  amusement_park: 'amusement park',
  basketball_courts: 'basketball courts',
  playground_small: 'playground',
  playground_large: 'large playground',
  baseball_field_small: 'baseball field',
  soccer_field_small: 'soccer field',
  football_field: 'football field',
  baseball_stadium: 'baseball stadium',
  community_center: 'community center',
  office_building_small: 'office',
  swimming_pool: 'swimming pool',
  skate_park: 'skate park',
  mini_golf_course: 'mini golf',
  bleachers_field: 'bleachers',
  go_kart_track: 'go-kart track',
  amphitheater: 'amphitheater',
  greenhouse_garden: 'greenhouse',
  animal_pens_farm: 'animal pens',
  cabin_house: 'cabin',
  campground: 'campground',
  marina_docks_small: 'marina',
  pier_large: 'pier',
  roller_coaster_small: 'roller coaster',
  community_garden: 'community garden',
  pond_park: 'pond park',
  park_gate: 'park gate',
  mountain_lodge: 'mountain lodge',
  mountain_trailhead: 'trailhead',
  zone_residential: 'residential zone',
  zone_commercial: 'commercial zone',
  zone_industrial: 'industrial zone',
};

const ACTION_TYPE_LABELS: Record<string, string> = {
  place: 'placed',
  bulldoze: 'bulldozed',
  subway: 'placed subway',
  zone_water: 'terraformed water',
  zone_land: 'terraformed land',
  upgrade: 'upgraded',
  expand: 'expanded city',
  shrink: 'shrunk city',
  bridge: 'built bridge',
};

export function createCityEvent(params: {
  type: CityEvent['type'];
  actor: 'agent' | 'human';
  actorId?: string;
  actorDisplayName?: string;
  tool?: Tool;
  x?: number;
  y?: number;
  cost?: number;
}): CityEvent {
  const { type, actor, actorId, actorDisplayName, tool, x, y, cost } = params;
  const who = actor === 'agent' ? (actorDisplayName || actorId || 'Agent') : 'Human';
  let description: string;
  if (type === 'place' && tool) {
    const label = TOOL_LABELS[tool] ?? tool?.replace(/_/g, ' ') ?? 'building';
    description = x !== undefined && y !== undefined
      ? `${who} placed ${label} at (${x}, ${y})`
      : `${who} placed ${label}`;
  } else if (type === 'bulldoze') {
    description = x !== undefined && y !== undefined
      ? `${who} bulldozed at (${x}, ${y})`
      : `${who} bulldozed`;
  } else if (type === 'subway') {
    description = x !== undefined && y !== undefined
      ? `${who} placed subway at (${x}, ${y})`
      : `${who} placed subway`;
  } else if (type === 'zone_water') {
    description = x !== undefined && y !== undefined
      ? `${who} terraformed water at (${x}, ${y})`
      : `${who} terraformed water`;
  } else if (type === 'zone_land') {
    description = x !== undefined && y !== undefined
      ? `${who} terraformed land at (${x}, ${y})`
      : `${who} terraformed land`;
  } else if (type === 'upgrade') {
    description = x !== undefined && y !== undefined
      ? `${who} upgraded at (${x}, ${y})`
      : `${who} upgraded building`;
  } else if (type === 'bridge') {
    description = `${who} built bridge`;
  } else {
    const label = ACTION_TYPE_LABELS[type] ?? type;
    description = `${who} ${label}`;
  }
  if (cost !== undefined && cost > 0) {
    description += ` ($${cost})`;
  }
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    timestamp: new Date().toISOString(),
    type,
    actor,
    actorId,
    actorDisplayName,
    tool,
    x,
    y,
    cost,
    description,
  };
}

/** Max events to keep in the log */
export const MAX_EVENT_LOG_SIZE = 100;
