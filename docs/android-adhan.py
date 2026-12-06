#!/usr/bin/env python3
"""Adhan in the background for the Android build.

Runs after docs/android-patch.py on the freshly generated Capacitor project.
Adds the alarm/notification/foreground-service pieces so the adhan fires while
the app is closed and the phone is asleep, plus the bridge the site uses to
hand over the prayer times and the chosen muezzin. Safe to run more than once.
"""
import json
import os
import re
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
    "android.permission.ACCESS_NOTIFICATION_POLICY",
]

APP_CHILDREN = """
        <receiver android:name=".AdhanAlarmReceiver" android:exported="false" />

        <receiver android:name=".ReminderAlarmReceiver" android:exported="false" />

        <receiver android:name=".SilenceEndReceiver" android:exported="false" />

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
        RqSilence.restoreIfExpired(this);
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
import android.graphics.BitmapFactory;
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
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

public class RqAdhan {{
    static final String PREFS = "rq_adhan";
    static final String CH_ADHAN = "rq_adhan";
    static final String CH_REMIND = "rq_rem";
    static final String CH_TIMES = "rq_times";
    static final int TIMES_ID = 7490;
    static final int NOTIF_ID = 7401;
    static final int REMIND_ID = 7402;
    static final int MAX_ALARMS = 12;
    static final String APP = "رَفِيقُ الْقَلْبِ";

    static SharedPreferences prefs(Context c) {{
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }}

    static boolean notificationsAllowed(Context c) {{
        try {{
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return false;
            if (Build.VERSION.SDK_INT >= 24) return nm.areNotificationsEnabled();
            return true;
        }} catch (Exception e) {{
            return false;
        }}
    }}

    static boolean canExact(Context c) {{
        try {{
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return false;
            if (Build.VERSION.SDK_INT < 31) return true;
            return am.canScheduleExactAlarms();
        }} catch (Exception e) {{
            return false;
        }}
    }}

    static File audioFile(Context c) {{
        return new File(c.getFilesDir(), "adhan.mp3");
    }}

    static String mode(Context c) {{
        String m = prefs(c).getString("alert", "both");
        if (!"sound".equals(m) && !"vibrate".equals(m) && !"silent".equals(m)) m = "both";
        return m;
    }}

    static void setMode(Context c, String m) {{
        if (!"sound".equals(m) && !"vibrate".equals(m) && !"silent".equals(m) && !"both".equals(m)) m = "both";
        prefs(c).edit().putString("alert", m).apply();
        ensureChannel(c);
    }}

    /* قناة الإشعار تحدد الصوت والاهتزاز عند إنشائها ولا يمكن تغييرها بعد ذلك،
       فلكل نمط قناة مستقلة: صوت فقط، اهتزاز فقط، الاثنان معًا. */
    static String chan(Context c, String base) {{
        String m = mode(c);
        if (CH_ADHAN.equals(base)) return base + "_" + m;
        if (base != null && base.startsWith(CH_ADHAN) && base.endsWith("_t")) return CH_ADHAN + "_" + m + "_t";
        return base + "_" + m;
    }}

    static void ensureChannel(Context c) {{
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        AudioAttributes attrs = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build();
        String[] modes = new String[] {{ "both", "sound", "vibrate", "silent" }};
        String[] labels = new String[] {{ "صوت واهتزاز", "صوت فقط", "اهتزاز فقط", "صامت" }};
        for (int mi = 0; mi < modes.length; mi++) {{
            String m = modes[mi];
            mk(nm, CH_REMIND + "_" + m, "التذكيرات — " + labels[mi], m, true, sound, attrs);
            mk(nm, CH_ADHAN + "_" + m, "الأذان — " + labels[mi], m, false, sound, attrs);
            mk(nm, CH_ADHAN + "_" + m + "_t", "الأذان — " + labels[mi] + " (نغمة)", m, true, sound, attrs);
        }}
        if (nm.getNotificationChannel(CH_TIMES) == null) {{
            NotificationChannel ch = new NotificationChannel(CH_TIMES, "مواعيد الصلاة", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("شريط دائم بمواعيد الصلاة اليوم");
            ch.setShowBadge(false);
            ch.setSound(null, null);
            ch.enableVibration(false);
            nm.createNotificationChannel(ch);
        }}
    }}

    static void mk(NotificationManager nm, String id, String label, String m, boolean tone, Uri sound, AudioAttributes attrs) {{
        if (nm.getNotificationChannel(id) != null) return;
        NotificationChannel ch = new NotificationChannel(id, label, NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("تنبيه وقت الصلاة والتذكيرات");
        ch.setSound(tone ? sound : null, tone ? attrs : null);
        if ("silent".equals(m)) {{
            ch.enableVibration(false);
        }} else if ("vibrate".equals(m)) {{
            ch.enableVibration(true);
            ch.setVibrationPattern(new long[] {{ 0, 400, 250, 400, 250, 600 }});
        }} else if ("sound".equals(m)) {{
            ch.enableVibration(false);
        }} else {{
            ch.enableVibration(true);
            ch.setVibrationPattern(new long[] {{ 0, 400, 250, 400, 250, 600 }});
        }}
        ch.enableLights(true);
        ch.setLightColor(0xFFC8A24A);
        nm.createNotificationChannel(ch);
    }}

    static boolean wantsSound(Context c) {{
        String m = mode(c);
        return "sound".equals(m) || "both".equals(m);
    }}

    static Intent openApp(Context c) {{
        Intent i = new Intent(c, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return i;
    }}

    static Notification build(Context c, String title, String body, String channel, boolean ongoing) {{
        return build(c, title, body, channel, ongoing, null);
    }}

    static Notification build(Context c, String title, String body, String channel, boolean ongoing, String group) {{
        ensureChannel(c);
        String chId = CH_TIMES.equals(channel) ? channel : chan(c, channel);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {{
            b = new Notification.Builder(c, chId);
        }} else {{
            b = new Notification.Builder(c);
            b.setPriority(Notification.PRIORITY_HIGH);
            b.setDefaults(Notification.DEFAULT_SOUND | Notification.DEFAULT_VIBRATE);
        }}
        /* ايقونة صغيرة فقط مثل اي اشعار عادي: الايقونة الكبيرة كانت تُرسم دائرة ضخمة تخرج من البطاقة */
        b.setSmallIcon(c.getResources().getIdentifier("ic_stat_adhan", "drawable", c.getPackageName()));
        b.setColor(0xFFC8A24A);
        /* اسم التطبيق يرسمه أندرويد في رأس الإشعار، فلا نكرّره في العنوان ولا في النص ولا في السطر الفرعي */
        b.setContentTitle(title == null || title.length() == 0 ? "تذكير" : title);
        String text = body == null ? "" : body;
        b.setContentText(text);
        b.setStyle(new Notification.BigTextStyle().bigText(text));
        b.setAutoCancel(!ongoing);
        b.setOngoing(ongoing);
        b.setShowWhen(true);
        b.setWhen(System.currentTimeMillis());
        b.setCategory(channel.startsWith(CH_ADHAN) ? Notification.CATEGORY_ALARM : Notification.CATEGORY_REMINDER);
        b.setVisibility(Notification.VISIBILITY_PUBLIC);
        b.setVibrate(new long[] {{ 0, 400, 250, 400, 250, 600 }});
        PendingIntent open = PendingIntent.getActivity(c, 11, openApp(c),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        b.setContentIntent(open);
        b.addAction(0, "افتح", open);
        if (Build.VERSION.SDK_INT >= 29 && channel.startsWith(CH_ADHAN)) {{
            b.setFullScreenIntent(open, true);
        }}
        if (group != null) {{
            b.setGroup(group);
            b.setGroupSummary(false);
        }}
        return b.build();
    }}

    static void notifyPrayer(Context c, String name) {{
        ensureChannel(c);
        String body = name == null || name.length() == 0 ? "حان الآن وقت الصلاة" : "حان الآن وقت صلاة " + name;
        boolean haveAudio = audioFile(c).exists() && audioFile(c).length() > 100000L;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {{
            try {{
                nm.notify(NOTIF_ID, build(c, "الأذان", body, haveAudio ? CH_ADHAN : CH_ADHAN + "_t", false));
            }} catch (Exception e) {{
            }}
        }}
        if (!haveAudio || !wantsSound(c)) return;
        try {{
            Intent svc = new Intent(c, AdhanService.class);
            svc.putExtra("n", name);
            svc.putExtra("volume", prefs(c).getInt("volume", 100));
            svc.putExtra("lead", prefs(c).getInt("lead", 0));
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(svc);
            else c.startService(svc);
        }} catch (Exception e) {{
        }}
    }}

    static int remindSeq = 0;

    static void notifyReminder(Context c, String title, String body) {{
        ensureChannel(c);
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        /* معرّف جديد لكل تذكير: الإشعارات تتراكم بدل أن يمسح كل واحد سابقه */
        int id = REMIND_ID + (int) ((System.currentTimeMillis() / 1000L) % 1000000L) * 10 + (remindSeq++ % 10);
        try {{
            nm.notify(id, build(c, title, body, CH_REMIND, false, "rq_reminders"));
        }} catch (Exception e) {{
        }}
    }}

    static String timesText(Context c) {{
        try {{
            JSONArray a = new JSONArray(prefs(c).getString("times", "[]"));
            Calendar today = Calendar.getInstance();
            SimpleDateFormat f = new SimpleDateFormat("h:mm a", new Locale("ar", "EG"));
            StringBuilder sb = new StringBuilder();
            int n = 0;
            for (int i = 0; i < a.length(); i++) {{
                JSONObject o = a.optJSONObject(i);
                if (o == null) continue;
                long t = o.optLong("t");
                Calendar cal = Calendar.getInstance();
                cal.setTimeInMillis(t);
                if (cal.get(Calendar.YEAR) != today.get(Calendar.YEAR)
                        || cal.get(Calendar.DAY_OF_YEAR) != today.get(Calendar.DAY_OF_YEAR)) continue;
                if (n > 0) sb.append("\\n");
                sb.append(o.optString("n", "")).append("   ").append(f.format(new Date(t)));
                n++;
                if (n >= 6) break;
            }}
            return n == 0 ? null : sb.toString();
        }} catch (Exception e) {{
            return null;
        }}
    }}

    static void notifyTimes(Context c) {{
        ensureChannel(c);
        String lines = timesText(c);
        if (lines == null) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        try {{
            Notification.Builder b;
            if (Build.VERSION.SDK_INT >= 26) {{
                b = new Notification.Builder(c, CH_TIMES);
            }} else {{
                b = new Notification.Builder(c);
                b.setPriority(Notification.PRIORITY_LOW);
            }}
            b.setSmallIcon(c.getResources().getIdentifier("ic_stat_adhan", "drawable", c.getPackageName()));
            b.setColor(0xFFC8A24A);
            b.setContentTitle("مواعيد الصلاة اليوم");
            b.setContentText(lines.split("\\n")[0]);
            b.setStyle(new Notification.BigTextStyle().bigText(lines));
            b.setOngoing(true);
            b.setOnlyAlertOnce(true);
            b.setShowWhen(false);
            b.setVisibility(Notification.VISIBILITY_PUBLIC);
            PendingIntent open = PendingIntent.getActivity(c, 12, openApp(c),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            b.setContentIntent(open);
            nm.notify(TIMES_ID, b.build());
        }} catch (Exception e) {{
        }}
    }}

    static void scheduleRollover(Context c) {{
        try {{
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Calendar cal = Calendar.getInstance();
            cal.add(Calendar.DAY_OF_YEAR, 1);
            cal.set(Calendar.HOUR_OF_DAY, 0);
            cal.set(Calendar.MINUTE, 2);
            cal.set(Calendar.SECOND, 0);
            Intent i = new Intent(c, BootReceiver.class);
            i.setAction("com.rafeeqalqalb.ROLLOVER");
            PendingIntent pi = PendingIntent.getBroadcast(c, 7911, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            try {{
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cal.getTimeInMillis(), pi);
            }} catch (Exception e) {{
                am.set(AlarmManager.RTC_WAKEUP, cal.getTimeInMillis(), pi);
            }}
        }} catch (Exception e) {{
        }}
    }}

    static JSONArray times(Context c) {{
        try {{
            return new JSONArray(prefs(c).getString("times", "[]"));
        }} catch (Exception e) {{
            return new JSONArray();
        }}
    }}

    static void save(Context c, String timesJson, boolean enabled, String audioUrl, int volume) {{
        save(c, timesJson, enabled, audioUrl, volume, 0);
    }}

    static void save(Context c, String timesJson, boolean enabled, String audioUrl, int volume, int leadMs) {{
        prefs(c).edit()
            .putString("times", timesJson == null ? "[]" : timesJson)
            .putBoolean("enabled", enabled)
            .putString("audioUrl", audioUrl == null ? "" : audioUrl)
            .putInt("volume", volume)
            .putInt("lead", leadMs < 0 ? 0 : leadMs)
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
        notifyTimes(c);
        scheduleRollover(c);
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
        RqAdhan.notifyPrayer(context, name);
        RqSilence.start(context);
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
        RqReminders.armAll(context);
        /* لو أُعيد تشغيل الهاتف داخل نافذة السكوت نرجّع الصوت كما كان بدل أن يبقى صامتًا */
        RqSilence.restore(context);
    }}
}}
"""

