#!/usr/bin/env python3
"""Patch the generated Capacitor Android project so the WebView can use the
device location (used by the prayer times and the location row in settings).

Capacitor's own WebChromeClient already asks Android for the runtime
permission, but only for permissions the app declares. The generated
AndroidManifest.xml declares INTERNET only, so the request was denied
instantly and navigator.geolocation always failed inside the app.

Adds ACCESS_COARSE_LOCATION + ACCESS_FINE_LOCATION and asks for the runtime
permission on first launch, so the page finds the permission already granted.
Safe to run more than once.
"""
import json
import os
import sys

ROOT = os.getcwd()
MANIFEST = os.path.join(ROOT, "android", "app", "src", "main", "AndroidManifest.xml")
CONFIG = os.path.join(ROOT, "capacitor.config.json")
RES = os.path.join(ROOT, "android", "app", "src", "main", "res")
ICON_SRC = os.path.join(ROOT, "docs", "android-icons")
ADAPTIVE_BG = "#09110E"
DENSITIES = ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"]

ADAPTIVE_XML = """<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
"""

BG_XML = """<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">%s</color>
</resources>
""" % ADAPTIVE_BG

PERMS = [
    "android.permission.ACCESS_COARSE_LOCATION",
    "android.permission.ACCESS_FINE_LOCATION",
]

MAIN_ACTIVITY = """package {package};

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {{
    private static final int RQ_LOCATION = 4781;

    @Override
    protected void onCreate(Bundle savedInstanceState) {{
        super.onCreate(savedInstanceState);
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.M &&
            checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED
        ) {{
            requestPermissions(
                new String[] {{ Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }},
                RQ_LOCATION
            );
        }}
    }}
}}
"""


def fail(msg):
    print("android-patch: ERROR " + msg)
    sys.exit(1)


def install_icons():
    """Replace Capacitor's template launcher icon with the app icon (the dome).

    Two things had to be fixed for this to land:
      * Capacitor 6 generates an adaptive icon (res/mipmap-anydpi-v26/ic_launcher.xml
        plus ic_launcher_foreground.png per density). On Android 8+ the adaptive
        XML wins over the plain mipmap PNGs, so replacing only the PNGs changes
        nothing visible.
      * The old build step resized the icon with ImageMagick behind
        `if command -v convert`, which silently did nothing on a runner without it.
    The PNGs are committed under docs/android-icons (rendered from icons/icon-512.png,
    the dome mark), so the build needs no image tools at all.
    """
    if not os.path.isdir(ICON_SRC):
        fail("icon sources not found at " + ICON_SRC)

    written = 0
    for d in DENSITIES:
        src_dir = os.path.join(ICON_SRC, "mipmap-" + d)
        dst_dir = os.path.join(RES, "mipmap-" + d)
        os.makedirs(dst_dir, exist_ok=True)
        for name in ("ic_launcher.png", "ic_launcher_round.png", "ic_launcher_foreground.png"):
            src = os.path.join(src_dir, name)
            if not os.path.isfile(src):
                fail("missing icon source " + src)
            with open(src, "rb") as fh:
                blob = fh.read()
            dst = os.path.join(dst_dir, name)
            with open(dst, "wb") as fh:
                fh.write(blob)
            with open(dst, "rb") as fh:
                if fh.read() != blob:
                    fail("icon copy did not verify: " + dst)
            written += 1

    anydpi = os.path.join(RES, "mipmap-anydpi-v26")
    os.makedirs(anydpi, exist_ok=True)
    for name in ("ic_launcher.xml", "ic_launcher_round.xml"):
        with open(os.path.join(anydpi, name), "w", encoding="utf-8") as fh:
            fh.write(ADAPTIVE_XML)

    values = os.path.join(RES, "values")
    os.makedirs(values, exist_ok=True)
    with open(os.path.join(values, "ic_launcher_background.xml"), "w", encoding="utf-8") as fh:
        fh.write(BG_XML)

    # Capacitor's default foreground/background drawables would shadow ours on some
    # API levels; the adaptive XML above points at @mipmap and @color instead.
    for stale in (
        os.path.join(RES, "drawable", "ic_launcher_background.xml"),
        os.path.join(RES, "drawable-anydpi-v24", "ic_launcher_foreground.xml"),
    ):
        if os.path.isfile(stale):
            os.remove(stale)
            print("android-patch: removed Capacitor default " + os.path.relpath(stale, ROOT))

    print("android-patch: installed %d launcher PNGs + adaptive icon (background %s)" % (written, ADAPTIVE_BG))


