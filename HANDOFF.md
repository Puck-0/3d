# HANDOFF: read this first (for a new Claude chat or any developer)

**How to use:** upload the project zip (or this folder) to a new chat and say: "Read HANDOFF.md and docs/PLAN.md, then continue from the Next steps."

## Who the owner is and how to work with them
- Writes in **Arabic**: reply in Arabic (keep code and file names in English).
- Works **from an Android phone only**: replies must be short and readable on a small screen. Deliver work as a **zip** they download and
  upload to GitHub; the APK is built by GitHub Actions (same flow as their other app, *Margins*). They cannot run Python/Node locally.
- Wants a strong technical foundation like Margins: tests, CI, docs, handoff notes, honest reporting of what was and was not tested.
- Be honest: never say something works if it was not run. Say what could not be tested (no Android SDK or Meshy key in the chat sandbox).

## What this project is
See `docs/PLAN.md` (requirements, rules, stage table). Short version: photos -> Meshy -> textured 3D model -> viewer/export.

## State at the end of Stage 0
Done and verified in the chat sandbox:
- Backend: `pytest` 24 tests pass (upload validation, project API, duplicate/parallel generation guards, Meshy payload building with a
  mocked HTTP transport, error mapping, task runner: failure, retry limit, timeout, asset download, failed download).
- Web: `npm run typecheck`, `npm test` (7 tests), `npm run build` pass.
- Capacitor: `npx cap add android` + icon generation + `scripts/patch-android.py` ran successfully (version code, fixed key, keyboard resize).

NOT verified (do not claim otherwise):
- The GitHub Actions workflows have never run. The Gradle APK build was not executed (no Android SDK in the sandbox). First thing to check is the
  Actions log after the owner uploads the repo; fix any failure there.
- No real Meshy call was ever made (needs a paid-plan API key; Meshy's free plan cannot use the API).
- The 3D viewer has never loaded a real GLB. Lighting presets load HDR files from a CDN (needs internet).
- Mobile layout was not seen on a real device.
- Meshy task status names other than PENDING/SUCCEEDED are assumed from the v1 docs (IN_PROGRESS, FAILED, CANCELED); unknown values are treated as running.
- Docker image was not built.

Earlier incident: the first build opened as a black screen on the owner's phone because assets used absolute paths. Fixed with `base: "./"`.

## Known limits / risks
- No authentication: anyone with the backend URL can spend Meshy credits. Do not advertise the URL before Stage 3.
- Phone cannot reach a plain-HTTP backend (APK blocks it); the backend must be HTTPS and have a persistent disk.
- Meshy docs change: `meshy-7` stops being usable as a *mesh* model on Dec 31, 2026 (still valid as `texture_model`). Re-read https://docs.meshy.ai/api/v2/ before Stage 1.
- Credits/prices are never hardcoded; only `consumed_credits` returned by Meshy is shown.

## Next steps (Stage 1)
1. Ask the owner for: the GitHub Actions result (green/red + error text) and whether a backend host and Meshy key exist.
2. Fix the APK workflow if it failed. Add a `GET /api/projects/{id}/export` stub only when Stage 2 starts.
3. Run one real generation with the owner's key (1 image, then 2-3 images). Fix field/status mismatches against the real responses and update the mocked tests to match.
4. Verify the viewer with the real GLB (textures, PBR, wireframe, fit, touch). Fix issues; add an offline lighting fallback if the CDN HDR fails.
5. Local-first cache on the phone (IndexedDB via `idb`, as Margins does) so projects open without the server; generation stays online.
6. Update `docs/PLAN.md` stage table and this file at the end of the stage.

## Commands
Backend: `cd backend && pip install -r requirements-dev.txt && pytest -q` · run: `uvicorn app.main:app --reload`
Web: `cd apps/web && npm install && npm run typecheck && npm test && npm run build`
Key files: `backend/app/providers/meshy.py` (API mapping), `backend/app/runner.py` (task tracking), `backend/app/main.py` (routes),
`apps/web/src/components/Studio.tsx` (workspace), `Viewport.tsx` (3D), `.github/workflows/build-apk.yml`.

## Stage log
- Stage 0 (this commit): monorepo, Capacitor + CI APK build, fixed key, icons, 31 tests, docs, Dockerfile.
- Phase 1 (before Stage 0): upload/project/generation backend, Meshy provider, UI skeleton.
