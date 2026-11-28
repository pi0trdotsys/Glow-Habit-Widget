package app.lovable.glow_habit_widget;

import android.app.ActivityManager;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.usage.UsageStatsManager;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.app.NotificationManagerCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.List;
import java.util.Locale;

/**
 * "Diagnostyka" (Settings): everything that silently breaks Szpila on a phone, read in one go -
 * notifications, battery and autostart (HyperOS puts apps to sleep), the background alarm,
 * Health Connect and the step source, usage access, the coach server, widgets. The app judges
 * it (src/lib/diagnostics.ts) and opens the right settings screen to fix it (fix()); Szpila
 * never changes a system setting itself. Blocking - call off the main thread.
 */
final class Diagnostics {
    private static final String PREFS = "loop_diag";
    private static final String KEY_TICK = "last_tick";
    private static final String KEY_NEXT = "next_alarm";
    private static final String KEY_STEPS = "steps_sync";

    private Diagnostics() {}

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** The background alarm ran now (HabitNotifier.onTick). */
    static void markTick(Context c) {
        prefs(c).edit().putLong(KEY_TICK, System.currentTimeMillis()).apply();
    }

    /** The next background alarm is armed for `at` (HabitNotifier.scheduleNext). */
    static void markNextAlarm(Context c, long at) {
        prefs(c).edit().putLong(KEY_NEXT, at).apply();
    }

    /** Steps were read from Health Connect (WidgetShared.syncSteps). */
    static void markSteps(Context c, long steps) {
        try {
            prefs(c).edit().putString(KEY_STEPS, new JSONObject().put("at", System.currentTimeMillis())
                .put("steps", steps).toString()).apply();
        } catch (Exception ignored) {
        }
    }

    /** Xiaomi / Redmi / POCO (MIUI, HyperOS): autostart is a separate switch there. */
    static boolean xiaomi() {
        String m = (Build.MANUFACTURER + " " + Build.BRAND).toLowerCase(Locale.ROOT);
        return m.contains("xiaomi") || m.contains("redmi") || m.contains("poco");
    }

