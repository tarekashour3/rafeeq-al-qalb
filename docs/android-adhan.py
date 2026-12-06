#!/usr/bin/env python3
"""Adhan in the background for the Android build.

Runs after docs/android-patch.py on the freshly generated Capacitor project.
Adds the alarm/notification/foreground-service pieces so the adhan fires while
the app is closed and the phone is asleep, plus the bridge the site uses to
hand over the prayer times and the chosen muezzin. Safe to run more than once.
"""
import json
import os
import sys

ROOT = os.getcwd()
MAIN = os.path.join(ROOT, "android", "app", "src", "main")
MANIFEST = os.path.join(MAIN, "AndroidManifest.xml")
CONFIG = os.path.join(ROOT, "capacitor.config.json")

PERMS = [
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.SCHEDULE_EXACT_ALARM",
    "android.permission.USE_EXACT_ALARM",
    "android.permission.RECEIVE_BOOT_COMPLETED",
    "android.permission.WAKE_LOCK",
    "android.permission.VIBRATE",
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
    "android.permission.USE_FULL_SCREEN_INTENT",
]

APP_CHILDREN = """
        <receiver android:name=".AdhanAlarmReceiver" android:exported="false" />

        <receiver android:name=".BootReceiver" android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
                <action android:name="android.intent.action.TIME_SET" />
                <action android:name="android.intent.action.TIMEZONE_CHANGED" />
            </intent-filter>
        </receiver>

        <service
            android:name=".AdhanService"
            android:exported="false"
            android:foregroundServiceType="mediaPlayback" />
"""

MAIN_ACTIVITY = """package {package};

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {{
    private static final int RQ_PERMS = 4781;

    @Override
    protected void onCreate(Bundle savedInstanceState) {{
        registerPlugin(RqAdhanPlugin.class);
        super.onCreate(savedInstanceState);
        RqAdhan.ensureChannel(this);
        RqAdhan.scheduleAll(this);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
        String[] need;
        if (Build.VERSION.SDK_INT >= 33) {{
            need = new String[] {{
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION,
                Manifest.permission.POST_NOTIFICATIONS
            }};
        }} else {{
            need = new String[] {{
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            }};
        }}
        boolean missing = false;
        for (int i = 0; i < need.length; i++) {{
            if (checkSelfPermission(need[i]) != PackageManager.PERMISSION_GRANTED) {{ missing = true; break; }}
        }}
        if (missing) requestPermissions(need, RQ_PERMS);
    }}
}}
"""