RQ_SILENCE = """package {package};

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioManager;
import android.os.Build;

/* السكوت وقت الصلاة: نسكت الهاتف عند دخول الوقت لمدة يختارها المستخدم،
   ثم نرجّع حالته كما كانت بالضبط: صامت يبقى صامت، اهتزاز يرجع اهتزاز، رنين يرجع رنين.
   ولا نجعله عاليا أبدا. */
public class RqSilence {{
    static final String PREFS = "rq_silence";
    static final int END_REQ = 7611;

    static SharedPreferences p(Context c) {{
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }}

    static boolean on(Context c) {{
        return p(c).getBoolean("on", false);
    }}

    static void setOn(Context c, boolean v) {{
        p(c).edit().putBoolean("on", v).apply();
    }}

    static int minutes(Context c) {{
        int m = p(c).getInt("minutes", 15);
        return (m == 10 || m == 15 || m == 20) ? m : 15;
    }}

    static void setMinutes(Context c, int m) {{
        if (m != 10 && m != 15 && m != 20) m = 15;
        p(c).edit().putInt("minutes", m).apply();
    }}

    /* إذن الوصول لعدم الإزعاج: أندرويد لا يسمح بتغيير وضع الرنين بدونه */
    static boolean granted(Context c) {{
        if (Build.VERSION.SDK_INT < 23) return false;
        try {{
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            return nm != null && nm.isNotificationPolicyAccessGranted();
        }} catch (Exception e) {{
            return false;
        }}
    }}

    static boolean active(Context c) {{
        return p(c).getLong("until", 0L) > System.currentTimeMillis();
    }}

    static void start(Context c) {{
        if (!on(c) || !granted(c)) return;
        AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        if (am == null) return;
        SharedPreferences sp = p(c);
        if (!sp.getBoolean("have", false)) {{
            sp.edit()
                .putBoolean("have", true)
                .putInt("mode", am.getRingerMode())
                .putInt("vol", am.getStreamVolume(AudioManager.STREAM_RING))
                .apply();
        }}
        long until = System.currentTimeMillis() + minutes(c) * 60000L;
        sp.edit().putLong("until", until).apply();
        try {{
            am.setRingerMode(AudioManager.RINGER_MODE_SILENT);
        }} catch (Exception e) {{
        }}
        scheduleEnd(c, until);
    }}

    static void scheduleEnd(Context c, long at) {{
        try {{
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent i = new Intent(c, SilenceEndReceiver.class);
            PendingIntent pi = PendingIntent.getBroadcast(c, END_REQ, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) {{
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            }} else if (Build.VERSION.SDK_INT >= 23) {{
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            }} else {{
                am.setExact(AlarmManager.RTC_WAKEUP, at, pi);
            }}
        }} catch (Exception e) {{
        }}
    }}

    /* الإرجاع الدقيق: نفس وضع الرنين ونفس درجة صوت الرنين التي كانت قبل الأذان */
    static void restore(Context c) {{
        SharedPreferences sp = p(c);
        if (!sp.getBoolean("have", false)) {{
            sp.edit().putLong("until", 0L).apply();
            return;
        }}
        int mode = sp.getInt("mode", AudioManager.RINGER_MODE_NORMAL);
        int vol = sp.getInt("vol", -1);
        AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        if (am != null) {{
            try {{
                am.setRingerMode(mode);
            }} catch (Exception e) {{
            }}
            try {{
                if (vol >= 0) am.setStreamVolume(AudioManager.STREAM_RING, vol, 0);
            }} catch (Exception e) {{
            }}
        }}
        sp.edit().putBoolean("have", false).putLong("until", 0L).remove("mode").remove("vol").apply();
    }}

    static void restoreIfExpired(Context c) {{
        SharedPreferences sp = p(c);
        if (!sp.getBoolean("have", false)) return;
        if (sp.getLong("until", 0L) <= System.currentTimeMillis()) restore(c);
    }}
}}"""

