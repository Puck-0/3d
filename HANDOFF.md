> **المسار الجديد (محرر النمذجة): اقرأ [`NEXT_CHAT.md`](NEXT_CHAT.md) أولًا.**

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

## Owner update (2026-12-06): go 100% free
The owner confirmed the APK builds and installs (screenshot showed the app running and the expected "Cannot reach the backend" message).
They then said they want a **fully free solution for personal use**. Their search AI answered the research questions: saved in
`docs/FREE_STACK_RESEARCH.md` (unverified; re-check). Their Claude subscription is ending, so this is a handover to a new chat.
They have **no Meshy key and no backend host yet**.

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

## Stage 1 progress (2026-12-06, second chat)
Owner confirmed architecture option 1 (app -> free FastAPI host -> HF Space -> Cloudflare R2) and pasted the Space's real "Use via API" text.
Done: `backend/app/providers/hf_space.py` (`HfSpaceProvider`, Space `tencent/Hunyuan3D-2.1`, endpoint `/generation_all`, params copied from the
owner's paste), `PROVIDER`/`HF_TOKEN`/`HF_SPACE`/`HF_API_NAME` settings, `get_provider()` selection, runner copies `file://` outputs,
8 new mocked tests in `tests/test_hf_space.py` (pass), app message now says to enter the address in Settings.
Verified facts: Space is "Running on Zero"; default app takes ONE image (mv fields only used with a multi-view model path) -> only the front image is sent;
license header says Tencent non-commercial (personal use only). TRELLIS.2 needs a gr.State between two steps (hard via API); SF3D Space had 401 errors (2025).
NOT verified: no real call to the Space was made (sandbox has no network/GPU token); output tuple order (white OBJ, textured GLB, html, stats, seed) is
from reading the Space's gradio_app.py, so `pick_glb` takes the last .glb; gradio_client `token=` vs `hf_token=` argument (code tries both);
the full backend suite and web tests were NOT re-run in this chat (httpx/fastapi/node packages unavailable offline), only tests/test_hf_space.py.
Restart limit: HF jobs live in memory, so a backend restart loses a running job (reported honestly as failed).
Still TODO in Stage 1: R2 storage (free Render has no disk), free host walkthrough, first real generation, viewer check with real GLB.

## Next steps (Stage 1, free pipeline) - original list; steps 1-3 and 6 are done
1. Read `docs/FREE_STACK_RESEARCH.md` and `docs/PLAN.md`. Tell the owner (in Arabic, short) that you will follow the recommended architecture:
   Capacitor app -> free FastAPI host (Render free, or Cloud Run) -> public Hugging Face Space (TRELLIS.2 / Hunyuan3D / SF3D) via `gradio_client`
   -> files in Cloudflare R2 or Supabase Storage. Ask ONE question: do they accept it, or prefer another option from the research
   (e.g. Termux + Cloudflare Tunnel)? Do not start storage/host work before they answer.
2. Search the web yourself for the CURRENT state of candidate Spaces (running? multi-view? API page? license?). Open each Space's "Use via API"
   page and copy the real endpoint names/parameters. Never guess them. Ask the owner for a Hugging Face account token if the quota needs it
   (it goes into the backend's environment variables, never into the app).
3. Implement `HfSpaceProvider` next to `MeshyProvider` (`backend/app/providers/`), register it in `get_provider()`, add a setting to choose the
   provider, and write mocked tests like `backend/tests/test_meshy.py`. Gradio calls are queued jobs, not task ids: wrap them so `runner.py` still works.
4. Storage: free Render has no disk. Move project files to R2 (S3 API) or Supabase Storage behind `backend/app/store.py` / a file-storage interface; keep the tests passing.
5. Walk the owner through free hosting step by step (phone only). Then run one real generation, fix mismatches, verify the viewer with the real GLB.
6. Replace the app's "Start it with: uvicorn app.main:app" message with "Enter the backend address in Settings" (apps/web/src/components/Studio.tsx).
7. Update this file, `docs/PLAN.md` and add the new env vars to `.env.example` at the end of the stage.

## Commands
Backend: `cd backend && pip install -r requirements-dev.txt && pytest -q` · run: `uvicorn app.main:app --reload`
Web: `cd apps/web && npm install && npm run typecheck && npm test && npm run build`
Key files: `backend/app/providers/meshy.py` (API mapping), `backend/app/runner.py` (task tracking), `backend/app/main.py` (routes),
`apps/web/src/components/Studio.tsx` (workspace), `Viewport.tsx` (3D), `.github/workflows/build-apk.yml`.

## Stage log
- Handover (2026-12-06): free-stack research saved, plan revised, new chat takes over at Stage 1.
- Stage 0: monorepo, Capacitor + CI APK build, fixed key, icons, 31 tests, docs, Dockerfile.
- Phase 1 (before Stage 0): upload/project/generation backend, Meshy provider, UI skeleton.
