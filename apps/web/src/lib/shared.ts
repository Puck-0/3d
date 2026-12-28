import { Capacitor, registerPlugin } from "@capacitor/core";

// Photos shared to the app from the phone's gallery (Android "Share" menu). Native side: SharedImagePlugin.java
// (written into the Android project by scripts/patch-android.py). In a normal browser this does nothing.
interface SharedFile { path: string; name: string; mime: string }
interface SharedImagePlugin {
  consume(): Promise<{ files: SharedFile[] }>;
  addListener(event: "shared", cb: () => void): Promise<{ remove: () => Promise<void> }>;
}
const Native = registerPlugin<SharedImagePlugin>("SharedImage");

export async function takeShared(): Promise<File[]> {
  if (!Capacitor.isNativePlatform()) return [];
  const { files } = await Native.consume();
  const out: File[] = [];
  for (const f of files) {
    const blob = await (await fetch(Capacitor.convertFileSrc("file://" + f.path))).blob();
    out.push(new File([blob], f.name, { type: f.mime || blob.type }));
  }
  return out;
}

/** Calls cb whenever new photos are shared while the app is open. Returns an unsubscribe function. */
export function onShared(cb: () => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let handle: { remove: () => Promise<void> } | null = null;
  let stopped = false;
  Native.addListener("shared", cb).then(h => { if (stopped) h.remove(); else handle = h; }).catch(() => {});
  return () => { stopped = true; if (handle) handle.remove(); };
}