SILENCE_RECEIVER = """package {package};

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/* نهاية نافذة السكوت: نرجّع الصوت كما كان حتى لو كان التطبيق مغلقا أو مقتولا */
public class SilenceEndReceiver extends BroadcastReceiver {{
    @Override
    public void onReceive(Context context, Intent intent) {{
        RqSilence.restore(context);
    }}
}}"""

SERVICE = """package {package};

import android.app.Service;
import android.content.Intent;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.IBinder;

public class AdhanService extends Service {{
    private MediaPlayer player;
    private int intent_lead = 0;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {{
        String name = intent == null ? "" : intent.getStringExtra("n");
        int volume = intent == null ? 100 : intent.getIntExtra("volume", 100);
        intent_lead = intent == null ? 0 : intent.getIntExtra("lead", 0);
        try {{
            startForeground(RqAdhan.NOTIF_ID, RqAdhan.build(this, "الأذان", (name == null || name.length() == 0) ? "حان الآن وقت الصلاة" : "حان الآن وقت صلاة " + name, RqAdhan.CH_ADHAN, true));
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
            /* تخطّي الثواني الصامتة في أول الملف حتى يبدأ الأذان على التكبيرة */
            int lead = intent_lead;
            if (lead > 0) player.seekTo(lead);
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

ICON_XML = """<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24"
    android:tint="#FFFFFFFF">
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M13.3,1.4a2.6,2.6 0 1,0 2.1,4.2a2.05,2.05 0 1,1 -2.1,-4.2z" />
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M12,5.8c3.5,2.1 5.3,4.6 5.3,7.7V19h2.2v2.6H4.5V19h2.2v-5.5c0,-3.1 1.8,-5.6 5.3,-7.7z" />
</vector>
"""

PLUGIN = """package {package};

