# Healthy Studio

Local-only macOS app that helps produce short videos about nutrition, fitness and healthy lifestyle (personal brand). MVP first. Talk to the owner in Vietnamese; code, naming and comments in English.

## Tech stack
- Node.js 24 LTS (`.nvmrc`), npm workspaces, TypeScript strict, ESM everywhere.
- `apps/web`: React 19 + Vite + Tailwind CSS v4.
- `apps/server`: Express 5 (dev via `tsx watch`, build via `tsc`).
- `packages/shared`: **type-only** contracts shared by web and server. Always `import type` from `@healthy-studio/shared`; never put runtime code there.
- Video processing: FFmpeg/FFprobe via `child_process` (paths overridable with `FFMPEG_PATH` / `FFPROBE_PATH`).
- Storage: local file system (`storage/`, gitignored, override with `STORAGE_DIR`). SQLite only when it becomes truly necessary.

## Architecture rules
- Backend is organized by feature: `apps/server/src/modules/<feature>/` with `<feature>.routes.ts`, `.controller.ts`, `.service.ts`. Mount routes in `app.ts` under `/api`.
- Controllers handle HTTP only; services hold logic; cross-feature helpers go in `src/lib/`.
- Every API request/response type lives in `packages/shared/src/types/` and is re-exported from `index.ts`.
- API errors always use `ApiErrorResponse` (`{ error: { code, message } }`); throw `HttpError` from `src/lib/http-error.ts`.
- Frontend calls the API only through `apps/web/src/lib/api.ts`, using relative `/api/...` URLs.
- Frontend layout: `src/components/` for generic UI (Button, Dialog, ConfirmDialog, StateViews, icons), `src/features/<feature>/` for feature UI + hooks. Local state + custom hooks; no router or global store yet.
- Everything binds to `127.0.0.1`. Dev: web :5173 proxies `/api` to server :4000. Production: Express serves `apps/web/dist` + API on :4000.
- Expensive environment checks (e.g. FFmpeg) run once at startup and are cached.
- Keep it Electron-friendly: no assumptions about cloud, auth, or remote hosts.

## Media module (Phase 2)
- Layout: `storage/media/<uuid>/{original.mp4|mov, metadata.json, poster.jpg}`; in-progress imports live in `storage/tmp/<uuid>/` and are moved in with one `rename`. `storage/tmp` is wiped on startup.
- `metadata.json` = `MediaAsset` + `schemaVersion`; loaded into an in-memory Map at startup (no DB).
- Upload is the raw request body (`POST /api/media`, `X-File-Name` URI-encoded), streamed to disk, never buffered. Default limit 2 GiB (`MEDIA_MAX_UPLOAD_MB`). On overflow the request is drained, not destroyed, so a 413 can still be sent.
- The backend is the single source of truth for upload rules: `GET /api/media/upload-config`. Never hardcode limits/extensions in the frontend (`features/media/upload-rules.ts` + `useUploadConfig`).
- `server.requestTimeout` comes from `REQUEST_TIMEOUT_MINUTES` (default 60) so multi-GiB uploads are not cut off. Free disk space is checked before writing (507 `INSUFFICIENT_STORAGE`).
- Only UUIDs validated by `isValidMediaId` may become paths; `originalName` is display-only.
- Originals are never modified. FFprobe validates (format list contains mov/mp4 + a real video stream); thumbnail via FFmpeg is best-effort.
- Preserve HEVC/HDR/rotation metadata; no transcoding/proxies yet. Browser playback support is decided by real `<video>` events, `canPlayType` is only a hint.

## Scope & anti over-engineering
- Out of scope unless explicitly requested: auth, cloud, Docker, subscriptions, deployment, telemetry.
- Do not add dependencies, abstraction layers (DI, repositories, generic base classes) or features before they are needed. Prefer Node/Express built-ins.
- Implement only what the current phase asks for; propose a plan and wait for approval before big changes.

## Commands
- `npm run dev` · `npm test` · `npm run typecheck` · `npm run build` · `npm start`
- Before finishing any change: `npm test && npm run typecheck && npm run build` must pass.

## Tests
- `apps/server/test/*.test.ts`, Node built-in `node:test` run via `tsx --test`; no test framework, no extra deps.
- Black-box: each suite spawns the real server (`PORT=0`, temporary `STORAGE_DIR` from `makeTempDir`) and talks HTTP. Fixtures are generated with FFmpeg at runtime (see `test/helpers.ts`).
- Never point tests or ad-hoc scripts at the real `storage/` or at port 4000/5173 (the owner may have a dev server running there).
- New backend behavior needs a regression test in the matching suite.
