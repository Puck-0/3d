import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" so the build also works inside the Android WebView (Capacitor) and from file://.
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    target: "esnext",
    sourcemap: false,
    chunkSizeWarningLimit: 3000,
    rollupOptions: { output: { assetFileNames: "assets/[name]-[hash][extname]" } },
  },
  server: { proxy: { "/api": "http://localhost:8000" } },
});