import android.content.Context;
import android.content.Intent;
import android.provider.Settings;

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
        String alert = call.getString("alert", null);
        if (alert != null) RqAdhan.setMode(getContext(), alert);
        Integer lead = call.getInt("lead", 0);
        RqAdhan.save(getContext(), times, enabled != null && enabled, audioUrl, volume == null ? 100 : volume,
            lead == null ? 0 : (int) (lead * 1000));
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
    public void silence(PluginCall call) {{
        Context c = getContext();
        JSObject ret = new JSObject();
        ret.put("on", RqSilence.on(c));
        ret.put("minutes", RqSilence.minutes(c));
        ret.put("granted", RqSilence.granted(c));
        ret.put("active", RqSilence.active(c));
        ret.put("until", RqSilence.p(c).getLong("until", 0L));
        call.resolve(ret);
    }}

    @PluginMethod
    public void silenceSet(PluginCall call) {{
        Context c = getContext();
        Boolean on = call.getBoolean("on", Boolean.FALSE);
        Integer mins = call.getInt("minutes", 15);
        RqSilence.setOn(c, on != null && on);
        RqSilence.setMinutes(c, mins == null ? 15 : mins);
        JSObject ret = new JSObject();
        ret.put("on", RqSilence.on(c));
        ret.put("minutes", RqSilence.minutes(c));
        ret.put("granted", RqSilence.granted(c));
        call.resolve(ret);
    }}

    @PluginMethod
    public void silenceGrant(PluginCall call) {{
        try {{
            Intent i = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        }} catch (Exception e) {{
        }}
        call.resolve();
    }}

    @PluginMethod
    public void notify(PluginCall call) {{
        String title = call.getString("title", "رَفِيقُ الْقَلْبِ");
        String body = call.getString("body", "");
        RqAdhan.notifyReminder(getContext(), title, body);
        call.resolve();
    }}

    @PluginMethod
    public void test(PluginCall call) {{
        final Context c = getContext();
        boolean have = RqAdhan.audioFile(c).exists() && RqAdhan.audioFile(c).length() > 100000L;
        RqAdhan.notifyPrayer(c, "تجربة");
        if (!have) {{
            RqAdhan.prefetch(c, RqAdhan.prefs(c).getString("audioUrl", ""));
            /* الملف ينزل في الخلفية: ننتظره ثم نشغّل الصوت بدل أن نبقى صامتين */
            new Thread(new Runnable() {{
                public void run() {{
                    for (int i = 0; i < 40; i++) {{
                        try {{
                            Thread.sleep(1000);
                        }} catch (Exception e) {{
                            break;
                        }}
                        if (RqAdhan.audioFile(c).exists() && RqAdhan.audioFile(c).length() > 100000L) {{
                            RqAdhan.notifyPrayer(c, "تجربة");
                            break;
                        }}
                    }}
                }}
            }}).start();
        }}
        JSObject ret = new JSObject();
        ret.put("audio", have);
        ret.put("notifications", RqAdhan.notificationsAllowed(c));
        call.resolve(ret);
    }}

    @PluginMethod
    public void speak(PluginCall call) {{
        RqTts.speak(getContext(), call.getString("text", ""));
        call.resolve();
    }}

    @PluginMethod
    public void diag(PluginCall call) {{
        Context c = getContext();
        JSObject ret = new JSObject();
        ret.put("notifications", RqAdhan.notificationsAllowed(c));
        ret.put("exact", RqAdhan.canExact(c));
        ret.put("audioBytes", RqAdhan.audioFile(c).exists() ? RqAdhan.audioFile(c).length() : 0);
        ret.put("scheduled", RqAdhan.prefs(c).getInt("scheduled", 0));
        ret.put("enabled", RqAdhan.prefs(c).getBoolean("enabled", false));
        call.resolve(ret);
    }}

    @PluginMethod
    public void notifState(PluginCall call) {{
        Context c = getContext();
        JSObject ret = new JSObject();
        ret.put("allowed", RqAdhan.notificationsAllowed(c));
        ret.put("mode", RqAdhan.mode(c));
        String chId = RqAdhan.chan(c, RqAdhan.CH_REMIND);
        ret.put("channel", chId);
        try {{
            if (android.os.Build.VERSION.SDK_INT >= 26) {{
                android.app.NotificationManager nm = (android.app.NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
                android.app.NotificationChannel nc = nm == null ? null : nm.getNotificationChannel(chId);
                if (nc != null) {{
                    ret.put("sound", nc.getSound() != null);
                    ret.put("vibrate", nc.shouldVibrate());
                    ret.put("importance", nc.getImportance());
                    ret.put("blocked", nc.getImportance() == android.app.NotificationManager.IMPORTANCE_NONE);
                }}
            }}
        }} catch (Exception e) {{
        }}
        call.resolve(ret);
    }}

    @PluginMethod
    public void openNotifSettings(PluginCall call) {{
        Context c = getContext();
        try {{
            Intent i;
            if (android.os.Build.VERSION.SDK_INT >= 26) {{
                i = new Intent(android.provider.Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS);
                i.putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, c.getPackageName());
                i.putExtra(android.provider.Settings.EXTRA_CHANNEL_ID, RqAdhan.chan(c, RqAdhan.CH_REMIND));
            }} else {{
                i = new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                i.putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, c.getPackageName());
            }}
            i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            c.startActivity(i);
        }} catch (Exception e) {{
            try {{
                Intent j = new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                j.putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, c.getPackageName());
                j.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                c.startActivity(j);
            }} catch (Exception e2) {{
            }}
        }}
        call.resolve();
    }}

    @PluginMethod
    public void tally(PluginCall call) {{
        Context c = getContext();
        JSObject ret = new JSObject();
        ret.put("day", RqReminders.dayStamp());
        ret.put("dhikr", RqReminders.tally(c, "dhikr"));
        ret.put("ayah", RqReminders.tally(c, "ayah"));
        call.resolve(ret);
    }}

    @PluginMethod
    public void reminders(PluginCall call) {{
        String plan = call.getString("plan", "{{}}");
        String alert = call.getString("alert", null);
        if (alert != null) RqAdhan.setMode(getContext(), alert);
        RqReminders.save(getContext(), plan);
        int armed = RqReminders.armAll(getContext());
        JSObject ret = new JSObject();
        ret.put("armed", armed);
        call.resolve(ret);
    }}
}}
"""

TTS = """package {package};