def main():
    if not os.path.isfile(MANIFEST):
        fail("manifest not found at " + MANIFEST)
    if not os.path.isfile(CONFIG):
        fail("capacitor.config.json not found")

    with open(CONFIG, encoding="utf-8") as fh:
        app_id = json.load(fh).get("appId")
    if not app_id:
        fail("no appId in capacitor.config.json")

    with open(MANIFEST, encoding="utf-8") as fh:
        manifest = fh.read()

    added = []
    for perm in PERMS:
        if perm in manifest:
            continue
        line = '    <uses-permission android:name="%s" />\n' % perm
        if "</manifest>" not in manifest:
            fail("no </manifest> in AndroidManifest.xml")
        manifest = manifest.replace("</manifest>", line + "</manifest>")
        added.append(perm)

    if added:
        with open(MANIFEST, "w", encoding="utf-8") as fh:
            fh.write(manifest)
    print("android-patch: permissions added: " + (", ".join(added) if added else "already present"))

    pkg_dir = os.path.join(ROOT, "android", "app", "src", "main", "java", *app_id.split("."))
    if not os.path.isdir(pkg_dir):
        fail("package directory not found: " + pkg_dir)
    activity = os.path.join(pkg_dir, "MainActivity.java")
    with open(activity, "w", encoding="utf-8") as fh:
        fh.write(MAIN_ACTIVITY.format(package=app_id))
    print("android-patch: wrote " + os.path.relpath(activity, ROOT))

    with open(MANIFEST, encoding="utf-8") as fh:
        check = fh.read()
    for perm in PERMS:
        if perm not in check:
            fail("verification failed, missing " + perm)
    print("android-patch: verified both location permissions are declared")

    install_icons()

    # optional second stage: background adhan (docs/android-adhan.py)
    second = os.path.join(ROOT, "docs", "android-adhan.py")
    if os.path.isfile(second):
        import subprocess
        print("android-patch: running docs/android-adhan.py")
        subprocess.check_call([sys.executable, second])

    stamp_build()


def stamp_build():
    """رقم النسخة ومفتاح التوقيع الثابت.

    رقم النسخة بقي ١ في كل بناء، فأندرويد يرى كل نسخة كأنها نفس النسخة. ومفتاح
    التوقيع في المُشغّل يُولَّد جديدًا كل مرة، فيرفض الهاتف التثبيت فوق النسخة
    القديمة. هنا نضبط الرقم من docs/apk-version.txt وننسخ المفتاح المحفوظ في
    المستودع إلى مكانه قبل البناء.
    """
    ver_file = os.path.join(ROOT, "docs", "apk-version.txt")
    n = "0"
    if os.path.isfile(ver_file):
        with open(ver_file, encoding="utf-8") as fh:
            n = fh.read().strip() or "0"
    gradle = os.path.join(ROOT, "android", "app", "build.gradle")
    if os.path.isfile(gradle):
        import re
        with open(gradle, encoding="utf-8") as fh:
            src = fh.read()
        src = re.sub(r"versionCode\s+\d+", "versionCode " + n, src)
        src = re.sub(r'versionName\s+"[^"]*"', 'versionName "%s.0"' % n, src)
        with open(gradle, "w", encoding="utf-8") as fh:
            fh.write(src)
        print("android-patch: versionCode " + n + ", versionName " + n + ".0")
    ks = os.path.join(ROOT, "docs", "debug.keystore")
    if os.path.isfile(ks):
        import shutil
        dst_dir = os.path.join(os.path.expanduser("~"), ".android")
        os.makedirs(dst_dir, exist_ok=True)
        shutil.copyfile(ks, os.path.join(dst_dir, "debug.keystore"))
        print("android-patch: installed the repository debug keystore")


if __name__ == "__main__":
    main()
