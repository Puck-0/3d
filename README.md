> Read [`NEXT_CHAT.md`](NEXT_CHAT.md) first.

# 3D Studio

Offline 3D modelling app for Android (React, Three.js, Capacitor, Rust script engine).

## Get the APK
Push to `main`, wait for *Build Android APK* in Actions, then download `Studio3D.apk` from Releases.

## Run on a computer
```bash
sh engine/build.sh
cd apps/web && npm install && npm run dev
npm test && npm run typecheck && npm run build
```