import android.content.Context;
import android.speech.tts.TextToSpeech;

import java.util.Locale;

/** نطق التذكير الصوتي بذكر الله داخل التطبيق.
 *  WebView لا يدعم speechSynthesis، فنستخدم محرك النطق في أندرويد نفسه. */
public class RqTts {{
    private static TextToSpeech tts = null;
    private static boolean ready = false;

    static void speak(Context c, final String text) {{
        if (text == null || text.length() == 0) return;
        try {{
            if (tts == null) {{
                tts = new TextToSpeech(c.getApplicationContext(), new TextToSpeech.OnInitListener() {{
                    public void onInit(int status) {{
                        ready = status == TextToSpeech.SUCCESS;
                        if (ready && tts != null) {{
                            try {{
                                tts.setLanguage(new Locale("ar", "EG"));
                            }} catch (Exception e) {{
                            }}
                        }}
                    }}
                }});
            }}
            if (ready && tts != null) {{
                tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "rq");
            }} else {{
                new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(new Runnable() {{
                    public void run() {{
                        try {{
                            if (ready && tts != null) tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "rq");
                        }} catch (Exception e) {{
                        }}
                    }}
                }}, 1500);
            }}
        }} catch (Exception e) {{
        }}
    }}
}}
"""


REMINDERS = """package {package};

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/** جدولة تذكيرات الأذكار و«اقرأ ولو آية» بمنبّهات نظام دقيقة،
 *  فتعمل والتطبيق مغلق وبعد إعادة التشغيل، مثل الأذان تمامًا.
 *  الخطة تصل من الصفحة (js/reminders.js) كـ JSON: لكل نوع {{on, every, pool[]}},
 *  مع نافذة ساعات الهدوء. كل منبّه يحمل عنصرًا واحدًا من النص، وعند انطلاقه
 *  يُظهر الإشعار ثم يجدول المنبّه التالي — سلسلة واحدة لكل نوع. */
