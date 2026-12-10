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
    "android.permission.ACCESS_FINE_LOCATION",
    "android.permission.ACCESS_COARSE_LOCATION",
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
    "android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS",
]

APP_CHILDREN = """
        <receiver android:name=".AdhanAlarmReceiver" android:exported="false" />

        <receiver android:name=".AdhanStopReceiver" android:exported="false" />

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

# البث الصوتي للإذاعات: خوادم radiojar بتحوّل الرابط إلى http، وأندرويد بيرفض
# الاتصال غير المشفّر افتراضيًا من targetSdk 28. هنا بنسمح به لـradiojar وحدها
# (وكل نطاقاتها الفرعية لأن السيرفر بيرجّع اسم نود مختلف كل مرة) — مش سماح عام.
NETWORK_CONFIG = """<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="false" />
    <domain-config cleartextTrafficPermitted="true">
        <domain includeSubdomains="true">radiojar.com</domain>
    </domain-config>
</network-security-config>
"""

MAIN_ACTIVITY = """package {package};

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.ValueCallback;
import android.webkit.WebView;
import android.widget.Toast;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {{
    private static final int RQ_PERMS = 4781;
    private long rqLastBack = 0L;

    @Override
    protected void onCreate(Bundle savedInstanceState) {{
        registerPlugin(RqAdhanPlugin.class);
        super.onCreate(savedInstanceState);
        /* الإذاعات: خوادم البث بتحوّل إلى http، والـWebView بيمنع المحتوى المختلط
           افتراضيًا (allowMixedContent=false) فيقف الصوت. السماح هنا للـWebView
           كله لأن WebView مالهاش إعداد لكل نطاق، لكن الاتصال غير المشفّر نفسه
           مسموح لـradiojar وحدها في network_security_config، وباقي الصفحات
           والدومينات بتحمّل https عادي. وكمان بنشغّل الصوت من غير لمسة أولى. */
        try {{
            Runnable rqAudio = new Runnable() {{
                @Override
                public void run() {{
                    try {{
                        if (getBridge() == null) return;
                        WebView v = getBridge().getWebView();
                        if (v == null) return;
                        android.webkit.WebSettings ws = v.getSettings();
                        ws.setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
                        ws.setMediaPlaybackRequiresUserGesture(false);
                    }} catch (Exception e) {{
                    }}
                }}
            }};
            /* مرة فورًا ومرة بعد ما الـWebView يبقى جاهز، لأن getWebView() ممكن
               تكون null في أول لحظة من onCreate */
            rqAudio.run();
            new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(rqAudio, 400);
        }} catch (Exception e) {{
        }}
        RqAdhan.ensureChannel(this);
        RqAdhan.scheduleAll(this);
        /* الأذان يُعاد تسليحه عند كل فتح، أما التذكيرات فكانت تُسلَّح فقط حين تنجح
           الصفحة في دفع خطتها — فأي فشل في الدفع يعني صفر منبّهات بلا رسالة.
           الآن تُعاد من الخطة المحفوظة على الهاتف كما يفعل الأذان. */
        try {{ RqReminders.armAll(this); }} catch (Exception e) {{ }}
        RqSilence.restoreIfExpired(this);
        openPage(getIntent());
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

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {{
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != RQ_PERMS) return;
        boolean any = false;
        if (grantResults != null) {{
            for (int i = 0; i < grantResults.length; i++) {{
                if (grantResults[i] == PackageManager.PERMISSION_GRANTED) {{ any = true; break; }}
            }}
        }}
        RqAdhanPlugin.notePermission(any);
    }}

    @Override
    protected void onNewIntent(Intent intent) {{
        super.onNewIntent(intent);
        setIntent(intent);
        openPage(intent);
    }}

    /* زر الرجوع في الهاتف: كان يُغلق التطبيق من أي قسم. الآن يسأل الصفحة أولًا
       (نافذة مفتوحة أو وجهة داخلية)، ثم يرجع في تاريخ التصفح، ويخرج فقط من
       الصفحة الرئيسية بضغطتين مع رسالة. */
    @Override
    public void onBackPressed() {{
        WebView wv = null;
        try {{
            if (getBridge() != null) wv = getBridge().getWebView();
        }} catch (Exception e) {{
        }}
        if (wv == null) {{ super.onBackPressed(); return; }}
        final WebView view = wv;
        view.evaluateJavascript(
            "(function(){{try{{return (window.rqBack&&window.rqBack())?'h':'p'}}catch(e){{return 'p'}}}})()",
            new ValueCallback<String>() {{
                @Override
                public void onReceiveValue(String v) {{
                    if (v != null && v.indexOf('h') >= 0) return;
                    try {{
                        if (view.canGoBack()) {{ view.goBack(); return; }}
                    }} catch (Exception e) {{
                    }}
                    long now = System.currentTimeMillis();
                    if (now - rqLastBack < 2500L) {{ finish(); return; }}
                    rqLastBack = now;
                    Toast.makeText(MainActivity.this, "اضغط رجوع مرة تانية للخروج", Toast.LENGTH_SHORT).show();
                }}
            }});
    }}

    /* أزرار الصوت تُترك للنظام. كانت هنا دالة تحوّل أي ضغطة على زر الصوت
       (فوق أو تحت أو زرار السماعة) إلى «إيقاف» وقت التشغيل، فكان الصوت يقف
       لحظة محاولة رفعه ولا يمكن رفعه أصلًا. «اقلب الهاتف يوقف» يعمل من
       حسّاس الحركة وحده (RqFlip) بلا حاجة لاعتراض أزرار الصوت. */

    /* الضغط على صف في مجموعة التذكيرات يفتح صفحته هو، لا الصفحة الأولى. */
    private void openPage(Intent it) {{
        if (it == null) return;
        String page = it.getStringExtra("rqPage");
        if (page == null || page.length() == 0) return;
        it.removeExtra("rqPage");
        RqAdhan.setPendingPage(this, page);
        String url = null;
        try {{
            if (getBridge() != null && getBridge().getWebView() != null) {{
                url = getBridge().getWebView().getUrl();
            }}
        }} catch (Exception e) {{
        }}
        if (url == null || url.length() == 0 || url.startsWith("about:")) return;
        try {{
            getBridge().getWebView().loadUrl("javascript:location.href=" + org.json.JSONObject.quote(page));
        }} catch (Exception e) {{
        }}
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
import android.media.AudioManager;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.widget.RemoteViews;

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
    static final int MAX_ALARMS = 40;
    static final int C_GOLD = 0xFFC8A24A;
    static final int C_GREEN = 0xFF5CC46F;
    static final int C_SUN = 0xFFE8B04B;
    static final int C_MOON = 0xFF8E9BE8;
    static final int C_NIGHT = 0xFF9C8CE8;
    static final String APP = "رَفِيقُ الْقَلْبِ";

    static SharedPreferences prefs(Context c) {{
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }}

    static int ic(Context c, String name) {{
        return c.getResources().getIdentifier(name, "drawable", c.getPackageName());
    }}

    /* سجلّ صغير يخبرنا بعد كل حدث: هل جُدول المنبّه، وهل انطلق، وهل بدأ الصوت.
       من غيره يبقى «الأذان لم يصوّت» بلا سبب معروف. */
    static void note(Context c, String k, String v) {{
        try {{
            prefs(c).edit().putString("note_" + k, v == null ? "" : v)
                .putLong("note_" + k + "_t", System.currentTimeMillis()).apply();
        }} catch (Exception e) {{
        }}
    }}

    static String noteText(Context c, String k) {{
        try {{
            long t = prefs(c).getLong("note_" + k + "_t", 0L);
            if (t <= 0) return "";
            return prefs(c).getString("note_" + k, "") + "@" + t;
        }} catch (Exception e) {{
            return "";
        }}
    }}

    /* أيقونة ولون مستقلان لكل نوع تذكير: ورقة للذكر، كتاب للآية، شمس للصباح، قمر للمساء والقيام */
    static int iconFor(Context c, String title) {{
        String t = title == null ? "" : title;
        if (t.indexOf("آية") >= 0) return ic(c, "ic_stat_ayah");
        if (t.indexOf("الصباح") >= 0 || t.indexOf("الضحى") >= 0) return ic(c, "ic_stat_sabah");
        if (t.indexOf("المساء") >= 0 || t.indexOf("النوم") >= 0) return ic(c, "ic_stat_masa");
        if (t.indexOf("قيام") >= 0) return ic(c, "ic_stat_qiyam");
        if (t.indexOf("الجمعة") >= 0) return ic(c, "ic_stat_jumua");
        if (t.indexOf("صيام") >= 0) return ic(c, "ic_stat_siyam");
        if (t.indexOf("ذكر") >= 0 || t.indexOf("ذِكر") >= 0 || t.indexOf("أذكار") >= 0) return ic(c, "ic_stat_dhikr");
        return ic(c, "ic_stat_adhan");
    }}

    static int colorFor(String title) {{
        String t = title == null ? "" : title;
        if (t.indexOf("آية") >= 0) return C_GOLD;
        if (t.indexOf("الصباح") >= 0 || t.indexOf("الضحى") >= 0) return C_SUN;
        if (t.indexOf("المساء") >= 0 || t.indexOf("النوم") >= 0) return C_MOON;
        if (t.indexOf("قيام") >= 0) return C_NIGHT;
        if (t.indexOf("الجمعة") >= 0 || t.indexOf("صيام") >= 0) return C_GREEN;
        if (t.indexOf("ذكر") >= 0 || t.indexOf("ذِكر") >= 0 || t.indexOf("أذكار") >= 0) return C_GREEN;
        return C_GOLD;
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

    /* فتح التطبيق على صفحة معيّنة: الصف الذي يضغطه في مجموعة التذكيرات
       يوصله إلى الصفحة نفسها، لا إلى الصفحة الأولى فقط. */
    static Intent openApp(Context c, String page) {{
        Intent i = openApp(c);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (page != null && page.length() > 0) i.putExtra("rqPage", page);
        return i;
    }}

    /* صفحة يطلبها الإشعار حين لا تكون الواجهة جاهزة بعد: تُحفظ لحظة الضغط
       ويأخذها التطبيق عند أول تحميل. تنتهي صلاحيتها بعد ٣٠ ثانية حتى لا
       تقفز النسخة التالية إلى صفحة قديمة. */
    static void setPendingPage(Context c, String page) {{
        prefs(c).edit().putString("rq_page", page + "|" + System.currentTimeMillis()).apply();
    }}

    static String takePendingPage(Context c) {{
        String v = prefs(c).getString("rq_page", "");
        prefs(c).edit().remove("rq_page").apply();
        if (v == null || v.length() == 0) return "";
        int bar = v.lastIndexOf('|');
        if (bar <= 0) return "";
        long at = 0L;
        try {{
            at = Long.parseLong(v.substring(bar + 1));
        }} catch (Exception e) {{
            return "";
        }}
        if (System.currentTimeMillis() - at > 30000L) return "";
        return v.substring(0, bar);
    }}

    static Notification build(Context c, String title, String body, String channel, boolean ongoing) {{
        return build(c, title, body, channel, ongoing, null, 0, 0);
    }}

    static Notification build(Context c, String title, String body, String channel, boolean ongoing, String group) {{
        return build(c, title, body, channel, ongoing, group, 0, 0);
    }}

    static Notification build(Context c, String title, String body, String channel, boolean ongoing, String group, int iconRes, int color) {{
        return build(c, title, body, channel, ongoing, group, iconRes, color, null);
    }}

    static Notification build(Context c, String title, String body, String channel, boolean ongoing, String group, int iconRes, int color, String sub) {{
        return build(c, title, body, channel, ongoing, group, iconRes, color, sub, 0, null);
    }}

    /* sub: السطر الفرعي (الفاصل الزمني أو صلة التذكير بالأذان) يرسمه أندرويد صغيرًا
       في رأس البطاقة، وفي التذييل بعد فتحها، فلا يزاحم نص الدعاء أو الذكر.
       sortKey يرتب الصفوف داخل المجموعة بترتيب ثابت، وpage تفتح الصفحة عند الضغط. */
    static Notification build(Context c, String title, String body, String channel, boolean ongoing, String group, int iconRes, int color, String sub, int sortKey, String page) {{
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
        b.setSmallIcon(iconRes != 0 ? iconRes : ic(c, "ic_stat_adhan"));
        b.setColor(color != 0 ? color : C_GOLD);
        /* اسم التطبيق يرسمه أندرويد في رأس الإشعار، فلا نكرّره في العنوان ولا في النص ولا في السطر الفرعي */
        String head = title == null || title.length() == 0 ? "تذكير" : title;
        b.setContentTitle(head);
        String text = body == null ? "" : body;
        b.setContentText(text);
        /* النص كاملًا عند فتح الإشعار: العنوان عنوان، والنص هو الدعاء أو الذكر بتمامه */
        Notification.BigTextStyle big = new Notification.BigTextStyle().bigText(text).setBigContentTitle(head);
        if (sub != null && sub.length() > 0) {{
            b.setSubText(sub);
            big.setSummaryText(sub);
        }}
        b.setStyle(big);
        b.setAutoCancel(!ongoing);
        b.setOngoing(ongoing);
        b.setShowWhen(true);
        b.setWhen(System.currentTimeMillis());
        b.setCategory(channel.startsWith(CH_ADHAN) ? Notification.CATEGORY_ALARM : Notification.CATEGORY_REMINDER);
        b.setVisibility(Notification.VISIBILITY_PUBLIC);
        b.setVibrate(new long[] {{ 0, 400, 250, 400, 250, 600 }});
        PendingIntent open = PendingIntent.getActivity(c, 11 + (sortKey > 0 ? sortKey : 0), openApp(c, page),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        b.setContentIntent(open);
        b.addAction(0, "افتح", open);
        if (Build.VERSION.SDK_INT >= 29 && channel.startsWith(CH_ADHAN)) {{
            b.setFullScreenIntent(open, true);
        }}
        if (group != null) {{
            b.setGroup(group);
            b.setGroupSummary(false);
            /* الأحدث لا يمحو غيره: كل نوع في مقعده، والترتيب من sortKey */
            if (Build.VERSION.SDK_INT >= 20 && sortKey > 0) {{
                b.setSortKey(String.format(java.util.Locale.US, "%02d", sortKey));
            }}
        }}
        return b.build();
    }}

    /* «اقترب موعد الصلاة» و«الإقامة»: منبّه نظام مستقل، يعمل والتطبيق مقفول.
       يشغّل المقطع المدمج نفسه الذي تشغّله الصفحة، ويُنشئ إشعارًا مثله. */
    static void notifyClip(Context c, String ty, String name) {{
        boolean pre = "pre".equals(ty);
        String pn = name == null ? "" : name;
        String title = pre ? "اقترب موعد الصلاة" : "حان وقت الإقامة";
        String body = pre ? ("اقترب موعد صلاة " + pn) : ("حان وقت إقامة صلاة " + pn);
        try {{ notifyReminder(c, title, body); }} catch (Exception e) {{ }}
        if ("silent".equals(mode(c))) {{
            note(c, "clip", ty + ":silent");
            return;
        }}
        String asset = pre ? "public/audio/voice/pre-prayer.mp3" : "public/audio/voice/iqama-mid.mp3";
        android.media.MediaPlayer mp = null;
        try {{
            android.content.res.AssetFileDescriptor fd = c.getAssets().openFd(asset);
            mp = new android.media.MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            mp.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
            fd.close();
            final android.media.MediaPlayer fin = mp;
            mp.setOnCompletionListener(new android.media.MediaPlayer.OnCompletionListener() {{
                public void onCompletion(android.media.MediaPlayer p) {{
                    try {{ p.release(); }} catch (Exception e) {{ }}
                }}
            }});
            /* مستوى صوت التذكير الصوتي، لا صوت الأذان: كان التنبيهان يورثان
               سلايدر الأذان، فمن خفّض الأذان خفّ معه التنبيه بلا سبب ظاهر. */
            float v = Math.max(0f, Math.min(1f, prefs(c).getInt("voiceVol", 100) / 100f));
            mp.setVolume(v, v);
            mp.prepare();
            mp.start();
            note(c, "clip", ty + ":ok");
        }} catch (Exception e) {{
            note(c, "clip", ty + ":" + e);
            try {{ if (mp != null) mp.release(); }} catch (Exception e2) {{ }}
        }}
    }}

    /* التذكير الصوتي بذكر الله: يشغّل المقطع المدمج من منبّه النظام والتطبيق مقفول.
       على مسار المنبّه (USAGE_ALARM) لا مسار الإشعارات: كان على أهدأ مسار في
       الهاتف، وكان يورث سلايدر صوت الأذان، فيجيء واطيًا ولا يمكن رفعه. */
    static void playAsset(Context c, String rel, String tag) {{
        if (rel == null || rel.length() == 0) return;
        if ("silent".equals(mode(c))) {{ note(c, tag, "silent"); return; }}
        String asset = rel.startsWith("public/") ? rel : ("public/" + rel);
        android.media.MediaPlayer mp = null;
        try {{
            android.content.res.AssetFileDescriptor fd = c.getAssets().openFd(asset);
            mp = new android.media.MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            mp.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
            fd.close();
            final android.media.MediaPlayer fin = mp;
            mp.setOnCompletionListener(new android.media.MediaPlayer.OnCompletionListener() {{
                public void onCompletion(android.media.MediaPlayer p) {{
                    try {{ p.release(); }} catch (Exception e) {{ }}
                    RqFocus.abandon();
                }}
            }});
            /* مستوى خاص بالتذكير الصوتي، لا صوت الأذان */
            float v = Math.max(0f, Math.min(1f, prefs(c).getInt("voiceVol", 100) / 100f));
            mp.setVolume(v, v);
            RqFocus.request(c, null);
            mp.prepare();
            mp.start();
            note(c, tag, "ok:" + asset);
        }} catch (Exception e) {{
            note(c, tag, "fail:" + e);
            try {{ if (mp != null) mp.release(); }} catch (Exception e2) {{ }}
            RqFocus.abandon();
        }}
    }}

    static void notifyPrayer(Context c, String name) {{
        ensureChannel(c);
        /* ختم وقت آخر إشعار في مخزن التذكيرات نفسه، فتعرف جدولة التذكيرات
           كم مضى على آخر ما وصله. */
        c.getSharedPreferences("rq_reminders", Context.MODE_PRIVATE).edit()
            .putLong("lastFire", System.currentTimeMillis()).apply();

        /* «تجربة» ليست أذانًا حقيقيًا فلا تكتب فوق سجل آخر أذان انطلق */
        if (name != null && !"تجربة".equals(name)) note(c, "fire", name);
        String body = name == null || name.length() == 0 ? "حان الآن وقت الصلاة" : "حان الآن وقت صلاة " + name;
        boolean haveAudio = audioFile(c).exists() && audioFile(c).length() > 100000L;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {{
            try {{
                nm.notify(NOTIF_ID, build(c, "الأذان", body, haveAudio ? CH_ADHAN : CH_ADHAN + "_t", false));
            }} catch (Exception e) {{
            }}
        }}
        /* الصوت لا يتبع نمط إشعارات التذكيرات ولا وضع الصامت ولا نافذة السكوت:
           الأذان يُسمع إلا إذا اختار المستخدم «صامت» للأذان نفسه. */
        if ("silent".equals(mode(c))) {{
            note(c, "start", "silent-mode");
            return;
        }}
        /* نفس الصلاة مرتين: منبّه مكرر كان يقطع الصوت ويعيده من أوله.
           نمنع تشغيل الصوت لنفس الصلاة داخل عشر دقائق، ويبقى الإشعار. */
        String pk = prefs(c).getString("lastK", "");
        long nowP = System.currentTimeMillis();
        boolean dup = name != null && !"تجربة".equals(name) && pk.length() > 0
            && pk.equals(prefs(c).getString("lastPlayK", ""))
            && (nowP - prefs(c).getLong("lastPlayAt", 0L)) < 10 * 60000L;
        if (dup) {{
            note(c, "start", "dup:" + pk);
            return;
        }}
        prefs(c).edit().putString("lastPlayK", pk).putLong("lastPlayAt", nowP).apply();
        Intent svc = new Intent(c, AdhanService.class);
        svc.putExtra("n", name);
        svc.putExtra("k", prefs(c).getString("lastK", ""));
        svc.putExtra("stop", prefs(c).getInt("stop", 0));
        svc.putExtra("cut", prefs(c).getInt("cut", 0));
        svc.putExtra("volume", prefs(c).getInt("volume", 100));
        svc.putExtra("lead", prefs(c).getInt("lead", 0));
        try {{
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(svc);
            else c.startService(svc);
            note(c, "start", haveAudio ? "service" : "service-tone");
        }} catch (Exception e) {{
            note(c, "start", "fgs:" + e);
            try {{
                c.startService(svc);
                note(c, "start", "startService");
            }} catch (Exception e2) {{
                note(c, "start", "fail:" + e2);
                /* آخر محاولة: تشغيل الصوت داخل مستقبل المنبّه نفسه */
                AdhanService.playDirect(c, name, prefs(c).getInt("volume", 100), prefs(c).getInt("lead", 0));
            }}
        }}
    }}

    /* مقعد ثابت لكل نوع تذكير: الإشعار الجديد يحل محل القديم من نفس النوع
       بدل أن تتراكم نسخة لكل مرة. */
    static final int SLOT_DHIKR = REMIND_ID;
    static final int SLOT_AYAH = REMIND_ID + 1;
    static final int SLOT_MEMO = REMIND_ID + 2;
    static final int SLOT_OTHER = REMIND_ID + 3;
    static final int SLOT_POST = REMIND_ID + 4;
    static final int SLOT_AFTER = REMIND_ID + 5;
    static final int SLOT_VOICE = REMIND_ID + 6;
    static final int SLOT_SMART = REMIND_ID + 20;
    static final String[] SMART_IDS = {{ "sabah", "duha", "masa", "noom", "qiyam", "jumua", "istijaba", "siyam" }};

    static int smartSlot(String id) {{
        for (int i = 0; i < SMART_IDS.length; i++) {{
            if (SMART_IDS[i].equals(id)) return SLOT_SMART + i;
        }}
        return SLOT_OTHER;
    }}

    static int slotFor(String title) {{
        String t = title == null ? "" : title;
        if (t.indexOf("آية") >= 0) return SLOT_AYAH;
        if (t.indexOf("مذكرة") >= 0) return SLOT_MEMO;
        if (t.indexOf("ذِكر") >= 0 || t.indexOf("ذكر") >= 0) return SLOT_DHIKR;
        return SLOT_OTHER;
    }}

    static void notifyReminder(Context c, String title, String body) {{
        notifyReminder(c, title, body, slotFor(title));
    }}

    static void notifyReminder(Context c, String title, String body, int id) {{
        notifyReminder(c, title, body, id, null);
    }}

    static void notifyReminder(Context c, String title, String body, int id, String sub) {{
        notifyReminder(c, title, body, id, sub, null, null, null, null);
    }}

    /* مجموعة واحدة للتذكيرات: لكل نوع إشعاره المستقل بمقعده الثابت، وفوقها
       بطاقة تجميع تسردها بترتيب ثابت. الجديد لا يمحو غيره، والنوع نفسه
       يجدد بطاقته فقط. */
    static final String GROUP_REMIND = "rq_reminders";
    static final int SUMMARY_ID = REMIND_ID + 40;
    static final String SET_KEY = "rqset";
    static final String[] ORDER = {{ "siyam", "qiyam", "noom", "masa", "sabah", "duha",
                                    "jumua", "istijaba", "post", "after", "dhikr", "ayah", "memo" }};

    static int orderOf(String type) {{
        if (type == null) return 60;
        for (int i = 0; i < ORDER.length; i++) {{
            if (ORDER[i].equals(type)) return i + 1;
        }}
        return 60;
    }}

    static String ar(int n) {{
        String v = String.valueOf(n);
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < v.length(); i++) {{
            char ch = v.charAt(i);
            b.append(ch >= '0' && ch <= '9' ? (char) ('٠' + (ch - '0')) : ch);
        }}
        return b.toString();
    }}

    static String clip(String s, int n) {{
        String t = s == null ? "" : s.replace('\\n', ' ').replace('\\r', ' ').trim();
        if (t.length() <= n) return t;
        return t.substring(0, n - 1) + "…";
    }}

    static JSONArray setOf(Context c) {{
        try {{
            return new JSONArray(prefs(c).getString(SET_KEY, "[]"));
        }} catch (Exception e) {{
            return new JSONArray();
        }}
    }}

    /* نُبقي آخر ثمانية صفوف حتى لا تتضخم البطاقة */
    static void remember(Context c, String type, String emoji, String name, String desc, String body) {{
        JSONArray a = setOf(c);
        JSONArray out = new JSONArray();
        for (int i = 0; i < a.length(); i++) {{
            JSONObject o = a.optJSONObject(i);
            if (o == null) continue;
            if (type.equals(o.optString("type"))) continue;
            out.put(o);
        }}
        try {{
            JSONObject n = new JSONObject();
            n.put("type", type);
            n.put("emoji", emoji == null ? "" : emoji);
            n.put("name", name == null ? "" : name);
            n.put("desc", desc == null ? "" : desc);
            n.put("body", body == null ? "" : body);
            n.put("at", System.currentTimeMillis());
            out.put(n);
        }} catch (Exception e) {{
        }}
        while (out.length() > 8) {{
            JSONArray t = new JSONArray();
            for (int i = 1; i < out.length(); i++) t.put(out.opt(i));
            out = t;
        }}
        prefs(c).edit().putString(SET_KEY, out.toString()).apply();
    }}

    /* البطاقة المجمّعة: في الوضع المطوي قائمة مرتبة، وفي المفتوح كل صف إشعاره */
    static void postSummary(Context c) {{
        try {{
            ensureChannel(c);
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            JSONArray a = setOf(c);
            if (a.length() == 0) {{
                nm.cancel(SUMMARY_ID);
                return;
            }}
            java.util.ArrayList<JSONObject> list = new java.util.ArrayList<JSONObject>();
            for (int i = 0; i < a.length(); i++) {{
                JSONObject o = a.optJSONObject(i);
                if (o != null) list.add(o);
            }}
            java.util.Collections.sort(list, new java.util.Comparator<JSONObject>() {{
                public int compare(JSONObject x, JSONObject y) {{
                    int d = orderOf(x.optString("type")) - orderOf(y.optString("type"));
                    if (d != 0) return d;
                    return x.optLong("at") < y.optLong("at") ? -1 : 1;
                }}
            }});
            Notification.InboxStyle st = new Notification.InboxStyle();
            st.setBigContentTitle("تذكيرات رَفِيقُ الْقَلْبِ");
            for (int i = 0; i < list.size(); i++) {{
                JSONObject o = list.get(i);
                String line = (o.optString("emoji", "") + " " + o.optString("name", "") + " • " + o.optString("desc", "")).trim();
                st.addLine(line + " — " + clip(o.optString("body", ""), 44));
            }}
            st.setSummaryText(ar(list.size()) + " تذكيرات");
            Notification.Builder b;
            if (Build.VERSION.SDK_INT >= 26) {{
                b = new Notification.Builder(c, chan(c, CH_REMIND));
            }} else {{
                b = new Notification.Builder(c);
                b.setPriority(Notification.PRIORITY_DEFAULT);
            }}
            b.setSmallIcon(ic(c, "ic_stat_dhikr"));
            b.setColor(C_GOLD);
            b.setContentTitle("تذكيرات رَفِيقُ الْقَلْبِ");
            b.setContentText(clip(list.get(0).optString("body", ""), 60));
            b.setStyle(st);
            b.setGroup(GROUP_REMIND);
            b.setGroupSummary(true);
            b.setAutoCancel(true);
            b.setOnlyAlertOnce(true);
            b.setShowWhen(false);
            b.setVisibility(Notification.VISIBILITY_PUBLIC);
            if (Build.VERSION.SDK_INT >= 26) {{
                b.setGroupAlertBehavior(Notification.GROUP_ALERT_CHILDREN);
            }}
            PendingIntent open = PendingIntent.getActivity(c, 12, openApp(c),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            b.setContentIntent(open);
            nm.notify(SUMMARY_ID, b.build());
        }} catch (Exception e) {{
        }}
    }}

    static void notifyReminder(Context c, String title, String body, int id, String sub,
                               String type, String emoji, String desc, String page) {{
        ensureChannel(c);
        /* ختم وقت آخر إشعار في مخزن التذكيرات نفسه، فتعرف جدولة التذكيرات
           كم مضى على آخر ما وصله. */
        c.getSharedPreferences("rq_reminders", Context.MODE_PRIVATE).edit()
            .putLong("lastFire", System.currentTimeMillis()).apply();

        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        String t = title == null ? "" : title;
        String head = (emoji == null || emoji.length() == 0 ? "" : emoji + " ") + t
            + (desc == null || desc.length() == 0 ? "" : " • " + desc);
        try {{
            nm.notify(id, build(c, head, body, CH_REMIND, false, GROUP_REMIND,
                iconFor(c, t), colorFor(t), sub, orderOf(type), page));
        }} catch (Exception e) {{
            return;
        }}
        remember(c, type == null ? "other" : type, emoji, t, desc, body);
        postSummary(c);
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
            if (n > 0) return sb.toString();
            /* لا صلوات متبقية اليوم: نعرض أقرب المواقيت القادمة بدل أن نقول «لا توجد مواقيت» */
            long now = System.currentTimeMillis();
            SimpleDateFormat fd = new SimpleDateFormat("d MMM h:mm a", new Locale("ar", "EG"));
            for (int i = 0; i < a.length() && n < 6; i++) {{
                JSONObject o = a.optJSONObject(i);
                if (o == null) continue;
                long t = o.optLong("t");
                if (t <= now) continue;
                if (n > 0) sb.append("\\n");
                sb.append(o.optString("n", "")).append("   ").append(fd.format(new Date(t)));
                n++;
            }}
            return n == 0 ? null : sb.toString();
        }} catch (Exception e) {{
            return null;
        }}
    }}

    static boolean barOn(Context c) {{
        return prefs(c).getBoolean("bar", true);
    }}

    static void setBar(Context c, boolean on) {{
        prefs(c).edit().putBoolean("bar", on).apply();
        if (on) scheduleBarRefresh(c);
    }}

    static void cancelBar(Context c) {{
        try {{
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(TIMES_ID);
        }} catch (Exception e) {{
        }}
    }}

    /* الصلاة القادمة بصيغتها النهائية: الاسم ووقته، لا عدّاد يتأخر */
    static String nextText(Context c) {{
        try {{
            JSONArray a = times(c);
            long now = System.currentTimeMillis();
            SimpleDateFormat f = new SimpleDateFormat("h:mm a", new Locale("ar", "EG"));
            for (int i = 0; i < a.length(); i++) {{
                JSONObject o = a.optJSONObject(i);
                if (o == null) continue;
                long t = o.optLong("t");
                /* تنبيه ما قبل الصلاة والإقامة ليسا صلاة: لا يظهران في «الصلاة القادمة» */
                if (o.optString("ty", "").length() > 0) continue;
                if (t <= now) continue;
                return o.optString("n", "") + " — " + f.format(new Date(t));
            }}
        }} catch (Exception e) {{
        }}
        return null;
    }}

    /* بطاقة المواقيت: الصلاة القادمة ووقتها، عدّاد تنازلي، شريط تقدّم بين الصلاتين،
       ومضى على الصلاة السابقة. العدّادان يديرهما النظام فلا يتجمدان. */
    static RemoteViews card(Context c) {{
        try {{
            JSONArray a = times(c);
            long now = System.currentTimeMillis();
            SimpleDateFormat f = new SimpleDateFormat("h:mm a", new Locale("ar", "EG"));
            long prevT = 0, nextT = 0;
            String prevN = "", nextN = "";
            for (int i = 0; i < a.length(); i++) {{
                JSONObject o = a.optJSONObject(i);
                if (o == null) continue;
                /* تنبيه ما قبل الصلاة والإقامة ليسا صلاة: لا يظهران في «الصلاة القادمة» */
                if (o.optString("ty", "").length() > 0) continue;
                long t = o.optLong("t");
                if (t <= 0) continue;
                if (t <= now) {{
                    if (t > prevT) {{
                        prevT = t;
                        prevN = o.optString("n", "");
                    }}
                }} else if (nextT == 0) {{
                    nextT = t;
                    nextN = o.optString("n", "");
                }}
            }}
            if (nextT == 0) return null;
            RemoteViews rv = new RemoteViews(c.getPackageName(), R.layout.rq_times);
            rv.setTextViewText(R.id.rq_title, "صلاة " + nextN + " · " + f.format(new Date(nextT)));
            rv.setTextViewText(R.id.rq_left, "باقي على الصلاة");
            /* عدّاد النظام يعمل على زمن تشغيل الجهاز لا على ساعة الحائط:
               نمرّر أساسًا محسوبًا من elapsedRealtime وإلا ظهر رقم فلكي لا يتحرك */
            long el = android.os.SystemClock.elapsedRealtime();
            if (Build.VERSION.SDK_INT >= 24) rv.setChronometerCountDown(R.id.rq_count, true);
            rv.setChronometer(R.id.rq_count, el + (nextT - now), "%s", true);
            if (prevT > 0) {{
                rv.setTextViewText(R.id.rq_prev, "مضى على " + prevN);
                rv.setChronometer(R.id.rq_prev_val, el - (now - prevT), "%s", true);
                int prog = 0;
                if (nextT > prevT) {{
                    prog = (int) ((now - prevT) * 1000L / (nextT - prevT));
                    if (prog < 0) prog = 0;
                    if (prog > 1000) prog = 1000;
                }}
                rv.setProgressBar(R.id.rq_bar, 1000, prog, false);
            }} else {{
                rv.setTextViewText(R.id.rq_prev, "مواقيت اليوم");
                rv.setViewVisibility(R.id.rq_prev_val, android.view.View.GONE);
                rv.setProgressBar(R.id.rq_bar, 1000, 0, false);
            }}
            rv.setTextViewText(R.id.rq_app, APP);
            return rv;
        }} catch (Exception e) {{
            return null;
        }}
    }}

    static final int BAR_OK = 1;
    static final int BAR_OFF = 0;
    static final int BAR_NO_TIMES = -1;
    static final int BAR_NO_NM = -2;
    static final int BAR_ERROR = -3;

    /* رمز الحالة الحقيقي: ظهر الشريط، أو السبب الحقيقي لعدم ظهوره */
    static int notifyTimesStatus(Context c) {{
        try {{
            ensureChannel(c);
            if (!barOn(c)) {{
                cancelBar(c);
                return BAR_OFF;
            }}
            String lines = timesText(c);
            if (lines == null) {{
                note(c, "bar", "no-times");
                return BAR_NO_TIMES;
            }}
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) {{
                note(c, "bar", "no-manager");
                return BAR_NO_NM;
            }}
            String next = nextText(c);
            try {{
                nm.notify(TIMES_ID, barNotification(c, lines, next, true));
                note(c, "bar", "ok");
                return BAR_OK;
            }} catch (Exception e1) {{
                /* البطاقة المخصصة قد تفشل على واجهة مصنّع: ننشر إشعارًا عاديًا بدلها */
                try {{
                    nm.notify(TIMES_ID, barNotification(c, lines, next, false));
                    note(c, "bar", "plain:" + e1);
                    return BAR_OK;
                }} catch (Exception e2) {{
                    note(c, "bar", "fail:" + e2);
                    return BAR_ERROR;
                }}
            }}
        }} catch (Exception e) {{
            note(c, "bar", "crash:" + e);
            return BAR_ERROR;
        }}
    }}

    static boolean notifyTimes(Context c) {{
        return notifyTimesStatus(c) == BAR_OK;
    }}

    static Notification barNotification(Context c, String lines, String next, boolean custom) {{
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {{
            b = new Notification.Builder(c, CH_TIMES);
        }} else {{
            b = new Notification.Builder(c);
            b.setPriority(Notification.PRIORITY_LOW);
        }}
        b.setSmallIcon(ic(c, "ic_stat_adhan"));
        b.setColor(C_GOLD);
        b.setContentTitle(next == null ? "مواعيد الصلاة اليوم" : "الصلاة القادمة");
        b.setContentText(next == null ? lines.split("\\n")[0] : next);
        RemoteViews rv = (custom && Build.VERSION.SDK_INT >= 24) ? card(c) : null;
        if (rv != null) {{
            b.setCustomContentView(rv);
            b.setStyle(new Notification.DecoratedCustomViewStyle());
        }} else {{
            b.setStyle(new Notification.BigTextStyle().bigText(next == null ? lines : next + "\\n" + lines));
        }}
        b.setOngoing(true);
        b.setOnlyAlertOnce(true);
        b.setShowWhen(false);
        b.setVisibility(Notification.VISIBILITY_PUBLIC);
        PendingIntent open = PendingIntent.getActivity(c, 12, openApp(c),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        b.setContentIntent(open);
        return b.build();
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

    /* حفظ المواقيت وحدها: الشريط يحتاجها حتى لو لم تُجدول المنبّهات بعد */
    static void saveTimes(Context c, String timesJson) {{
        try {{
            JSONArray a = new JSONArray(timesJson);
            if (a.length() == 0) return;
            prefs(c).edit().putString("times", a.toString()).apply();
        }} catch (Exception e) {{
        }}
    }}

    static PendingIntent alarmIntent(Context c, long t, String k, String n, String ty) {{
        Intent i = new Intent(c, AdhanAlarmReceiver.class);
        i.putExtra("k", k);
        i.putExtra("n", n);
        i.putExtra("ty", ty == null ? "" : ty);
        int code = (int) ((t / 1000L) % 2000000000L);
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }}

    /* كم ثانية يظل صوت الأذان المختار يعمل — نقرأه من الملف المدمج نفسه.
       أطوال المؤذنين مختلفة (العفاسي ٢٤٢ ثانية، زهراني ١٣٢)، و«دعاء بعد الأذان»
       كان يُسلَّح على دقيقتين ثابتتين من بداية الأذان فيصل وال صوت شغّال.
       صفر يعني: الأذان متوقف أو صامت، فلا نعتمد على طوله. */
    static int adhanPlaySeconds(Context c) {{
        try {{
            if (!prefs(c).getBoolean("enabled", false)) return 0;
            if ("silent".equals(mode(c))) return 0;
        }} catch (Exception e) {{
            return 0;
        }}
        int dur = 0;
        try {{
            String url = prefs(c).getString("audioUrl", "");
            String key = (url != null && url.startsWith("local:")) ? url.substring(6) : "alafasy1";
            String asset = RqAdhanFiles.bundledAsset(key);
            if (asset != null && asset.length() > 0) {{
                android.content.res.AssetFileDescriptor fd = c.getAssets().openFd(asset);
                android.media.MediaPlayer mp = new android.media.MediaPlayer();
                try {{
                    mp.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
                    mp.prepare();
                    dur = mp.getDuration() / 1000;
                }} finally {{
                    try {{ fd.close(); }} catch (Exception e2) {{ }}
                    try {{ mp.release(); }} catch (Exception e3) {{ }}
                }}
            }}
        }} catch (Exception e) {{
            dur = 0;
        }}
        int lead = prefs(c).getInt("lead", 0) / 1000;
        int played = dur > 0 ? dur - lead : 0;
        int cut = prefs(c).getInt("cut", 0);
        if (cut > 0) {{
            int c2 = Math.max(1, cut - lead);
            if (played == 0 || c2 < played) played = c2;
        }}
        return played < 30 ? 0 : played;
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
            am.cancel(alarmIntent(c, t, o.optString("k"), o.optString("n"), o.optString("ty")));
        }}
    }}

    /* الأكواد التي سلّحناها فعليًا في آخر جدولة. كان cancelAll يلغي أكواد
       المصفوفة الحالية فقط، فإذا تغيّرت المواقيت (تحديث موقع أو طريقة حساب
       أو تعديل دقائق صلاة) صارت أكواد المصفوفة القديمة غير معروفة ولا تُلغى،
       فتبقى مسلَّحة وتنطلق مع الجديدة: أذانان لنفس الصلاة، والثاني يقطع
       الأول ويعيده من أوله. */
    static void cancelStored(Context c) {{
        try {{
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            JSONArray prev = new JSONArray(prefs(c).getString("adhanCodes", "[]"));
            for (int i = 0; i < prev.length(); i++) {{
                int code = prev.optInt(i, 0);
                if (code == 0) continue;
                Intent oi = new Intent(c, AdhanAlarmReceiver.class);
                try {{
                    am.cancel(PendingIntent.getBroadcast(c, code, oi,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
                }} catch (Exception e) {{
                }}
            }}
            prefs(c).edit().putString("adhanCodes", "[]").apply();
        }} catch (Exception e) {{
        }}
    }}

    static int scheduleAll(Context c) {{
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return 0;
        notifyTimes(c);
        scheduleRollover(c);
        boolean enabled = prefs(c).getBoolean("enabled", false);
        JSONArray a = times(c);
        /* مصفوفة مواقيت فارغة (حساب لم يكتمل) لا تُلغي ما هو مسلَّح: لا شيء
           نُعيد تسليحه بدلًا منه، فيبقى أذان الغد مسلَّحًا كما هو. الإلغاء
           يحدث فقط حين نملك مواقيت نسلّحها من جديد، أو حين أُوقف الأذان. */
        if (a.length() == 0 && enabled) {{
            int kept = prefs(c).getInt("scheduled", 0);
            note(c, "arm", "keep:" + kept);
            scheduleBarRefresh(c);
            return kept;
        }}
        cancelAll(c);
        cancelStored(c);
        int count = 0;
        JSONArray codes = new JSONArray();
        if (!enabled) {{
            prefs(c).edit().putInt("scheduled", 0).apply();
            note(c, "arm", "off");
            scheduleBarRefresh(c);
            return 0;
        }}
        long now = System.currentTimeMillis();
        for (int i = 0; i < a.length() && count < MAX_ALARMS; i++) {{
            JSONObject o = a.optJSONObject(i);
            if (o == null) continue;
            long t = o.optLong("t");
            if (t <= now + 5000L) continue;
            PendingIntent pi = alarmIntent(c, t, o.optString("k"), o.optString("n"), o.optString("ty"));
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
            codes.put((int) ((t / 1000L) % 2000000000L));
            count++;
        }}
        prefs(c).edit().putInt("scheduled", count).putString("adhanCodes", codes.toString()).apply();
        note(c, "arm", count + "/" + (canExact(c) ? "exact" : "inexact"));
        scheduleBarRefresh(c);
        return count;
    }}

    /* تجديد الشريط عند الصلاة القادمة وبحد أقصى كل ربع ساعة،
       فيتبدّل «الصلاة القادمة» والعدّاد وشريط التقدّم دون فتح التطبيق. */
    static void scheduleBarRefresh(Context c) {{
        try {{
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            if (!barOn(c)) return;
            long now = System.currentTimeMillis();
            long at = now + 15 * 60000L;
            JSONArray a = times(c);
            for (int i = 0; i < a.length(); i++) {{
                JSONObject o = a.optJSONObject(i);
                if (o == null) continue;
                long t = o.optLong("t");
                /* تنبيه ما قبل الصلاة والإقامة ليسا صلاة: لا يظهران في «الصلاة القادمة» */
                if (o.optString("ty", "").length() > 0) continue;
                if (t <= now + 30000L) continue;
                if (t + 5000L < at) at = t + 5000L;
                break;
            }}
            Intent i2 = new Intent(c, BootReceiver.class);
            i2.setAction("com.rafeeqalqalb.BAR");
            PendingIntent pi = PendingIntent.getBroadcast(c, 7921, i2,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
            if (exact) {{
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            }} else {{
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            }}
        }} catch (Exception e) {{
        }}
    }}

    static void prefetch(final Context c, final String url) {{
        if (url == null || url.length() == 0) return;
        if (!url.startsWith("http")) return;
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
        String key = intent == null ? "" : intent.getStringExtra("k");
        String ty = intent == null ? "" : intent.getStringExtra("ty");
        /* تنبيه ما قبل الصلاة والإقامة: مقطع + إشعار فقط، ولا أذان ولا كتم للهاتف */
        if ("pre".equals(ty) || "iqama".equals(ty)) {{
            try {{
                RqAdhan.notifyClip(context, ty, name);
            }} catch (Exception e) {{
                try {{ RqAdhan.note(context, "clip", String.valueOf(e)); }} catch (Exception e2) {{ }}
            }}
            try {{
                RqAdhan.scheduleAll(context);
            }} catch (Exception e) {{
            }}
            return;
        }}
        try {{
            RqAdhan.prefs(context).edit().putString("lastK", key == null ? "" : key).apply();
        }} catch (Exception e) {{
        }}
        try {{
            RqAdhan.notifyPrayer(context, name);
        }} catch (Exception e) {{
            RqAdhan.note(context, "fire", "notify-fail:" + e);
        }}
        try {{
            RqSilence.start(context);
        }} catch (Exception e) {{
        }}
        try {{
            RqAdhan.scheduleAll(context);
        }} catch (Exception e) {{
        }}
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
        String a = intent == null ? "" : intent.getAction();
        /* منبّه تجديد شريط المواقيت: يحدّث الشريط فقط، ولا يعيد جدولة كل شيء */
        if ("com.rafeeqalqalb.BAR".equals(a)) {{
            try {{
                RqAdhan.notifyTimes(context);
            }} catch (Exception e) {{
            }}
            RqAdhan.scheduleBarRefresh(context);
            return;
        }}
        RqAdhan.ensureChannel(context);
        RqAdhan.scheduleAll(context);
        RqReminders.armAll(context);
        /* لو أُعيد تشغيل الهاتف داخل نافذة السكوت نرجّع الصوت كما كان بدل أن يبقى صامتًا */
        RqSilence.restore(context);
    }}
}}
"""

RQ_FLIP = """package {package};

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.os.Build;

/** إسكات الأذان بقلب الهاتف على وجهه: نقرأ مستشعر التسارع أثناء التشغيل فقط،
 *  وعندما يصبح الوجه لأسفل (z أقل من ‎-8.5) نوقف الصوت. لا صلاحية ولا خدمة دائمة. */
public class RqFlip implements SensorEventListener {{
    private static RqFlip cur = null;
    private final SensorManager sm;
    private final Sensor sensor;
    private final Runnable onFlip;
    private int down = 0;

    private RqFlip(Context c, Runnable r) {{
        sm = (SensorManager) c.getSystemService(Context.SENSOR_SERVICE);
        sensor = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        onFlip = r;
    }}

    static void start(Context c, Runnable r) {{
        stop();
        try {{
            if (!RqAdhan.prefs(c).getBoolean("flip", true)) return;
            RqFlip f = new RqFlip(c, r);
            if (f.sensor == null) return;
            if (f.sm.registerListener(f, f.sensor, SensorManager.SENSOR_DELAY_NORMAL)) cur = f;
        }} catch (Exception e) {{
        }}
    }}

    static void stop() {{
        try {{ if (cur != null) cur.sm.unregisterListener(cur); }} catch (Exception e) {{ }}
        cur = null;
    }}

    static boolean active() {{ return cur != null; }}

    /** يُنادى من زر الصوت أو من القلب: يوقف المستشعر ثم ينفّذ الإيقاف. */
    static void byUser() {{
        RqFlip f = cur;
        stop();
        try {{ if (f != null && f.onFlip != null) f.onFlip.run(); }} catch (Exception e) {{ }}
    }}

    @Override
    public void onSensorChanged(SensorEvent e) {{
        try {{
            float z = e.values[2];
            if (z < -8.5f) {{ if (++down >= 2) byUser(); }} else down = 0;
        }} catch (Exception ex) {{
        }}
    }}

    @Override
    public void onAccuracyChanged(Sensor s, int a) {{
    }}
}}

/* تركيز الصوت: نطلبه للأذان والذكر حتى لا يبقى الصوت مكتومًا لأن تطبيقًا آخر
   يملك التركيز، ونرجّعه بعد الانتهاء. الأذان والذكر مؤقتان: تركيز مؤقت. */
class RqFocus {{
    private static AudioManager am = null;
    private static Object req = null;
    private static boolean held = false;
    private static Runnable onLoss = null;

    private static final AudioManager.OnAudioFocusChangeListener LISTENER =
        new AudioManager.OnAudioFocusChangeListener() {{
            public void onAudioFocusChange(int f) {{
                if (f == AudioManager.AUDIOFOCUS_LOSS) {{
                    Runnable r = onLoss;
                    abandon();
                    if (r != null) {{
                        try {{ r.run(); }} catch (Exception e) {{ }}
                    }}
                }}
            }}
        }};

    static boolean request(Context c, Runnable loss) {{
        try {{
            am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return false;
            onLoss = loss;
            int res;
            if (Build.VERSION.SDK_INT >= 26) {{
                android.media.AudioFocusRequest r = new android.media.AudioFocusRequest.Builder(
                        AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                    .setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                    .setWillPauseWhenDucked(false)
                    .setOnAudioFocusChangeListener(LISTENER)
                    .build();
                req = r;
                res = am.requestAudioFocus(r);
            }} else {{
                res = am.requestAudioFocus(LISTENER, AudioManager.STREAM_ALARM,
                        AudioManager.AUDIOFOCUS_GAIN_TRANSIENT);
            }}
            held = (res == AudioManager.AUDIOFOCUS_REQUEST_GRANTED);
            return held;
        }} catch (Exception e) {{
            held = false;
            return false;
        }}
    }}

    static void abandon() {{
        try {{
            if (am != null && held) {{
                if (Build.VERSION.SDK_INT >= 26 && req instanceof android.media.AudioFocusRequest) {{
                    am.abandonAudioFocusRequest((android.media.AudioFocusRequest) req);
                }} else {{
                    am.abandonAudioFocus(LISTENER);
                }}
            }}
        }} catch (Exception e) {{
        }}
        held = false;
        req = null;
        onLoss = null;
        am = null;
    }}
}}
"""

RQ_COMPASS = """package {package};

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;

/** بوصلة القبلة: حسّاس الاتجاه (TYPE_ROTATION_VECTOR = مغناطيس + جيروسكوب).
 *  الـWebView مش بيوصّل deviceorientation للصفحة، فبنقرأ هنا ونبعت الزاوية للصفحة.
 *  الزاوية من الشمال المغناطيسي، باتجاه عقارب الساعة، من 0 لـ360. */
public class RqCompass implements SensorEventListener {{
    public interface Cb {{
        void onHeading(double heading, int accuracy);
    }}

    private static RqCompass cur = null;
    private final SensorManager sm;
    private final Sensor sensor;
    private final Cb cb;
    private final float[] rot = new float[9];
    private final float[] ori = new float[3];

    private RqCompass(Context c, Cb cb) {{
        sm = (SensorManager) c.getSystemService(Context.SENSOR_SERVICE);
        sensor = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
        this.cb = cb;
    }}

    static boolean start(Context c, Cb cb) {{
        stop();
        try {{
            RqCompass k = new RqCompass(c, cb);
            if (k.sm == null || k.sensor == null) return false;
            if (!k.sm.registerListener(k, k.sensor, SensorManager.SENSOR_DELAY_UI)) return false;
            cur = k;
            return true;
        }} catch (Exception e) {{
            return false;
        }}
    }}

    static void stop() {{
        try {{ if (cur != null) cur.sm.unregisterListener(cur); }} catch (Exception e) {{ }}
        cur = null;
    }}

    static boolean active() {{
        return cur != null;
    }}

    @Override
    public void onSensorChanged(SensorEvent e) {{
        try {{
            SensorManager.getRotationMatrixFromVector(rot, e.values);
            SensorManager.getOrientation(rot, ori);
            double az = Math.toDegrees(ori[0]);
            if (az < 0) az += 360;
            if (cb != null) cb.onHeading(az, e.accuracy);
        }} catch (Exception ex) {{
        }}
    }}

    @Override
    public void onAccuracyChanged(Sensor s, int a) {{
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
        int m = p(c).getInt("minutes", 20);
        return (m == 10 || m == 15 || m == 20 || m == 30 || m == 45) ? m : 20;
    }}

    static void setMinutes(Context c, int m) {{
        if (m != 10 && m != 15 && m != 20 && m != 30 && m != 45) m = 20;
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
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.os.IBinder;
import android.os.PowerManager;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;

/* تشغيل الأذان على مسار المنبّه لا على مسار الوسائط:
   فلا يكتمه وضع الصامت، ولا نافذة سكوت الصلاة، ولا درجة صوت الوسائط.
   وإن غاب ملف الأذان شغّل نغمة المنبّه بدل أن يصمت. */
public class AdhanService extends Service {{
    private MediaPlayer player;
    private PowerManager.WakeLock lock;
    private static MediaPlayer direct;
    private static PowerManager.WakeLock directLock;
    private static int savedAlarm = -1;
    /* حالة التشغيل تُقرأ من الصفحة عبر audioDiag: «تجربة» الأذان صارت تمرّ من
       هنا، فلا بد أن تعرف الصفحة متى بدأ ومتى انتهى. */
    static volatile String state = "idle";
    static volatile MediaPlayer live = null;
    static volatile int dur = 0;
    private String mzName = "";

    static boolean isPlaying() {{
        try {{ return live != null && live.isPlaying(); }} catch (Exception e) {{ return false; }}
    }}

    static int pos() {{
        try {{ return live != null ? live.getCurrentPosition() : -1; }} catch (Exception e) {{ return -1; }}
    }}

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {{
        String name = intent == null ? "" : intent.getStringExtra("n");
        int volume = intent == null ? 100 : intent.getIntExtra("volume", 100);
        int lead = intent == null ? 0 : intent.getIntExtra("lead", 0);
        int cutSec = intent == null ? -1 : intent.getIntExtra("cut", -1);
        String mzKey = intent == null ? null : intent.getStringExtra("mz");
        if (mzKey == null) mzKey = "";
        if (mzKey.length() == 0) {{
            String u = RqAdhan.prefs(this).getString("audioUrl", "");
            if (u != null && u.startsWith("local:")) mzKey = u.substring(6);
        }}
        mzName = name == null ? "" : name;
        acquireLock();
        try {{
            /* إشعار التشغيل نفسه (٧٤٠٢) لا إشعار مواعيد الصلاة (٧٤٠١):
               كانا يتشاركان المعرّف فيمحو أحدهما الآخر ولا يظهر للأذان إشعار ولا زر إيقاف. */
            startForeground(RqNowPlaying.ID, RqNowPlaying.build(this,
                mzName.length() > 0 ? mzName : RqAdhan.prefs(this).getString("mzName", "")));
        }} catch (Exception e) {{
            /* فشل الإشعار الأمامي لا يمنع الصوت: نكمل التشغيل */
            RqAdhan.note(this, "fgs", String.valueOf(e));
        }}
        play(volume, lead, mzKey, cutSec);
        /* تثويب الفجر: مقطع مشترك «الصلاة خير من النوم» بعد التكبيرات، لكل المؤذنين */
        try {{
            String key = intent == null ? "" : intent.getStringExtra("k");
            int stop = intent == null ? 0 : intent.getIntExtra("stop", 0);
            if ("fajr".equals(key) && stop > 0) {{
                new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(new Runnable() {{
                    public void run() {{
                        playTathweeb();
                    }}
                }}, stop * 1000L);
            }}
        }} catch (Exception e) {{
        }}
        return START_NOT_STICKY;
    }}

    /* مقطع التثويب المشترك من داخل التطبيق؛ لا شبكة ولا انتظار */
    private void playTathweeb() {{
        MediaPlayer mp = null;
        try {{
            android.content.res.AssetFileDescriptor fd =
                getAssets().openFd("public/audio/voice/fajr-tathweeb.mp3");
            mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            mp.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
            fd.close();
            float v = Math.max(0f, Math.min(1f, RqAdhan.prefs(this).getInt("volume", 100) / 100f));
            mp.setVolume(v, v);
            final MediaPlayer fin = mp;
            mp.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {{
                public void onCompletion(MediaPlayer p) {{
                    try {{ p.release(); }} catch (Exception e) {{ }}
                }}
            }});
            mp.prepare();
            mp.start();
            RqFlip.start(this, new Runnable() {{ public void run() {{
                try {{ if (fin != null) fin.stop(); }} catch (Exception e) {{ }}
            }} }});
            RqAdhan.note(this, "tathweeb", "ok");
        }} catch (Exception e) {{
            RqAdhan.note(this, "tathweeb", String.valueOf(e));
            try {{ if (mp != null) mp.release(); }} catch (Exception e2) {{ }}
        }}
    }}

    private void acquireLock() {{
        try {{
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm == null) return;
            lock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "rafeeq:adhan");
            lock.acquire(15 * 60 * 1000L);
        }} catch (Exception e) {{
        }}
    }}

    /* درجة صوت المنبّه: نرفعها لأقل حاجة ٨٠٪ أثناء الأذان ثم نرجّعها كما كانت.
       كان الرفع يحدث فقط لو كانت صفرًا، فمن صوت منبّهه ٢٠-٣٠٪ كان أذانه واطيًا
       ولا شيء يرفعه. */
    static void bumpAlarm(Context c) {{
        try {{
            AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            int cur = am.getStreamVolume(AudioManager.STREAM_ALARM);
            int max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM);
            if (max <= 0) return;
            int want = Math.max(1, (max * 80) / 100);
            if (cur < want) {{
                if (savedAlarm < 0) savedAlarm = cur;
                am.setStreamVolume(AudioManager.STREAM_ALARM, want, 0);
            }}
        }} catch (Exception e) {{
        }}
    }}

    static void restoreAlarm(Context c) {{
        if (savedAlarm < 0) return;
        try {{
            AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
            if (am != null) am.setStreamVolume(AudioManager.STREAM_ALARM, savedAlarm, 0);
        }} catch (Exception e) {{
        }}
        savedAlarm = -1;
    }}

    /* ملف الأذان المحفوظ داخل التطبيق: يُنسخ مرة واحدة إلى مساحة التطبيق،
       فيعمل الأذان دون إنترنت ودون انتظار أي شبكة. */
    static File bundledAdhan(Context c) {{
        File f = new File(c.getFilesDir(), "adhan-bundled.mp3");
        if (f.exists() && f.length() > 100000L) return f;
        InputStream in = null;
        FileOutputStream out = null;
        try {{
            in = c.getAssets().open("public/audio/adhan-default.mp3");
            File tmp = new File(c.getFilesDir(), "adhan-bundled.tmp");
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
                if (f.exists()) f.delete();
                tmp.renameTo(f);
                return f;
            }}
            tmp.delete();
        }} catch (Exception e) {{
        }} finally {{
            try {{ if (out != null) out.close(); }} catch (Exception e) {{ }}
            try {{ if (in != null) in.close(); }} catch (Exception e) {{ }}
        }}
        return null;
    }}

    /* المشغّل: نفتح الملف من داخل الـAPK مباشرة (AssetFileDescriptor) بلا نسخ
       ولا شبكة، فيبدأ الصوت فورًا. النسخ إلى مساحة التطبيق كان يؤخّر البداية
       كل أول تشغيل لكل مؤذن. */
    static MediaPlayer openSource(Context c, int volumePct, String key) throws Exception {{
        MediaPlayer p = new MediaPlayer();
        p.setAudioAttributes(new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
        boolean set = false;
        String k = key == null ? "" : key;
        if (k.length() > 0 && !"local".equals(k)) {{
            File dl = RqAdhanFiles.fileFor(c, k);
            if (dl.isFile() && dl.length() > 100000L) {{
                p.setDataSource(dl.getAbsolutePath());
                set = true;
            }} else {{
                String asset = RqAdhanFiles.bundledAsset(k);
                if (asset.length() > 0) {{
                    android.content.res.AssetFileDescriptor fd = c.getAssets().openFd(asset);
                    p.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
                    fd.close();
                    set = true;
                }}
            }}
        }}
        if (!set) {{
            File f = RqAdhan.audioFile(c);
            if (f.isFile() && f.length() > 100000L) {{
                p.setDataSource(f.getAbsolutePath());
                set = true;
            }}
        }}
        if (!set) {{
            try {{
                android.content.res.AssetFileDescriptor fd =
                    c.getAssets().openFd("public/audio/adhan-default.mp3");
                p.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
                fd.close();
                set = true;
            }} catch (Exception e) {{
                set = false;
            }}
        }}
        if (!set) p.setDataSource(c, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM));
        float v = volumePct / 100f;
        if (v < 0f) v = 0f;
        if (v > 1f) v = 1f;
        p.setVolume(v, v);
        return p;
    }}

    private void play(final int volumePct, final int leadMs, final String key, final int cutSec) {{
        try {{
            if (player != null) {{
                try {{ player.release(); }} catch (Exception e) {{ }}
                player = null;
            }}
            final MediaPlayer mp = openSource(this, volumePct, key);
            player = mp;
            live = mp;
            state = "preparing";
            mp.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
            /* prepareAsync بدل المتزامن: لا تجميد للواجهة ولا انتظار قبل بدء الصوت */
            mp.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {{
                public void onPrepared(MediaPlayer p) {{
                    try {{
                        if (leadMs > 0) {{
                            try {{ p.seekTo(leadMs); }} catch (Exception e) {{ }}
                        }}
                        bumpAlarm(AdhanService.this);
                        RqFocus.request(AdhanService.this, new Runnable() {{
                            public void run() {{
                                state = "stopped";
                                stopSelf();
                            }}
                        }});
                        p.start();
                        state = "started";
                        try {{ dur = p.getDuration(); }} catch (Exception e) {{ }}
                        /* تكبيرات فقط: نوقف الأذان بعد نهاية التكبيرات.
                           الأرقام محسوبة من أول الملف، فنطرح الصمت الذي تخطّيناه. */
                        int cut = cutSec >= 0 ? cutSec
                            : RqAdhan.prefs(AdhanService.this).getInt("cut", 0);
                        if (cut > 0 && leadMs > 0) cut = Math.max(1, cut - (leadMs / 1000));
                        final int cutFinal = cut;
                        if (cutFinal > 0) {{
                            new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(new Runnable() {{
                                public void run() {{
                                    try {{ if (player != null) player.stop(); }} catch (Exception e) {{ }}
                                    stopSelf();
                                }}
                            }}, cutFinal * 1000L);
                        }}
                        RqFlip.start(AdhanService.this, new Runnable() {{ public void run() {{
                            try {{ if (player != null) player.stop(); }} catch (Exception e) {{ }}
                            stopSelf();
                        }} }});
                        RqNowPlaying.show(AdhanService.this, mzName.length() > 0 ? mzName
                            : RqAdhan.prefs(AdhanService.this).getString("mzName", ""));
                        RqAdhan.note(AdhanService.this, "play", "ok");
                    }} catch (Exception e) {{
                        state = "error";
                        RqAdhan.note(AdhanService.this, "play", String.valueOf(e));
                        stopSelf();
                    }}
                }}
            }});
            mp.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {{
                public void onCompletion(MediaPlayer p) {{
                    state = "completed";
                    stopSelf();
                }}
            }});
            mp.setOnErrorListener(new MediaPlayer.OnErrorListener() {{
                public boolean onError(MediaPlayer p, int what, int extra) {{
                    state = "error";
                    RqAdhan.note(AdhanService.this, "play", "err:" + what + "/" + extra);
                    stopSelf();
                    return true;
                }}
            }});
            mp.prepareAsync();
        }} catch (Exception e) {{
            state = "error";
            RqAdhan.note(this, "play", String.valueOf(e));
            stopSelf();
        }}
    }}

    /* شبكة أمان: أندرويد ١٢+ يرفض أحيانًا تشغيل خدمة أمامية من الخلفية،
       فلو رُفض تشغيل الخدمة نشغّل الصوت داخل مستقبل المنبّه نفسه. */
    static void playDirect(Context c, final String name, int volumePct, final int leadMs) {{
        final Context fc = c;
        try {{
            releaseDirect(null);
            PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
            if (pm != null) {{
                directLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "rafeeq:adhan-direct");
                directLock.acquire(15 * 60 * 1000L);
            }}
            final MediaPlayer mp = openSource(c, volumePct, "");
            direct = mp;
            mp.setWakeMode(c, PowerManager.PARTIAL_WAKE_LOCK);
            mp.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {{
                public void onPrepared(MediaPlayer p) {{
                    try {{
                        if (leadMs > 0) {{
                            try {{ p.seekTo(leadMs); }} catch (Exception e) {{ }}
                        }}
                        bumpAlarm(fc);
                        RqFocus.request(fc, new Runnable() {{ public void run() {{ releaseDirect(fc); }} }});
                        p.start();
                        try {{
                            final int cutSec2 = RqAdhan.prefs(fc).getInt("cut", 0);
                            if (cutSec2 > 0) {{
                                new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(new Runnable() {{
                                    public void run() {{
                                        try {{ if (direct != null) direct.stop(); }} catch (Exception e) {{ }}
                                        releaseDirect(fc);
                                    }}
                                }}, cutSec2 * 1000L);
                            }}
                        }} catch (Exception e) {{
                        }}
                        RqNowPlaying.show(fc, name != null && name.length() > 0 ? name
                            : RqAdhan.prefs(fc).getString("mzName", ""));
                        RqAdhan.note(fc, "play", "direct");
                    }} catch (Exception e) {{
                        RqAdhan.note(fc, "play", "direct-fail:" + e);
                        releaseDirect(fc);
                    }}
                }}
            }});
            mp.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {{
                public void onCompletion(MediaPlayer p) {{
                    releaseDirect(fc);
                }}
            }});
            mp.setOnErrorListener(new MediaPlayer.OnErrorListener() {{
                public boolean onError(MediaPlayer p, int what, int extra) {{
                    RqAdhan.note(fc, "play", "direct-err:" + what + "/" + extra);
                    releaseDirect(fc);
                    return true;
                }}
            }});
            mp.prepareAsync();
        }} catch (Exception e) {{
            RqAdhan.note(c, "play", "direct-fail:" + e);
            releaseDirect(c);
        }}
    }}

    static void releaseDirect(Context c) {{
        RqNowPlaying.hide(c);
        try {{
            if (direct != null) {{
                direct.stop();
                direct.release();
            }}
        }} catch (Exception e) {{
        }}
        direct = null;
        try {{
            if (directLock != null && directLock.isHeld()) directLock.release();
        }} catch (Exception e) {{
        }}
        directLock = null;
        RqFocus.abandon();
        if (c != null) restoreAlarm(c);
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
        live = null;
        try {{
            if (lock != null && lock.isHeld()) lock.release();
        }} catch (Exception e) {{
        }}
        lock = null;
        RqFocus.abandon();
        RqNowPlaying.hide(this);
        restoreAlarm(this);
        try {{
            stopForeground(true);
        }} catch (Exception e) {{
        }}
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

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.Address;
import android.location.Geocoder;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Build;
import android.app.AlarmManager;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.List;
import java.util.Locale;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;

@CapacitorPlugin(name = "RqAdhan")
public class RqAdhanPlugin extends Plugin {{

    /* نتيجة آخر طلب إذن: 0 لا نعرف، 1 مُنح، -1 رُفض.
       بها نعرف الرفض فورًا بدل انتظار ثلاثين ثانية. */
    public static volatile int permState = 0;

    public static void notePermission(boolean granted) {{
        permState = granted ? 1 : -1;
    }}

    /* نسخة حيّة من الإضافة، ليتصل بها زر «إيقاف» في الإشعار */
    static RqAdhanPlugin inst = null;

    @Override
    public void load() {{
        inst = this;
    }}

    /* إيقاف كل صوت أذان: مشغّل المعاينة، وإبلاغ الصفحة إن كانت هي التي تشغّل */
    public static void stopAll(Context c) {{
        try {{ stopRqPlayer(); }} catch (Exception e) {{ }}
        try {{
            if (c != null) c.stopService(new Intent(c, AdhanService.class));
        }} catch (Exception e) {{ }}
        if (!"completed".equals(AdhanService.state)) AdhanService.state = "stopped";
        try {{
            if (inst != null) inst.notifyListeners("adhanStopped", new JSObject());
        }} catch (Exception e) {{ }}
    }}

    @PluginMethod
    public void schedule(PluginCall call) {{
        String times = call.getString("times", "[]");
        Boolean enabled = call.getBoolean("enabled", Boolean.TRUE);
        String audioUrl = call.getString("audioUrl", "");
        Integer volume = call.getInt("volume", 100);
        String alert = call.getString("alert", null);
        if (alert != null) RqAdhan.setMode(getContext(), alert);
        RqAdhan.prefs(getContext()).edit().putString("mzName", call.getString("muezzinName", "")).apply();
        Integer stopSec = call.getInt("stop", 0);
        RqAdhan.prefs(getContext()).edit().putInt("stop", stopSec == null ? 0 : stopSec).apply();
        /* «تكبيرات فقط»: ثواني قطع الأذان. كان الاختيار يصل للشاشة فقط،
           والمنبّه في الخلفية يشغّل الأذان كاملًا مهما اختار المستخدم. */
        Integer cutSec = call.getInt("cut", 0);
        RqAdhan.prefs(getContext()).edit().putInt("cut", cutSec == null ? 0 : cutSec).apply();
        Boolean flip = call.getBoolean("flip", Boolean.TRUE);
        RqAdhan.prefs(getContext()).edit().putBoolean("flip", flip == null || flip).apply();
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
        Integer mins = call.getInt("minutes", 20);
        RqSilence.setOn(c, on != null && on);
        RqSilence.setMinutes(c, mins == null ? 20 : mins);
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

    /* صوت التنبيه من ملف محفوظ داخل التطبيق أولًا (بلا إنترنت وبلا انتظار)،
       وإن لم يوجد الملف نرجع إلى نطق النص بمحرك أندرويد. */
    @PluginMethod
    public void playVoice(final PluginCall call) {{
        final Context c = getContext();
        String file = call.getString("file", "");
        String text = call.getString("text", "");
        boolean played = false;
        try {{
            if (file != null && file.length() > 0) {{
                android.content.res.AssetFileDescriptor fd =
                    c.getAssets().openFd("public/" + file);
                if (fd != null) {{
                    MediaPlayer mp = new MediaPlayer();
                    mp.setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
                    mp.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
                    fd.close();
                    float v = Math.max(0f, Math.min(1f,
                        RqAdhan.prefs(c).getInt("voiceVol", 100) / 100f));
                    mp.setVolume(v, v);
                    mp.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {{
                        public void onCompletion(MediaPlayer p) {{
                            try {{ p.release(); }} catch (Exception e) {{ }}
                            RqFocus.abandon();
                        }}
                    }});
                    RqFocus.request(c, null);
                    mp.prepare();
                    mp.start();
                    played = true;
                }}
            }}
        }} catch (Exception e) {{
            played = false;
            RqFocus.abandon();
        }}
        if (!played) {{
            try {{ RqTts.speak(c, text); }} catch (Exception e) {{ }}
        }}
        JSObject r = new JSObject();
        r.put("ok", true);
        r.put("played", played ? "file" : "tts");
        call.resolve(r);
    }}

    /* مستوى صوت التذكير الصوتي: مستقل عن صوت الأذان. كان يورث سلايدر الأذان،
       فمن خفّض صوت الأذان خفّ معه صوت الذكر بلا سبب ظاهر. */
    @PluginMethod
    public void voiceVolume(PluginCall call) {{
        Context c = getContext();
        Integer v = call.getInt("volume", null);
        if (v != null) {{
            int n = v < 10 ? 10 : (v > 100 ? 100 : v);
            RqAdhan.prefs(c).edit().putInt("voiceVol", n).apply();
        }}
        JSObject r = new JSObject();
        r.put("volume", RqAdhan.prefs(c).getInt("voiceVol", 100));
        call.resolve(r);
    }}

    @PluginMethod
    public void notify(PluginCall call) {{
        String title = call.getString("title", "رَفِيقُ الْقَلْبِ");
        String body = call.getString("body", "");
        String type = call.getString("type", "");
        String emoji = call.getString("emoji", "");
        String desc = call.getString("desc", "");
        String page = call.getString("page", "");
        if (type == null || type.length() == 0) {{
            RqAdhan.notifyReminder(getContext(), title, body);
        }} else {{
            RqAdhan.notifyReminder(getContext(), title, body, RqAdhan.REMIND_ID + 60 + RqAdhan.orderOf(type),
                null, type, emoji, desc, page);
        }}
        call.resolve();
    }}

    @PluginMethod
    public void takePage(PluginCall call) {{
        JSObject ret = new JSObject();
        ret.put("page", RqAdhan.takePendingPage(getContext()));
        call.resolve(ret);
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

    /* الطبقة الأصلية: على بعض الأجهزة يفشل الويب فيو في جلب الموارد الخارجية،
       فنمرّر الطلبات الحرجة (التفسير، الصوت، الموقع) من هنا بمهلة واضحة. */
    @PluginMethod
    public void httpGet(final PluginCall call) {{
        final String url = call.getString("url", "");
        if (url == null || url.length() == 0) {{
            JSObject r = new JSObject();
            r.put("ok", false);
            r.put("error", "empty");
            call.resolve(r);
            return;
        }}
        new Thread(new Runnable() {{
            public void run() {{
                JSObject r = new JSObject();
                HttpURLConnection conn = null;
                try {{
                    conn = (HttpURLConnection) new URL(url).openConnection();
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(20000);
                    conn.setInstanceFollowRedirects(true);
                    conn.setRequestProperty("Accept", "application/json,text/plain,*/*");
                    conn.setRequestProperty("User-Agent", "rafeeq-al-qalb");
                    int code = conn.getResponseCode();
                    InputStream is = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
                    ByteArrayOutputStream bo = new ByteArrayOutputStream();
                    if (is != null) {{
                        byte[] buf = new byte[8192];
                        int n;
                        int total = 0;
                        while ((n = is.read(buf)) > 0) {{
                            total += n;
                            if (total > 3000000) break;
                            bo.write(buf, 0, n);
                        }}
                        is.close();
                    }}
                    r.put("ok", code >= 200 && code < 300);
                    r.put("status", code);
                    r.put("body", bo.toString("UTF-8"));
                }} catch (Exception e) {{
                    r.put("ok", false);
                    r.put("error", String.valueOf(e));
                }} finally {{
                    if (conn != null) {{
                        try {{ conn.disconnect(); }} catch (Exception e) {{ }}
                    }}
                }}
                call.resolve(r);
            }}
        }}).start();
    }}

    private static MediaPlayer rqPlayer = null;
    /* حالة مشغّل المعاينة، تُقرأ من الصفحة عبر audioDiag حتى نعرف على الهاتف
       هل وصل الصوت إلى started أم لا، وعلى أي مسار صوتي، وبأي خطأ. */
    private static String rqState = "idle";
    private static String rqErr = "";
    private static String rqInfo = "";
    private static String rqUrl = "";
    private static int rqDur = 0;
    private static int rqVol = 100;
    /* اسم المؤذن الذي يُعرض في إشعار «الأذان يُشغَّل الآن» */
    private static String rqName = "";
    private static boolean rqFocus = false;
    private static Context rqCtx = null;

    private static void stopRqPlayer() {{
        try {{ RqFlip.stop(); }} catch (Exception e) {{ }}
        try {{
            if (rqPlayer != null) {{
                rqPlayer.stop();
                rqPlayer.release();
                if (!"error".equals(rqState)) rqState = "stopped";
            }}
        }} catch (Exception e) {{ }}
        rqPlayer = null;
        try {{
            AudioManager am = rqCtx == null ? null : (AudioManager) rqCtx.getSystemService(Context.AUDIO_SERVICE);
            if (am != null && rqFocus) am.abandonAudioFocus(null);
        }} catch (Exception e) {{ }}
        rqFocus = false;
        RqNowPlaying.hide(rqCtx);
    }}

    /* تشغيل الملف المحفوظ داخل التطبيق (معاينة أو أذان) بلا شبكة */
    @PluginMethod
    public void playAsset(final PluginCall call) {{
        Integer vol = call.getInt("volume", 100);
        final Context ctx = getContext();
        JSObject r = new JSObject();
        try {{
            stopRqPlayer();
            rqVol = (vol == null ? 100 : vol);
            rqName = call.getString("name", "");
            rqCtx = ctx;
            String key = call.getString("key", "");
            if (key == null) key = "";
            rqUrl = "service:" + (key.length() == 0 ? "adhan-default" : key);
            rqState = "preparing";
            /* «تجربة» الأذان تمرّ من نفس مسار الأذان الحقيقي (خدمة أمامية +
               مسار المنبّه + الملف من داخل الـAPK)، فاللي يُجرَّب هو اللي يُسمع
               في الميعاد. كانت مسارًا آخر على مسار الوسائط، فكان الصوت مختلفًا. */
            Intent svc = new Intent(ctx, AdhanService.class);
            Double leadSec = call.getDouble("lead", 0.0);
            int leadMs = (int) Math.round((leadSec == null ? 0.0 : leadSec) * 1000.0);
            svc.putExtra("n", rqName);
            svc.putExtra("mz", key);
            svc.putExtra("volume", rqVol);
            /* تخطّي الصمت في أول الملف: ملف العفاسي (١) بيبدأ بـ٥ ثواني صامتة،
               ودي كانت سبب «الأذان بيتأخر» قبل ما ينطق. */
            svc.putExtra("lead", leadMs);
            svc.putExtra("cut", 0);
            svc.putExtra("stop", 0);
            /* الحالة تُضبط قبل تشغيل الخدمة حتى لا يقرأها المراقب «idle» فيظنها انتهت */
            AdhanService.state = "preparing";
            try {{
                if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(svc);
                else ctx.startService(svc);
            }} catch (Exception e1) {{
                try {{
                    ctx.startService(svc);
                }} catch (Exception e2) {{
                    AdhanService.playDirect(ctx, rqName, rqVol, 0);
                }}
            }}
            r.put("ok", true);
            r.put("state", "started");
            r.put("path", "service");
        }} catch (Exception e) {{
            rqState = "error";
            rqErr = "service:" + e;
            r.put("ok", false);
            r.put("error", String.valueOf(e));
        }}
        call.resolve(r);
    }}

    @PluginMethod
    public void playUrl(final PluginCall call) {{
        final String url = call.getString("url", "");
        Integer vol = call.getInt("volume", 100);
        final Context ctx = getContext();
        JSObject r = new JSObject();
        try {{
            stopRqPlayer();
            rqUrl = url;
            rqState = "preparing";
            rqErr = "";
            rqInfo = "";
            rqDur = 0;
            rqVol = (vol == null ? 100 : vol);
            rqName = call.getString("name", "");
            rqCtx = ctx;
            /* نطلب تركيز الصوت على مسار الوسائط، حتى لا يبقى الصوت مكتومًا لأن
               تطبيقًا آخر يملك التركيز، ونضمن أن المشغّل على STREAM_MUSIC. */
            try {{
                AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
                if (am != null) {{
                    int res = am.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
                    rqFocus = (res == AudioManager.AUDIOFOCUS_REQUEST_GRANTED);
                }}
            }} catch (Exception e) {{ rqFocus = false; }}
            MediaPlayer mp = new MediaPlayer();
            try {{ mp.setAudioStreamType(AudioManager.STREAM_MUSIC); }} catch (Exception e) {{ }}
            mp.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            float v = Math.max(0f, Math.min(1f, rqVol / 100f));
            mp.setVolume(v, v);
            mp.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {{
                public void onPrepared(MediaPlayer p) {{
                    rqState = "prepared";
                    try {{ rqDur = p.getDuration(); }} catch (Exception e) {{ }}
                    try {{ p.start(); rqState = "started"; RqNowPlaying.show(ctx, rqName); RqFlip.start(ctx, new Runnable() {{ public void run() {{ rqState = "stopped"; stopRqPlayer(); }} }}); }}
                    catch (Exception e) {{ rqState = "error"; rqErr = "start:" + e; }}
                }}
            }});
            mp.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {{
                public void onCompletion(MediaPlayer p) {{
                    rqState = "completed";
                    stopRqPlayer();
                }}
            }});
            mp.setOnInfoListener(new MediaPlayer.OnInfoListener() {{
                public boolean onInfo(MediaPlayer p, int what, int extra) {{
                    rqInfo = what + "/" + extra;
                    return false;
                }}
            }});
            mp.setOnErrorListener(new MediaPlayer.OnErrorListener() {{
                public boolean onError(MediaPlayer p, int what, int extra) {{
                    rqState = "error";
                    rqErr = what + "/" + extra;
                    RqAdhan.note(ctx, "preview", "err:" + what + "/" + extra);
                    stopRqPlayer();
                    return true;
                }}
            }});
            rqPlayer = mp;
            mp.setDataSource(url);
            mp.prepareAsync();
            /* مهلة قصيرة: الشبكة على بعض البلدان تُعلّق الطلب بلا خطأ ولا نتيجة،
               فلا نترك المستخدم أمام زر يقول «يعمل» وصوت لا يصل. بعد المهلة
               ننتقل تلقائيًا إلى الملف المحفوظ داخل التطبيق. */
            Boolean fbFlag = call.getBoolean("fallback", Boolean.TRUE);
            final boolean allowFb = fbFlag == null || fbFlag;
            final int ms = call.getInt("timeoutMs", 7000);
            final Context fctx = ctx;
            new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {{
                public void run() {{
                    if (!"preparing".equals(rqState)) return;
                    /* التلاوة لا تُستبدل بمقطع آخر عند البطء: نُبلّغ بالفشل فقط */
                    if (!allowFb) {{
                        rqState = "error";
                        rqErr = "timeout";
                        stopRqPlayer();
                        return;
                    }}
                    rqState = "fallback";
                    rqErr = "timeout";
                    RqAdhan.note(fctx, "preview", "timeout-fallback");
                    try {{
                        stopRqPlayer();
                        File bf = AdhanService.bundledAdhan(fctx);
                        if (bf != null && bf.exists()) {{
                            MediaPlayer mp2 = new MediaPlayer();
                            try {{ mp2.setAudioStreamType(AudioManager.STREAM_MUSIC); }} catch (Exception e) {{ }}
                            mp2.setAudioAttributes(new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_MEDIA)
                                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
                            float v2 = Math.max(0f, Math.min(1f, rqVol / 100f));
                            mp2.setVolume(v2, v2);
                            mp2.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {{
                                public void onCompletion(MediaPlayer p) {{ rqState = "completed"; stopRqPlayer(); }}
                            }});
                            rqPlayer = mp2;
                            mp2.setDataSource(bf.getAbsolutePath());
                            mp2.prepare();
                            rqDur = mp2.getDuration();
                            mp2.start();
                            rqState = "fallback";
                            RqNowPlaying.show(fctx, rqName);
                        }} else {{
                            rqState = "error";
                            rqErr = "timeout-no-asset";
                        }}
                    }} catch (Exception e) {{
                        rqState = "error";
                        rqErr = "timeout:" + e;
                    }}
                }}
            }}, ms);
            r.put("ok", true);
            r.put("state", "preparing");
        }} catch (Exception e) {{
            rqState = "error";
            rqErr = String.valueOf(e);
            stopRqPlayer();
            r.put("ok", false);
            r.put("error", String.valueOf(e));
        }}
        call.resolve(r);
    }}

    /* فحص كل المضيفين بالتوازي وبمهلة قصيرة لكل واحد، فيظهر أيها يعمل من شبكته */
    @PluginMethod
    public void diagNetAll(PluginCall call) {{
        String urls = call.getString("urls", "[]");
        JSArray out = new JSArray();
        try {{
            JSONArray arr = new JSONArray(urls);
            final int n = arr.length();
            final JSObject[] res = new JSObject[n];
            final Thread[] ths = new Thread[n];
            for (int i = 0; i < n; i++) {{
                final String u = arr.getString(i);
                final int idx = i;
                final JSObject o = new JSObject();
                o.put("url", u);
                o.put("code", -1);
                o.put("bytes", 0);
                o.put("ms", 0);
                o.put("error", "timeout");
                res[i] = o;
                ths[i] = new Thread(new Runnable() {{
                    public void run() {{
                        HttpURLConnection conn = null;
                        long t0 = System.currentTimeMillis();
                        try {{
                            conn = (HttpURLConnection) new URL(u).openConnection();
                            conn.setConnectTimeout(5000);
                            conn.setReadTimeout(5000);
                            conn.setRequestProperty("Range", "bytes=0-4095");
                            conn.setRequestProperty("User-Agent", "rafeeq-al-qalb");
                            int code = conn.getResponseCode();
                            InputStream is = conn.getInputStream();
                            int total = 0;
                            byte[] buf = new byte[4096];
                            int r;
                            while ((r = is.read(buf)) > 0) {{
                                total += r;
                                if (total > 65536) break;
                            }}
                            try {{ is.close(); }} catch (Exception e) {{ }}
                            res[idx].put("code", code);
                            res[idx].put("bytes", total);
                            res[idx].put("error", "");
                        }} catch (Exception e) {{
                            res[idx].put("error", String.valueOf(e));
                        }} finally {{
                            res[idx].put("ms", System.currentTimeMillis() - t0);
                            if (conn != null) conn.disconnect();
                        }}
                    }}
                }});
                ths[i].start();
            }}
            for (int i = 0; i < n; i++) {{
                try {{ ths[i].join(9000); }} catch (Exception e) {{ }}
            }}
            for (int i = 0; i < n; i++) out.put(res[i]);
        }} catch (Exception e) {{
            JSObject o = new JSObject();
            o.put("error", String.valueOf(e));
            out.put(o);
        }}
        JSObject ret = new JSObject();
        ret.put("hosts", out);
        call.resolve(ret);
    }}

    /* تشخيص الصوت: كل ما يلزم لمعرفة سبب الصمت من على الهاتف نفسه */
    @PluginMethod
    public void audioDiag(PluginCall call) {{
        JSObject r = new JSObject();
        Context ctx = getContext();
        try {{
            /* إن كان الأذان يعمل من الخدمة (الأذان الحقيقي أو «تجربة») فحالته هي
               المرجع، لا حالة مشغّل المعاينة القديم. */
            if (!"idle".equals(AdhanService.state) || AdhanService.live != null) {{
                r.put("state", AdhanService.state);
                r.put("playing", AdhanService.isPlaying());
                r.put("pos", AdhanService.pos());
                r.put("dur", AdhanService.dur);
                r.put("url", "service");
                r.put("volSet", RqAdhan.prefs(ctx).getInt("volume", 100));
                r.put("hasPlayer", AdhanService.live != null);
                r.put("sdk", Build.VERSION.SDK_INT);
                AudioManager am2 = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
                if (am2 != null) {{
                    r.put("stream", "ALARM");
                    r.put("streamVol", am2.getStreamVolume(AudioManager.STREAM_ALARM));
                    r.put("streamMax", am2.getStreamMaxVolume(AudioManager.STREAM_ALARM));
                    r.put("ringer", am2.getRingerMode());
                }}
                call.resolve(r);
                return;
            }}
            r.put("state", rqState);
            r.put("err", rqErr);
            r.put("info", rqInfo);
            r.put("url", rqUrl);
            r.put("dur", rqDur);
            r.put("volSet", rqVol);
            r.put("focus", rqFocus);
            r.put("hasPlayer", rqPlayer != null);
            try {{ r.put("pos", rqPlayer != null ? rqPlayer.getCurrentPosition() : -1); }} catch (Exception e) {{ }}
            try {{ r.put("playing", rqPlayer != null && rqPlayer.isPlaying()); }} catch (Exception e) {{ }}
            r.put("sdk", Build.VERSION.SDK_INT);
            AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {{
                r.put("stream", "MUSIC");
                r.put("streamVol", am.getStreamVolume(AudioManager.STREAM_MUSIC));
                r.put("streamMax", am.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
                r.put("musicActive", am.isMusicActive());
                r.put("ringer", am.getRingerMode());
                r.put("mode", am.getMode());
                try {{ r.put("a2dp", am.isBluetoothA2dpOn()); }} catch (Exception e) {{ }}
                try {{ r.put("wired", am.isWiredHeadsetOn()); }} catch (Exception e) {{ }}
                try {{ r.put("speaker", am.isSpeakerphoneOn()); }} catch (Exception e) {{ }}
            }}
            try {{
                if (Build.VERSION.SDK_INT >= 23) {{
                    NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
                    if (nm != null) r.put("dnd", nm.getCurrentInterruptionFilter());
                }}
            }} catch (Exception e) {{ }}
        }} catch (Exception e) {{
            r.put("err", String.valueOf(e));
        }}
        call.resolve(r);
    }}

    @PluginMethod
    public void stopAudio(PluginCall call) {{
        stopRqPlayer();
        try {{
            Context c = getContext();
            c.stopService(new Intent(c, AdhanService.class));
            RqNowPlaying.hide(c);
        }} catch (Exception e) {{ }}
        if (!"completed".equals(AdhanService.state)) AdhanService.state = "stopped";
        call.resolve();
    }}

    /* ——— تحكّم مشغّل التلاوة: تقديم/إيقاف مؤقت/استكمال ——— */
    @PluginMethod
    public void audioSeek(PluginCall call) {{
        Integer ms = call.getInt("ms", 0);
        try {{
            if (rqPlayer != null) rqPlayer.seekTo(ms == null ? 0 : ms);
            call.resolve();
        }} catch (Exception e) {{
            call.reject(String.valueOf(e));
        }}
    }}

    @PluginMethod
    public void audioPause(PluginCall call) {{
        try {{
            if (rqPlayer != null && rqPlayer.isPlaying()) {{ rqPlayer.pause(); rqState = "paused"; }}
            call.resolve();
        }} catch (Exception e) {{
            call.reject(String.valueOf(e));
        }}
    }}

    @PluginMethod
    public void audioResume(PluginCall call) {{
        try {{
            if (rqPlayer != null) {{ rqPlayer.start(); rqState = "started"; }}
            call.resolve();
        }} catch (Exception e) {{
            call.reject(String.valueOf(e));
        }}
    }}

    /* ——— تنزيل التلاوات: ملف mp3 لكل سورة في مساحة التطبيق الخاصة ——— */
    static volatile boolean dlRun = false;
    static volatile String dlKey = "";
    static volatile long dlDone = 0L, dlTotal = 0L;
    static volatile String dlErr = "";

    static File tilawaDir(Context c) {{
        File d = new File(c.getFilesDir(), "tilawa");
        if (!d.isDirectory()) d.mkdirs();
        return d;
    }}

    static File tilawaFile(Context c, String key) {{
        String k = key == null ? "" : key.replaceAll("[^A-Za-z0-9._-]", "");
        return new File(tilawaDir(c), k + ".mp3");
    }}

    @PluginMethod
    public void dlAudio(final PluginCall call) {{
        final Context ctx = getContext();
        final String url = call.getString("url", "");
        final String key = call.getString("key", "");
        JSObject r = new JSObject();
        if (dlRun) {{ r.put("error", "running"); call.resolve(r); return; }}
        if (url == null || url.length() == 0 || key == null || key.length() == 0) {{
            r.put("error", "args"); call.resolve(r); return;
        }}
        dlRun = true; dlKey = key; dlDone = 0; dlTotal = 0; dlErr = "";
        final File out = tilawaFile(ctx, key);
        final File tmp = new File(out.getAbsolutePath() + ".part");
        new Thread(new Runnable() {{
            public void run() {{
                HttpURLConnection cn = null;
                InputStream in = null;
                FileOutputStream fo = null;
                try {{
                    URL u = new URL(url);
                    cn = (HttpURLConnection) u.openConnection();
                    cn.setConnectTimeout(20000);
                    cn.setReadTimeout(30000);
                    cn.setRequestProperty("User-Agent", "rafeeq-al-qalb");
                    cn.connect();
                    int code = cn.getResponseCode();
                    if (code != 200) throw new Exception("http " + code);
                    long len = cn.getContentLength();
                    if (len > 0) dlTotal = len;
                    in = cn.getInputStream();
                    fo = new FileOutputStream(tmp);
                    byte[] buf = new byte[32768];
                    int n;
                    while ((n = in.read(buf)) > 0) {{
                        fo.write(buf, 0, n);
                        dlDone += n;
                        if (!dlRun) {{ dlErr = "cancel"; break; }}
                    }}
                    fo.flush(); fo.close(); fo = null;
                    in.close(); in = null;
                    if ("cancel".equals(dlErr)) {{
                        tmp.delete();
                    }} else {{
                        if (out.exists()) out.delete();
                        if (!tmp.renameTo(out)) {{ tmp.delete(); throw new Exception("rename"); }}
                    }}
                }} catch (Exception e) {{
                    dlErr = String.valueOf(e);
                    try {{ if (fo != null) fo.close(); }} catch (Exception e2) {{ }}
                    try {{ if (in != null) in.close(); }} catch (Exception e2) {{ }}
                    try {{ tmp.delete(); }} catch (Exception e2) {{ }}
                }} finally {{
                    try {{ if (cn != null) cn.disconnect(); }} catch (Exception e2) {{ }}
                    dlRun = false;
                }}
            }}
        }}).start();
        r.put("ok", true);
        call.resolve(r);
    }}

    @PluginMethod
    public void dlAudioStatus(PluginCall call) {{
        JSObject r = new JSObject();
        r.put("running", dlRun);
        r.put("key", dlKey);
        r.put("done", dlDone);
        r.put("total", dlTotal);
        r.put("err", dlErr);
        call.resolve(r);
    }}

    @PluginMethod
    public void dlAudioCancel(PluginCall call) {{
        dlRun = false;
        call.resolve();
    }}

    @PluginMethod
    public void dlAudioList(PluginCall call) {{
        JSObject r = new JSObject();
        JSArray arr = new JSArray();
        try {{
            File[] fs = tilawaDir(getContext()).listFiles();
            if (fs != null) {{
                for (int i = 0; i < fs.length; i++) {{
                    File f = fs[i];
                    if (!f.isFile() || !f.getName().endsWith(".mp3")) continue;
                    JSObject o = new JSObject();
                    o.put("key", f.getName().substring(0, f.getName().length() - 4));
                    o.put("size", f.length());
                    arr.put(o);
                }}
            }}
        }} catch (Exception e) {{ }}
        r.put("items", arr);
        call.resolve(r);
    }}

    @PluginMethod
    public void dlAudioPath(PluginCall call) {{
        JSObject r = new JSObject();
        File f = tilawaFile(getContext(), call.getString("key", ""));
        r.put("path", f.isFile() && f.length() > 100000L ? f.getAbsolutePath() : "");
        call.resolve(r);
    }}

    @PluginMethod
    public void dlAudioDelete(PluginCall call) {{
        JSObject r = new JSObject();
        File f = tilawaFile(getContext(), call.getString("key", ""));
        r.put("deleted", f.isFile() && f.delete());
        call.resolve(r);
    }}

    @PluginMethod
    public void getLocation(final PluginCall call) {{
        final Activity act = getActivity();
        final Context ctx = getContext();
        new Thread(new Runnable() {{
            public void run() {{
                JSObject r = new JSObject();
                try {{
                    boolean granted = true;
                    if (Build.VERSION.SDK_INT >= 23) {{
                        granted = ctx.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                               || ctx.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
                        if (!granted && act != null) {{
                            permState = 0;
                            final Activity a = act;
                            a.runOnUiThread(new Runnable() {{
                                public void run() {{
                                    a.requestPermissions(new String[] {{
                                        Manifest.permission.ACCESS_FINE_LOCATION,
                                        Manifest.permission.ACCESS_COARSE_LOCATION
                                    }}, 4791);
                                }}
                            }});
                            for (int i = 0; i < 60 && !granted; i++) {{
                                Thread.sleep(500);
                                granted = ctx.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                                       || ctx.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
                                /* رفض صريح: نتوقف فورًا بدل انتظار المهلة كاملة */
                                if (!granted && permState < 0) break;
                            }}
                        }}
                    }}
                    if (!granted) {{
                        r.put("ok", false);
                        r.put("error", "permission");
                        call.resolve(r);
                        return;
                    }}
                    /* أندرويد ١٢+ قد يمنح «موقعًا تقريبيًا» فقط، وبعض إصداراته تتجاهل
                       طلب الإذن الدقيق وحده. لذلك نطلب الاثنين معًا، ونقبل أيًّا منهما،
                       ونتخطى مزوّد GPS لأنه يحتاج الإذن الدقيق (وإلا رمى استثناء). */
                    boolean fine = Build.VERSION.SDK_INT < 23
                        || ctx.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
                    LocationManager lm = (LocationManager) ctx.getSystemService(Context.LOCATION_SERVICE);
                    Location best = null;
                    String[] provs = fine
                        ? new String[] {{ LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER }}
                        : new String[] {{ LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER }};
                    for (String p : provs) {{
                        try {{
                            Location l = lm.getLastKnownLocation(p);
                            if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
                        }} catch (Exception e) {{ }}
                    }}
                    if (best != null && System.currentTimeMillis() - best.getTime() < 600000L) {{
                        r.put("ok", true);
                        r.put("lat", best.getLatitude());
                        r.put("lon", best.getLongitude());
                        r.put("acc", best.getAccuracy());
                        r.put("cached", true);
                        r.put("fine", fine);
                        call.resolve(r);
                        return;
                    }}
                    final Object lock = new Object();
                    final Location[] got = new Location[1];
                    final LocationListener lis = new LocationListener() {{
                        public void onLocationChanged(Location l) {{
                            synchronized (lock) {{
                                if (got[0] == null || l.getAccuracy() < got[0].getAccuracy()) got[0] = l;
                                lock.notifyAll();
                            }}
                        }}
                    }};
                    boolean asked = false;
                    for (String p : (fine
                            ? new String[] {{ LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER }}
                            : new String[] {{ LocationManager.NETWORK_PROVIDER }})) {{
                        try {{
                            if (lm.isProviderEnabled(p)) {{
                                lm.requestLocationUpdates(p, 1000L, 0f, lis, Looper.getMainLooper());
                                asked = true;
                            }}
                        }} catch (Exception e) {{ }}
                    }}
                    long end = System.currentTimeMillis() + 20000L;
                    while (asked && System.currentTimeMillis() < end) {{
                        synchronized (lock) {{
                            if (got[0] != null) break;
                            lock.wait(500);
                        }}
                    }}
                    try {{ lm.removeUpdates(lis); }} catch (Exception e) {{ }}
                    Location fix = got[0] != null ? got[0] : best;
                    if (fix == null) {{
                        r.put("ok", false);
                        r.put("error", "no-fix");
                    }} else {{
                        r.put("ok", true);
                        r.put("lat", fix.getLatitude());
                        r.put("lon", fix.getLongitude());
                        r.put("acc", fix.getAccuracy());
                        r.put("fine", fine);
                        if (fix != best) r.put("cached", false);
                    }}
                }} catch (Exception e) {{
                    r.put("ok", false);
                    r.put("error", String.valueOf(e));
                }}
                call.resolve(r);
            }}
        }}).start();
    }}

    static boolean empty(String s) {{ return s == null || s.trim().length() == 0; }}

    static String firstNonEmpty(String... v) {{
        for (int i = 0; i < v.length; i++) if (!empty(v[i])) return v[i].trim();
        return "";
    }}

    /* اسم المكان من الإحداثيات: بلد، محافظة، مدينة.
       بلغة الجهاز أولًا، ثم العربية، ثم الإنجليزية. لا مكان ثابت في الكود:
       كل جهاز يحصل على اسم مكانه هو. */
    @PluginMethod
    public void geocode(final PluginCall call) {{
        Double latO = call.getDouble("lat", null);
        Double lonO = call.getDouble("lon", null);
        final double lat = latO == null ? 0.0 : latO;
        final double lon = lonO == null ? 0.0 : lonO;
        final Context ctx = getContext();
        new Thread(new Runnable() {{
            public void run() {{
                JSObject r = new JSObject();
                try {{
                    Locale[] locs = new Locale[] {{ Locale.getDefault(), new Locale("ar"), Locale.ENGLISH }};
                    for (int i = 0; i < locs.length; i++) {{
                        List<Address> list = null;
                        try {{
                            Geocoder g = new Geocoder(ctx, locs[i]);
                            list = g.getFromLocation(lat, lon, 1);
                        }} catch (Exception e) {{ }}
                        if (list == null || list.isEmpty()) continue;
                        Address a = list.get(0);
                        if (a == null) continue;
                        String country = firstNonEmpty(a.getCountryName());
                        String gov = firstNonEmpty(a.getAdminArea(), a.getSubAdminArea());
                        String city = firstNonEmpty(a.getLocality(), a.getSubLocality(), a.getSubAdminArea(), a.getFeatureName());
                        if (country.length() == 0 && gov.length() == 0 && city.length() == 0) continue;
                        r.put("ok", true);
                        r.put("country", country);
                        r.put("gov", gov);
                        r.put("city", city);
                        r.put("lang", locs[i].getLanguage());
                        call.resolve(r);
                        return;
                    }}
                    r.put("ok", false);
                    r.put("error", "no-address");
                }} catch (Exception e) {{
                    r.put("ok", false);
                    r.put("error", String.valueOf(e));
                }}
                call.resolve(r);
            }}
        }}).start();
    }}

    @PluginMethod
    public void diagNet(final PluginCall call) {{
        final String url = call.getString("url", "https://cdn.aladhan.com/audio/adhans/a7.mp3");
        new Thread(new Runnable() {{
            public void run() {{
                JSObject r = new JSObject();
                HttpURLConnection conn = null;
                long t0 = System.currentTimeMillis();
                try {{
                    conn = (HttpURLConnection) new URL(url).openConnection();
                    conn.setConnectTimeout(10000);
                    conn.setReadTimeout(15000);
                    conn.setRequestProperty("Range", "bytes=0-4095");
                    conn.setRequestProperty("User-Agent", "rafeeq-al-qalb");
                    int code = conn.getResponseCode();
                    InputStream is = conn.getInputStream();
                    int total = 0;
                    byte[] buf = new byte[4096];
                    int n;
                    while ((n = is.read(buf)) > 0) {{
                        total += n;
                        if (total > 65536) break;
                    }}
                    is.close();
                    r.put("ok", code < 400 && total > 0);
                    r.put("code", code);
                    r.put("bytes", total);
                    r.put("ms", System.currentTimeMillis() - t0);
                }} catch (Exception e) {{
                    r.put("ok", false);
                    r.put("error", String.valueOf(e));
                    r.put("ms", System.currentTimeMillis() - t0);
                }} finally {{
                    if (conn != null) {{
                        try {{ conn.disconnect(); }} catch (Exception e) {{ }}
                    }}
                }}
                call.resolve(r);
            }}
        }}).start();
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
        ret.put("barOn", RqAdhan.barOn(c));
        ret.put("timesRows", RqAdhan.times(c).length());
        ret.put("lastArm", RqAdhan.noteText(c, "arm"));
        ret.put("lastFire", RqAdhan.noteText(c, "fire"));
        ret.put("lastStart", RqAdhan.noteText(c, "start"));
        ret.put("lastPlay", RqAdhan.noteText(c, "play"));
        ret.put("lastBar", RqAdhan.noteText(c, "bar"));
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
    public void notifPerm(PluginCall call) {{
        Context c = getContext();
        JSObject ret = new JSObject();
        boolean allowed = RqAdhan.notificationsAllowed(c);
        if (!allowed && android.os.Build.VERSION.SDK_INT >= 33 && getActivity() != null) {{
            try {{
                getActivity().requestPermissions(new String[] {{ android.Manifest.permission.POST_NOTIFICATIONS }}, 7411);
                ret.put("allowed", allowed);
                ret.put("requested", true);
                call.resolve(ret);
                return;
            }} catch (Exception e) {{
            }}
        }}
        try {{
            Intent i = new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            i.putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, c.getPackageName());
            i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            c.startActivity(i);
        }} catch (Exception e) {{
        }}
        ret.put("allowed", allowed);
        ret.put("requested", false);
        call.resolve(ret);
    }}

    @PluginMethod
    public void timesBar(PluginCall call) {{
        Context c = getContext();
        String times = call.getString("times", null);
        boolean saved = false;
        if (times != null && times.length() > 2) {{
            RqAdhan.saveTimes(c, times);
            saved = RqAdhan.times(c).length() > 0;
        }}
        Boolean on = call.getBoolean("on", null);
        if (on != null) RqAdhan.setBar(c, on.booleanValue());
        if (saved) RqAdhan.scheduleAll(c);
        boolean state = RqAdhan.barOn(c);
        int status = RqAdhan.notifyTimesStatus(c);
        JSObject ret = new JSObject();
        ret.put("on", state);
        ret.put("status", status);
        ret.put("posted", status == RqAdhan.BAR_OK);
        ret.put("allowed", RqAdhan.notificationsAllowed(c));
        ret.put("reason", RqAdhan.noteText(c, "bar"));
        ret.put("rows", RqAdhan.times(c).length());
        call.resolve(ret);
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

    /* حالة الصلاحيات اللي التذكير الصوتي محتاجها، عشان التطبيق يوريها ويوصّل
       المستخدم للشاشة الصح بدل ما يدوّر عليها بنفسه. */
    @PluginMethod
    public void perms(PluginCall call) {{
        Context c = getContext();
        JSObject r = new JSObject();
        boolean exact = true;
        try {{
            if (Build.VERSION.SDK_INT >= 31) {{
                AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
                exact = am != null && am.canScheduleExactAlarms();
            }}
        }} catch (Exception e) {{ }}
        /* USE_EXACT_ALARM يجعل canScheduleExactAlarms() صحيحة على ١٣+ حتى والمفتاح
           مقفول في الإعدادات. نقرأ حالة المفتاح نفسه (SCHEDULE_EXACT_ALARM). */
        boolean toggle = exact;
        try {{
            if (Build.VERSION.SDK_INT >= 31) {{
                android.app.AppOpsManager ao = (android.app.AppOpsManager) c.getSystemService(Context.APP_OPS_SERVICE);
                int mode = ao.checkOpNoThrow("android:schedule_exact_alarm", android.os.Process.myUid(), c.getPackageName());
                if (mode == android.app.AppOpsManager.MODE_ALLOWED) toggle = true;
                else if (mode == android.app.AppOpsManager.MODE_DEFAULT)
                    toggle = c.checkSelfPermission("android.permission.SCHEDULE_EXACT_ALARM") == android.content.pm.PackageManager.PERMISSION_GRANTED;
                else toggle = false;
            }}
        }} catch (Exception e) {{ }}
        boolean battery = true;
        try {{
            android.os.PowerManager pm = (android.os.PowerManager) c.getSystemService(Context.POWER_SERVICE);
            battery = pm != null && pm.isIgnoringBatteryOptimizations(c.getPackageName());
        }} catch (Exception e) {{ }}
        boolean notif = true;
        try {{
            if (Build.VERSION.SDK_INT >= 33) {{
                notif = c.checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                    == android.content.pm.PackageManager.PERMISSION_GRANTED;
            }}
        }} catch (Exception e) {{ }}
        r.put("exact", exact);
        r.put("exactToggle", toggle);
        r.put("battery", battery);
        r.put("notif", notif);
        r.put("sdk", Build.VERSION.SDK_INT);
        call.resolve(r);
    }}

    /* بوصلة القبلة: الـWebView مش بيوصّل حسّاس الاتجاه للصفحة، فبنقرأ الزاوية
       في RqCompass ونبعتها للصفحة على حدث compass. */
    @PluginMethod
    public void compassStart(PluginCall call) {{
        JSObject r = new JSObject();
        boolean ok = RqCompass.start(getContext(), new RqCompass.Cb() {{
            public void onHeading(double h, int acc) {{
                try {{
                    JSObject d = new JSObject();
                    d.put("heading", h);
                    d.put("acc", acc);
                    notifyListeners("compass", d);
                }} catch (Exception e) {{
                }}
            }}
        }});
        r.put("ok", ok);
        call.resolve(r);
    }}

    @PluginMethod
    public void compassStop(PluginCall call) {{
        RqCompass.stop();
        JSObject r = new JSObject();
        r.put("ok", true);
        call.resolve(r);
    }}

    @PluginMethod
    public void openPerms(PluginCall call) {{
        String what = call.getString("what", "exact");
        Context c = getContext();
        String pkg = "package:" + c.getPackageName();
        String[][] chain;
        if ("appinfo".equals(what)) {{
            chain = new String[][] {{
                {{ android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg }}
            }};
        }} else if ("battery".equals(what)) {{
            chain = new String[][] {{
                {{ android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, pkg }},
                {{ android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS, "" }},
                {{ android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg }}
            }};
        }} else {{
            chain = new String[][] {{
                {{ android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, pkg }},
                {{ android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg }}
            }};
        }}
        for (int k = 0; k < chain.length; k++) {{
            try {{
                android.content.Intent i = new android.content.Intent(chain[k][0]);
                if (chain[k][1].length() > 0) i.setData(android.net.Uri.parse(chain[k][1]));
                i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
                c.startActivity(i);
                JSObject r = new JSObject();
                r.put("opened", chain[k][0]);
                call.resolve(r);
                return;
            }} catch (Exception e) {{
            }}
        }}
        call.reject("no-settings");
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

    /* ——— تنزيل التلاوات للاستماع بلا إنترنت ——— */

    @PluginMethod
    public void dlStart(PluginCall call) {{
        String reciter = call.getString("reciter", "");
        Integer bitrate = call.getInt("bitrate", 64);
        Integer from = call.getInt("from", 1);
        Integer to = call.getInt("to", 6236);
        Boolean wifi = call.getBoolean("wifi", Boolean.TRUE);
        String err = RqOffline.start(getContext(), reciter,
            bitrate == null ? 64 : bitrate, from == null ? 1 : from, to == null ? 6236 : to,
            wifi == null || wifi);
        JSObject ret = new JSObject();
        ret.put("error", err);
        call.resolve(ret);
    }}

    @PluginMethod
    public void dlStatus(PluginCall call) {{
        JSObject ret = new JSObject();
        ret.put("running", RqOffline.running);
        ret.put("done", RqOffline.done);
        ret.put("total", RqOffline.total);
        ret.put("bytes", RqOffline.bytes);
        ret.put("error", RqOffline.err);
        ret.put("reciter", RqOffline.rec);
        ret.put("bitrate", RqOffline.bit);
        call.resolve(ret);
    }}

    @PluginMethod
    public void dlCancel(PluginCall call) {{
        RqOffline.stop = true;
        call.resolve();
    }}

    @PluginMethod
    public void dlHave(PluginCall call) {{
        Context c = getContext();
        String reciter = call.getString("reciter", "");
        Integer bitrate = call.getInt("bitrate", 64);
        Integer from = call.getInt("from", 1);
        Integer to = call.getInt("to", 6236);
        int b = bitrate == null ? 64 : bitrate;
        int f0 = from == null ? 1 : from;
        int t0 = to == null ? 6236 : to;
        JSObject ret = new JSObject();
        ret.put("count", RqOffline.haveCount(c, reciter, b, f0, t0));
        ret.put("bytes", RqOffline.haveBytes(c, reciter, b, f0, t0));
        call.resolve(ret);
    }}

    @PluginMethod
    public void dlPath(PluginCall call) {{
        Integer bitrate = call.getInt("bitrate", 64);
        Integer n = call.getInt("n", 0);
        JSObject ret = new JSObject();
        ret.put("path", RqOffline.existingPath(getContext(), call.getString("reciter", ""),
            bitrate == null ? 64 : bitrate, n == null ? 0 : n));
        call.resolve(ret);
    }}

    @PluginMethod
    public void dlDelete(PluginCall call) {{
        Integer bitrate = call.getInt("bitrate", 64);
        Integer from = call.getInt("from", 1);
        Integer to = call.getInt("to", 6236);
        JSObject ret = new JSObject();
        ret.put("deleted", RqOffline.delete(getContext(), call.getString("reciter", ""),
            bitrate == null ? 64 : bitrate, from == null ? 1 : from, to == null ? 6236 : to));
        call.resolve(ret);
    }}

    @PluginMethod
    public void dlList(PluginCall call) {{
        Integer bitrate = call.getInt("bitrate", 64);
        JSArray a = new JSArray();
        org.json.JSONArray src = RqOffline.list(getContext(), call.getString("reciter", ""),
            bitrate == null ? 64 : bitrate);
        for (int i = 0; i < src.length(); i++) a.put(src.optInt(i));
        JSObject ret = new JSObject();
        ret.put("items", a);
        call.resolve(ret);
    }}

    @PluginMethod
    public void dlSpace(PluginCall call) {{
        JSObject ret = new JSObject();
        ret.put("free", RqOffline.freeBytes(getContext()));
        ret.put("wifi", RqOffline.onWifi(getContext()));
        call.resolve(ret);
    }}

    /* ---------- أذان محفوظ على الجهاز ---------- */

    @PluginMethod
    public void adhanState(PluginCall call) {{
        org.json.JSONObject st = RqAdhanFiles.state(getContext());
        JSObject ret = new JSObject();
        ret.put("keys", st.optJSONArray("keys"));
        ret.put("free", st.optLong("free", -1L));
        ret.put("wifi", st.optBoolean("wifi", false));
        call.resolve(ret);
    }}

    @PluginMethod
    public void adhanDl(PluginCall call) {{
        Boolean wifi = call.getBoolean("wifi", Boolean.FALSE);
        String res = RqAdhanFiles.start(getContext(), call.getString("key", ""),
            call.getString("url", ""), wifi != null && wifi);
        JSObject ret = new JSObject();
        ret.put("ok", "started".equals(res));
        ret.put("result", res);
        call.resolve(ret);
    }}

    @PluginMethod
    public void adhanDlStatus(PluginCall call) {{
        org.json.JSONObject st = RqAdhanFiles.status();
        JSObject ret = new JSObject();
        ret.put("running", st.optBoolean("running", false));
        ret.put("key", st.optString("key", ""));
        ret.put("got", st.optLong("got", 0L));
        ret.put("total", st.optLong("total", 0L));
        ret.put("error", st.optString("error", ""));
        call.resolve(ret);
    }}

    @PluginMethod
    public void adhanDlCancel(PluginCall call) {{
        RqAdhanFiles.stop();
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }}

    @PluginMethod
    public void adhanDel(PluginCall call) {{
        JSObject ret = new JSObject();
        ret.put("deleted", RqAdhanFiles.del(getContext(), call.getString("key", "")));
        call.resolve(ret);
    }}
}}
"""

RQ_NOW_PLAYING = """package {package};

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/* إشعار «الأذان يُشغَّل الآن»: يظهر في لوحة الإشعارات ما دام الصوت يعمل، وفيه زر إيقاف.
   له معرّف وقناة خاصان حتى لا يمحو إشعارَ مواعيد الصلاة ولا يمحوه. */
public class RqNowPlaying {{
    static final int ID = 7402;
    static final String CH = "rq_playing";

    static void ensureChannel(Context c) {{
        if (Build.VERSION.SDK_INT < 26) return;
        try {{
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null || nm.getNotificationChannel(CH) != null) return;
            NotificationChannel ch = new NotificationChannel(CH, "الأذان قيد التشغيل", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("يظهر ما دام الأذان يعمل، وفيه زر إيقاف");
            ch.setSound(null, null);
            ch.enableVibration(false);
            ch.setShowBadge(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }} catch (Exception e) {{
        }}
    }}

    /* نفس الإشعار يُستعمل إشعارًا أماميًا للخدمة (startForeground) وللإشعار العادي،
       فمعرّفه واحد ولا يزاحم إشعار مواعيد الصلاة (7401). */
    static Notification build(Context c, String muezzin) {{
        ensureChannel(c);
        Intent stop = new Intent(c, AdhanStopReceiver.class);
        stop.setAction("rq.adhan.stop");
        PendingIntent sp = PendingIntent.getBroadcast(c, 4783, stop,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {{
            b = new Notification.Builder(c, CH);
        }} else {{
            b = new Notification.Builder(c);
            b.setPriority(Notification.PRIORITY_LOW);
        }}
        b.setSmallIcon(RqAdhan.ic(c, "ic_stat_adhan"));
        b.setColor(RqAdhan.C_GOLD);
        b.setContentTitle("الأذان يُشغَّل الآن");
        String t = muezzin == null ? "" : muezzin.trim();
        if (t.length() == 0) t = "اضغط «إيقاف» لإنهاء الأذان";
        b.setContentText(t);
        b.setOngoing(true);
        b.setOnlyAlertOnce(true);
        b.setShowWhen(false);
        b.setVisibility(Notification.VISIBILITY_PUBLIC);
        b.addAction(new Notification.Action.Builder(android.R.drawable.ic_media_pause, "إيقاف", sp).build());
        PendingIntent open = PendingIntent.getActivity(c, 13, RqAdhan.openApp(c, "adhan.html"),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        b.setContentIntent(open);
        return b.build();
    }}

    static void show(Context c, String muezzin) {{
        try {{
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            nm.notify(ID, build(c, muezzin));
        }} catch (Exception e) {{
            try {{ RqAdhan.note(c, "nowplay", String.valueOf(e)); }} catch (Exception e2) {{ }}
        }}
    }}

    static void hide(Context c) {{
        try {{
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(ID);
        }} catch (Exception e) {{
        }}
    }}
}}
"""

RQ_ADHAN_STOP = """package {package};

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/* زر «إيقاف» في إشعار الأذان: يوقف كل مسارات الصوت ويُخفي الإشعار. */
public class AdhanStopReceiver extends BroadcastReceiver {{
    @Override
    public void onReceive(Context context, Intent intent) {{
        try {{ RqAdhanPlugin.stopAll(context); }} catch (Exception e) {{ }}
        try {{ context.stopService(new Intent(context, AdhanService.class)); }} catch (Exception e) {{ }}
        try {{ RqNowPlaying.hide(context); }} catch (Exception e) {{ }}
        try {{ RqAdhan.note(context, "stop", "notification"); }} catch (Exception e) {{ }}
    }}
}}
"""

RQ_ADHAN_FILES = """package {package};

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.os.StatFs;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/* أذان محفوظ: إمّا مدمج داخل التطبيق، وإمّا مُنزَّل مرة واحدة ثم يعمل بلا إنترنت.
   لا يحتاج أي صلاحية: الملفات داخل مساحة التطبيق الخاصة. */
public class RqAdhanFiles {{
    static final long MIN_FREE = 12L * 1024L * 1024L;

    /* المؤذنون المدمجون: المفتاح ثم اسم الملف داخل assets/public/audio/adhans */
    static final String[][] BUNDLED = {{
        {{"abdulbasit", "1026.mp3"}},
        {{"makkah", "4003.mp3"}},
        {{"madinah", "4005.mp3"}},
        {{"shuaisha", "1024.mp3"}},
        {{"refaat", "1027.mp3"}},
        {{"husary", "1030.mp3"}},
        {{"ismail", "4035.mp3"}},
        {{"alafasy1", "alafasy1.mp3"}},
        {{"alafasy2", "alafasy2.mp3"}},
        {{"alafasy3", "alafasy3.mp3"}},
        {{"zahrani", "zahrani.mp3"}},
        {{"nafees", "nafees.mp3"}},
        {{"ozcan", "ozcan.mp3"}},
        {{"tobar", "tobar.mp3"}}
    }};

    /* المؤذنون الذين تُنزَّل أصواتهم عند الطلب */
    static final String[] ON_DEMAND = {{ }};

    static String safe(String s) {{
        if (s == null) return "";
        return s.replaceAll("[^A-Za-z0-9._-]", "");
    }}

    static File dir(Context c) {{ return new File(c.getFilesDir(), "adhan"); }}

    static File fileFor(Context c, String key) {{ return new File(dir(c), safe(key) + ".mp3"); }}

    static boolean have(Context c, String key) {{
        File f = fileFor(c, key);
        return f.isFile() && f.length() > 100000L;
    }}

    static long bytes(Context c, String key) {{
        File f = fileFor(c, key);
        return f.isFile() ? f.length() : 0L;
    }}

    static String bundledAsset(String key) {{
        for (int i = 0; i < BUNDLED.length; i++) {{
            if (BUNDLED[i][0].equals(key)) return "public/audio/adhans/" + BUNDLED[i][1];
        }}
        return "";
    }}

    static boolean isBundled(String key) {{ return bundledAsset(key).length() > 0; }}

    /* نسخة واحدة على القرص من الأصل المدمج، فلا ننسخ مع كل تشغيل */
    static File bundledCopy(Context c, String key) {{
        String asset = bundledAsset(key);
        if (asset.length() == 0) return null;
        File f = fileFor(c, "b_" + safe(key));
        if (f.isFile() && f.length() > 100000L) return f;
        InputStream in = null;
        FileOutputStream out = null;
        try {{
            dir(c).mkdirs();
            in = c.getAssets().open(asset);
            File tmp = new File(dir(c), "b_" + safe(key) + ".tmp");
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
                if (f.exists()) f.delete();
                tmp.renameTo(f);
                if (f.isFile()) return f;
            }}
            tmp.delete();
        }} catch (Exception e) {{
        }} finally {{
            try {{ if (out != null) out.close(); }} catch (Exception e) {{ }}
            try {{ if (in != null) in.close(); }} catch (Exception e) {{ }}
        }}
        return null;
    }}

    /* الملف الذي يُشغَّل فعلًا لهذا المؤذن: المُنزَّل أولًا، ثم المدمج، وإلا لا شيء */
    static File resolve(Context c, String key) {{
        if (key == null || key.length() == 0 || "local".equals(key)) return null;
        if (have(c, key)) return fileFor(c, key);
        return bundledCopy(c, key);
    }}

    static long freeBytes(Context c) {{
        try {{
            return new StatFs(c.getFilesDir().getAbsolutePath()).getAvailableBytes();
        }} catch (Exception e) {{
            return -1L;
        }}
    }}

    static boolean onWifi(Context c) {{
        try {{
            ConnectivityManager cm = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            NetworkInfo ni = cm.getActiveNetworkInfo();
            if (ni == null || !ni.isConnected()) return false;
            int t = ni.getType();
            return t == ConnectivityManager.TYPE_WIFI || t == ConnectivityManager.TYPE_ETHERNET;
        }} catch (Exception e) {{
            return false;
        }}
    }}

    /* تنزيل واحد في المرة، والحالة تُقرأ من الواجهة كل ثانية */
    static volatile boolean running = false;
    static volatile boolean cancel = false;
    static volatile String cur = "";
    static volatile long got = 0L;
    static volatile long total = 0L;
    static volatile String err = "";

    static JSONObject status() {{
        JSONObject o = new JSONObject();
        try {{
            o.put("running", running);
            o.put("key", cur);
            o.put("got", got);
            o.put("total", total);
            o.put("error", err);
        }} catch (Exception e) {{
        }}
        return o;
    }}

    static String start(final Context c, final String key, final String url, final boolean wifiOnly) {{
        if (running) return "running";
        if (key == null || key.length() == 0) return "key";
        if (url == null || url.length() == 0) return "url";
        if (wifiOnly && !onWifi(c)) return "wifi";
        long free = freeBytes(c);
        if (free >= 0 && free < MIN_FREE) return "space";
        running = true;
        cancel = false;
        err = "";
        cur = key;
        got = 0L;
        total = 0L;
        new Thread(new Runnable() {{
            public void run() {{
                HttpURLConnection conn = null;
                InputStream in = null;
                FileOutputStream out = null;
                try {{
                    dir(c).mkdirs();
                    File target = fileFor(c, key);
                    File tmp = new File(dir(c), safe(key) + ".tmp");
                    conn = (HttpURLConnection) new URL(url).openConnection();
                    conn.setConnectTimeout(20000);
                    conn.setReadTimeout(60000);
                    conn.setRequestProperty("User-Agent", "rafeeq-al-qalb");
                    if (conn.getResponseCode() != 200) {{
                        err = "http-" + conn.getResponseCode();
                        return;
                    }}
                    total = conn.getContentLength();
                    in = conn.getInputStream();
                    out = new FileOutputStream(tmp);
                    byte[] buf = new byte[65536];
                    int r;
                    while ((r = in.read(buf)) > 0) {{
                        if (cancel) {{ err = "cancel"; break; }}
                        out.write(buf, 0, r);
                        got += r;
                    }}
                    out.flush();
                    out.close();
                    out = null;
                    in.close();
                    in = null;
                    if (err.length() == 0 && tmp.length() > 100000L) {{
                        if (target.exists()) target.delete();
                        tmp.renameTo(target);
                        if (!target.isFile()) err = "rename";
                    }} else {{
                        if (err.length() == 0) err = "short";
                        tmp.delete();
                    }}
                }} catch (Exception e) {{
                    err = "net:" + e;
                }} finally {{
                    try {{ if (out != null) out.close(); }} catch (Exception e) {{ }}
                    try {{ if (in != null) in.close(); }} catch (Exception e) {{ }}
                    if (conn != null) conn.disconnect();
                    running = false;
                }}
            }}
        }}).start();
        return "started";
    }}

    static void stop() {{ cancel = true; }}

    static boolean del(Context c, String key) {{
        if (isBundled(key)) return false;
        try {{ fileFor(c, key).delete(); }} catch (Exception e) {{ }}
        return !have(c, key);
    }}

    static JSONObject state(Context c) {{
        JSONObject o = new JSONObject();
        try {{
            JSONArray a = new JSONArray();
            for (int i = 0; i < BUNDLED.length; i++) {{
                JSONObject k = new JSONObject();
                k.put("key", BUNDLED[i][0]);
                k.put("bundled", true);
                k.put("have", true);
                k.put("bytes", 0L);
                a.put(k);
            }}
            for (int i = 0; i < ON_DEMAND.length; i++) {{
                JSONObject k = new JSONObject();
                k.put("key", ON_DEMAND[i]);
                k.put("bundled", false);
                k.put("have", have(c, ON_DEMAND[i]));
                k.put("bytes", bytes(c, ON_DEMAND[i]));
                a.put(k);
            }}
            o.put("keys", a);
            o.put("free", freeBytes(c));
            o.put("wifi", onWifi(c));
        }} catch (Exception e) {{
        }}
        return o;
    }}
}}
"""

RQ_OFFLINE = """package {package};

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.os.StatFs;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/* تنزيل التلاوات إلى مساحة التطبيق الخاصة ليُسمَع المصحف بلا إنترنت.
   لا يحتاج أي صلاحية: الملفات داخل مساحة التطبيق، والحد الحقيقي هو مساحة الهاتف. */
public class RqOffline {{
    static final String BASE = "https://cdn.islamic.network/quran/audio/";
    static final long MIN_FREE = 25L * 1024L * 1024L;

    static File root(Context c) {{
        return new File(c.getFilesDir(), "quran");
    }}

    static String safe(String s) {{
        if (s == null) return "";
        return s.replaceAll("[^A-Za-z0-9._-]", "");
    }}

    static File fileFor(Context c, String reciter, int bitrate, int n) {{
        return new File(new File(new File(root(c), safe(reciter)), String.valueOf(bitrate)), n + ".mp3");
    }}

    static File existing(Context c, String reciter, int bitrate, int n) {{
        File f = fileFor(c, reciter, bitrate, n);
        return f.isFile() && f.length() > 1000L ? f : null;
    }}

    static String existingPath(Context c, String reciter, int bitrate, int n) {{
        File f = existing(c, reciter, bitrate, n);
        return f == null ? "" : f.getAbsolutePath();
    }}

    static int haveCount(Context c, String reciter, int bitrate, int from, int to) {{
        int k = 0;
        for (int n = from; n <= to; n++) if (existing(c, reciter, bitrate, n) != null) k++;
        return k;
    }}

    static long haveBytes(Context c, String reciter, int bitrate, int from, int to) {{
        long s = 0L;
        for (int n = from; n <= to; n++) {{
            File f = existing(c, reciter, bitrate, n);
            if (f != null) s += f.length();
        }}
        return s;
    }}

    static long freeBytes(Context c) {{
        try {{
            StatFs st = new StatFs(c.getFilesDir().getAbsolutePath());
            return st.getAvailableBytes();
        }} catch (Exception e) {{
            return -1L;
        }}
    }}

    static boolean onWifi(Context c) {{
        try {{
            ConnectivityManager cm = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            NetworkInfo ni = cm.getActiveNetworkInfo();
            if (ni == null || !ni.isConnected()) return false;
            int t = ni.getType();
            return t == ConnectivityManager.TYPE_WIFI || t == ConnectivityManager.TYPE_ETHERNET;
        }} catch (Exception e) {{
            return false;
        }}
    }}

    /* تنزيل واحد في المرة، والحالة تُقرأ من الواجهة كل ثانية */
    static volatile boolean running = false;
    static volatile boolean stop = false;
    static volatile int done = 0;
    static volatile int total = 0;
    static volatile long bytes = 0L;
    static volatile String err = "";
    static volatile String rec = "";
    static volatile int bit = 0;

    static JSONObject status() {{
        JSONObject o = new JSONObject();
        try {{
            o.put("running", running);
            o.put("done", done);
            o.put("total", total);
            o.put("bytes", bytes);
            o.put("error", err);
            o.put("reciter", rec);
            o.put("bitrate", bit);
        }} catch (Exception e) {{
        }}
        return o;
    }}

    static String start(final Context c, final String reciter, final int bitrate,
                        final int from, final int to, final boolean wifiOnly) {{
        if (running) return "running";
        if (wifiOnly && !onWifi(c)) return "wifi";
        long free = freeBytes(c);
        if (free >= 0 && free < MIN_FREE) return "space";
        running = true;
        stop = false;
        err = "";
        rec = reciter;
        bit = bitrate;
        done = 0;
        bytes = 0L;
        total = to - from + 1;
        new Thread(new Runnable() {{
            public void run() {{
                try {{
                    for (int n = from; n <= to; n++) {{
                        if (stop) break;
                        if (existing(c, reciter, bitrate, n) != null) {{ done++; continue; }}
                        long fr = freeBytes(c);
                        if (fr >= 0 && fr < MIN_FREE) {{ err = "space"; break; }}
                        if (get(c, reciter, bitrate, n)) {{
                            File f = fileFor(c, reciter, bitrate, n);
                            bytes += f.length();
                            done++;
                        }}
                    }}
                }} catch (Exception e) {{
                    err = "net";
                }} finally {{
                    running = false;
                }}
            }}
        }}).start();
        return "";
    }}

    static boolean get(Context c, String reciter, int bitrate, int n) {{
        HttpURLConnection conn = null;
        InputStream in = null;
        FileOutputStream out = null;
        File tmp = null;
        try {{
            URL u = new URL(BASE + bitrate + "/" + safe(reciter) + "/" + n + ".mp3");
            conn = (HttpURLConnection) u.openConnection();
            conn.setConnectTimeout(20000);
            conn.setReadTimeout(60000);
            conn.setRequestProperty("User-Agent", "rafeeq-al-qalb");
            if (conn.getResponseCode() != 200) return false;
            File f = fileFor(c, reciter, bitrate, n);
            File dir = f.getParentFile();
            if (dir != null && !dir.isDirectory() && !dir.mkdirs()) return false;
            tmp = new File(f.getAbsolutePath() + ".part");
            out = new FileOutputStream(tmp);
            in = conn.getInputStream();
            byte[] buf = new byte[16384];
            int r;
            while ((r = in.read(buf)) > 0) {{
                if (stop) break;
                out.write(buf, 0, r);
            }}
            out.flush();
            out.close();
            out = null;
            in.close();
            in = null;
            if (stop) {{
                tmp.delete();
                return false;
            }}
            boolean ok = tmp.renameTo(f);
            tmp = null;
            return ok;
        }} catch (Exception e) {{
            return false;
        }} finally {{
            try {{ if (out != null) out.close(); }} catch (Exception e) {{}}
            try {{ if (in != null) in.close(); }} catch (Exception e) {{}}
            try {{ if (conn != null) conn.disconnect(); }} catch (Exception e) {{}}
            try {{ if (tmp != null && tmp.exists()) tmp.delete(); }} catch (Exception e) {{}}
        }}
    }}

    static org.json.JSONArray list(Context c, String reciter, int bitrate) {{
        org.json.JSONArray a = new org.json.JSONArray();
        File dir = new File(new File(root(c), safe(reciter)), String.valueOf(bitrate));
        File[] fs = dir.listFiles();
        if (fs == null) return a;
        for (int i = 0; i < fs.length; i++) {{
            String nm = fs[i].getName();
            if (!nm.endsWith(".mp3") || fs[i].length() < 1000L) continue;
            try {{
                a.put(Integer.parseInt(nm.substring(0, nm.length() - 4)));
            }} catch (Exception e) {{
            }}
        }}
        return a;
    }}

    static int delete(Context c, String reciter, int bitrate, int from, int to) {{
        int k = 0;
        for (int n = from; n <= to; n++) {{
            File f = fileFor(c, reciter, bitrate, n);
            if (f.isFile() && f.delete()) k++;
        }}
        return k;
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
    static final int ID_VOICE = 4;

    /* رسالة ما بعد الأذان وذكر ما بعد الصلاة: نفس النص الذي في الصفحة */
    static final String POST_DUA = "«اللَّهُمَّ رَبَّ هَذِهِ الدَّعْوَةِ التَّامَّةِ، وَالصَّلَاةِ الْقَائِمَةِ، آتِ مُحَمَّدًا الْوَسِيلَةَ وَالْفَضِيلَةَ، وَابْعَثْهُ مَقَامًا مَحْمُودًا الَّذِي وَعَدْتَهُ» — رواه البخاري ٦١٤";
    static final String AFTER_BODY = "أذكار ما بعد الصلاة بانتظارك";
    static final int EXTRA_REQ = 8200;
    static final String ACT_EXTRA = "com.rafeeqalqalb.EXTRA";
    static final int EXTRA_SPAN = 8;

    static SharedPreferences prefs(Context c) {{
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }}

    static String[] kinds() {{
        return new String[] {{ "dhikr", "ayah", "memo", "voice" }};
    }}

    static int kindId(String k) {{
        return "ayah".equals(k) ? ID_AYAH : ("memo".equals(k) ? ID_MEMO : ("voice".equals(k) ? ID_VOICE : ID_DHIKR));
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

    /* فاصل أدنى بين أي إشعارين: التذكيرات المتكررة لا تصل فوق بعضها.
       وكانت «ذكر» و«اقرأ ولو آية» تُسلَّح في اللحظة نفسها فتصلان معًا. */
    static final long GAP_MS = 3 * 60000L;

    static long lastFire(Context c) {{
        return prefs(c).getLong("lastFire", 0L);
    }}

    static boolean tooSoon(Context c) {{
        return System.currentTimeMillis() - lastFire(c) < GAP_MS;
    }}

    /* كل عائلة متكررة تُزاح عن الأخرى بثلاث دقائق، فلا تتقاطع أبدًا */
    static long stagger(String kind) {{
        if ("ayah".equals(kind)) return GAP_MS;
        if ("memo".equals(kind)) return 2 * GAP_MS;
        if ("voice".equals(kind)) return 3 * GAP_MS;
        return 0L;
    }}

    static boolean on(Context c, String kind) {{
        return part(c, kind).optBoolean("on", false) && every(c, kind) > 0;
    }}

    /* السطر الفرعي للتذكير المتكرر: الفاصل نفسه المفعّل في الإعدادات،
       فلا نكتب رقمًا يخالف ما يصل فعلًا. */
    static String subFor(Context c, String kind) {{
        int m = every(c, kind);
        if (m <= 0) return "";
        if (m >= 1440) return "كل يوم";
        if (m == 60) return "كل ساعة";
        if (m == 120) return "كل ساعتين";
        return "كل " + arNum(m) + " دقيقة";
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

    /* لا نعيد ضبط العدّاد مع كل فتح للتطبيق: كانت كل فتحة (أو رجوع للشاشة)
       تدفع الخطة من جديد فيبدأ الفاصل من الصفر، فمن يفتح التطبيق كثيرًا قد
       لا يصله تذكير الذكر أبدًا. لو فيه منبّه قائم في المستقبل والفاصل لم
       يتغيّر نتركه كما هو. */
    static void arm(Context c, String kind) {{
        int ev = every(c, kind);
        long next = prefs(c).getLong("next_" + kind, 0L);
        int armedEvery = prefs(c).getInt("every_" + kind, 0);
        /* next_ وحده لا يكفي: النظام قد يمسح المنبّه (إيقاف إجباري، تقييد البطارية)
           فيبقى next_ في المستقبل بلا منبّه. نتحقق أن المنبّه موجود فعلًا. */
        boolean alive = false;
        try {{
            Intent ci = new Intent(c, ReminderAlarmReceiver.class);
            ci.setAction("com.rafeeqalqalb.REMINDER");
            ci.putExtra("kind", kind);
            alive = PendingIntent.getBroadcast(c, 8100 + kindId(kind), ci,
                PendingIntent.FLAG_NO_CREATE | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0)) != null;
        }} catch (Exception e) {{ alive = false; }}
        if (alive && next > System.currentTimeMillis() + 60000L && armedEvery == ev) return;
        prefs(c).edit().putInt("every_" + kind, ev).apply();
        armIn(c, kind, ev);
    }}

    /* تأجيل قصير بدل دورة كاملة: إن جاء التذكير في نافذة الثلاث دقائق بعد
       إشعار آخر كان يُؤجَّل ساعة كاملة (أو خمس دقائق في أفضل الأحوال) فيضيع.
       الآن يُعاد بعد ثلاث دقائق فقط. */
    static void armIn(Context c, String kind, int minutes) {{
        if (!on(c, kind)) return;
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        if (minutes < 1) minutes = 1;
        long at = System.currentTimeMillis() + minutes * 60000L + stagger(kind);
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

    static final int MAX_SMART = 160;

    static int piFlags() {{
        int f = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) f |= PendingIntent.FLAG_IMMUTABLE;
        return f;
    }}

    /* تذكيرات الأوقات الثابتة (الصباح والمساء والضحى والنوم والقيام والجمعة والصيام):
       الصفحة تحسب أوقاتها القادمة من مواقيت المستخدم وترسلها، فنضع لكل وقت منبّهًا.
       كل نوع له مقعد إشعار ثابت، فالجديد يبدّل القديم ولا يتكدس. */
    static void armSmart(Context c) {{
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        try {{
            JSONArray prev = new JSONArray(prefs(c).getString("smartPrev", "[]"));
            for (int i = 0; i < prev.length(); i++) {{
                int code = prev.optInt(i, 0);
                if (code == 0) continue;
                Intent oi = new Intent(c, ReminderAlarmReceiver.class);
                oi.setAction("com.rafeeqalqalb.SMART");
                am.cancel(PendingIntent.getBroadcast(c, code, oi, piFlags()));
            }}
        }} catch (Exception e) {{
        }}
        JSONArray codes = new JSONArray();
        JSONArray list = plan(c).optJSONArray("smart");
        long now = System.currentTimeMillis();
        int n = 0;
        if (list != null) {{
            for (int i = 0; i < list.length() && n < MAX_SMART; i++) {{
                JSONObject o = list.optJSONObject(i);
                if (o == null) continue;
                long t = o.optLong("t");
                if (t <= now + 5000L) continue;
                int code = (int) ((t / 1000L) % 2000000000L);
                Intent ii = new Intent(c, ReminderAlarmReceiver.class);
                ii.setAction("com.rafeeqalqalb.SMART");
                ii.putExtra("smart", o.optString("id", ""));
                ii.putExtra("t", t);
                PendingIntent pi = PendingIntent.getBroadcast(c, code, ii, piFlags());
                try {{
                    boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
                    if (exact) {{
                        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi);
                    }} else {{
                        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi);
                    }}
                }} catch (Exception e) {{
                    try {{
                        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi);
                    }} catch (Exception e2) {{
                    }}
                }}
                codes.put(code);
                n++;
            }}
        }}
        prefs(c).edit().putString("smartPrev", codes.toString()).apply();
    }}

    static void fireSmart(Context c, String id, long t) {{
        JSONArray list = plan(c).optJSONArray("smart");
        if (list == null) return;
        for (int i = 0; i < list.length(); i++) {{
            JSONObject o = list.optJSONObject(i);
            if (o == null) continue;
            if (!id.equals(o.optString("id", ""))) continue;
            if (t > 0 && o.optLong("t") != t) continue;
            /* ساعات الهدوء تُلغي التذكيرات المتكررة فقط.
               التذكيرات المجدولة — ومنها قيام الليل — تصل دائمًا. */
            RqAdhan.ensureChannel(c);
            String nm = o.optString("n", "");
            if (nm.length() == 0) nm = o.optString("title", "تذكير");
            RqAdhan.notifyReminder(c, nm, o.optString("body", ""),
                RqAdhan.smartSlot(id), o.optString("s", ""), id,
                o.optString("e", ""), o.optString("d", ""), o.optString("pg", ""));
            return;
        }}
    }}

    static boolean extraOn(Context c, String kind) {{
        JSONObject e = plan(c).optJSONObject("extra");
        return e != null && e.optBoolean(kind, false);
    }}

    static PendingIntent extraPi(Context c, int kind, int slot) {{
        Intent i = new Intent(c, ReminderAlarmReceiver.class);
        i.setAction(ACT_EXTRA);
        return PendingIntent.getBroadcast(c, EXTRA_REQ + kind * 10 + slot, i, piFlags());
    }}

    /* سلسلة ما بعد الأذان (بعد دقيقتين) وذكر ما بعد الصلاة (بعد عشرين):
       تُحسب من مواقيت الهاتف نفسها وتُسلَّح ثماني مرات لكل نوع، وتُعاد
       بعد كل إشعار، فتعمل والتطبيق مغلق ولو لم يُفتح أيامًا. */
    /* مدة الإقامة لهذه الصلاة بالثواني: منبّه الإقامة نفسه مجدول على
       الأذان + المدة، فنقيسها من المواقيت. لو الإقامة مطفّاة نرجع عشر دقائق. */
    static int iqamaSeconds(JSONArray times, String k, long base) {{
        try {{
            for (int i = 0; i < times.length(); i++) {{
                JSONObject o = times.optJSONObject(i);
                if (o == null || !"iqama".equals(o.optString("ty", ""))) continue;
                if (k == null || k.length() == 0 || !k.equals(o.optString("k", ""))) continue;
                long d = (o.optLong("t") - base) / 1000L;
                if (d > 0 && d < 3600) return (int) d;
            }}
        }} catch (Exception e) {{
        }}
        return 600;
    }}

    static void armPrayerExtra(Context c) {{
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        long now = System.currentTimeMillis();
        JSONArray times = RqAdhan.times(c);
        /* «دعاء بعد الأذان» بعد انتهاء الصوت نفسه، لا بعد رقم ثابت:
           نأخذ طول صوت المؤذن المختار ونضيف خمس ثوانٍ بعده. ولو الأذان
           متوقف أو صامت نرجع لدقيقتين حتى لا يضيع التذكير.
           و«أذكار بعد الصلاة» بعد الإقامة والصلاة، لا بعد عشرين دقيقة ثابتة:
           كانت تصل في أثناء الصلاة لو الإقامة طويلة. */
        int played = RqAdhan.adhanPlaySeconds(c);
        int postSec = played > 0 ? played + 5 : 120;
        String[] kinds = new String[] {{ "post", "after" }};
        for (int k = 0; k < kinds.length; k++) {{
            for (int i = 0; i < EXTRA_SPAN; i++) {{
                try {{
                    am.cancel(extraPi(c, k, i));
                }} catch (Exception e) {{
                }}
            }}
            if (!extraOn(c, kinds[k])) continue;
            int n = 0;
            for (int i = 0; i < times.length() && n < EXTRA_SPAN; i++) {{
                JSONObject o = times.optJSONObject(i);
                if (o == null) continue;
                /* تنبيه «قبل الصلاة» و«الإقامة» ليس أذانًا: لو حسابنا منه
                   لظهر «دعاء بعد الأذان» قبل الأذان وبعده بعشر دقائق */
                if (o.optString("ty", "").length() > 0) continue;
                long base = o.optLong("t");
                if (base <= 0) continue;
                long t = "post".equals(kinds[k])
                    ? base + postSec * 1000L
                    : base + (iqamaSeconds(times, o.optString("k", ""), base) + 12 * 60) * 1000L;
                if (t <= now + 5000L) continue;
                Intent in = new Intent(c, ReminderAlarmReceiver.class);
                in.setAction(ACT_EXTRA);
                in.putExtra("xkind", kinds[k]);
                in.putExtra("xn", o.optString("n", ""));
                in.putExtra("t", t);
                PendingIntent pi = PendingIntent.getBroadcast(c, EXTRA_REQ + k * 10 + n, in, piFlags());
                try {{
                    boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
                    if (exact) {{
                        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi);
                    }} else {{
                        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi);
                    }}
                }} catch (Exception e) {{
                    try {{
                        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi);
                    }} catch (Exception e2) {{
                    }}
                }}
                n++;
            }}
        }}
    }}

    /* لا يخضع لساعات الهدوء: هو تابع للصلاة نفسها لا تذكيرًا متكررًا */
    static void fireExtra(Context c, String kind) {{
        RqAdhan.ensureChannel(c);
        if ("post".equals(kind)) {{
            RqAdhan.notifyReminder(c, "دعاء بعد الأذان", POST_DUA, RqAdhan.SLOT_POST, "بعد انتهاء الأذان",
                "post", "🤲", "سنّة بعد الأذان", "dua.html");
        }} else {{
            RqAdhan.notifyReminder(c, "أذكار بعد الصلاة", AFTER_BODY, RqAdhan.SLOT_AFTER, "بعد الإقامة والصلاة",
                "after", "📿", "أذكار بعد الصلاة", "adhkar.html#after_prayer");
        }}
        armPrayerExtra(c);
    }}

    static int armAll(Context c) {{
        int n = 0;
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        for (String k : kinds()) {{
            if (!on(c, k)) {{
                /* مطفّى: نلغي أي منبّه قائم. أما المفتوح فلا نلغيه قبل التسليح،
                   وإلا صار «لا نعيد ضبط العدّاد» بلا منبّه أصلًا. */
                if (am != null) {{
                    try {{
                        am.cancel(pi(c, k));
                    }} catch (Exception e) {{
                    }}
                }}
                prefs(c).edit().putLong("next_" + k, 0L).apply();
                continue;
            }}
            arm(c, k);
            n++;
        }}
        armSmart(c);
        armPrayerExtra(c);
        return n;
    }}

    static void fire(Context c, String kind) {{
        /* إن وصل إشعار قبل أقل من ثلاث دقائق نؤجّل هذا إلى الدورة القادمة
           بدل أن يظهر فوقه */
        if (tooSoon(c)) {{ armIn(c, kind, 3); return; }}
        JSONArray pool = pool(c, kind);
        if (pool.length() == 0 && !inQuiet(c)) {{
            /* خطة وصلت بلا مخزون (نقل ناقص أو بناء قديم) كانت تعني صمتًا أبديًا:
               نُظهر تذكيرًا عامًا بدل لا شيء. */
            RqAdhan.ensureChannel(c);
            RqAdhan.notifyReminder(c, "تذكير", "سبحان الله وبحمده، سبحان الله العظيم",
                RqAdhan.SLOT_DHIKR, "", kind, "📿", "ورد اليوم", "adhkar.html#tasbeeh");
        }}
        if (pool.length() > 0 && !inQuiet(c)) {{
            int idx = prefs(c).getInt("idx_" + kind, 0) % pool.length();
            JSONObject item = pool.optJSONObject(idx);
            if (item != null) {{
                RqAdhan.ensureChannel(c);
                String body = item.optString("b", "");
                /* عدّاد الورد اليومي يُحسب دائمًا (الصفحة تقرأه لتحدّث وردك)،
                   لكنه لا يُعرض في نص الإشعار إلا إذا كان النص يطلبه صراحةً. */
                int tallyN = bumpTally(c, kind);
                if (body.indexOf("{{c}}") >= 0) body = body.replace("{{c}}", arNum(tallyN));
                int slot = RqAdhan.REMIND_ID;
                if ("ayah".equals(kind)) slot = RqAdhan.SLOT_AYAH;
                else if ("memo".equals(kind)) slot = RqAdhan.SLOT_MEMO;
                else if ("voice".equals(kind)) slot = RqAdhan.SLOT_VOICE;
                else slot = RqAdhan.SLOT_DHIKR;
                String head = item.optString("n", item.optString("t", "تذكير"));
                /* الإشعار يعرض الذكر نفسه فقط: بلا سطر «كل كذا دقيقة».
                   كانت الخطة تحمل النص جاهزًا، فظهر «كل ٠ دقيقة» من قيمة
                   قديمة تالفة. الجدولة نفسها ما تغيّرتش. */
                String sub = "";
                RqAdhan.notifyReminder(c, head, body, slot, sub, kind,
                    item.optString("e", ""), item.optString("d", ""), item.optString("pg", ""));
                /* «التذكير الصوتي»: الإشعار + المقطع المسموع، والتطبيق مقفول */
                if ("voice".equals(kind)) RqAdhan.playAsset(c, item.optString("f", ""), "voice");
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
        if (intent != null && "com.rafeeqalqalb.EXTRA".equals(intent.getAction())) {{
            RqReminders.fireExtra(context, intent.getStringExtra("xkind"));
            return;
        }}
        if (intent != null && "com.rafeeqalqalb.SMART".equals(intent.getAction())) {{
            String sid = intent.getStringExtra("smart");
            if (sid != null && sid.length() > 0) {{
                RqReminders.fireSmart(context, sid, intent.getLongExtra("t", 0L));
                return;
            }}
        }}
        String kind = intent == null ? null : intent.getStringExtra("kind");
        if (kind == null || kind.length() == 0) kind = "dhikr";
        RqReminders.fire(context, kind);
    }}
}}
"""


ICON_TPL = """<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path android:fillColor="#FFFFFFFF" android:pathData="%s" />
</vector>
"""

# أيقونة مستقلة لكل نوع تذكير، كلها أحادية اللون كما يشترط أندرويد للأيقونة الصغيرة
ICONS = {
    "ic_stat_dhikr": "M12,2.4C7.6,6.1 4.6,9.9 4.6,13.8a7.4,7.4 0 0,0 14.8,0C19.4,9.9 16.4,6.1 12,2.4zM12,5.6c2.8,2.6 4.6,5.3 4.6,8.2a4.6,4.6 0 0,1 -9.2,0C7.4,10.9 9.2,8.2 12,5.6z",
    "ic_stat_ayah": "M4,3h6.2a2,2 0 0,1 1.8,1.1v15.2a3.4,3.4 0 0,0 -2.1,-0.8H4zM20,3h-6.2a2,2 0 0,0 -1.8,1.1v15.2a3.4,3.4 0 0,1 2.1,-0.8H20z",
    "ic_stat_sabah": "M11,1h2v3.2h-2zM11,19.8h2V23h-2zM1,11h3.2v2H1zM19.8,11H23v2h-3.2zM4.2,5.6l1.4,-1.4 2.3,2.3 -1.4,1.4zM16.1,17.5l1.4,-1.4 2.3,2.3 -1.4,1.4zM4.2,18.4l2.3,-2.3 1.4,1.4 -2.3,2.3zM16.1,6.5l2.3,-2.3 1.4,1.4 -2.3,2.3zM12,6.6a5.4,5.4 0 1,1 0,10.8a5.4,5.4 0 0,1 0,-10.8zM12,8.6a3.4,3.4 0 1,0 0,6.8a3.4,3.4 0 0,0 0,-6.8z",
    "ic_stat_masa": "M20.4,14.6A8.8,8.8 0 0,1 9.4,3.6A9.2,9.2 0 1,0 20.4,14.6z",
    "ic_stat_qiyam": "M13.6,13.2A7.4,7.4 0 0,1 6.2,3.4A8.6,8.6 0 1,0 13.6,13.2zM17.4,3.2l1,2.1 2.2,0.9 -2.2,0.9 -1,2.1 -1,-2.1 -2.2,-0.9 2.2,-0.9z",
    "ic_stat_jumua": "M11,2.6a1.4,1.4 0 1,1 2,1.3v1.3l4.4,2.6a2,2 0 0,1 1,1.7V13h-2.2V21H6.8v-8H4.6V9.5a2,2 0 0,1 1,-1.7L10,5.2V3.9a1.4,1.4 0 0,1 1,-1.3zM10.6,15v6h2.8v-6z",
    "ic_stat_siyam": "M12,2.2a1.6,1.6 0 0,1 1.6,1.6v1.4a8.2,8.2 0 0,1 3.2,1.6l1.2,-0.9a1.6,1.6 0 1,1 1.6,2.4l-1,0.7a8.4,8.4 0 0,1 0,3.6l1,0.7a1.6,1.6 0 1,1 -1.6,2.4l-1.2,-0.9a8.2,8.2 0 0,1 -3.2,1.6v1.4a1.6,1.6 0 0,1 -3.2,0v-1.4a8.2,8.2 0 0,1 -3.2,-1.6l-1.2,0.9a1.6,1.6 0 1,1 -1.6,-2.4l1,-0.7a8.4,8.4 0 0,1 0,-3.6l-1,-0.7A1.6,1.6 0 1,1 5.4,5.9l1.2,0.9a8.2,8.2 0 0,1 3.2,-1.6V3.8A1.6,1.6 0 0,1 12,2.2zM12,7.4a4.6,4.6 0 1,0 0,9.2a4.6,4.6 0 0,0 0,-9.2z",
}

# بطاقة شريط المواقيت: عنوان الصلاة القادمة ووقتها، عدّاد تنازلي، شريط تقدّم، ومضى على السابقة
LAYOUT_TIMES = """<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:orientation="vertical"
    android:paddingTop="6dp"
    android:paddingBottom="2dp">

    <TextView
        android:id="@+id/rq_title"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:textSize="15sp"
        android:textStyle="bold"
        android:textColor="#FFFFFFFF"
        android:maxLines="1" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="horizontal"
        android:paddingTop="3dp">

        <TextView
            android:id="@+id/rq_left"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:textSize="13sp"
            android:textColor="#FFC8A24A" />

        <Chronometer
            android:id="@+id/rq_count"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginStart="6dp"
            android:textSize="13sp"
            android:textStyle="bold"
            android:textColor="#FFFFFFFF" />
    </LinearLayout>

    <ProgressBar
        android:id="@+id/rq_bar"
        style="?android:attr/progressBarStyleHorizontal"
        android:layout_width="match_parent"
        android:layout_height="4dp"
        android:layout_marginTop="6dp"
        android:max="1000"
        android:progress="0"
        android:progressTint="#FFC8A24A" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="horizontal"
        android:paddingTop="5dp">

        <TextView
            android:id="@+id/rq_prev"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:textSize="11sp"
            android:textColor="#B3FFFFFF" />

        <Chronometer
            android:id="@+id/rq_prev_val"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginStart="5dp"
            android:textSize="11sp"
            android:textColor="#B3FFFFFF" />

        <TextView
            android:id="@+id/rq_app"
            android:layout_width="0dp"
            android:layout_weight="1"
            android:layout_height="wrap_content"
            android:textSize="11sp"
            android:gravity="end"
            android:textColor="#80FFFFFF" />
    </LinearLayout>
</LinearLayout>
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


def write_build_info():
    """رقم البناء داخل النسخة: المفتاح والالتزام والتاريخ، ليُعرف أي نسخة على الهاتف."""
    try:
        key = ""
        try:
            with open(CONFIG, encoding="utf-8") as fh:
                key = json.load(fh).get("rqBuild") or ""
        except Exception:
            key = ""
        sha = ""
        try:
            import subprocess
            sha = subprocess.check_output(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT,
                                          stderr=subprocess.DEVNULL).decode("utf-8").strip()
        except Exception:
            sha = ""
        import datetime
        info = {"key": key, "sha": sha,
                "date": datetime.datetime.utcnow().strftime("%Y-%m-%d %H:%M")}
        www = os.path.join(ROOT, "www")
        if not os.path.isdir(www):
            print("android-adhan: no www dir, build info skipped")
            return
        with open(os.path.join(www, "build.json"), "w", encoding="utf-8") as fh:
            json.dump(info, fh, ensure_ascii=False)
        print("android-adhan: build info " + json.dumps(info, ensure_ascii=False))
    except Exception as e:
        print("android-adhan: build info skipped (" + str(e) + ")")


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

    # إذاعات: سماح ضيّق بالبث غير المشفّر لـradiojar وحدها عبر network security config
    xml_dir = os.path.join(MAIN, "res", "xml")
    os.makedirs(xml_dir, exist_ok=True)
    with open(os.path.join(xml_dir, "network_security_config.xml"), "w", encoding="utf-8") as fh:
        fh.write(NETWORK_CONFIG)
    if "android:networkSecurityConfig" not in manifest:
        if "<application" not in manifest:
            fail("no <application> in manifest")
        manifest = re.sub(r"<application\b",
                          '<application\n        android:networkSecurityConfig="@xml/network_security_config"',
                          manifest, count=1)
    print("android-adhan: network security config written (cleartext: radiojar.com only)")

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
    for icon_name, path_data in ICONS.items():
        with open(os.path.join(drawable, icon_name + ".xml"), "w", encoding="utf-8") as fh:
            fh.write(ICON_TPL % path_data)
    layout_dir = os.path.join(MAIN, "res", "layout")
    os.makedirs(layout_dir, exist_ok=True)
    with open(os.path.join(layout_dir, "rq_times.xml"), "w", encoding="utf-8") as fh:
        fh.write(LAYOUT_TIMES)
    print("android-adhan: wrote " + str(len(ICONS)) + " notification icons and the times card layout")

    files = {
        "RqAdhan.java": RQ_ADHAN,
        "RqAdhanPlugin.java": PLUGIN,
        "AdhanAlarmReceiver.java": ALARM_RECEIVER,
        "BootReceiver.java": BOOT_RECEIVER,
        "AdhanService.java": SERVICE,
        "RqReminders.java": REMINDERS,
        "RqTts.java": TTS,
        "RqOffline.java": RQ_OFFLINE,
        "RqAdhanFiles.java": RQ_ADHAN_FILES,
        "RqNowPlaying.java": RQ_NOW_PLAYING,
        "AdhanStopReceiver.java": RQ_ADHAN_STOP,
        "ReminderAlarmReceiver.java": REMINDER_RECEIVER,
        "RqFlip.java": RQ_FLIP,
        "RqCompass.java": RQ_COMPASS,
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
    write_build_info()
    patch_signing()


if __name__ == "__main__":
    main()
