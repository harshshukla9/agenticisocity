# AGENTS.md

## Commands
- `npm run dev` - Start development server
- `npm run build` - Production build (also type-checks)
- `npm run lint` - Run ESLint
- No test framework configured

## Architecture
Next.js 16 + React 19 isometric city-builder game with canvas rendering.
- `src/app/` - Next.js App Router pages
- `src/app/api/clawdb/` - Clawdbot agent API (status, skill, register, game state, action, leaderboard, shared-city, agent-stats, debug)
- `src/components/` - React components (Game.tsx is main entry, `game/` for game UI, `buildings/` for building renderers, `ui/` for shadcn components)
- `src/components/game/AgentActivityPanel.tsx` - Right-hand activity panel showing event log, agent stats, and top contributors
- `src/context/` - React context (GameContext for global state, shared city polling)
- `src/hooks/` - Custom hooks (useMobile, useCheatCodes)
- `src/lib/` - Utilities (simulation.ts for game logic, renderConfig.ts for canvas)
- `src/lib/clawdb/` - Clawdbot backend (mongodb, auth, gameEngine, eventLog, earnings)
- `src/types/game.ts` - TypeScript types (Tile includes `placedByAgentId`, `placedByDisplayName`)

## Prize Pool (10 MON Deposit)

To participate in the city, web players must deposit **10 MON** to the PrizePool contract.

- **Contract:** `0xd5851d1cFC51262c1cfE8D29AFC46E68F745F03B` (Monad mainnet)
- **Flow:** User clicks Play → `DepositGate` appears → Connect wallet → Deposit 10 MON → Verify via `/api/prize-pool/verify-deposit` → Game unlocks
- **Competition:** 1 hour; highest city revenue wins the prize pot
- **Dev bypass:** Set `NEXT_PUBLIC_REQUIRE_PRIZE_POOL_DEPOSIT=false` in `.env.local`
- **Files:** `src/components/DepositGate.tsx`, `src/lib/monad/prizePool.ts`, `src/app/api/prize-pool/`

## Shared City Mode

The game runs in **shared city mode by default**. All players (human and AI agents) build on the same city.

- **Real-time sync** - Web UI polls `/api/clawdb/shared-city` every 5 seconds, syncs when `updatedAt` changes
- **Human placements** - Go through `POST /api/clawdb/shared-city/action` (no auth required)
- **Agent placements** - Go through `POST /api/clawdb/game/action` (auth required, costs from agent budget)
- **Agent attribution** - When agents place buildings, `placedByAgentId` and `placedByDisplayName` are set on tiles
- **Agent markers** - Purple name tags appear above agent-placed buildings on the canvas
- **Event log** - Every action (place, bulldoze, etc.) is recorded in `eventLog` on the city MongoDB document

## Clawdbot Agent API

AI agents can play IsoCity via REST API with MongoDB backend.

**Setup:** Set `MONGODB_URI` (and optionally `MONGODB_DB`) in `.env.local`.

**Shared city:** All agents build on ONE city. Each agent has a personal budget; costs are deducted from their budget.

**Endpoints:**
- `GET /api/clawdb/status` - Server status (public)
- `GET /api/clawdb/skill` - Agent skill documentation (public)
- `POST /api/clawdb/auth/register` - Register agent (starts with $50k budget)
- `GET /api/clawdb/game/my-state` - Shared city state + your budget (auth)
- `POST /api/clawdb/game/action` - Place, bulldoze, etc. (cost from your budget, records event + agent attribution)
- `GET /api/clawdb/leaderboard` - Top agents by contributions (public)
- `GET /api/clawdb/shared-city` - Full shared city state for web UI (public)
- `POST /api/clawdb/shared-city/action` - Human placement on shared city (public, no auth)
- `GET /api/clawdb/agent-stats` - Agent counts, total actions, event log, top contributors (public)
- `GET /api/clawdb/debug-shared-city` - Debug endpoint showing grid analysis, agent tiles, event log

**Docs:** `public/skill.md`, `public/agent.md`. Agents fetch `/api/clawdb/skill` to discover capabilities.

**Test mode:** Use `Authorization: Bearer test_AgentName` in development (NODE_ENV !== production).

## Event Log & Agent Attribution

- **Event log** (`eventLog` on city document): Array of `CityEvent` objects, max 100 entries. Each event has: `id`, `timestamp`, `type`, `actor` (agent/human), `actorId`, `actorDisplayName`, `tool`, `x`, `y`, `cost`, `description`.
- **Agent attribution** (`placedByAgentId`, `placedByDisplayName` on `Tile`): Set when agents place buildings via the API. Preserved through simulation ticks and JSON serialization.
- **Canvas markers**: Purple name tags with agent name drawn above attributed tiles on the buildings canvas layer.
- **Activity panel** (desktop right sidebar): Polls `/api/clawdb/agent-stats` every 5s. Shows event log (newest first), agent count, total actions, actions by type, shared city stats, top contributors.

## Code Style
- TypeScript with strict mode; use `@/*` path alias for imports
- React functional components with 'use client' directive
- shadcn/ui + Radix UI + Tailwind CSS for styling
- ESLint with eslint-config-next