public class RqReminders {{
    static final String PREFS = "rq_reminders";
    static final int ID_DHIKR = 1;
    static final int ID_AYAH = 2;
    static final int ID_MEMO = 3;

    static SharedPreferences prefs(Context c) {{
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }}

    static String[] kinds() {{
        return new String[] {{ "dhikr", "ayah", "memo" }};
    }}

    static int kindId(String k) {{
        return "ayah".equals(k) ? ID_AYAH : ("memo".equals(k) ? ID_MEMO : ID_DHIKR);
    }}

    /* عدّاد اليوم يُكتب من الجهاز نفسه لحظة الإشعار، لا من الصفحة،
       فتراه الصفحة صحيحًا في المرة القادمة التي تُفتح فيها. */
    static int dayStamp() {{
        Calendar c = Calendar.getInstance();
        return c.get(Calendar.YEAR) * 1000 + c.get(Calendar.DAY_OF_YEAR);
    }}

    static int tally(Context c, String kind) {{
        if (prefs(c).getInt("tday_" + kind, 0) != dayStamp()) return 0;
        return prefs(c).getInt("tally_" + kind, 0);
    }}

    static int bumpTally(Context c, String kind) {{
        int d = dayStamp();
        int n = prefs(c).getInt("tday_" + kind, 0) == d ? prefs(c).getInt("tally_" + kind, 0) : 0;
        n++;
        prefs(c).edit().putInt("tday_" + kind, d).putInt("tally_" + kind, n).apply();
        return n;
    }}

