# Free ($0) stack research for one personal user (December 2026)

**Source and trust level:** these answers came from the owner's web-search AI (asked with the question list in this repo's chat history),
pasted into the chat on 2026-12-06. They were **not independently verified**. Free tiers, quotas and licenses change often.
Re-check every number against the provider's own page before relying on it, and never code against a Space or API from this list
without reading its real API page first (rule 2 in PLAN.md).

## A) 3D generation
Commercial (no usable free API):
- **Meshy**: free plan 100 credits/month, about 10 downloads/month of untextured Meshy 6 Lite only; textured/better models and the API need Pro+. Free outputs CC BY 4.0.
- **Tripo**: free Studio 200 credits/month, outputs public/non-commercial, limited exports; API is pay-as-you-go with no free API credits.
- **Rodin / Hyper3D**: free preview, export costs credits (about $1.50 each); API needs Creator+.
- **Hunyuan3D (Tencent)**: official web app has a few free generations/day (reports of about 5); open weights for 2.x; community license with regional/MAU limits.

Open source (the realistic $0 path):
- **TRELLIS / TRELLIS.2** (Microsoft, MIT): strong single-image textured mesh with PBR (base color, roughness, metallic, opacity). Local use needs a big NVIDIA GPU (16-24 GB+). HF Space demos exist.
- **Hunyuan3D 2.x**: good geometry plus a texture/paint stage with PBR; stronger multi-view; open weights; HF Spaces (ZeroGPU); license restrictions.
- **Stable Fast 3D**: fast single-image, UV-unwrapped textured GLB; Stability community license (free for individuals/small orgs under a revenue threshold); HF Space.
- **TripoSR** (MIT): very fast, lower fidelity (often vertex colors). **InstantMesh** (Apache-2.0): lower texture quality than the newer ones.

Calling them for free:
- Hugging Face Spaces via `gradio_client` from the Python backend works.
- ZeroGPU daily quota (HF docs, late 2026): anonymous about 2 min/day, free logged-in account about 5 min/day, PRO much more. Resets 24 h after first use. Shared queue.
- Colab/Kaggle: possible with a tunnel, but sessions are temporary (Colab free about 12 h max, idle timeouts, GPU not guaranteed) and terms limit server-like use. Not reliable for a phone-triggered backend.
- Best free quality for textured products with several views: TRELLIS.2 or Hunyuan3D 2.x (Hunyuan stronger on multi-view). SF3D is fastest and fine for simple objects.

## B) Free backend hosting
- **Render**: free web service 512 MB, 750 h/month, sleeps after about 15 min idle (cold start about 1 min), **no persistent disk**, usually no card.
- **Railway**: trial then small monthly credit; card often needed. **Koyeb**: small free instance, reports of changes/card in 2026.
- **Google Cloud Run**: generous free tier, scales to zero, needs a billing card but can stay $0.
- **Oracle Cloud Always Free**: always-on VM, card required, idle-reclaim risk. **Fly.io**: new accounts mostly lost the free tier. **HF Spaces (Docker)**: possible, limited.
- Free tiers usually have ephemeral disks, so project files need external storage.

Storage: **Cloudflare R2** (10 GB, free egress, S3-compatible; best), **Supabase Storage** (1 GB), Backblaze B2 / HF datasets / GitHub Releases (more friction).
Home/Termux backend + **Cloudflare Tunnel** (or Tailscale Funnel) is practical for personal use; add auth (Cloudflare Access free tier).
Serverless functions (Workers/Vercel/Edge) are unsuitable for 1-5 minute jobs without a separate long-running worker.

## C) Database/auth
**Supabase free**: 2 projects, 500 MB DB, 1 GB storage, 5 GB egress, 50k MAU; projects pause after about a week of inactivity. Good for one user.

## D) Conversion/optimization without Blender
Blender headless is too heavy for a 512 MB container. Prefer **gltf-transform + meshoptimizer** (optimize, simplify, compress, texture resize), **trimesh** (Python load/export/simplify), assimp, obj2gltf.
Client-side (browser/WASM) optimization is also viable.
**Unresolved:** a lightweight, verified way to *export FBX* (gltf-transform does not write FBX; FBX2glTF goes the other direction). Verify assimp's FBX export quality or keep FBX as an optional later feature.

## E) Android build
GitHub Actions: public repos unlimited standard runners; private repos about 2,000 ubuntu minutes/month on the Free plan. HTTPS for the WebView comes from any free host or Cloudflare Tunnel.

## F) The recommended architecture (owner's search AI)
Android (Capacitor) -> small free FastAPI (Render or Cloud Run) -> public HF Space (TRELLIS.2 / Hunyuan3D / SF3D) via `gradio_client` -> files in Cloudflare R2 (or Supabase Storage) -> optimize with gltf-transform/trimesh -> APK from GitHub Actions (public repo preferred).
- Quality: good for personal visualization, below paid Meshy/Tripo. Limits: dominated by ZeroGPU quota and Space queues; a few models per day.
- Breaks first: GPU quota or Space availability. Do NOT build: Blender in free containers, commercial API expecting a free tier, multi-user auth, always-on high-RAM services.
- Strong alternative: run the model on Oracle Always Free or a kept-alive Colab behind a tunnel; or the whole backend on Termux + Cloudflare Tunnel with generation offloaded.

## What this means for the code (our analysis, not from the search AI)
- Our provider abstraction (`backend/app/providers/base.py`) was built for exactly this: add `HfSpaceProvider` using `gradio_client`; Meshy stays as an optional paid provider.
- Gradio Spaces are synchronous/queued calls, not task ids with polling like Meshy; the provider must wrap a job (`client.submit`) and expose progress/status the same way.
- Space endpoints differ per Space and change: read each Space's "Use via API" page; do not guess parameter names.
- ZeroGPU quota is charged to the token used: use the owner's own HF token as a backend secret (never in the app).
- Storage: Render free has no disk, so projects must move to R2/Supabase before the free-Render path is usable (see PLAN.md Stage 1).
- The "Quality profile" (remesh targets) maps to Meshy parameters only; for open models it becomes post-processing (gltf-transform simplify).
