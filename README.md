# 3D Studio — Phase 1 (foundation)

Photos of a product -> textured 3D model via Meshy (API v2). React/Vite/R3F frontend, FastAPI backend.

## Run
```bash
# backend
cd backend && python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example .env          # set MESHY_API_KEY
uvicorn app.main:app --reload    # http://localhost:8000

# frontend (second terminal)
cd frontend && npm install && npm run dev   # http://localhost:5173
```
No key yet? Set `SIMULATION_MODE=true` to exercise upload and task tracking. It never produces a model and ends as "simulated".

## Status (end of Phase 1)
Implemented and tested: backend upload validation (type, size, real image check), local image checks, project CRUD,
generate with duplicate/active-task guards, rate limiting, background task tracking that resumes after restart,
asset download into project storage, provider abstraction (`backend/app/providers`), `backend/smoke_test.py` (passes),
frontend type-check and production build (pass).

Not tested: any real Meshy call (needs a key and paid credits), the viewer with a real GLB, mobile layout on a device.
Not implemented yet: AI image analysis, Blender conversion/optimization, validation checks, Supabase, auth, ZIP export.

## Notes
- Meshy request fields follow https://docs.meshy.ai/api/v2/ (image-to-3d, multi-image-to-3d, tasks). Task status
  names beyond PENDING/SUCCEEDED are assumed from v1 (IN_PROGRESS, FAILED, CANCELED); unknown values are treated as running.
- Meshy's free plan cannot use the API (402). Credits are shown only as reported by Meshy.
- Viewer lighting presets load HDR files from a CDN, so they need internet access.
- File URLs are unsigned; project ids are random UUIDs. Add auth before exposing this publicly (Phase 5).