    static String arNum(int n) {{
        String v = String.valueOf(n);
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < v.length(); i++) {{
            char ch = v.charAt(i);
            b.append(ch >= '0' && ch <= '9' ? (char) ('٠' + (ch - '0')) : ch);
        }}
        return b.toString();
    }}

    static void save(Context c, String plan) {{
        try {{
            new JSONObject(plan);
        }} catch (Exception e) {{
            return;
        }}
        prefs(c).edit().putString("plan", plan).apply();
    }}

    static JSONObject plan(Context c) {{
        try {{
            return new JSONObject(prefs(c).getString("plan", "{{}}"));
        }} catch (Exception e) {{
            return new JSONObject();
        }}
    }}

    static JSONObject part(Context c, String kind) {{
        JSONObject p = plan(c).optJSONObject(kind);
        return p == null ? new JSONObject() : p;
    }}

    static int every(Context c, String kind) {{
        int m = part(c, kind).optInt("every", 0);
        return m < 1 ? 0 : m;
    }}

    static boolean on(Context c, String kind) {{
        return part(c, kind).optBoolean("on", false) && every(c, kind) > 0;
    }}

    static JSONArray pool(Context c, String kind) {{
        JSONArray a = part(c, kind).optJSONArray("pool");
        return a == null ? new JSONArray() : a;
    }}

    static int mins(String s) {{
        try {{
            String[] a = s.split(":");
            return Integer.parseInt(a[0].trim()) * 60 + Integer.parseInt(a[1].trim());
        }} catch (Exception e) {{
            return 0;
        }}
    }}

    static boolean inQuiet(Context c) {{
        try {{
            JSONObject q = plan(c).optJSONObject("quiet");
            if (q == null || !q.optBoolean("on", false)) return false;
            Calendar cal = Calendar.getInstance();
            int cur = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
            int f = mins(q.optString("from", "23:00"));
            int t = mins(q.optString("to", "04:00"));
            return f <= t ? (cur >= f && cur < t) : (cur >= f || cur < t);
        }} catch (Exception e) {{
            return false;
        }}
    }}

    static PendingIntent pi(Context c, String kind) {{
        Intent i = new Intent(c, ReminderAlarmReceiver.class);
        i.setAction("com.rafeeqalqalb.REMINDER");
        i.putExtra("kind", kind);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(c, 8100 + kindId(kind), i, flags);
    }}

    static void arm(Context c, String kind) {{
        if (!on(c, kind)) return;
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        long at = System.currentTimeMillis() + every(c, kind) * 60000L;
        PendingIntent p = pi(c, kind);
        try {{
            boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
            if (exact) {{
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
            }} else {{
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
            }}
        }} catch (Exception e) {{
            try {{
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
            }} catch (Exception e2) {{
            }}
        }}
        prefs(c).edit().putLong("next_" + kind, at).apply();
    }}

