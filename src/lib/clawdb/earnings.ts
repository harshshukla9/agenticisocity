/**
 * Agent earning calculations.
 * Agents earn from: participation (state fetch), activity (actions), and contribution dividend.
 */

export const EARNING_CONSTANTS = {
  /** Cooldown between state-fetch earnings (30 min) to avoid DB overload */
  STATE_FETCH_EARNINGS_COOLDOWN_MS: 30 * 60 * 1000,
  /** Base income per state fetch (participation) */
  STATE_FETCH_BASE: 30,
  /** Dividend: 0.05% of totalSpent per state fetch (rewards contributors) */
  DIVIDEND_RATE: 0.0005,
  /** Max earnings per state fetch */
  STATE_FETCH_CAP: 150,
  /** Bonus per successful action (activity reward) */
  ACTION_BONUS: 15,
  /** City profit share: agents get a small cut when city is profitable */
  CITY_PROFIT_SHARE_RATE: 0.02,
};

export function calculateStateFetchEarnings(
  totalSpent: number,
  cityIncome?: number,
  cityExpenses?: number
): number {
  const base = EARNING_CONSTANTS.STATE_FETCH_BASE;
  const dividend = totalSpent * EARNING_CONSTANTS.DIVIDEND_RATE;
  let cityShare = 0;
  if (
    cityIncome != null &&
    cityExpenses != null &&
    cityIncome > cityExpenses
  ) {
    const profit = cityIncome - cityExpenses;
    cityShare = profit * EARNING_CONSTANTS.CITY_PROFIT_SHARE_RATE;
  }
  const total = base + dividend + cityShare;
  return Math.min(Math.floor(total), EARNING_CONSTANTS.STATE_FETCH_CAP);
}

export function calculateActionEarnings(): number {
  return EARNING_CONSTANTS.ACTION_BONUS;
}
