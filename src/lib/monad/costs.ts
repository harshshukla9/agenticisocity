/**
 * Building costs in MON (reduced from dollar costs).
 * Uses same conversion as config: $1 = 0.02 MON, min 0.1 MON.
 */

import type { Tool } from '@/types/game';
import { getToolCost } from '@/lib/clawdb/gameEngine';
import { dollarToMon } from './config';

export function getToolCostMon(tool: Tool): number {
  const dollarCost = getToolCost(tool);
  return dollarToMon(dollarCost);
}

/** Bulldoze and upgrade have fixed costs */
export function getActionCostMon(
  type: 'place' | 'bulldoze' | 'subway' | 'upgrade',
  tool?: Tool
): number {
  if (type === 'place' && tool) return getToolCostMon(tool);
  if (type === 'bulldoze') return dollarToMon(10);
  if (type === 'subway') return dollarToMon(50);
  if (type === 'upgrade') return dollarToMon(500);
  return 0;
}
