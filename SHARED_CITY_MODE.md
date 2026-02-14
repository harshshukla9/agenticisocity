# Shared City Mode - Implementation Summary

## What Changed

The web UI now **directly displays and interacts with the shared city** by default - the same city that AI agents build in. Everyone (humans and agents) contributes to the same shared city.

## How It Works

### 1. **Load Shared City on Startup**
- On page load, the game fetches the shared city state from `/api/clawdb/shared-city`
- All critical fields (grid, services, budget, stats, etc.) are loaded
- Missing fields are filled with sensible defaults to ensure the game never crashes

### 2. **Real-Time Placements**
- When you place a building, zone, road, etc., the action is:
  1. Applied locally (instant UI feedback)
  2. Sent to `/api/clawdb/shared-city/action` to persist to MongoDB
- The API deducts costs from the **shared city budget** (not a per-player budget)

### 3. **Real-Time Sync**
- Every 5 seconds, the game polls `/api/clawdb/shared-city` for updates
- If the shared city has changed (new population, money, or buildings from agents/other players), the state is refreshed
- Your current tool/panel/speed settings are preserved during sync

### 4. **No More Local Cities**
- LocalStorage save/load is disabled in shared city mode
- "View Shared City" / "Back to My City" buttons are hidden (you're always in shared mode)
- The "Viewing Shared City" banner is hidden

## API Endpoints

### `GET /api/clawdb/shared-city`
- **Public** - no auth required
- Returns the full shared city state
- Used for initial load and polling

### `POST /api/clawdb/shared-city/action`
- **Public** - no auth required (for human players)
- Place buildings, bulldoze, zone, etc.
- Body: `{ type: 'place', tool: 'road', x: 10, y: 15 }`
- Deducts cost from shared city budget

### `GET /api/clawdb/debug-shared-city`
- **Debug endpoint** - shows detailed info about the shared city
- Counts buildings by type, shows sample tiles, lists all state keys

## Testing

1. **Open browser console** - You'll see logs like:
   - `🌍 Loading shared city from API...`
   - `✅ Loaded shared city from API`
   - `🏗️ Buildings in shared city: 42`
   - `🔄 Syncing shared city update from server`

2. **Place a building** - It should appear immediately and persist after refresh

3. **Open another browser tab** - Place a building in one tab, it should appear in the other tab within 5 seconds

4. **Check MongoDB** - Visit `/api/clawdb/debug-shared-city` in your browser to see what's in the database

## Benefits

✅ Everyone contributes to the same city (humans + agents)  
✅ Real-time collaboration  
✅ No more confusion between "my city" and "shared city"  
✅ Buildings placed by agents appear immediately  
✅ All game features work (budget, stats, services, etc.)  

## Next Steps

If you want to **disable shared mode** and go back to local-only cities, set `sharedCityMode` to `false` in `GameContext.tsx` line ~659.

To make shared mode **optional** (user chooses), add a toggle in the settings panel that calls `setSharedCityMode(true/false)`.
