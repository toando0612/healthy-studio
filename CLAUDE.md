# Healthy Studio

Local-only macOS app that helps produce short videos about nutrition, fitness and healthy lifestyle (personal brand). MVP first. Talk to the owner in Vietnamese; code, naming and comments in English.

## Tech stack
- Node.js 24 LTS (`.nvmrc`), npm workspaces, TypeScript strict, ESM everywhere.
- `apps/web`: React 19 + Vite + Tailwind CSS v4.
- `apps/server`: Express 5 (dev via `tsx watch`, build via `tsc`).
- `packages/shared`: **type-only** contracts shared by web and server. Always `import type` from `@healthy-studio/shared`; never put runtime code there.
- Video processing: FFmpeg/FFprobe via `child_process` (paths overridable with `FFMPEG_PATH` / `FFPROBE_PATH`).
- Storage: local file system (`storage/`, gitignored). SQLite only when it becomes truly necessary.

## Architecture rules
- Backend is organized by feature: `apps/server/src/modules/<feature>/` with `<feature>.routes.ts`, `.controller.ts`, `.service.ts`. Mount routes in `app.ts` under `/api`.
- Controllers handle HTTP only; services hold logic; cross-feature helpers go in `src/lib/`.
- Every API request/response type lives in `packages/shared/src/types/` and is re-exported from `index.ts`.
- Frontend calls the API only through `apps/web/src/lib/api.ts`, using relative `/api/...` URLs.
- Everything binds to `127.0.0.1`. Dev: web :5173 proxies `/api` to server :4000. Production: Express serves `apps/web/dist` + API on :4000.
- Expensive environment checks (e.g. FFmpeg) run once at startup and are cached.
- Keep it Electron-friendly: no assumptions about cloud, auth, or remote hosts.

## Scope & anti over-engineering
- Out of scope unless explicitly requested: auth, cloud, Docker, subscriptions, deployment, telemetry.
- Do not add dependencies, abstraction layers (DI, repositories, generic base classes) or features before they are needed. Prefer Node/Express built-ins.
- Implement only what the current phase asks for; propose a plan and wait for approval before big changes.

## Commands
- `npm run dev` · `npm run typecheck` · `npm run build` · `npm start`
- Before finishing any change: `npm run typecheck && npm run build` must pass.
