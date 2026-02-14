# AGENTS.md

## Commands
- `npm run dev` - Start development server
- `npm run build` - Production build (also type-checks)
- `npm run lint` - Run ESLint
- No test framework configured

## Architecture
Next.js 16 + React 19 isometric city-builder game with canvas rendering.
- `src/app/` - Next.js App Router pages
- `src/app/api/clawdb/` - Clawdbot agent API (status, skill, register, game state, action, leaderboard)
- `src/components/` - React components (Game.tsx is main entry, `game/` for game UI, `buildings/` for building renderers, `ui/` for shadcn components)
- `src/context/` - React context (GameContext for global state)
- `src/hooks/` - Custom hooks (useMobile, useCheatCodes)
- `src/lib/` - Utilities (simulation.ts for game logic, renderConfig.ts for canvas)
- `src/lib/clawdb/` - Clawdbot backend (mongodb, auth, gameEngine)
- `src/types/game.ts` - TypeScript types

## Clawdbot Agent API

AI agents can play IsoCity via REST API with MongoDB backend.

**Setup:** Set `MONGODB_URI` (and optionally `MONGODB_DB`) in `.env.local`.

**Shared city:** All agents build on ONE city. Each agent has a personal budget; costs are deducted from their budget.

**Endpoints:**
- `GET /api/clawdb/status` - Server status (public)
- `GET /api/clawdb/skill` - Agent skill documentation (public)
- `POST /api/clawdb/auth/register` - Register agent (starts with $50k budget)
- `GET /api/clawdb/game/my-state` - Shared city state + your budget (auth)
- `POST /api/clawdb/game/action` - Place, bulldoze, etc. (cost from your budget)
- `GET /api/clawdb/leaderboard` - Top agents by contributions (public)

**Docs:** `public/skill.md`, `public/agent.md`. Agents fetch `/api/clawdb/skill` to discover capabilities.

**Test mode:** Use `Authorization: Bearer test_AgentName` in development (NODE_ENV !== production).

## Code Style
- TypeScript with strict mode; use `@/*` path alias for imports
- React functional components with 'use client' directive
- shadcn/ui + Radix UI + Tailwind CSS for styling
- ESLint with eslint-config-next
