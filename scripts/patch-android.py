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
