# 3D Studio: requirements and plan

## Product
Upload 1-4 photos of one product (shoes, clothing, bags, furniture, objects). The backend sends them to the AI provider
(Meshy first; provider abstraction so Tripo or a self-hosted model can be added), tracks the generation asynchronously,
validates the result, and shows it in an interactive viewer. Users can download GLB (primary), GLTF, OBJ, FBX, textures,
and a ZIP of everything. Projects persist and can be reopened.

## Non-negotiable rules (from the owner's master prompt)
1. Real software, not a demo. Never fabricate AI results; never present a simulation as a real model; no placeholder 3D asset as a result.
2. Do not invent API endpoints or provider capabilities: read the current official docs (https://docs.meshy.ai/) before coding against them.
3. API keys only on the backend, never in the frontend or the repo. Keep `.env.example` current.
4. Formats are converted for real (Blender on the server), never by renaming files. Validate a file before offering it.
5. Unseen surfaces are AI-inferred, never "observed". Technical validation is not visual quality: do not call a model flawless.
6. Never destroy the original generated model; optimized versions are stored separately. Optimization profiles: High detail, Balanced, Real-time/XR.
7. No invented prices. Show credits only as reported by the provider. Prevent duplicate/accidental generations; save task ids; cache results.
8. Dark-only, minimal, professional UI. Responsive: on mobile a compact layout, not a shrunk desktop.
9. Do not claim a feature is done unless implemented and tested. Report per stage: implemented / works / tested / incomplete / credentials needed.
10. Keep the app runnable throughout. Modular, typed, documented.

## Viewer requirements (Stage 1)
360 rotation, zoom, pan, reset/fit, grid + ground, lighting presets, environment, background, wireframe vs textured, fullscreen,
works on touch. Must load the real generated GLB.

## Quality validation (Stage 2)
Checks: missing textures, invalid file, empty geometry, excessive polygons, missing materials, wrong orientation, invalid dimensions.

## Stages
**Direction change (2026-12-06):** the owner wants a **100% free ($0) personal-use** solution. Meshy's API needs a paid plan, so the primary
provider becomes a free open model through a Hugging Face Space; see `docs/FREE_STACK_RESEARCH.md` (unverified research) and the proposed
stage list below. **The owner has not yet confirmed the architecture: confirm it first (HANDOFF.md, next steps).**

| Stage | Scope | Status |
|---|---|---|
| 0 | Foundation: monorepo, Capacitor APK build in CI, fixed signing key, tests, docs, backend Dockerfile | **done, APK build confirmed working by the owner** |
| 1 | (in progress: HfSpaceProvider done and mock-tested; R2, hosting, real generation pending) Free pipeline: `HfSpaceProvider` (gradio_client), storage on Cloudflare R2 or Supabase Storage (free hosts have no disk), free backend host, first real generation, viewer verified with a real GLB, clearer "set backend address" message in the app | next |
| 2 | Optimization/validation with gltf-transform + trimesh (no Blender in free containers); GLB/GLTF/OBJ export; resolve FBX export question; ZIP export | |
| 3 | Auth (Supabase free) or Cloudflare Access so the backend URL is protected; local-first phone cache (IndexedDB) | |
| 4 | AI image analysis, angle recommendations, extra providers (Meshy paid, Tripo, self-hosted) | |
| 5 | Hardening: large-model tests, opening exports in Blender/Unity, accessibility, performance | |

## Design decisions made so far
- Meshy API v2 (`/openapi/v2/image-to-3d`, `/multi-image-to-3d`, `/tasks/{id}`), `ai_model: latest`, `texture_model: meshy-7`
  (a texture model is required for textured output). Front view is sent first. Max 4 images (Meshy limit), 20 MB each.
- Quality profile -> remesh: High keeps the raw mesh; Balanced remeshes to ~30k faces; Real-time ~10k. These are generation-time
  settings; Stage 2 adds separate Blender optimization on top.
- Provider URLs expire, so finished files are copied into project storage immediately.
- Storage is JSON files + folders now (`backend/app/store.py`); Stage 3 swaps in Supabase behind the same methods.
- The Android app is the web build in a Capacitor WebView; backend address is a setting stored on the device.
- Local image checks (size, colors, sharpness) are labeled as basic; they are not AI analysis.
