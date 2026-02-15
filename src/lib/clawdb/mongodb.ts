/**
 * MongoDB connection and helpers for Clawdbot agent backend.
 * Used by IsoCity agent API routes.
 */

import { MongoClient, Db } from 'mongodb';

const MONGODB_URI = process.env.MONGODB_URI || '';
const DB_NAME = process.env.MONGODB_DB || 'isometric_city';

let cachedClient: MongoClient | null = null;
let cachedDb: Db | null = null;

export async function connectToDatabase(): Promise<Db | null> {
  if (!MONGODB_URI) {
    return null;
  }
  if (cachedDb) {
    return cachedDb;
  }
  try {
    const client = await MongoClient.connect(MONGODB_URI);
    cachedClient = client;
    cachedDb = client.db(DB_NAME);
    await ensureIndexes(cachedDb);
    return cachedDb;
  } catch (e) {
    console.error('MongoDB connection error:', e);
    return null;
  }
}

export function getDb(): Db | null {
  return cachedDb;
}

export async function closeConnection(): Promise<void> {
  if (cachedClient) {
    await cachedClient.close();
    cachedClient = null;
    cachedDb = null;
  }
}

// Collection names
export const COLLECTIONS = {
  AGENTS: 'agents',
  CITIES: 'cities',
  SHARED_CITY: 'shared_city',
  LEADERBOARD: 'leaderboard_snapshots',
  VERIFIED_PAYMENTS: 'verified_payments',
  PLAYER_BALANCES: 'player_balances',
  COMPETITIONS: 'competitions',
  PRIZE_POOL_DEPOSITS: 'prize_pool_deposits', // wallet -> playerId, txHash for verified deposits
} as const;

// Shared city document ID - one city for all agents
export const SHARED_CITY_ID = 'global';

/** Ensure indexes for scale (many agents). Call after connect. */
export async function ensureIndexes(db: Db): Promise<void> {
  try {
    await db.collection(COLLECTIONS.AGENTS).createIndexes([
      { key: { agentId: 1 }, unique: true },
      { key: { apiKey: 1 }, unique: true },
      { key: { lastActiveAt: -1 } },
    ]);
    await db.collection(COLLECTIONS.CITIES).createIndex({ id: 1 }, { unique: true });
    await db.collection(COLLECTIONS.VERIFIED_PAYMENTS).createIndex({ txHash: 1 }, { unique: true });
    await db.collection(COLLECTIONS.PLAYER_BALANCES).createIndex({ playerId: 1 }, { unique: true });
    await db.collection(COLLECTIONS.COMPETITIONS).createIndexes([
      { key: { status: 1, endAt: 1 } },
      { key: { 'entries.agentId': 1 } },
      { key: { 'entries.playerId': 1 } },
    ]);
    await db.collection(COLLECTIONS.PRIZE_POOL_DEPOSITS).createIndex({ walletAddress: 1 }, { unique: true });
  } catch (e) {
    console.warn('Index creation warning (may already exist):', e);
  }
}