    static JSONObject report(Context c) {
        JSONObject o = new JSONObject();
        try {
            o.put("now", System.currentTimeMillis());
            o.put("sdk", Build.VERSION.SDK_INT);
            o.put("xiaomi", xiaomi());
            o.put("version", UpdateManager.installedVersionName(c));

            // notifications and blocked channels
            NotificationManagerCompat nmc = NotificationManagerCompat.from(c);
            o.put("notifications", nmc.areNotificationsEnabled());
            JSONArray blocked = new JSONArray();
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationManager nm = c.getSystemService(NotificationManager.class);
                if (nm != null) {
                    for (NotificationChannel ch : nm.getNotificationChannels()) {
                        if (ch.getImportance() == NotificationManager.IMPORTANCE_NONE) blocked.put(String.valueOf(ch.getName()));
                    }
                }
            }
            o.put("blockedChannels", blocked);

            // battery: optimisation, "restricted" background, standby bucket
            PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
            o.put("batteryFree", pm != null && pm.isIgnoringBatteryOptimizations(c.getPackageName()));
            if (Build.VERSION.SDK_INT >= 28) {
                ActivityManager am = (ActivityManager) c.getSystemService(Context.ACTIVITY_SERVICE);
                o.put("restricted", am != null && am.isBackgroundRestricted());
                UsageStatsManager us = (UsageStatsManager) c.getSystemService(Context.USAGE_STATS_SERVICE);
                if (us != null) o.put("bucket", us.getAppStandbyBucket());
            }
            if (Build.VERSION.SDK_INT >= 31) {
                AlarmManager alarms = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
                o.put("exactAlarms", alarms != null && alarms.canScheduleExactAlarms());
            }
            o.put("overlay", Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(c));

            // the background alarm
            o.put("lastTick", prefs(c).getLong(KEY_TICK, 0));
            o.put("nextAlarm", prefs(c).getLong(KEY_NEXT, 0));

            // Health Connect, steps and the source
            boolean hc = HealthSteps.available(c);
            o.put("healthConnect", hc);
            if (hc) {
                o.put("steps", HealthSteps.granted(c));
                o.put("stepsBackground", HealthSteps.backgroundGranted(c));
                o.put("sleep", HealthSleep.granted(c));
                List<StepsPick.Source> recent = HealthSteps.recent(c);
                String chosen = HealthSteps.source(c);
                StepsPick.Source main = null;
                for (StepsPick.Source s : recent) {
                    if (StepsPick.isPhone(s.pkg)) continue;
                    if (!StepsPick.AUTO.equals(chosen) ? chosen.equals(s.pkg) : main == null) main = s;
                }
                if (main != null) {
                    o.put("stepsSource", new JSONObject().put("pkg", main.pkg).put("label", label(c, main.pkg))
                        .put("today", main.today).put("last", main.last));
                }
            }
            o.put("stepHabits", stepHabits(c));
            String steps = prefs(c).getString(KEY_STEPS, "");
            if (!steps.isEmpty()) o.put("stepsSync", new JSONObject(steps));

            o.put("usageAccess", ScreenTime.granted(c));

            // the coach server
            o.put("coach", CoachClient.configured(c));
            JSONObject last = CoachClient.lastCall(c);
            if (last != null) o.put("coachLast", last);

            // widgets on the home screen
            AppWidgetManager mgr = AppWidgetManager.getInstance(c);
            int widgets = 0;
            for (Class<?> k : new Class<?>[]{HabitWidgetProvider.class, HabitWidget2Provider.class,
                NextTaskWidgetProvider.class, SzpilaWidgetProvider.class}) {
                widgets += mgr.getAppWidgetIds(new ComponentName(c, k)).length;
            }
            o.put("widgets", widgets);
        } catch (Exception ignored) {
        }
        return o;
    }

    private static int stepHabits(Context c) {
        JSONArray rows = WidgetShared.habits(c);
        int n = 0;
        for (int i = 0; i < rows.length(); i++) if ("steps".equals(rows.optJSONObject(i).optString("source"))) n++;
        return n;
    }

    private static String label(Context c, String pkg) {
        try {
            android.content.pm.PackageManager pm = c.getPackageManager();
            return pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString();
        } catch (Exception e) {
            return pkg;
        }
    }

    /**
     * Opens the settings screen that fixes `what` (the user flips the switch there):
     * battery, autostart, notifications, app (app info: battery "No restrictions"), exactAlarms,
     * overlay. True when something opened.
     */
    static boolean fix(Context c, String what) {
        String pkg = c.getPackageName();
        Uri uri = Uri.parse("package:" + pkg);
        Intent[] tries;
        switch (what == null ? "" : what) {
            case "battery":
                tries = new Intent[]{
                    new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, uri),
                    new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS),
                    appInfo(uri)};
                break;
            case "autostart":
                tries = new Intent[]{
                    new Intent().setComponent(new ComponentName("com.miui.securitycenter",
                        "com.miui.permcenter.autostart.AutoStartManagementActivity")),
                    new Intent("miui.intent.action.OP_AUTO_START").addCategory(Intent.CATEGORY_DEFAULT),
                    appInfo(uri)};
                break;
            case "notifications":
                tries = new Intent[]{
                    new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, pkg),
                    appInfo(uri)};
                break;
            case "exactAlarms":
                tries = new Intent[]{
                    Build.VERSION.SDK_INT >= 31 ? new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, uri) : appInfo(uri),
                    appInfo(uri)};
                break;
            case "overlay":
                tries = new Intent[]{new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, uri), appInfo(uri)};
                break;
            default:
                tries = new Intent[]{appInfo(uri)};
        }
        for (Intent i : tries) {
            try {
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                if (i.resolveActivity(c.getPackageManager()) == null) continue;
                c.startActivity(i);
                return true;
            } catch (Exception ignored) {
                // next way in (MIUI's screen may be missing or not exported)
            }
        }
        return false;
    }

    private static Intent appInfo(Uri uri) {
        return new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, uri);
    }
}