    static int armAll(Context c) {{
        int n = 0;
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        for (String k : kinds()) {{
            if (am != null) {{
                try {{
                    am.cancel(pi(c, k));
                }} catch (Exception e) {{
                }}
            }}
            if (on(c, k)) {{
                arm(c, k);
                n++;
            }}
        }}
        return n;
    }}

    static void fire(Context c, String kind) {{
        JSONArray pool = pool(c, kind);
        if (pool.length() > 0 && !inQuiet(c)) {{
            int idx = prefs(c).getInt("idx_" + kind, 0) % pool.length();
            JSONObject item = pool.optJSONObject(idx);
            if (item != null) {{
                RqAdhan.ensureChannel(c);
                String body = item.optString("b", "");
                if (body.indexOf("{{c}}") >= 0) body = body.replace("{{c}}", arNum(bumpTally(c, kind)));
                RqAdhan.notifyReminder(c, item.optString("t", "تذكير"), body);
            }}
            prefs(c).edit().putInt("idx_" + kind, (idx + 1) % pool.length()).apply();
        }}
        arm(c, kind);
    }}
}}
"""

REMINDER_RECEIVER = """package {package};

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class ReminderAlarmReceiver extends BroadcastReceiver {{
    @Override
    public void onReceive(Context context, Intent intent) {{
        String kind = intent == null ? null : intent.getStringExtra("kind");
        if (kind == null || kind.length() == 0) kind = "dhikr";
        RqReminders.fire(context, kind);
    }}
}}
"""


GRADLE = os.path.join(ROOT, "android", "app", "build.gradle")

SIGNING_BLOCK = """    signingConfigs {
        rqstable {
            storeFile file("../../android-keystore/rafeeq-release.jks")
            storePassword "rafeeq-al-qalb-2026"
            keyAlias "rafeeq"
            keyPassword "rafeeq-al-qalb-2026"
        }
    }
    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'
        }
        debug {
            signingConfig signingConfigs.rqstable
        }
    }"""


def patch_signing():
    """One stable signing key for every build.

    assembleDebug on a fresh runner generates a new debug keystore each run, so
    every APK was signed by a different certificate and could not install over
    the previous one. Sign the debug build with the keystore committed in the
    repo instead.
    """
    if not os.path.isfile(GRADLE):
        fail("app/build.gradle not found")
    keystore = os.path.join(ROOT, "android-keystore", "rafeeq-release.jks")
    if not os.path.isfile(keystore):
        fail("keystore missing at android-keystore/rafeeq-release.jks")
    with open(GRADLE, encoding="utf-8") as fh:
        gradle = fh.read()
    if "rqstable" in gradle:
        print("android-adhan: signing already configured")
        return
    pattern = re.compile(
        r"    buildTypes \{\n        release \{\n            minifyEnabled false\n"
        r"            proguardFiles getDefaultProguardFile\('proguard-android.txt'\), 'proguard-rules.pro'\n"
        r"        \}\n    \}"
    )
    if not pattern.search(gradle):
        fail("unexpected buildTypes block in app/build.gradle")
    gradle = pattern.sub(SIGNING_BLOCK, gradle, count=1)
    with open(GRADLE, "w", encoding="utf-8") as fh:
        fh.write(gradle)
    print("android-adhan: debug build now signed with the repo keystore")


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

    if "android.intent.action.TTS_SERVICE" not in manifest:
        queries = ('    <queries>\n'
                   '        <intent>\n'
                   '            <action android:name="android.intent.action.TTS_SERVICE" />\n'
                   '        </intent>\n'
                   '    </queries>\n')
        manifest = manifest.replace("</manifest>", queries + "</manifest>")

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
    drawable = os.path.join(MAIN, "res", "drawable")
    os.makedirs(drawable, exist_ok=True)
    with open(os.path.join(drawable, "ic_stat_adhan.xml"), "w", encoding="utf-8") as fh:
        fh.write(ICON_XML)

    files = {
        "RqAdhan.java": RQ_ADHAN,
        "RqAdhanPlugin.java": PLUGIN,
        "AdhanAlarmReceiver.java": ALARM_RECEIVER,
        "BootReceiver.java": BOOT_RECEIVER,
        "AdhanService.java": SERVICE,
        "RqReminders.java": REMINDERS,
        "RqTts.java": TTS,
        "ReminderAlarmReceiver.java": REMINDER_RECEIVER,
        "RqSilence.java": RQ_SILENCE,
        "SilenceEndReceiver.java": SILENCE_RECEIVER,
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
    patch_signing()


if __name__ == "__main__":
    main()
