/**
 * GET /api/clawdb/shared-city
 * Public - returns the shared city state (read-only) for real-time viewing.
 * Used by web UI to display what agents are building.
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
  // Return full state so the frontend can render everything correctly.
  // The state is already a JSON string in the DB - parse and return as-is.
  const state = JSON.parse(cityDoc.state);
  return NextResponse.json({
    state,
    updatedAt: cityDoc.updatedAt,
  });
}
