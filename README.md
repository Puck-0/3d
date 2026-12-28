> **المسار الجديد (محرر النمذجة): اقرأ [`NEXT_CHAT.md`](NEXT_CHAT.md) أولًا.**

# 3D Studio

Turns photos of a physical product into a textured 3D model (Meshy AI), with a viewer, projects, and export.
Android app (Capacitor APK built by GitHub Actions) + FastAPI backend.

> **Continuing in a new chat / with a new developer?** Read [`HANDOFF.md`](HANDOFF.md) first (then `docs/PLAN.md` and `docs/FREE_STACK_RESEARCH.md`). It says exactly where the work stopped and what to do next.

## Layout
```
apps/web/        React + TypeScript + Vite + Tailwind + React Three Fiber, wrapped with Capacitor for Android
backend/         FastAPI: uploads, projects, Meshy provider, background task tracking (tests in backend/tests)
assets/          app icon and splash sources
scripts/         patch-android.py (version number, fixed signing key, keyboard behaviour)
keystore/        debug.keystore: fixed signing key so every APK installs as an update
docs/            PLAN.md (requirements + stages), DEPLOY_BACKEND.md
.github/         build-apk.yml (APK on every push to main), ci.yml (tests on pull requests)
.env.example     backend settings (copy to backend/.env)
```

## Get the APK (no tools needed on your PC)
1. Create an empty GitHub repository and upload the contents of this folder to the `main` branch (keep the `keystore` and `.github` folders).
2. Open **Actions**: *Build Android APK* starts by itself (about 10 minutes the first time).
3. When it is green, open **Releases -> "3D Studio (latest build)"** and download `Studio3D.apk`.

The app needs the backend to generate models: see `docs/DEPLOY_BACKEND.md`, then enter its HTTPS address in the app under **Settings -> Backend address**.

## Run on a computer
```bash
# backend
cd backend && python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp ../.env.example .env            # set MESHY_API_KEY (or SIMULATION_MODE=true, which makes no model)
uvicorn app.main:app --reload      # http://localhost:8000
pytest -q                          # 24 tests

# web
cd apps/web && npm install && npm run dev   # http://localhost:5173
npm test && npm run typecheck && npm run build
```

## Editor architecture (`apps/web/src/editor`)
| File | Role |
|---|---|
| `doc.ts` | Scene document, format v2, validation, undo history |
| `tree.ts` | Hierarchy, groups, pivots |
| `storage.ts` | Autosave and recovery |
| `Editor.tsx` | Screen layout and editing commands |
| `Parts.tsx`, `studio.tsx` | Rendering and lighting |
| `ScenePanel.tsx`, `views.tsx` | Scene list, cameras, light |
| `export.ts` | GLB, OBJ, STL |

Conventions: Y up, right-handed, rotation in degrees, child transforms local to the parent.
Not yet covered: separate asset and performance management, Android device testing.

## Geometry tools (Phase 02)
Per part, applied in this order: face inset/extrude, edge chamfer, smooth/crease, twist/taper/bend, mirror, array. Curves and patches for scripts: `bezier`, `bspline`, `catmull`, `coons`. Demo scene: `docs/demo-phase02.json` (use Open).
Not implemented: rounded bevel, edge/vertex editing, bridge, solidify, lattice, script access to modifiers, background geometry building.
