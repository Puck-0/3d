# Hosting the backend

The Android app talks to the FastAPI backend over the internet. The Meshy API key lives only there.

Requirements
- A host that can run a Docker container (or Python 3.12) and gives it a **persistent disk** mounted at `/data`
  (projects, photos and downloaded models are stored there; a host without persistent disk loses them on restart).
- **HTTPS.** The APK blocks plain-HTTP backends (`allowMixedContent: false`). Most container hosts give HTTPS automatically.

Steps
1. Build: `docker build -t studio-backend backend/`
2. Run with environment variables (see `.env.example`): `HF_TOKEN` (free path) or `MESHY_API_KEY`, `DATA_DIR=/data`,
   `ALLOWED_ORIGINS=https://localhost,capacitor://localhost` (the origins the Android WebView uses).
3. Check `https://YOUR-HOST/api/health`. It should show `"ready": true`.
4. In the app: Settings -> Backend address -> paste the HTTPS address.

Security notes (current stage)
- There is no login yet. Anyone who knows the address can use it and spend your Meshy credits. Do not publish the address
  until accounts exist (Stage 3). Rate limits are per IP and in memory only.
- File URLs are unsigned; project ids are random UUIDs.
