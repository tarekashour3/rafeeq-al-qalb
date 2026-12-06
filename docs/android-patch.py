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

    # optional second stage: background adhan (docs/android-adhan.py)
    second = os.path.join(ROOT, "docs", "android-adhan.py")
    if os.path.isfile(second):
        import subprocess
        print("android-patch: running docs/android-adhan.py")
        subprocess.check_call([sys.executable, second])


if __name__ == "__main__":
    main()
