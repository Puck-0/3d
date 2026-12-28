"""Small post-`cap add android` tweaks. Every step is optional and never fails the build."""
import os, pathlib, re

root = pathlib.Path(__file__).resolve().parent.parent / "apps/web/android"
keystore = pathlib.Path(__file__).resolve().parent.parent / "keystore/debug.keystore"


def patch(path, fn):
    p = root / path
    if not p.exists():
        print(f"skip (missing): {path}")
        return
    old = p.read_text(encoding="utf-8")
    new = fn(old)
    if new != old:
        p.write_text(new, encoding="utf-8")
        print(f"patched: {path}")


# Resize the window when the on-screen keyboard opens (project name field).
def manifest(s):
    if "windowSoftInputMode" not in s:
        s = s.replace("<activity", '<activity\n            android:windowSoftInputMode="adjustResize"', 1)
    return s


BUILD = int(os.environ.get("BUILD_NUMBER", "1") or 1)


def gradle(s):
    # versionCode must grow every build so Android accepts the APK as an update.
    s = re.sub(r"versionCode\s*=?\s*\d+", f"versionCode {BUILD}", s)
    return re.sub(r'versionName\s*=?\s*"[^"]*"', f'versionName "0.2.{BUILD}"', s)


# Sign every build with the key stored in the repository so each APK installs as an update.
def signing(s):
    if "studio-fixed-key" in s:
        return s
    block = (
        "\n    // studio-fixed-key\n    signingConfigs {\n        debug {\n"
        f"            storeFile file('{keystore.as_posix()}')\n"
        "            storePassword 'android'\n            keyAlias 'androiddebugkey'\n            keyPassword 'android'\n"
        "        }\n    }\n"
    )
    return re.sub(r"(\nandroid\s*\{)", lambda m: m.group(1) + block, s, count=1)


patch("app/src/main/AndroidManifest.xml", manifest)
patch("app/build.gradle", gradle)
patch("app/build.gradle", signing)


# ---- Share target: lets the user "Share" a photo from the gallery straight into the app ----
PKG_PATH = "app/src/main/java/app/studio3d/app"   # appId app.studio3d.app (capacitor.config.json)

PLUGIN_JAVA = """package app.studio3d.app;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/** Receives images shared to the app (ACTION_SEND / SEND_MULTIPLE), copies them to the cache, hands paths to JS. */
@CapacitorPlugin(name = "SharedImage")
public class SharedImagePlugin extends Plugin {
    private static final List<JSObject> pending = new ArrayList<>();
    private static SharedImagePlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    @PluginMethod
    public void consume(PluginCall call) {
        JSArray files = new JSArray();
        synchronized (pending) {
            for (JSObject o : pending) {
                files.put(o);
            }
            pending.clear();
        }
        JSObject ret = new JSObject();
        ret.put("files", files);
        call.resolve(ret);
    }

    @SuppressWarnings("deprecation")
    static void handleIntent(final Context ctx, final Intent intent) {
        if (intent == null) return;
        final String action = intent.getAction();
        final List<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(action)) {
            Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) uris.add(u);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            ArrayList<Uri> many = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (many != null) uris.addAll(many);
        }
        if (uris.isEmpty()) return;
        intent.setAction(Intent.ACTION_MAIN); // do not process the same share twice
        final Context app = ctx.getApplicationContext();
        new Thread(new Runnable() {
            @Override
            public void run() {
                boolean any = false;
                for (Uri uri : uris) {
                    JSObject o = copy(app, uri);
                    if (o != null) {
                        synchronized (pending) {
                            pending.add(o);
                        }
                        any = true;
                    }
                }
                SharedImagePlugin p = instance;
                if (any && p != null) {
                    p.notifyListeners("shared", new JSObject());
                }
            }
        }).start();
    }

    private static JSObject copy(Context ctx, Uri uri) {
        try {
            ContentResolver cr = ctx.getContentResolver();
            File dir = new File(ctx.getCacheDir(), "shared");
            if (!dir.exists() && !dir.mkdirs()) return null;
            String base = "shared-" + System.currentTimeMillis() + "-" + (int) (Math.random() * 1000);
            File tmp = new File(dir, base + ".tmp");
            InputStream in = cr.openInputStream(uri);
            if (in == null) return null;
            OutputStream os = new FileOutputStream(tmp);
            try {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) {
                    os.write(buf, 0, n);
                }
            } finally {
                os.close();
                in.close();
            }
            // Some apps (e.g. Brave) share images as ".bin" with a vague type, so read the real type from the file header.
            String[] kind = sniff(tmp);
            if (kind == null) {
                tmp.delete();
                return null;
            }
            File out = new File(dir, base + kind[0]);
            if (!tmp.renameTo(out)) {
                tmp.delete();
                return null;
            }
            JSObject o = new JSObject();
            o.put("path", out.getAbsolutePath());
            o.put("name", out.getName());
            o.put("mime", kind[1]);
            return o;
        } catch (Exception e) {
            return null;
        }
    }

    private static String[] sniff(File f) {
        byte[] h = new byte[12];
        int n;
        try {
            FileInputStream in = new FileInputStream(f);
            try {
                n = in.read(h);
            } finally {
                in.close();
            }
        } catch (Exception e) {
            return null;
        }
        if (n >= 4 && h[0] == (byte) 0x89 && h[1] == 'P' && h[2] == 'N' && h[3] == 'G') {
            return new String[] {".png", "image/png"};
        }
        if (n >= 3 && h[0] == (byte) 0xFF && h[1] == (byte) 0xD8) {
            return new String[] {".jpg", "image/jpeg"};
        }
        if (n >= 12 && h[0] == 'R' && h[1] == 'I' && h[2] == 'F' && h[3] == 'F'
                && h[8] == 'W' && h[9] == 'E' && h[10] == 'B' && h[11] == 'P') {
            return new String[] {".webp", "image/webp"};
        }
        return null;
    }
}
"""

ACTIVITY_JAVA = """package app.studio3d.app;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SharedImagePlugin.class);
        super.onCreate(savedInstanceState);
        SharedImagePlugin.handleIntent(this, getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        SharedImagePlugin.handleIntent(this, intent);
    }
}
"""

SEND_FILTERS = """
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="image/*" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND_MULTIPLE" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="image/*" />
            </intent-filter>
        """


def share_manifest(s):
    if "android.intent.action.SEND" in s:
        return s
    return s.replace("</activity>", SEND_FILTERS + "</activity>", 1)


def main_activity(s):
    return s if "SharedImagePlugin" in s else ACTIVITY_JAVA


patch("app/src/main/AndroidManifest.xml", share_manifest)
if (root / "app/src/main/java/app/studio3d/app/MainActivity.java").exists():
    (root / PKG_PATH / "SharedImagePlugin.java").write_text(PLUGIN_JAVA, encoding="utf-8")
    patch(PKG_PATH + "/MainActivity.java", main_activity)
else:
    print("skip share target: MainActivity.java not found")