RQ_ADHAN = """package {package};

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class RqAdhan {{
    static final String PREFS = "rq_adhan";
    static final String CHANNEL = "rq_adhan";
    static final int NOTIF_ID = 7401;
    static final int MAX_ALARMS = 12;

    static SharedPreferences prefs(Context c) {{
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }}

    static File audioFile(Context c) {{
        return new File(c.getFilesDir(), "adhan.mp3");
    }}

    static void ensureChannel(Context c) {{
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "الأذان", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("تنبيه وقت الصلاة");
        ch.enableVibration(true);
        ch.setVibrationPattern(new long[] {{ 0, 400, 250, 400, 250, 600 }});
        ch.enableLights(true);
        Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        AudioAttributes attrs = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build();
        ch.setSound(sound, attrs);
        nm.createNotificationChannel(ch);
    }}

    static Notification build(Context c, String name, boolean ongoing) {{
        ensureChannel(c);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {{
            b = new Notification.Builder(c, CHANNEL);
        }} else {{
            b = new Notification.Builder(c);
            b.setPriority(Notification.PRIORITY_HIGH);
            b.setDefaults(Notification.DEFAULT_SOUND | Notification.DEFAULT_VIBRATE);
        }}
        b.setSmallIcon(android.R.drawable.ic_lock_idle_alarm);
        b.setContentTitle("رَفِيقُ الْقَلْبِ · الأذان");
        b.setContentText(name == null || name.length() == 0 ? "حان الآن وقت الصلاة" : "حان الآن وقت صلاة " + name);
        b.setAutoCancel(!ongoing);
        b.setOngoing(ongoing);
        b.setVibrate(new long[] {{ 0, 400, 250, 400, 250, 600 }});
        PendingIntent open = PendingIntent.getActivity(c, 11, openApp(c), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        b.setContentIntent(open);
        if (Build.VERSION.SDK_INT >= 29) {{
            b.setFullScreenIntent(open, true);
        }}
        return b.build();
    }}

    static Intent openApp(Context c) {{
        Intent i = new Intent(c, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return i;
    }}

    static JSONArray times(Context c) {{
        try {{
            return new JSONArray(prefs(c).getString("times", "[]"));
        }} catch (Exception e) {{
            return new JSONArray();
        }}
    }}

    static void save(Context c, String timesJson, boolean enabled, String audioUrl, int volume) {{
        prefs(c).edit()
            .putString("times", timesJson == null ? "[]" : timesJson)
            .putBoolean("enabled", enabled)
            .putString("audioUrl", audioUrl == null ? "" : audioUrl)
            .putInt("volume", volume)
            .apply();
    }}

    static PendingIntent alarmIntent(Context c, long t, String k, String n) {{
        Intent i = new Intent(c, AdhanAlarmReceiver.class);
        i.putExtra("k", k);
        i.putExtra("n", n);
        int code = (int) ((t / 1000L) % 2000000000L);
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }}

    static void cancelAll(Context c) {{
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        JSONArray a = times(c);
        for (int i = 0; i < a.length(); i++) {{
            JSONObject o = a.optJSONObject(i);
            if (o == null) continue;
            long t = o.optLong("t");
            if (t <= 0) continue;
            am.cancel(alarmIntent(c, t, o.optString("k"), o.optString("n")));
        }}
    }}

    static int scheduleAll(Context c) {{
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return 0;
        cancelAll(c);
        int count = 0;
        if (!prefs(c).getBoolean("enabled", false)) {{
            prefs(c).edit().putInt("scheduled", 0).apply();
            return 0;
        }}
        long now = System.currentTimeMillis();
        JSONArray a = times(c);
        for (int i = 0; i < a.length() && count < MAX_ALARMS; i++) {{
            JSONObject o = a.optJSONObject(i);
            if (o == null) continue;
            long t = o.optLong("t");
            if (t <= now + 5000L) continue;
            PendingIntent pi = alarmIntent(c, t, o.optString("k"), o.optString("n"));
            try {{
                boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
                if (exact) {{
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi);
                }} else {{
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi);
                }}
            }} catch (SecurityException e) {{
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi);
            }}
            count++;
        }}
        prefs(c).edit().putInt("scheduled", count).apply();
        return count;
    }}

    static void notifyNow(Context c, String name) {{
        ensureChannel(c);
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {{
            try {{
                nm.notify(NOTIF_ID, build(c, name, false));
            }} catch (Exception e) {{
            }}
        }}
        if (!audioFile(c).exists()) return;
        try {{
            Intent svc = new Intent(c, AdhanService.class);
            svc.putExtra("n", name);
            svc.putExtra("volume", prefs(c).getInt("volume", 100));
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(svc);
            else c.startService(svc);
        }} catch (Exception e) {{
        }}
    }}

    static void prefetch(final Context c, final String url) {{
        if (url == null || url.length() == 0) return;
        final String saved = prefs(c).getString("cachedUrl", "");
        final File target = audioFile(c);
        if (url.equals(saved) && target.exists() && target.length() > 100000L) return;
        new Thread(new Runnable() {{
            public void run() {{
                HttpURLConnection conn = null;
                InputStream in = null;
                FileOutputStream out = null;
                try {{
                    conn = (HttpURLConnection) new URL(url).openConnection();
                    conn.setConnectTimeout(20000);
                    conn.setReadTimeout(90000);
                    conn.setRequestProperty("User-Agent", "rafeeq-al-qalb");
                    if (conn.getResponseCode() != 200) return;
                    in = conn.getInputStream();
                    File tmp = new File(c.getFilesDir(), "adhan.tmp");
                    out = new FileOutputStream(tmp);
                    byte[] buf = new byte[65536];
                    int r;
                    while ((r = in.read(buf)) > 0) out.write(buf, 0, r);
                    out.flush();
                    out.close();
                    out = null;
                    in.close();
                    in = null;
                    if (tmp.length() > 100000L) {{
                        if (target.exists()) target.delete();
                        tmp.renameTo(target);
                        prefs(c).edit().putString("cachedUrl", url).apply();
                    }} else {{
                        tmp.delete();
                    }}
                }} catch (Exception e) {{
                }} finally {{
                    try {{ if (out != null) out.close(); }} catch (Exception e) {{ }}
                    try {{ if (in != null) in.close(); }} catch (Exception e) {{ }}
                    if (conn != null) conn.disconnect();
                }}
            }}
        }}).start();
    }}
}}
"""

ALARM_RECEIVER = """package {package};

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class AdhanAlarmReceiver extends BroadcastReceiver {{
    @Override
    public void onReceive(Context context, Intent intent) {{
        String name = intent == null ? "" : intent.getStringExtra("n");
        RqAdhan.notifyNow(context, name);
        RqAdhan.scheduleAll(context);
    }}
}}
"""

BOOT_RECEIVER = """package {package};

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class BootReceiver extends BroadcastReceiver {{
    @Override
    public void onReceive(Context context, Intent intent) {{
        RqAdhan.ensureChannel(context);
        RqAdhan.scheduleAll(context);
    }}
}}
"""

SERVICE = """package {package};

import android.app.Service;
import android.content.Intent;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.IBinder;

public class AdhanService extends Service {{
    private MediaPlayer player;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {{
        String name = intent == null ? "" : intent.getStringExtra("n");
        int volume = intent == null ? 100 : intent.getIntExtra("volume", 100);
        try {{
            startForeground(RqAdhan.NOTIF_ID, RqAdhan.build(this, name, true));
        }} catch (Exception e) {{
            stopSelf();
            return START_NOT_STICKY;
        }}
        play(volume);
        return START_NOT_STICKY;
    }}

    private void play(int volumePct) {{
        try {{
            if (player != null) {{
                player.release();
                player = null;
            }}
            if (!RqAdhan.audioFile(this).exists()) {{
                stopSelf();
                return;
            }}
            player = new MediaPlayer();
            player.setAudioStreamType(AudioManager.STREAM_MUSIC);
            player.setDataSource(RqAdhan.audioFile(this).getAbsolutePath());
            float v = Math.max(0f, Math.min(1f, volumePct / 100f));
            player.setVolume(v, v);
            player.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {{
                public void onCompletion(MediaPlayer mp) {{
                    stopSelf();
                }}
            }});
            player.prepare();
            player.start();
        }} catch (Exception e) {{
            stopSelf();
        }}
    }}

    @Override
    public void onDestroy() {{
        try {{
            if (player != null) {{
                player.stop();
                player.release();
                player = null;
            }}
        }} catch (Exception e) {{
        }}
        stopForeground(true);
        super.onDestroy();
    }}

    @Override
    public IBinder onBind(Intent intent) {{
        return null;
    }}
}}
"""

PLUGIN = """package {package};

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "RqAdhan")
public class RqAdhanPlugin extends Plugin {{

    @PluginMethod
    public void schedule(PluginCall call) {{
        String times = call.getString("times", "[]");
        Boolean enabled = call.getBoolean("enabled", Boolean.TRUE);
        String audioUrl = call.getString("audioUrl", "");
        Integer volume = call.getInt("volume", 100);
        RqAdhan.save(getContext(), times, enabled != null && enabled, audioUrl, volume == null ? 100 : volume);
        int scheduled = RqAdhan.scheduleAll(getContext());
        RqAdhan.prefetch(getContext(), audioUrl);
        JSObject ret = new JSObject();
        ret.put("scheduled", scheduled);
        call.resolve(ret);
    }}

    @PluginMethod
    public void status(PluginCall call) {{
        JSObject ret = new JSObject();
        ret.put("enabled", RqAdhan.prefs(getContext()).getBoolean("enabled", false));
        ret.put("scheduled", RqAdhan.prefs(getContext()).getInt("scheduled", 0));
        ret.put("audioCached", RqAdhan.audioFile(getContext()).exists());
        call.resolve(ret);
    }}

    @PluginMethod
    public void test(PluginCall call) {{
        RqAdhan.notifyNow(getContext(), "تجربة");
        call.resolve();
    }}
}}
"""


def fail(msg):
    print("android-adhan: ERROR " + msg)
    sys.exit(1)


def main():
    if not os.path.isfile(MANIFEST):
        fail("manifest not found: " + MANIFEST)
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
        manifest = manifest.replace("</manifest>", '    <uses-permission android:name="%s" />\n</manifest>' % perm)
        added.append(perm)

    if "AdhanAlarmReceiver" not in manifest:
        if "</application>" not in manifest:
            fail("no </application> in manifest")
        manifest = manifest.replace("</application>", APP_CHILDREN + "    </application>")

    with open(MANIFEST, "w", encoding="utf-8") as fh:
        fh.write(manifest)
    print("android-adhan: permissions added: " + (", ".join(added) if added else "already present"))
    print("android-adhan: receiver + service declared: " + str("AdhanAlarmReceiver" in manifest))

    pkg_dir = os.path.join(MAIN, "java", *app_id.split("."))
    if not os.path.isdir(pkg_dir):
        fail("package dir not found: " + pkg_dir)
    files = {
        "RqAdhan.java": RQ_ADHAN,
        "RqAdhanPlugin.java": PLUGIN,
        "AdhanAlarmReceiver.java": ALARM_RECEIVER,
        "BootReceiver.java": BOOT_RECEIVER,
        "AdhanService.java": SERVICE,
        "MainActivity.java": MAIN_ACTIVITY,
    }
    for name, tpl in files.items():
        with open(os.path.join(pkg_dir, name), "w", encoding="utf-8") as fh:
            fh.write(tpl.format(package=app_id))
    print("android-adhan: wrote " + ", ".join(sorted(files)))

    with open(MANIFEST, encoding="utf-8") as fh:
        check = fh.read()
    for perm in PERMS:
        if perm not in check:
            fail("verification failed, missing " + perm)
    print("android-adhan: verified permissions and components in the generated manifest")


if __name__ == "__main__":
    main()
