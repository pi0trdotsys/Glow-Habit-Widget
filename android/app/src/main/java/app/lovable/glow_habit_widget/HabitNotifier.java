package app.lovable.glow_habit_widget;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.graphics.drawable.IconCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Random;

/**
 * Native notifications built from the widget snapshot at fire time, so they
 * are never stale (a widget tap updates them immediately):
 *
 *  - "Postęp dnia": a silent, ongoing notification with a progress bar of
 *    today's tasks, the next task (with a one-tap action) and a plan to
 *    finish the day.
 *  - Szpila's jabs: tailored lines (generated per habit by
 *    src/lib/habits/szpila.ts) at evenly spaced slots between wake-up and
 *    bedtime (quiet hours in between). They escalate: a task overdue for 3h+,
 *    or the 4th+ jab of the day, gets the "rage" lines; repeat offenders get
 *    "memory" lines. Each jab carries buttons (+1 / Dziś czysto / Była wpadka
 *    / Odwal się na 1 h).
 *  - Evening review: one notification to settle all forbidden habits.
 *  - Sunday roast: a nasty weekly summary.
 *
 * An inexact alarm ticks at the next full hour / jab slot / review / midnight.
 * Each tick also pulls steps from Health Connect and checks late-night screen
 * time. IDs 7001-7999 are reserved here (see src/lib/notifications.ts).
 */
final class HabitNotifier {
    static final String CH_PROGRESS = "loop_progress";
    /**
     * The Live Update variant (Android 16+). IMPORTANCE_DEFAULT without sound or vibration:
     * IMPORTANCE_LOW counts as "silent" and the lock screen hides silent notifications by
     * default, which would keep the live notification off it. A channel's importance can't be
     * raised after creation, hence a channel of its own.
     */
    static final String CH_PROGRESS_LIVE = "loop_progress_live";
    static final String CH_SZPILA = "loop_szpila";
    static final String CH_REVIEW = "loop_review";
    static final String CH_UPDATE = "loop_update";
    static final int ID_PROGRESS = 7001;
    static final int ID_TAUNT = 7100;
    static final int ID_REVIEW = 7200;
    static final int ID_ROAST = 7300;
    static final int ID_PRAISE = 7400;
    static final int ID_MORNING = 7250;
    static final int ID_BILL = 7260;
    static final int ID_SUMMARY = 7270;
    static final int ID_UPDATE = 7500;
    static final int ID_FORECAST = 7280;
    static final int ID_STEPS = 7290;

    static final String ACTION_TICK = "app.lovable.glow_habit_widget.NOTIFIER_TICK";
    static final String ACTION_DO_NEXT = "app.lovable.glow_habit_widget.DO_NEXT";
    static final String ACTION_SLIP = "app.lovable.glow_habit_widget.SLIP";
    static final String ACTION_ALL_CLEAN = "app.lovable.glow_habit_widget.ALL_CLEAN";
    static final String ACTION_SNOOZE = "app.lovable.glow_habit_widget.SNOOZE";
    static final String ACTION_Y_CLEAN = "app.lovable.glow_habit_widget.YESTERDAY_CLEAN";
    static final String ACTION_Y_SLIP = "app.lovable.glow_habit_widget.YESTERDAY_SLIP";
    static final String ACTION_PLAN_B = "app.lovable.glow_habit_widget.PLAN_B";
    static final String ACTION_STEPS_SET = "app.lovable.glow_habit_widget.STEPS_SET";
    static final String REPLY_STEPS = "steps";
    static final String EXTRA_CANCEL_ID = "cancelId";

    private static final String PREFS = "loop_notifier";
    private static final String KEY_LAST_TAUNT = "last_taunt";
    private static final String KEY_JABS = "jabs_today"; // "yyyy-mm-dd:n"
    private static final String KEY_SNOOZE = "snooze_until";
    private static final String KEY_LAST_REVIEW = "last_review";
    private static final String KEY_LAST_ROAST = "last_roast";
    private static final String KEY_LATE_JAB = "late_jab";
    private static final String KEY_LATE_EVAL = "late_eval";
    private static final String KEY_LAST_MORNING = "last_morning";
    private static final String KEY_LAST_BILL = "last_bill";
    private static final String KEY_LAST_SUMMARY = "last_summary";
    /** The day the coach was asked for the morning forecast. */
    private static final String KEY_LAST_FORECAST = "last_forecast";
    /** Today's forecast from the coach ({day, text}) - the app's "Prognoza na dziś" shows it too. */
    private static final String KEY_FORECAST_AI = "forecast_ai";
    /** "Kroki stoją": "yyyy-mm-dd:count:minute of the first" (at most two a day). */
    private static final String KEY_STEPS_NUDGE = "steps_nudge";
    /** The last recap as shown ({title, text, at, ai}) - the app's "/recap" screen shows it whole. */
    private static final String KEY_RECAP = "last_recap";
    /** Every recap, newest first, one per day (the app's "/recap" history). */
    private static final String KEY_RECAPS = "recaps";
    static final int RECAPS_KEPT = 60;
    /** Yesterday stays answerable until noon - mirrors AVOID_GRACE_MIN in utils.ts. */
    static final int GRACE_MIN = 12 * 60;
    /** A jab fires if its slot passed less than this many minutes ago (MIUI delays alarms). */
    private static final int SLOT_GRACE = 60;
    private static final int ROAST_MINUTE = 20 * 60; // Sunday 20:00
    /** How often (minutes) steps are read in the background during the day. */
    static final int STEPS_EVERY_MIN = 15;
    private static final Random RNG = new Random();
    /** Szpila is a mean cat - mirrors SZPILA_EMOJI in szpila.ts. */
    static final String EMOJI_NORMAL = "😼";
    static final String EMOJI_ANGRY = "😾";
    static final String EMOJI_IMPRESSED = "😸";

    private HabitNotifier() {}

    /** Re-render the progress notification and reschedule the next tick. */
    static void refresh(Context c) {
        try {
            ensureChannels(c);
            updateProgress(c);
            maybeDaySummary(c); // finishing the last habit after 18:00 sends the recap right away
        } catch (Exception ignored) {
            // never let a notification problem break widget updates
        }
        try {
            JabLearn.evaluate(c); // did the last jabs work? (runs after every tap / tick / app publish)
        } catch (Exception ignored) {
        }
        scheduleNext(c);
        try {
            LiveGuard.scheduleStart(c);
            LiveGuard.ensure(c);
        } catch (Exception ignored) {
        }
    }

    /** Alarm tick (background thread): sync sensors, maybe jab/review/roast, refresh everything. */
    static void onTick(Context c) {
        Diagnostics.markTick(c);
        WidgetShared.normalizeIfStale(c);
        try {
            ensureChannels(c);
            WidgetShared.syncSteps(c);
            WidgetShared.syncWater(c, Kropi.today(c));
            WidgetShared.syncApps(c);
            checkLateScreen(c);
            maybeTaunt(c);
            maybeReview(c);
            maybeDaySummary(c);
            maybeMorningReview(c);
            maybeNightBill(c);
            maybeMorningForecast(c);
            maybeStepsNudge(c);
            maybeRoast(c);
        } catch (Exception ignored) {
        }
        try {
            maybeUpdateNotice(c);
        } catch (Exception ignored) {
        }
        BackupStore.autoBackupIfDue(c);
        WidgetShared.updateAll(c); // also calls refresh()
    }

    // ------------------------------------------------------------------
    // Settings
    // ------------------------------------------------------------------

    private static JSONObject settings(Context c) {
        JSONObject s = WidgetShared.state(c).optJSONObject("settings");
        return s != null ? s : new JSONObject();
    }

    private static SharedPreferences own(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Wake-up minute (quiet hours end). */
    static int wake(JSONObject s) {
        return s.optInt("quietTo", 9 * 60);
    }

    /** Bedtime minute (quiet hours start). */
    static int bedtime(JSONObject s) {
        return s.optInt("quietFrom", 22 * 60);
    }

    static boolean isQuiet(int from, int to, int now) {
        return from > to ? (now >= from || now < to) : (now >= from && now < to);
    }

    private static boolean canNotify(Context c) {
        if (Build.VERSION.SDK_INT >= 33
                && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        return NotificationManagerCompat.from(c).areNotificationsEnabled();
    }

    /** Posts a notification after an explicit permission check (it can be revoked at any time); false = refused. */
    private static boolean post(Context c, int id, NotificationCompat.Builder b) {
        if (Build.VERSION.SDK_INT >= 33
                && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        try {
            NotificationManagerCompat.from(c).notify(id, b.build());
            return true;
        } catch (SecurityException ignored) {
            return false;
        }
    }

    private static void ensureChannels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        // Names follow the app language: upsertChannel re-creates a channel whose name changed.
        NotificationChannel progress = new NotificationChannel(CH_PROGRESS,
            WidgetShared.tr(c, "Postęp dnia", "Daily progress"), NotificationManager.IMPORTANCE_LOW);
        progress.setDescription(WidgetShared.tr(c, "Pasek postępu dzisiejszych zadań i plan na resztę dnia",
            "Progress bar for today's habits and a plan for the rest of the day"));
        progress.setShowBadge(false);
        WidgetShared.upsertChannel(nm, progress);
        if (Build.VERSION.SDK_INT >= 36) {
            NotificationChannel live = new NotificationChannel(CH_PROGRESS_LIVE,
                WidgetShared.tr(c, "Postęp dnia na żywo", "Live daily progress"), NotificationManager.IMPORTANCE_DEFAULT);
            live.setDescription(WidgetShared.tr(c,
                "Następne zadanie i postęp dnia na ekranie blokady i w pasku statusu (bez dźwięku)",
                "Your next task and today's progress on the lock screen and in the status bar (no sound)"));
            live.setSound(null, null);
            live.enableVibration(false);
            live.setShowBadge(false);
            live.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
            WidgetShared.upsertChannel(nm, live);
        }
        NotificationChannel szpila = new NotificationChannel(CH_SZPILA, "Szpila", NotificationManager.IMPORTANCE_DEFAULT);
        szpila.setDescription(WidgetShared.tr(c, "Złośliwe przytyki, gdy zadania leżą odłogiem",
            "Snarky jabs when your habits are left undone"));
        WidgetShared.upsertChannel(nm, szpila);
        NotificationChannel review = new NotificationChannel(CH_REVIEW,
            WidgetShared.tr(c, "Rozliczenie dnia", "Daily review"), NotificationManager.IMPORTANCE_DEFAULT);
        review.setDescription(WidgetShared.tr(c, "Wieczorne potwierdzenie zakazanych zadań",
            "Evening check-in for forbidden habits"));
        WidgetShared.upsertChannel(nm, review);
        NotificationChannel update = new NotificationChannel(CH_UPDATE,
            WidgetShared.tr(c, "Aktualizacje", "Updates"), NotificationManager.IMPORTANCE_DEFAULT);
        update.setDescription(WidgetShared.tr(c, "Nowa wersja Szpili do zainstalowania",
            "A new Szpila version to install"));
        WidgetShared.upsertChannel(nm, update);
    }

    private static String plural(int n, boolean en) {
        if (en) return n == 1 ? "habit" : "habits";
        if (n == 1) return "zadanie";
        int d = n % 10, dd = n % 100;
        return d >= 2 && d <= 4 && !(dd >= 12 && dd <= 14) ? "zadania" : "zadań";
    }

    // ------------------------------------------------------------------
    // Action buttons
    // ------------------------------------------------------------------

    private static PendingIntent action(Context c, String action, String habitId, int cancelId, int req) {
        // Water from Kropi: the button opens Kropi's quick add (it reports back to us).
        if (ACTION_DO_NEXT.equals(action) && habitId != null && Kropi.isKropi(WidgetShared.row(c, habitId))) {
            return PendingIntent.getActivity(c, req, Kropi.addIntent(), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        }
        Intent i = new Intent(c, NotifierReceiver.class);
        i.setAction(action);
        if (habitId != null) i.putExtra(WidgetShared.EXTRA_HABIT_ID, habitId);
        i.putExtra(EXTRA_CANCEL_ID, cancelId);
        i.setData(Uri.parse("loop://notif/" + action + "/" + cancelId + "/" + habitId));
        return PendingIntent.getBroadcast(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static String actionLabel(JSONObject h, boolean en) {
        if (WidgetShared.isAvoid(h)) return en ? "Clean today" : "Dziś czysto";
        if ("check".equals(h.optString("goal", "check"))) return en ? "Done" : "Zrobione";
        if ("steps".equals(h.optString("source"))) return en ? "Refresh steps" : "Odśwież kroki";
        if (Kropi.isKropi(h)) return en ? "💧 Add in Kropi" : "💧 Dolej w Kropi";
        int step = Math.min(WidgetShared.step(h), WidgetShared.target(h) - WidgetShared.amount(h));
        return ("+" + step + " " + WidgetShared.unit(h, step)).trim();
    }

    /** Pending build habits worth a one-tap button, in plan order (not step-synced ones). */
    static List<JSONObject> quickRows(List<JSONObject> plan, int max) {
        List<JSONObject> out = new ArrayList<>();
        for (JSONObject h : plan) {
            if (out.size() >= max) break;
            if (WidgetShared.isAvoid(h) || "steps".equals(h.optString("source")) || WidgetShared.isDone(h)) continue;
            out.add(h);
        }
        return out;
    }

    /** "+1 szklanka" / "+15 min Czytanie" / "✓ Mycie" - short enough for a notification button. */
    static String quickLabel(JSONObject h) {
        return quickLabel(h, false);
    }

    /**
     * quickLabel in the app language. The glue ("+", "min", "✓") reads the same in
     * English; names and units already come from the snapshot in the right language.
     */
    static String quickLabel(JSONObject h, boolean en) {
        if (Kropi.isKropi(h)) return "💧 Kropi";
        String first = h.optString("name").trim().split("\\s+")[0];
        String goal = h.optString("goal", "check");
        if ("check".equals(goal)) return "✓ " + first;
        int step = Math.max(1, Math.min(WidgetShared.step(h), WidgetShared.target(h) - WidgetShared.amount(h)));
        if ("minutes".equals(goal)) return "+" + step + " min " + first;
        String unit = WidgetShared.unit(h, step);
        return unit.isEmpty() ? "+" + step + " " + first : "+" + step + " " + unit;
    }

    /** After a button: close the jab/review and, if the task got finished, show a short praise. */
    static void afterAction(Context c, Intent intent) {
        int cancelId = intent.getIntExtra(EXTRA_CANCEL_ID, 0);
        if (cancelId != 0 && cancelId != ID_PROGRESS) NotificationManagerCompat.from(c).cancel(cancelId);
        String habitId = intent.getStringExtra(WidgetShared.EXTRA_HABIT_ID);
        if (habitId == null || !canNotify(c)) return;
        JSONObject h = WidgetShared.row(c, habitId);
        if (h == null || !WidgetShared.isDone(h)) return;
        String praise = h.optString("praise", "");
        if (praise.isEmpty()) return;
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_SZPILA)
            .setSmallIcon(R.drawable.ic_stat_szpila)
            .setColor(WidgetShared.AVOID)
            .setContentTitle(EMOJI_IMPRESSED + " Szpila")
            .setContentText(praise)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(praise))
            .setSilent(true)
            .setAutoCancel(true)
            .setTimeoutAfter(15_000);
        post(c, ID_PRAISE, b);
    }

    static void snooze(Context c, int minutes) {
        own(c).edit().putLong(KEY_SNOOZE, System.currentTimeMillis() + minutes * 60_000L).apply();
    }

    // ------------------------------------------------------------------
    // Progress notification
    // ------------------------------------------------------------------

    private static String planLine(JSONObject h, boolean first, boolean en) {
        String when = first ? WidgetShared.whenLabel(h, en) : WidgetShared.fmtMinute(WidgetShared.nextMinute(h));
        if (WidgetShared.isAvoid(h)) return "• " + when + (en ? "  Confirm: " : "  Potwierdź: ") + h.optString("name");
        String left = "check".equals(h.optString("goal", "check")) ? ""
            : en ? " - " + WidgetShared.leftText(h) + " left" : " - zostało " + WidgetShared.leftText(h);
        return "• " + when + "  " + h.optString("name") + left;
    }

    static void updateProgress(Context c) {
        NotificationManagerCompat nm = NotificationManagerCompat.from(c);
        JSONArray rows = WidgetShared.habits(c);
        if (!settings(c).optBoolean("progress", true) || !canNotify(c) || rows.length() == 0) {
            nm.cancel(ID_PROGRESS);
            return;
        }
        WidgetShared.normalizeIfStale(c);
        // Every habit counts, like in the app (the % must match); discreet ones are never named -
        // the plan below skips them, they're only part of the count and an unnamed bar segment.
        rows = WidgetShared.habits(c);
        int total = 0;
        int done = 0;
        float sum = 0;
        for (int i = 0; i < rows.length(); i++) {
            JSONObject h = rows.optJSONObject(i);
            if (!WidgetShared.counts(h)) continue; // undecided night: neither done nor missed
            total++;
            if (WidgetShared.kept(h)) done++;
            sum += WidgetShared.fraction(h);
        }
        int pct = total == 0 ? 0 : Math.round(100f * sum / total);
        int yesterday = WidgetShared.yesterdayPct(c);
        List<JSONObject> plan = WidgetShared.plan(c);
        boolean en = WidgetShared.en(c);

        // Android 16+: a Live Update (lock screen top + status bar chip) unless turned off.
        boolean live = Build.VERSION.SDK_INT >= 36 && settings(c).optBoolean("progressLive", true)
            && !plan.isEmpty();

        NotificationCompat.Builder b = new NotificationCompat.Builder(c, live ? CH_PROGRESS_LIVE : CH_PROGRESS)
            .setSmallIcon(R.drawable.ic_stat_szpila)
            .setColor(WidgetShared.AVOID)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setShowWhen(false)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setPriority(NotificationCompat.PRIORITY_LOW);
        PendingIntent open = WidgetShared.openAppIntent(c, 7001);
        if (open != null) b.setContentIntent(open);

        if (plan.isEmpty()) {
            String line = WidgetShared.pick(WidgetShared.state(c).optJSONArray("allDone"));
            if (line.isEmpty()) line = en ? "All done." : "Wszystko zrobione.";
            b.setContentTitle((en ? "All done for today 🎉 " : "Komplet na dziś 🎉 ") + done + "/" + total)
                .setContentText(line)
                .setProgress(100, pct, false)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(line))
                .setOngoing(false);
        } else if (live) {
            liveProgress(c, b, rows, plan, done, total, yesterday, en);
        } else {
            JSONObject next = plan.get(0);
            String amount = WidgetShared.amountText(next);
            String now = (en ? "Now: " : "Teraz: ") + next.optString("name") + (amount.isEmpty() ? "" : " (" + amount + ")")
                + " · " + WidgetShared.whenLabel(next, en);
            StringBuilder big = new StringBuilder((en ? "Plan for the rest of the day (" : "Plan na resztę dnia (")
                + plan.size() + " " + plural(plan.size(), en) + "):");
            for (int i = 0; i < Math.min(plan.size(), 6); i++) big.append('\n').append(planLine(plan.get(i), i == 0, en));
            if (plan.size() > 6) {
                big.append(en ? "\n… and " : "\n… i ").append(plan.size() - 6).append(en ? " more" : " więcej");
            }
            big.append("\n⏳ ").append(WidgetShared.timeLeft(en));

            b.setContentTitle((en ? "Today: " : "Dziś: ") + done + "/" + total + " · " + pct + "%"
                    + LiveProgress.yesterday(yesterday, en))
                .setContentText(now)
                .setProgress(100, pct, false)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(big.toString()))
                .setOngoing(true);
            addQuickActions(c, b, plan, en);
        }
        post(c, ID_PROGRESS, b);
    }

    /** Quick log: up to 3 buttons ("+1 szklanka", "+15 min Czytanie", "✓ Mycie") - no need to open the app. */
    private static void addQuickActions(Context c, NotificationCompat.Builder b, List<JSONObject> plan, boolean en) {
        List<JSONObject> quick = quickRows(plan, 3);
        for (int i = 0; i < quick.size(); i++) {
            JSONObject h = quick.get(i);
            b.addAction(0, quickLabel(h, en), action(c, ACTION_DO_NEXT, h.optString("id"), ID_PROGRESS, 7002 + i));
        }
    }

    /**
     * "Postęp dnia" as an Android 16 Live Update (like Duolingo's): promoted to the top of the
     * lock screen and a status bar chip with today's %. Promotion rules: ongoing, a title,
     * ProgressStyle, not colorized, no custom views, channel above IMPORTANCE_MIN - all met
     * here. The user can still turn live notifications off per app in system settings; then
     * this is posted as a normal ongoing notification with the same segmented bar.
     */
    private static void liveProgress(Context c, NotificationCompat.Builder b, JSONArray rows,
                                     List<JSONObject> plan, int done, int total, int yesterday, boolean en) {
        List<LiveProgress.Seg> segs = LiveProgress.segments(rows);
        int pct = LiveProgress.percent(segs);
        NotificationCompat.ProgressStyle style = new NotificationCompat.ProgressStyle()
            .setStyledByProgress(true)
            .setProgress(LiveProgress.progress(segs))
            .setProgressTrackerIcon(IconCompat.createWithResource(c, R.drawable.ic_stat_szpila));
        for (LiveProgress.Seg s : segs) {
            style.addProgressSegment(new NotificationCompat.ProgressStyle.Segment(LiveProgress.UNITS).setColor(s.color));
        }

        JSONObject next = plan.get(0);
        String then = plan.size() > 1 ? plan.get(1).optString("name") : "";
        String text = LiveProgress.text(done, total, pct, yesterday, then, "⏳ " + WidgetShared.timeLeft(en), en);
        b.setContentTitle(LiveProgress.title(next, WidgetShared.amountText(next), en))
            .setContentText(text)
            .setSubText(WidgetShared.whenLabel(next, en))
            .setStyle(style)
            .setOngoing(true)
            // habit names aren't secrets: show the task on a secure lock screen too
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setRequestPromotedOngoing(true)
            .setShortCriticalText(LiveProgress.chip(pct));
        addQuickActions(c, b, plan, en);
    }

    /** Can this app's live notifications be promoted right now (Android 16+, not turned off)? */
    static boolean canPromote(Context c) {
        return Build.VERSION.SDK_INT >= 36 && NotificationManagerCompat.from(c).canPostPromotedNotifications();
    }

    // ------------------------------------------------------------------
    // Szpila
    // ------------------------------------------------------------------

    /**
     * Minutes of day for jabs: evenly from wake+30 to bedtime-30 (may cross
     * midnight). Mirrors tauntSlots() in src/lib/notifications.ts.
     */
    static int[] tauntSlots(int n, int wake, int bedtime) {
        int start = wake + 30;
        int end = (bedtime > wake ? bedtime : bedtime + 24 * 60) - 30;
        if (end < start) end = start;
        if (n <= 1) return new int[]{start % (24 * 60)};
        int[] out = new int[n];
        for (int i = 0; i < n; i++) out[i] = (int) (Math.round(start + ((end - start) * (double) i) / (n - 1)) % (24 * 60));
        return out;
    }

    private static int[] slots(JSONObject s) {
        return tauntSlots(s.optInt("tauntsPerDay", 5), wake(s), bedtime(s));
    }

    private static int jabsToday(Context c) {
        String v = own(c).getString(KEY_JABS, "");
        String today = WidgetShared.today();
        if (!v.startsWith(today + ":")) return 0;
        try {
            return Integer.parseInt(v.substring(today.length() + 1));
        } catch (Exception e) {
            return 0;
        }
    }

    /**
     * Escalation tier: 0 normal, 1 rage. Rage when the task is 3h+ overdue or
     * Szpila already jabbed 3+ times today. Mirrored by escalationTier() in szpila.ts.
     */
    static int tier(int overdueMin, int jabsToday) {
        return overdueMin >= 180 || jabsToday >= 3 ? 1 : 0;
    }

    // Context rule thresholds - mirror CTX_RULES / CTX_CHANCE in src/lib/habits/szpila.ts.
    static final int CTX_MORNING_FROM = 5 * 60;
    static final int CTX_MORNING_UNTIL = 11 * 60;
    static final int CTX_ZERO_FROM = 14 * 60;
    static final int CTX_LATE_FROM = 19 * 60;
    static final int CTX_ALMOST_PCT = 70;
    static final int CTX_CHANCE = 50;
    static final int CTX_CHANCE_RAGE = 35;

    /**
     * Situation of a pending row (mirrors contextRule() in szpila.ts): "morning"
     * (nothing logged yet, 05:00-11:00), "almost" (70%+ of the target), "late"
     * (19:00+), "zero" (still nothing at 14:00+), or null. Avoid habits only get
     * "morning" and "late". Picks the matching pool of the row's "ctx" object.
     */
    static String contextOf(boolean avoid, int amount, int target, int now) {
        boolean morning = now >= CTX_MORNING_FROM && now < CTX_MORNING_UNTIL;
        if (avoid) return now >= CTX_LATE_FROM ? "late" : morning ? "morning" : null;
        if (amount >= target) return null;
        if (amount <= 0 && morning) return "morning";
        if (amount > 0 && amount * 100L >= target * (long) CTX_ALMOST_PCT) return "almost";
        if (now >= CTX_LATE_FROM) return "late";
        if (amount <= 0 && now >= CTX_ZERO_FROM) return "zero";
        return null;
    }

    static String contextOf(JSONObject h, int now) {
        return contextOf(WidgetShared.isAvoid(h), WidgetShared.amount(h), WidgetShared.target(h), now);
    }

    /** Mirrors CHAIN_CHANCE in src/lib/habits/chain.ts. */
    static final int CHAIN_RESCUE = 60, CHAIN_FOCUS = 45;

    /**
     * "Nigdy dwa razy" / weekly focus: the rescue pool on a rescue day (minimum not
     * reached yet) or the focus pool for this week's focus, when the roll (0..99) says so.
     */
    static JSONArray chainPool(JSONObject h, int roll) {
        if (WidgetShared.rescueNow(h) && roll < CHAIN_RESCUE) {
            JSONArray p = h.optJSONArray("rescueLines");
            if (p != null && p.length() > 0) return p;
        }
        if (h.optBoolean("focus", false) && roll < CHAIN_FOCUS) {
            JSONArray p = h.optJSONArray("focusLines");
            if (p != null && p.length() > 0) return p;
        }
        return null;
    }

    /** Chance (percent) that a jab uses the context pool, per escalation tier. */
    static int ctxChance(int tier) {
        return tier == 1 ? CTX_CHANCE_RAGE : CTX_CHANCE;
    }

    /** The row's context pool for right now, or null (no situation / no lines / old snapshot). */
    static JSONArray contextPool(JSONObject h, int now) {
        String key = contextOf(h, now);
        JSONObject all = h.optJSONObject("ctx");
        if (key == null || all == null) return null;
        JSONArray pool = all.optJSONArray(key);
        return pool != null && pool.length() > 0 ? pool : null;
    }

    /**
     * Escalated line for a pending row; repeat offenders sometimes get a "memory"
     * line, and the situation ("zostało tylko…", evening, morning) often wins.
     */
    static String lineFor(JSONObject h, int jabs) {
        return pickJab(h, jabs, WidgetShared.nowMinute(), null, new JabLearn.Rng((int) System.nanoTime()), null).text;
    }

    private static JSONArray nonEmpty(JSONArray a) {
        return a != null && a.length() > 0 ? a : null;
    }

    /** The row's raw pool of a jab kind (JabLearn.KINDS), or null when empty. */
    static JSONArray poolOf(JSONObject h, String kind) {
        switch (kind) {
            case "memory": return nonEmpty(h.optJSONArray("memory"));
            case "rescue": return nonEmpty(h.optJSONArray("rescueLines"));
            case "focus": return nonEmpty(h.optJSONArray("focusLines"));
            case "rage": return nonEmpty(h.optJSONArray("rage"));
            case "nag": return nonEmpty(h.optJSONArray("nag"));
            default:
                JSONObject ctx = h.optJSONObject("ctx");
                return kind.startsWith("ctx:") && ctx != null ? nonEmpty(ctx.optJSONArray(kind.substring(4))) : null;
        }
    }

    /**
     * The old random choice of pool (kept as the exploration floor): memory 40%,
     * rescue/focus by CHAIN_*, the situation pool by ctxChance, else rage/nag by tier.
     */
    static String legacyKind(JSONObject h, int tier, int now, JabLearn.Rng r) {
        if (poolOf(h, "memory") != null && r.nextInt(10) < 4) return "memory";
        JSONArray chain = chainPool(h, r.nextInt(100));
        if (chain != null) return chain == h.optJSONArray("rescueLines") ? "rescue" : "focus";
        if (contextPool(h, now) != null && r.nextInt(100) < ctxChance(tier)) return "ctx:" + contextOf(h, now);
        return tier == 1 && poolOf(h, "rage") != null ? "rage" : "nag";
    }

    /**
     * Learned jab for a pending row (mirrors learnedSay() in szpila.ts): candidates
     * memory, rescue (rescue day), focus, the situation pool, rage (tier 1) or nag -
     * only non-empty pools. Thompson sampling over this day part's `stats`, with
     * EXPLORE_PCT (or no evidence yet) falling back to legacyKind(). The line is
     * never `lastHash` (the habit's previous jab) when the pool has another one.
     */
    static JabLearn.Pick pickJab(JSONObject h, int jabs, int now, JSONObject stats, JabLearn.Rng r, Integer lastHash) {
        // the given minute, not the wall clock (the same jab must come out the same in tests)
        int tier = tier(now - WidgetShared.nextMinute(h, now), jabs);
        String ctx = contextOf(h, now);
        String base = tier == 1 && poolOf(h, "rage") != null ? "rage" : "nag";
        List<String> kinds = new ArrayList<>();
        if (poolOf(h, "memory") != null) kinds.add("memory");
        if (WidgetShared.rescueNow(h) && poolOf(h, "rescue") != null) kinds.add("rescue");
        if (h.optBoolean("focus", false) && poolOf(h, "focus") != null) kinds.add("focus");
        if (ctx != null && poolOf(h, "ctx:" + ctx) != null) kinds.add("ctx:" + ctx);
        if (poolOf(h, base) != null) kinds.add(base);
        String part = JabLearn.daypart(now);
        int[][] sn = new int[kinds.size()][];
        for (int i = 0; i < sn.length; i++) sn[i] = JabLearn.statOf(stats, JabLearn.armKey(kinds.get(i), part));
        int i = JabLearn.choose(sn, r);
        String kind = i >= 0 ? kinds.get(i) : legacyKind(h, tier, now, r);
        String raw = JabLearn.pickLine(poolOf(h, kind), r, lastHash);
        return new JabLearn.Pick(WidgetShared.fill(raw, h), raw, kind, i < 0);
    }

    static void maybeTaunt(Context c) {
        JSONObject s = settings(c);
        if (!s.optBoolean("taunts", true) || !canNotify(c)) return;
        JSONArray rows = WidgetShared.habits(c);
        if (rows.length() == 0) return;
        int[] slots = slots(s);
        int now = WidgetShared.nowMinute();
        // "Nie szpiluj w trakcie spotkań": a slot inside a meeting waits for its end (CalendarMath).
        int slot = CalendarMath.firingSlot(slots, jabTimes(c, s, slots, now), now);
        if (slot < 0 || isQuiet(bedtime(s), wake(s), now)) return;
        String key = WidgetShared.today() + "@" + slot;
        SharedPreferences p = own(c);
        if (key.equals(p.getString(KEY_LAST_TAUNT, ""))) return;
        p.edit().putString(KEY_LAST_TAUNT, key).apply();
        if (System.currentTimeMillis() < p.getLong(KEY_SNOOZE, 0)) return; // "Odwal się (1 h)"

        JSONObject state = WidgetShared.state(c);
        List<JSONObject> plan = WidgetShared.plan(c);
        int jabs = jabsToday(c);
        String text;
        JSONObject target = null;
        JabLearn.Pick jab = null; // learned jabs get logged ("Co na ciebie działa")
        if (plan.isEmpty()) {
            // Only gloat (grudgingly) once, at the last slot of the day.
            if (slot != slots[slots.length - 1]) return;
            text = WidgetShared.pick(state.optJSONArray("allDone"));
        } else if (now >= bedtime(s) - 150 && plan.size() >= 2 && RNG.nextBoolean()) {
            text = WidgetShared.pick(state.optJSONArray("evening"))
                .replace("{pending}", plan.size() + " " + plural(plan.size(), WidgetShared.en(c)));
            target = plan.get(0);
        } else {
            // Mostly the most urgent task, sometimes the runner-up so it doesn't get repetitive.
            target = plan.get(plan.size() > 1 && RNG.nextInt(3) == 0 ? 1 : 0);
            jab = pickJab(target, jabs, now, JabLearn.currentStats(c), new JabLearn.Rng((int) System.nanoTime()),
                JabLearn.lastHash(c, target.optString("id")));
            text = jab.text;
        }
        if (text.isEmpty()) return;
        text = withWindowHint(c, s, text, target, now);
        p.edit().putString(KEY_JABS, WidgetShared.today() + ":" + (jabs + 1)).apply();
        postJab(c, text, target, jabs >= 3);
        if (jab != null) JabLearn.record(c, jab, target);
    }

    private static final String KEY_WINDOW_HINT = "window_hint"; // date of today's "okno" hint

    /** When each of today's slots fires (-1 = skipped / missed), meetings of the picked calendars respected. */
    private static int[] jabTimes(Context c, JSONObject s, int[] slots, int now) {
        return CalendarMath.jabTimes(slots, wake(s), bedtime(s), CalendarBusy.quietBusy(c), now, SLOT_GRACE);
    }

    /** Once a day a jab about a minutes habit gets the next free window that fits ("okno"). */
    private static String withWindowHint(Context c, JSONObject s, String text, JSONObject target, int now) {
        try {
            SharedPreferences p = own(c);
            if (target == null || WidgetShared.today().equals(p.getString(KEY_WINDOW_HINT, ""))) return text;
            String hint = CalendarBusy.windowHint(c, target, now, CalendarMath.until(bedtime(s), wake(s)));
            if (hint == null) return text;
            p.edit().putString(KEY_WINDOW_HINT, WidgetShared.today()).apply();
            return text + "\n🗓 " + hint;
        } catch (Exception e) {
            return text;
        }
    }

    /** A jab with buttons. `target` null = no task buttons (just the snooze). */
    static void postJab(Context c, String text, JSONObject target, boolean angry) {
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_SZPILA)
            .setSmallIcon(R.drawable.ic_stat_szpila)
            .setColor(WidgetShared.AVOID)
            .setContentTitle((angry ? EMOJI_ANGRY : EMOJI_NORMAL) + " Szpila")
            .setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT);
        PendingIntent open = WidgetShared.openAppIntent(c, 7100);
        if (open != null) b.setContentIntent(open);
        boolean en = WidgetShared.en(c);
        if (target != null) {
            String id = target.optString("id");
            b.addAction(0, actionLabel(target, en), action(c, ACTION_DO_NEXT, id, ID_TAUNT, 7101));
            if (WidgetShared.isAvoid(target)) {
                b.addAction(0, en ? "I slipped" : "Była wpadka", action(c, ACTION_SLIP, id, ID_TAUNT, 7102));
            }
        }
        b.addAction(0, en ? "Back off (1 h)" : "Odwal się (1 h)", action(c, ACTION_SNOOZE, null, ID_TAUNT, 7103));
        post(c, ID_TAUNT, b);
    }

    // ------------------------------------------------------------------
    // Evening review + Sunday roast
    // ------------------------------------------------------------------

    static void maybeReview(Context c) {
        JSONObject s = settings(c);
        if (!s.optBoolean("review", true) || !canNotify(c)) return;
        int at = s.optInt("reviewAt", 21 * 60 + 30);
        int now = WidgetShared.nowMinute();
        if (now < at || now - at > 2 * SLOT_GRACE) return;
        SharedPreferences p = own(c);
        if (WidgetShared.today().equals(p.getString(KEY_LAST_REVIEW, ""))) return;

        JSONArray rows = WidgetShared.habits(c);
        List<JSONObject> pending = new ArrayList<>();
        int hidden = 0; // discreet ones: counted, never named
        for (int i = 0; i < rows.length(); i++) {
            JSONObject h = rows.optJSONObject(i);
            // Night habits (e.g. scrolling in bed, due 22:30) happen after the review - they
            // get settled in the morning review instead.
            if (!WidgetShared.isAvoid(h) || !WidgetShared.isPending(h) || h.optInt("start", 0) > at + 30) continue;
            if (WidgetShared.isDiscreet(h)) hidden++;
            else pending.add(h);
        }
        p.edit().putString(KEY_LAST_REVIEW, WidgetShared.today()).apply();
        if (pending.isEmpty() && hidden == 0) return;

        boolean en = WidgetShared.en(c);
        StringBuilder big = new StringBuilder(en ? "Confirm you stayed clean today:" : "Potwierdź, że dziś bez:");
        for (JSONObject h : pending) big.append("\n⛔ ").append(h.optString("name"));
        if (hidden > 0) big.append("\n").append(discreetLine(hidden, en));
        big.append(en ? "\n\nNot confirmed by midnight? Then I count it as a slip."
            : "\n\nBez potwierdzenia do północy liczę to jako wpadki.");
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_REVIEW)
            .setSmallIcon(R.drawable.ic_stat_szpila)
            .setColor(WidgetShared.AVOID)
            .setContentTitle(en ? "Daily review · " + (pending.size() + hidden) + " to confirm"
                : "Rozliczenie dnia · " + (pending.size() + hidden) + " do potwierdzenia")
            .setContentText(en ? "Confirm your forbidden habits before I count them as slips."
                : "Potwierdź zakazane, zanim uznam je za wpadki.")
            .setStyle(new NotificationCompat.BigTextStyle().bigText(big.toString()))
            .setAutoCancel(true)
            .addAction(0, en ? "✓ All clean" : "✓ Wszystko czysto", action(c, ACTION_ALL_CLEAN, null, ID_REVIEW, 7201));
        for (int i = 0; i < Math.min(2, pending.size()); i++) {
            JSONObject h = pending.get(i);
            b.addAction(0, (en ? "Slip: " : "Wpadka: ") + h.optString("name"), action(c, ACTION_SLIP, h.optString("id"), ID_REVIEW, 7202 + i));
        }
        PendingIntent open = WidgetShared.openAppIntent(c, 7200);
        if (open != null) b.setContentIntent(open);
        post(c, ID_REVIEW, b);
    }

    /**
     * "Podsumowanie dnia": once a day, at the minute learned from the user's evenings
     * (snapshot "summary.at"), or as soon as everything is done after 18:00. Silent during
     * quiet hours. Discreet habits are never in it.
     */
    static void maybeDaySummary(Context c) {
        JSONObject s = settings(c);
        if (!s.optBoolean("daySummary", true) || !canNotify(c)) return;
        JSONObject state = WidgetShared.state(c);
        JSONObject summary = state.optJSONObject("summary");
        if (summary == null || !WidgetShared.today().equals(state.optString("date"))) return;
        SharedPreferences p = own(c);
        if (WidgetShared.today().equals(p.getString(KEY_LAST_SUMMARY, ""))) return;
        JSONArray rows = WidgetShared.withoutDiscreet(WidgetShared.habits(c));
        if (rows.length() == 0) return;
        int now = WidgetShared.nowMinute();
        boolean allDone = rows.length() > 0 && WidgetShared.plan(c).isEmpty();
        if (!DaySummary.due(now, summary.optInt("at", 21 * 60 + 45), allDone)) return;
        p.edit().putString(KEY_LAST_SUMMARY, WidgetShared.today()).apply();
        String[] t = postSummary(c, rows, summary, isQuiet(bedtime(s), wake(s), now));
        // Your own coach server (optional): a comment of its own replaces the opener in a minute.
        if (CoachClient.configured(c)) CoachJob.schedule(c, "day", t[0], t[5], t[4], t[3]);
    }

    /** Composes and posts the recap; with a coach server, its comment follows (CoachJob). */
    private static String[] postSummary(Context c, JSONArray rows, JSONObject summary, boolean silent) {
        String[] t = DaySummary.compose(rows, summary, WidgetShared.en(c), WidgetShared::pick);
        post(c, ID_SUMMARY, summaryBuilder(c, t[0], t[1], t[1] + t[5], t[2]).setSilent(silent));
        return t;
    }

    /**
     * "Wyślij próbne podsumowanie" (Settings): today's recap right now, whatever the time and even
     * if today's went out already (that one isn't counted again). Returns [status, ...the recap
     * from DaySummary.compose]; status "nothing" = no habits today, "blocked" = notifications off,
     * else "coach" (the caller asks the server right away) or "plain".
     */
    static String[] testSummary(Context c) {
        if (!canNotify(c)) return new String[]{"blocked"};
        JSONObject summary = WidgetShared.state(c).optJSONObject("summary");
        JSONArray rows = WidgetShared.withoutDiscreet(WidgetShared.habits(c));
        if (summary == null || rows.length() == 0) return new String[]{"nothing"};
        String[] t = postSummary(c, rows, summary, false);
        String[] out = new String[t.length + 1];
        out[0] = CoachClient.configured(c) ? "coach" : "plain";
        System.arraycopy(t, 0, out, 1, t.length);
        return out;
    }

    /**
     * `shown` = the comment + the tip only: phones cut long notifications (HyperOS after a few
     * lines), so the lists live on the "/recap" screen with the `whole` text - a tap or the
     * "Całe podsumowanie" button opens it.
     */
    private static NotificationCompat.Builder summaryBuilder(Context c, String title, String text, String shown,
            String whole) {
        boolean en = WidgetShared.en(c);
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_REVIEW)
            .setSmallIcon(R.drawable.ic_stat_szpila)
            .setColor(WidgetShared.AVOID)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(shown))
            .setAutoCancel(true);
        PendingIntent open = WidgetShared.openAppIntent(c, 7271, "/recap");
        if (open != null) {
            b.setContentIntent(open);
            b.addAction(0, en ? "📖 Full recap" : "📖 Całe podsumowanie", open);
        }
        saveRecap(c, "day", title, whole, whole.startsWith("🤖"));
        return b;
    }

    private static void saveRecap(Context c, String kind, String title, String text, boolean ai) {
        try {
            JSONObject r = new JSONObject().put("day", WidgetShared.today()).put("kind", kind)
                .put("title", title).put("text", text).put("at", System.currentTimeMillis()).put("ai", ai);
            SharedPreferences p = own(c);
            JSONArray log;
            try {
                log = new JSONArray(p.getString(KEY_RECAPS, "[]"));
            } catch (Exception e) {
                log = new JSONArray();
            }
            SharedPreferences.Editor e = p.edit().putString(KEY_RECAPS, pushRecap(log, r, RECAPS_KEPT).toString());
            if ("day".equals(kind)) e.putString(KEY_RECAP, r.toString());
            e.apply();
        } catch (Exception ignored) {
        }
    }

    /**
     * The recap history, newest first: `r` replaces the one of its day and kind ("day" / "week":
     * the AI comment arriving, a test one), older ones stay; at most `max`. Pure (DaySummaryTest).
     */
    static JSONArray pushRecap(JSONArray log, JSONObject r, int max) {
        JSONArray out = new JSONArray().put(r);
        String key = r.optString("day") + "/" + r.optString("kind", "day");
        for (int i = 0; i < log.length() && out.length() < max; i++) {
            JSONObject o = log.optJSONObject(i);
            if (o != null && !key.equals(o.optString("day") + "/" + o.optString("kind", "day"))) out.put(o);
        }
        return out;
    }

    /** The recap history ([{day, title, text, at, ai}], newest first). */
    static JSONArray recaps(Context c) {
        try {
            return new JSONArray(own(c).getString(KEY_RECAPS, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    /** The last recap ({title, text, at, ai}) or null. */
    static JSONObject lastRecap(Context c) {
        try {
            String s = own(c).getString(KEY_RECAP, "");
            return s.isEmpty() ? null : new JSONObject(s);
        } catch (Exception e) {
            return null;
        }
    }

    /** The coach's comment instead of the opener - only while the recap is still showing, silently. */
    static void coachSummary(Context c, String title, String comment, String tip, String rest) {
        if (!canNotify(c) || !isShowing(c, ID_SUMMARY)) return;
        String text = coachText(comment);
        post(c, ID_SUMMARY, summaryBuilder(c, title, text, text + tip, text + rest)
            .setSilent(true).setOnlyAlertOnce(true));
    }

    /** The model's comment, marked so it's clear the AI wrote it. Pure. */
    static String coachText(String comment) {
        return "🤖 " + comment.trim();
    }

    private static boolean isShowing(Context c, int id) {
        if (Build.VERSION.SDK_INT < 23) return true;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return false;
        for (android.service.notification.StatusBarNotification n : nm.getActiveNotifications()) {
            if (n.getId() == id) return true;
        }
        return false;
    }

    /**
     * "Nowa Szpila 2.25.0": the phone checks GitHub in the background (UpdateManager, at most every
     * 6 h) and says so once per version, also with the app closed, no widgets and all reminders off.
     * Expanded, it lists what changed since the installed version. It installs nothing by itself.
     */
    static void maybeUpdateNotice(Context c) {
        UpdateNotice.check(new UpdateNotice.Phone() {
            @Override public boolean wanted() { return settings(c).optBoolean("updates", true); }
            @Override public boolean allowed() { return canNotify(c) && channelOn(c, CH_UPDATE); }
            @Override public boolean inUse() { return MainActivity.onScreen; }
            @Override public boolean refresh() { return UpdateManager.refresh(c); }
            @Override public String found() { return UpdateManager.hint(c); }
            @Override public String told() { return UpdateManager.told(c); }
            @Override public boolean show(String version) { return showUpdate(c, version); }
            @Override public void remember(String version) { UpdateManager.remember(c, version); }
            @Override public void clear() { cancelUpdate(c); }
        });
    }

    private static boolean showUpdate(Context c, String version) {
        ensureChannels(c);
        boolean en = WidgetShared.en(c);
        String changes = UpdateNotice.summary(UpdateManager.foundChanges(c), en, UpdateNotice.MAX_TEXT);
        if (changes.isEmpty()) {
            changes = en ? "Tap to update. Takes a moment, your data stays."
                : "Stuknij, żeby zaktualizować. Chwila i gotowe, dane zostają.";
        }
        JSONObject s = settings(c);
        return post(c, ID_UPDATE, new NotificationCompat.Builder(c, CH_UPDATE)
            .setSmallIcon(R.drawable.ic_stat_szpila)
            .setColor(WidgetShared.AVOID)
            .setContentTitle((en ? "⬆️ New Szpila " : "⬆️ Nowa Szpila ") + version)
            .setContentText(changes.replace('\n', ' '))
            .setStyle(new NotificationCompat.BigTextStyle().bigText(changes))
            .setContentIntent(openUpdate(c, 7501, WidgetShared.ROUTE_UPDATE))
            .addAction(0, en ? "Update" : "Zaktualizuj", openUpdate(c, 7503, WidgetShared.ROUTE_UPDATE + "?install=1"))
            .setOnlyAlertOnce(true)
            .setSilent(UpdateNotice.quiet(WidgetShared.nowMinute(), bedtime(s), wake(s)))
            .setAutoCancel(true));
    }

    /**
     * The "Nowa wersja" sheet (Android 12+ lets only an activity open from a notification). Straight
     * to MainActivity: the launcher alias may be another one by the time it's tapped (AppIcon).
     */
    private static PendingIntent openUpdate(Context c, int requestCode, String route) {
        Intent open = new Intent(c, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            .putExtra(WidgetShared.EXTRA_ROUTE, route);
        return PendingIntent.getActivity(c, requestCode, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void cancelUpdate(Context c) {
        NotificationManagerCompat.from(c).cancel(ID_UPDATE);
    }

    private static boolean channelOn(Context c, String id) {
        if (Build.VERSION.SDK_INT < 26) return true;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel ch = nm == null ? null : nm.getNotificationChannel(id);
        return ch == null || ch.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    /** "🔒 +2 dyskretne" - discreet habits in a review: a count, never a name. */
    static String discreetLine(int n, boolean en) {
        if (en) return "🔒 +" + n + " discreet";
        int d = n % 10, dd = n % 100;
        boolean few = n == 1 || (d >= 2 && d <= 4 && !(dd >= 12 && dd <= 14));
        return "🔒 +" + n + (few ? " dyskretne" : " dyskretnych");
    }

    /** From wake-up until noon: settle yesterday's unanswered forbidden habits. */
    static void maybeMorningReview(Context c) {
        JSONObject s = settings(c);
        if (!s.optBoolean("review", true) || !canNotify(c)) return;
        int now = WidgetShared.nowMinute();
        if (now < wake(s) || now >= GRACE_MIN) return;
        SharedPreferences p = own(c);
        if (WidgetShared.today().equals(p.getString(KEY_LAST_MORNING, ""))) return;
        JSONArray all = WidgetShared.yesterdayOpen(c);
        p.edit().putString(KEY_LAST_MORNING, WidgetShared.today()).apply();
        if (all.length() == 0) return;
        // "Wczoraj czysto" still settles the discreet ones; they're only counted here.
        JSONArray open = WidgetShared.withoutDiscreet(all);
        int hidden = all.length() - open.length();

        boolean en = WidgetShared.en(c);
        StringBuilder big = new StringBuilder(en ? "Unconfirmed from yesterday:" : "Wczoraj bez potwierdzenia:");
        for (int i = 0; i < open.length(); i++) big.append("\n⛔ ").append(open.optJSONObject(i).optString("name"));
        if (hidden > 0) big.append("\n").append(discreetLine(hidden, en));
        big.append(en ? "\n\nYou can still settle it until 12:00. After that I count it as a slip."
            : "\n\nDo 12:00 możesz to jeszcze rozliczyć. Potem liczę to jako wpadki.");
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_REVIEW)
            .setSmallIcon(R.drawable.ic_stat_szpila)
            .setColor(WidgetShared.AVOID)
            .setContentTitle((en ? "Settle yesterday · " : "Rozlicz wczoraj · ") + all.length())
            .setContentText(en ? "How did last night go? You have until 12:00."
                : "Jak minęła wczorajsza noc? Masz czas do 12:00.")
            .setStyle(new NotificationCompat.BigTextStyle().bigText(big.toString()))
            .setAutoCancel(true)
            .addAction(0, en ? "✓ Yesterday was clean" : "✓ Wczoraj czysto", action(c, ACTION_Y_CLEAN, null, ID_MORNING, 7251));
        for (int i = 0; i < Math.min(2, open.length()); i++) {
            JSONObject it = open.optJSONObject(i);
            b.addAction(0, (en ? "Slip: " : "Wpadka: ") + it.optString("name"), action(c, ACTION_Y_SLIP, it.optString("id"), ID_MORNING, 7252 + i));
        }
        PendingIntent openApp = WidgetShared.openAppIntent(c, 7250);
        if (openApp != null) b.setContentIntent(openApp);
        post(c, ID_MORNING, b);
    }

    /**
     * "Rachunek za noc": once in the morning, what last night really looked like -
     * social media per app after midnight, screen minutes, when the phone went down.
     */
    static void maybeNightBill(Context c) {
        JSONObject s = settings(c);
        if (!s.optBoolean("review", true) || !canNotify(c) || !ScreenTime.granted(c)) return;
        int now = WidgetShared.nowMinute();
        if (now < wake(s) || now >= GRACE_MIN) return;
        SharedPreferences p = own(c);
        if (WidgetShared.today().equals(p.getString(KEY_LAST_BILL, ""))) return;
        p.edit().putString(KEY_LAST_BILL, WidgetShared.today()).apply();
        JSONObject r = NightStats.report(c, 1);
        if (!r.optBoolean("granted")) return;
        billPost(c, r);
    }

    /** Title + body of the night bill; the Szpila line comes from the snapshot ("bill"). */
    static String[] billText(JSONObject r, JSONObject lines) {
        return billText(r, lines, false);
    }

    /** billText in the app language (`en` = English glue; the Szpila line comes from the snapshot). */
    static String[] billText(JSONObject r, JSONObject lines, boolean en) {
        int social = r.optInt("social");
        int screen = r.optInt("screen");
        int asleep = r.optInt("asleep", -1);
        boolean bad = social > 0;
        StringBuilder body = new StringBuilder();
        String apps = NightStats.appsLine(r.optJSONArray("apps"), en);
        if (en) body.append(apps.isEmpty() ? "Zero social media after midnight." : "After midnight: " + apps);
        else body.append(apps.isEmpty() ? "Zero social mediów po północy." : "Po północy: " + apps);
        body.append("\n📱 ").append(screen).append(en ? " min on the phone after midnight" : " min z telefonem po północy");
        if (asleep >= 0) {
            body.append(en ? "\n🌙 Phone down around " : "\n🌙 Telefon odłożony ok. ").append(WidgetShared.fmtMinute(asleep));
        }
        // Sleep from the band (Health Connect), when it synced in time.
        JSONObject sleep = r.optJSONObject("sleep");
        int sleepMin = NightStats.sleepMinutes(r);
        if (sleep != null && sleepMin >= 0) {
            body.append("\n😴 ").append(SleepCalc.duration(sleepMin)).append(en ? " of sleep (" : " snu (")
                .append(SleepCalc.range(sleep.optInt("start"), sleep.optInt("end"))).append(")");
            int fell = NightStats.fellAfter(r);
            if (fell != SleepCalc.UNKNOWN) {
                body.append("\n💤 ").append(fell >= 0
                    ? (en ? "Asleep " + fell + " min after the phone went down" : "Zasypiasz " + fell + " min po odłożeniu telefonu")
                    : (en ? "Phone down " + (-fell) + " min after falling asleep?!" : "Telefon odłożony " + (-fell) + " min po zaśnięciu?!"));
            }
        }
        // Comment pools (mirrors billPools in night.ts); older snapshots without sleep pools fall back to bad/good.
        JSONArray pool = billPool(r, lines, SleepCalc.billPools(social, sleepMin));
        if (pool.length() == 0) pool = billPool(r, lines, new String[]{bad ? "bad" : "good"});
        String line = WidgetShared.pick(pool);
        if (!line.isEmpty()) body.append("\n\n").append(NightStats.fill(line, r));
        String title = (en ? "🧾 Night bill · " : "🧾 Rachunek za noc · ")
            + (bad ? r.optInt("visits") + "× social media, " + social + " min" : en ? "clean" : "czysto");
        return new String[]{title, body.toString()};
    }

    /** The snapshot's lines of the given pools whose placeholders this night can fill. */
    static JSONArray billPool(JSONObject r, JSONObject lines, String[] keys) {
        JSONArray pool = new JSONArray();
        for (String k : keys) {
            JSONArray all = lines != null ? lines.optJSONArray(k) : null;
            for (int i = 0; all != null && i < all.length(); i++) {
                String l = all.optString(i);
                if (NightStats.usable(l, r)) pool.put(l);
            }
        }
        return pool;
    }

    private static void billPost(Context c, JSONObject r) {
        String[] t = billText(r, WidgetShared.state(c).optJSONObject("bill"), WidgetShared.en(c));
        String base = t[1];
        // "Prognoza na dziś": habits likely to fall through after this night (Forecast.java).
        String forecast = forecastBlock(c, r);
        if (!forecast.isEmpty()) t[1] = t[1] + "\n\n" + forecast;
        String title = (r.optInt("social") > 0 ? EMOJI_ANGRY : EMOJI_IMPRESSED) + " " + t[0];
        JSONObject ai = aiForecast(c); // already written today (the app opened first)
        if (ai != null) t[1] = base + "\n\n🔮 " + ai.optString("text");
        post(c, ID_BILL, billBuilder(c, title, t[1]));
        // Your own coach server (optional): its forecast replaces the block in a minute.
        if (ai == null && CoachClient.configured(c)) askForecast(c, r, title, base);
    }

    private static NotificationCompat.Builder billBuilder(Context c, String title, String body) {
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_REVIEW)
            .setSmallIcon(R.drawable.ic_stat_szpila)
            .setColor(WidgetShared.AVOID)
            .setContentTitle(title)
            .setContentText(body.split("\n")[0])
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true);
        PendingIntent openApp = WidgetShared.openAppIntent(c, 7261);
        if (openApp != null) b.setContentIntent(openApp);
        return b;
    }

    /**
     * "Prognoza na dziś" from the coach when there's no night bill to carry it (no screen-time
     * access, or the review off): once a morning, its own notification once the answer is in.
     */
    static void maybeMorningForecast(Context c) {
        if (!CoachClient.configured(c) || !canNotify(c)) return;
        JSONObject s = settings(c);
        int now = WidgetShared.nowMinute();
        if (now < wake(s) || now >= GRACE_MIN) return;
        SharedPreferences p = own(c);
        String today = WidgetShared.today();
        if (today.equals(p.getString(KEY_LAST_FORECAST, "")) || aiForecast(c) != null) return;
        // the night bill comes first and brings the forecast along (billPost)
        if (s.optBoolean("review", true) && ScreenTime.granted(c) && !today.equals(p.getString(KEY_LAST_BILL, ""))) return;
        if (!askForecast(c, ScreenTime.granted(c) ? NightStats.report(c, 1) : null, "", "")) {
            p.edit().putString(KEY_LAST_FORECAST, today).apply(); // nothing to forecast today
        }
    }

    /** Schedules the coach's forecast (CoachJob "forecast"); false when there's nothing to ask. */
    private static boolean askForecast(Context c, JSONObject report, String title, String base) {
        String facts = forecastFacts(c, report);
        if (facts == null) return false;
        own(c).edit().putString(KEY_LAST_FORECAST, WidgetShared.today()).apply();
        CoachJob.schedule(c, "forecast", title, base, planBId(facts), facts);
        return true;
    }

    /** The plan B habit's id from the coach facts ("" = none). */
    static String planBId(String facts) {
        try {
            JSONObject b = new JSONObject(facts).optJSONObject("planB");
            return b != null ? b.optString("id", "") : "";
        } catch (Exception e) {
            return "";
        }
    }

    /** "✓ Plan B: Czytanie" on a notification (`cancelId` 0 = the notification stays). */
    private static void addPlanB(Context c, NotificationCompat.Builder b, String habitId, int cancelId) {
        JSONObject h = habitId == null || habitId.isEmpty() ? null : WidgetShared.row(c, habitId);
        if (h == null || !WidgetShared.planBOk(h)) return;
        String min = WidgetShared.planBLabel(h);
        boolean en = WidgetShared.en(c);
        b.addAction(0, "✓ Plan B: " + (min.isEmpty() ? h.optString("name") : min),
            action(c, ACTION_PLAN_B, habitId, cancelId, 7282));
    }

    /** The coach's facts for today's forecast, or null with no risk and no plan. */
    static String forecastFacts(Context c, JSONObject report) {
        try {
            JSONObject state = WidgetShared.state(c);
            int wd = Calendar.getInstance().get(Calendar.DAY_OF_WEEK) - 1; // 0 = Sunday, like JS getDay()
            List<Forecast.Item> items = Forecast.morningItems(state, report, wd, WidgetShared.today(),
                WidgetShared.dateKey(1), WidgetShared.nowMinute());
            JSONObject summary = state.optJSONObject("summary");
            String f = Forecast.coachFacts(items, WidgetShared.withoutDiscreet(WidgetShared.habits(c)), wd,
                state.optString("userName", ""), summary != null ? summary.optString("level", "hard") : "hard",
                WidgetShared.en(c));
            JSONObject o = new JSONObject(f);
            return o.optJSONArray("risks").length() == 0 && o.optJSONArray("plan").length() == 0 ? null : f;
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * The coach's forecast: kept for the app, swapped into the night bill if it's still there
     * (`title` set = it came with the bill), else its own notification.
     */
    static void coachForecast(Context c, String title, String comment, String base, String planB) {
        String text = coachText(comment);
        try {
            own(c).edit().putString(KEY_FORECAST_AI, new JSONObject().put("day", WidgetShared.today())
                .put("text", text).put("planB", planB == null ? "" : planB).toString()).apply();
        } catch (Exception ignored) {
        }
        if (!canNotify(c)) return;
        if (!title.isEmpty()) {
            if (isShowing(c, ID_BILL)) {
                NotificationCompat.Builder bill = billBuilder(c, title, base + "\n\n🔮 " + text)
                    .setSilent(true).setOnlyAlertOnce(true);
                addPlanB(c, bill, planB, 0);
                post(c, ID_BILL, bill);
            }
            return;
        }
        boolean en = WidgetShared.en(c);
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_REVIEW)
            .setSmallIcon(R.drawable.ic_stat_szpila)
            .setColor(WidgetShared.AVOID)
            .setContentTitle(en ? "🔮 Today's forecast" : "🔮 Prognoza na dziś")
            .setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setAutoCancel(true);
        PendingIntent openApp = WidgetShared.openAppIntent(c, 7281, "/");
        if (openApp != null) b.setContentIntent(openApp);
        addPlanB(c, b, planB, ID_FORECAST);
        post(c, ID_FORECAST, b);
    }

    // ------------------------------------------------------------------
    // "Kroki stoją": 0 or very few steps from the source - type in the real number
    // ------------------------------------------------------------------

    static final int NUDGE_FROM = 12 * 60, NUDGE_SECOND = 18 * 60, NUDGE_UNTIL = 21 * 60 + 30;

    /** "Very few" for this goal: under 8% of it, at least 300. Pure. */
    static boolean stepsLow(int steps, int target) {
        return steps < Math.max(300, Math.round(target * 0.08f));
    }

    /**
     * Is it time for the push? From 12:00 while the count is that low; a second one from 18:00
     * if it still is and the first went out 4 h+ earlier; never after 21:30. Pure.
     */
    static boolean stepsNudgeDue(int now, int steps, int target, int sent, int firstAt) {
        if (now < NUDGE_FROM || now >= NUDGE_UNTIL || !stepsLow(steps, target)) return false;
        if (sent == 0) return true;
        return sent == 1 && now >= NUDGE_SECOND && now - firstAt >= 4 * 60;
    }

    static void maybeStepsNudge(Context c) {
        JSONObject s = settings(c);
        if (!s.optBoolean("stepsNudge", true) || !canNotify(c) || !HealthSteps.granted(c)) return;
        JSONObject row = null;
        JSONArray rows = WidgetShared.habits(c);
        for (int i = 0; i < rows.length() && row == null; i++) {
            JSONObject h = rows.optJSONObject(i);
            if ("steps".equals(h.optString("source")) && !WidgetShared.isDone(h)) row = h;
        }
        if (row == null || row.has("stepsManual")) return; // already corrected today
        int now = WidgetShared.nowMinute();
        String[] st = own(c).getString(KEY_STEPS_NUDGE, "").split(":");
        boolean today = st.length == 3 && WidgetShared.today().equals(st[0]);
        int sent = today ? Integer.parseInt(st[1]) : 0;
        int firstAt = today ? Integer.parseInt(st[2]) : 0;
        int steps = WidgetShared.amount(row);
        if (isQuiet(bedtime(s), wake(s), now) || !stepsNudgeDue(now, steps, WidgetShared.target(row), sent, firstAt)) return;
        own(c).edit().putString(KEY_STEPS_NUDGE, WidgetShared.today() + ":" + (sent + 1) + ":" + (sent == 0 ? now : firstAt)).apply();
        postStepsNudge(c, steps);
    }

    /** The push: the count, which app last synced and when, a reply field for the real number. */
    static void postStepsNudge(Context c, int steps) {
        boolean en = WidgetShared.en(c);
        String app = null;
        String when = "";
        try {
            List<StepsPick.Source> recent = HealthSteps.recent(c);
            String pkg = HealthSteps.wearableApp(c, recent);
            if (pkg != null) {
                android.content.pm.PackageManager pm = c.getPackageManager();
                app = pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString();
                for (StepsPick.Source src : recent) {
                    if (src.pkg.equals(pkg) && src.last > 0) {
                        long min = (System.currentTimeMillis() - src.last) / 60_000L;
                        when = min < 60 ? min + " min" : (min / 60) + " h";
                    }
                }
            }
        } catch (Exception ignored) {
        }
        String title = steps == 0
            ? (en ? "👟 0 steps today?" : "👟 Dziś 0 kroków?")
            : (en ? "👟 Only " + steps + " steps?" : "👟 Dopiero " + steps + " kroków?");
        String body;
        if (app != null && !when.isEmpty()) {
            body = en ? app + " last sent steps " + when + " ago. Type in how many you really have, or open it so it syncs."
                : app + " ostatnio wysłał kroki " + when + " temu. Wpisz, ile masz naprawdę, albo otwórz go, żeby się zsynchronizował.";
        } else {
            body = en ? "Your band / ring hasn't sent much. Type in how many steps you really have."
                : "Opaska albo pierścień nic nie przysłały. Wpisz, ile kroków masz naprawdę.";
        }
        Intent reply = new Intent(c, NotifierReceiver.class).setAction(ACTION_STEPS_SET);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
        PendingIntent replyPi = PendingIntent.getBroadcast(c, 7291, reply, flags);
        androidx.core.app.RemoteInput input = new androidx.core.app.RemoteInput.Builder(REPLY_STEPS)
            .setLabel(en ? "Steps today, e.g. 6500" : "Kroki dziś, np. 6500").build();
        NotificationCompat.Action type = new NotificationCompat.Action.Builder(0, en ? "Type in steps" : "Wpisz kroki", replyPi)
            .addRemoteInput(input).setAllowGeneratedReplies(false).build();
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_REVIEW)
            .setSmallIcon(R.drawable.ic_stat_szpila)
            .setColor(WidgetShared.AVOID)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .addAction(type);
        String pkg = HealthSteps.wearableApp(c);
        Intent launch = pkg != null ? c.getPackageManager().getLaunchIntentForPackage(pkg) : null;
        if (launch != null && app != null) {
            b.addAction(0, (en ? "Open " : "Otwórz ") + app,
                PendingIntent.getActivity(c, 7292, launch, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        PendingIntent open = WidgetShared.openAppIntent(c, 7293, "/steps");
        if (open != null) b.setContentIntent(open);
        post(c, ID_STEPS, b);
    }

    /** The number typed into the push: saved as today's correction, the push says so and goes. */
    static void onStepsReply(Context c, Intent intent) {
        android.os.Bundle res = androidx.core.app.RemoteInput.getResultsFromIntent(intent);
        int v = WidgetShared.parseSteps(res != null ? res.getCharSequence(REPLY_STEPS) : null);
        boolean en = WidgetShared.en(c);
        String text;
        if (v < 0) {
            text = en ? "That's not a number - open Szpila to type the steps in." : "To nie liczba. Otwórz Szpilę, żeby wpisać kroki.";
        } else {
            WidgetShared.setManualSteps(c, v);
            text = en ? "✓ Saved: " + v + " steps. If your ring shows more, I'll take its count."
                : "✓ Zapisane: " + v + " kroków. Jeśli pierścień pokaże więcej, wezmę jego liczbę.";
        }
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_REVIEW)
            .setSmallIcon(R.drawable.ic_stat_szpila)
            .setColor(WidgetShared.AVOID)
            .setContentTitle(en ? "👟 Steps" : "👟 Kroki")
            .setContentText(text)
            .setSilent(true)
            .setAutoCancel(true)
            .setTimeoutAfter(6_000);
        PendingIntent open = WidgetShared.openAppIntent(c, 7293, "/steps");
        if (open != null) b.setContentIntent(open);
        post(c, ID_STEPS, b);
    }

    /** Today's forecast from the coach ({day, text}) or null. */
    static JSONObject aiForecast(Context c) {
        try {
            JSONObject o = new JSONObject(own(c).getString(KEY_FORECAST_AI, "{}"));
            return WidgetShared.today().equals(o.optString("day")) && !o.optString("text").isEmpty() ? o : null;
        } catch (Exception e) {
            return null;
        }
    }

    /** One the app asked for itself (opened before the morning job ran). */
    static void saveAiForecast(Context c, String text) {
        try {
            own(c).edit().putString(KEY_FORECAST_AI,
                new JSONObject().put("day", WidgetShared.today()).put("text", text).toString()).apply();
        } catch (Exception ignored) {
        }
    }

    /** "Napisz próbną prognozę" (Settings): [status, facts]; the plugin asks and posts. */
    static String[] testForecast(Context c) {
        if (!canNotify(c)) return new String[]{"blocked"};
        String f = forecastFacts(c, ScreenTime.granted(c) ? NightStats.report(c, 1) : null);
        if (f == null) return new String[]{"nothing"};
        return new String[]{CoachClient.configured(c) ? "coach" : "plain", f};
    }

    /** This morning's risk forecast from the snapshot's models and last night's report ("" = none). */
    static String forecastBlock(Context c, JSONObject r) {
        try {
            int wd = Calendar.getInstance().get(Calendar.DAY_OF_WEEK) - 1; // 0 = Sunday, like JS getDay()
            return Forecast.block(Forecast.morning(WidgetShared.state(c), r, wd, WidgetShared.today(),
                WidgetShared.dateKey(1), WidgetShared.nowMinute()));
        } catch (Exception e) {
            return "";
        }
    }

    static void maybeRoast(Context c) {
        JSONObject s = settings(c);
        if (!s.optBoolean("taunts", true) || !canNotify(c)) return;
        Calendar cal = Calendar.getInstance();
        int now = WidgetShared.nowMinute();
        if (cal.get(Calendar.DAY_OF_WEEK) != Calendar.SUNDAY || now < ROAST_MINUTE || now - ROAST_MINUTE > 120) return;
        SharedPreferences p = own(c);
        if (WidgetShared.today().equals(p.getString(KEY_LAST_ROAST, ""))) return;
        p.edit().putString(KEY_LAST_ROAST, WidgetShared.today()).apply();
        String[] w = postWeek(c);
        // Your own coach server (optional): its comment on the week follows in a minute.
        if (w != null && CoachClient.configured(c)) CoachJob.schedule(c, "week", w[0], w[1], w[2], w[3]);
    }

    /**
     * "Podsumowanie tygodnia" (Sunday 20:00): the week in numbers (snapshot "week", see
     * coach-facts.ts) + Szpila's roast; also kept in the app's recap history. Returns
     * [title, stats, stats + roast, coach facts] or null when there's nothing to say.
     */
    private static String[] postWeek(Context c) {
        JSONObject state = WidgetShared.state(c);
        boolean en = WidgetShared.en(c);
        JSONObject wk = state.optJSONObject("week");
        String roast = state.optString("roast", "").trim();
        String stats = weekStats(wk, en);
        if (roast.isEmpty() && stats.isEmpty()) return null;
        String title = weekTitle(wk, en);
        String whole = stats.isEmpty() ? roast : roast.isEmpty() ? stats : stats + "\n\n" + roast;
        String first = roast.isEmpty() ? stats.split("\n")[0] : roast;
        post(c, ID_ROAST, weekBuilder(c, title, first, roast.isEmpty() ? stats : roast + (stats.isEmpty() ? "" : "\n\n" + stats)));
        saveRecap(c, "week", title, whole, false);
        JSONObject summary = state.optJSONObject("summary");
        String facts = weekFacts(wk, state.optString("userName", ""),
            summary != null ? summary.optString("level", "hard") : "hard", en, lastWeekComment(recaps(c), WidgetShared.today()));
        return new String[]{title, stats, whole, facts};
    }

    private static NotificationCompat.Builder weekBuilder(Context c, String title, String text, String big) {
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_SZPILA)
            .setSmallIcon(R.drawable.ic_stat_szpila)
            .setColor(WidgetShared.AVOID)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(big))
            .setAutoCancel(true);
        PendingIntent open = WidgetShared.openAppIntent(c, 7300, "/recap");
        if (open != null) {
            b.setContentIntent(open);
            b.addAction(0, WidgetShared.en(c) ? "📖 Whole week" : "📖 Cały tydzień", open);
        }
        return b;
    }

    /** The coach's comment on the week: into the history, and the notification if still there. */
    static void coachWeek(Context c, String title, String comment, String stats, String whole) {
        String text = coachText(comment);
        saveRecap(c, "week", title, text + "\n\n" + whole, true);
        if (!canNotify(c) || !isShowing(c, ID_ROAST)) return;
        post(c, ID_ROAST, weekBuilder(c, title, text, stats.isEmpty() ? text : text + "\n\n" + stats)
            .setSilent(true).setOnlyAlertOnce(true));
    }

    /** "Wyślij próbny tydzień" (Settings): [status, title, stats, whole, facts]; see testSummary. */
    static String[] testWeek(Context c) {
        if (!canNotify(c)) return new String[]{"blocked"};
        String[] w = postWeek(c);
        if (w == null) return new String[]{"nothing"};
        return new String[]{CoachClient.configured(c) ? "coach" : "plain", w[0], w[1], w[2], w[3]};
    }

    /** "🗓️ Tydzień · 62%". Pure. */
    static String weekTitle(JSONObject wk, boolean en) {
        String t = en ? "🗓️ Your week" : "🗓️ Twój tydzień";
        return wk != null && wk.has("pct") ? t + " · " + wk.optInt("pct") + "%" : t;
    }

    /** "📊 62% · tydzień temu 55%", best / weakest habits, slips. "" without data. Pure. */
    static String weekStats(JSONObject wk, boolean en) {
        if (wk == null || !wk.has("pct")) return "";
        StringBuilder b = new StringBuilder("📊 ").append(wk.optInt("pct")).append("%");
        if (!wk.isNull("prev") && wk.has("prev")) {
            b.append(en ? " · last week " : " · tydzień temu ").append(wk.optInt("prev")).append("%");
        }
        List<String> best = names(wk.optJSONArray("best"));
        List<String> worst = names(wk.optJSONArray("worst"));
        if (!best.isEmpty()) b.append("\n✅ ").append(en ? "Best: " : "Najlepiej: ").append(DaySummary.join(best, 3, en));
        if (!worst.isEmpty()) b.append("\n⏳ ").append(en ? "Weakest: " : "Najsłabiej: ").append(DaySummary.join(worst, 3, en));
        int slips = wk.optInt("slips");
        if (slips > 0) b.append("\n💥 ").append(en ? "Slips: " : "Wpadki: ").append(slips);
        return b.toString();
    }

    /**
     * Last week's AI comment (the one before `today`, from the recap history), without the 🤖 -
     * the coach settles its own advice with it ("pamięć coacha"). "" when there's none. Pure.
     */
    static String lastWeekComment(JSONArray log, String today) {
        for (int i = 0; log != null && i < log.length(); i++) {
            JSONObject r = log.optJSONObject(i);
            if (r == null || !"week".equals(r.optString("kind")) || today.equals(r.optString("day"))) continue;
            if (!r.optBoolean("ai")) return "";
            String first = r.optString("text").split("\n\n")[0].trim();
            return first.startsWith("🤖") ? first.substring("🤖".length()).trim() : "";
        }
        return "";
    }

    static String weekFacts(JSONObject wk, String name, String level, boolean en) {
        return weekFacts(wk, name, level, en, "");
    }

    /** What the coach server gets for the week (names and words, no discreet habits). Pure. */
    static String weekFacts(JSONObject wk, String name, String level, boolean en, String lastComment) {
        JSONObject f = new JSONObject();
        try {
            f.put("kind", "week").put("lang", en ? "en" : "pl").put("name", name == null ? "" : name)
                .put("level", level);
            if (wk != null) {
                f.put("pct", wk.optInt("pct")).put("slips", wk.optInt("slips"))
                    .put("best", new JSONArray(names(wk.optJSONArray("best"))))
                    .put("worst", new JSONArray(names(wk.optJSONArray("worst"))));
                if (wk.has("prev") && !wk.isNull("prev")) f.put("prev", wk.optInt("prev"));
                // last week's focus habit and how it went since (coach-facts.ts)
                JSONObject focus = wk.optJSONObject("focus");
                if (focus != null) {
                    f.put("focus", focus);
                    if (lastComment != null && !lastComment.isEmpty()) f.put("lastComment", lastComment);
                }
            }
        } catch (Exception ignored) {
        }
        return f.toString();
    }

    private static List<String> names(JSONArray a) {
        List<String> out = new ArrayList<>();
        for (int i = 0; a != null && i < a.length(); i++) {
            String n = a.optString(i, "").trim();
            if (!n.isEmpty()) out.add(n);
        }
        return out;
    }

    // ------------------------------------------------------------------
    // Late-night screen time (avoid habits with source "screen")
    // ------------------------------------------------------------------

    static void checkLateScreen(Context c) {
        if (!ScreenTime.granted(c)) return;
        JSONArray rows = WidgetShared.habits(c);
        int now = WidgetShared.nowMinute();
        for (int i = 0; i < rows.length(); i++) {
            JSONObject h = rows.optJSONObject(i);
            if (!WidgetShared.isAutoScreen(h)) continue;
            String id = h.optString("id");
            int after = h.optInt("lateAfter", 23 * 60 + 30);
            int limit = h.optInt("lateLimit", 15);

            // Tonight, before midnight (only when "late" starts before midnight, e.g. 23:30):
            // caught red-handed -> slip + jab right away.
            int eff = ScreenTime.effectiveAfter(after);
            if (eff < 24 * 60 && now >= eff && !"slip".equals(h.optString("status"))) {
                int m = lateUse(c, h, 0, after);
                if (m > limit) {
                    WidgetShared.edit(c, id, (row, date) -> {
                        row.put("status", "slip");
                        row.put("done", false);
                        return new JSONObject().put("status", "slip").put("auto", true);
                    });
                    lateJab(c, h, m, after, WidgetShared.today());
                }
            }

            // After midnight the habit day is yesterday: slip as soon as the limit
            // is crossed, clean once the window closes at 05:00.
            String yKey = WidgetShared.dateKey(1);
            if (wasEvaluated(c, id, yKey)) continue;
            int m = lateUse(c, h, 1, after);
            if (m < 0) continue;
            boolean closed = ScreenTime.windowClosed(1);
            if (m <= limit && !closed) continue;
            try {
                WidgetShared.queueOp(c, new JSONObject()
                    .put("habitId", id).put("date", yKey).put("status", m > limit ? "slip" : "clean").put("auto", true));
            } catch (Exception ignored) {
            }
            if (m > limit && !closed) lateJab(c, h, m, after, yKey);
            markEvaluated(c, id, yKey);
        }
    }

    /**
     * Judge by social media only (default) or by any screen time. With "social",
     * an alarm, music or a podcast with the screen on after midnight isn't a slip.
     */
    static boolean socialBasis(JSONObject h) {
        return !"screen".equals(h.optString("lateBasis", "social"));
    }

    private static int lateUse(Context c, JSONObject h, int daysAgo, int after) {
        return socialBasis(h) ? NightStats.socialMinutes(c, daysAgo, after) : ScreenTime.lateMinutes(c, daysAgo, after);
    }

    private static boolean wasEvaluated(Context c, String id, String date) {
        return own(c).getString(KEY_LATE_EVAL, "").contains("|" + id + "@" + date);
    }

    private static void markEvaluated(Context c, String id, String date) {
        String v = own(c).getString(KEY_LATE_EVAL, "") + "|" + id + "@" + date;
        if (v.length() > 600) v = v.substring(v.length() - 600); // keep it bounded
        own(c).edit().putString(KEY_LATE_EVAL, v).apply();
    }

    private static void lateJab(Context c, JSONObject h, int minutes, int after, String dateKey) {
        SharedPreferences p = own(c);
        String key = h.optString("id") + "@" + dateKey;
        if (key.equals(p.getString(KEY_LATE_JAB, "")) || !canNotify(c)) return;
        p.edit().putString(KEY_LATE_JAB, key).apply();
        String caught = WidgetShared.pick(h.optJSONArray("caught"));
        if (caught.isEmpty()) {
            caught = WidgetShared.tr(c, "Widzę cię. {m} min z telefonem po {after}. Wpadka zapisana.",
                "I see you. {m} min on the phone after {after}. Slip logged.");
        }
        String text = caught.replace("{m}", String.valueOf(minutes)).replace("{after}", WidgetShared.fmtMinute(after));
        postJab(c, text, null, true);
    }

    // ------------------------------------------------------------------
    // Scheduling
    // ------------------------------------------------------------------

    /** Arm one inexact alarm at the next full hour / jab slot / review / roast / screen check / midnight. */
    static void scheduleNext(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        JSONObject s = settings(c);
        Calendar now = Calendar.getInstance();
        int nowMin = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);

        int next = (nowMin / 60 + 1) * 60; // next full hour (1440 = midnight)
        List<Integer> candidates = new ArrayList<>();
        if (s.optBoolean("taunts", true)) for (int m : slots(s)) candidates.add(m);
        // A jab deferred past a meeting fires at the meeting's end.
        if (s.optBoolean("taunts", true)) for (int m : jabTimes(c, s, slots(s), nowMin)) if (m >= 0) candidates.add(m);
        if (s.optBoolean("review", true)) candidates.add(s.optInt("reviewAt", 21 * 60 + 30));
        if (s.optBoolean("review", true)) candidates.add(wake(s) + 1);
        if (s.optBoolean("daySummary", true)) {
            JSONObject sum = WidgetShared.state(c).optJSONObject("summary");
            if (sum != null) candidates.add(sum.optInt("at", 21 * 60 + 45));
        }
        candidates.add(ROAST_MINUTE);
        JSONArray rows = WidgetShared.habits(c);
        for (int i = 0; i < rows.length(); i++) {
            JSONObject h = rows.optJSONObject(i);
            if (WidgetShared.isAutoScreen(h)) {
                candidates.add(h.optInt("lateAfter", 23 * 60 + 30) + h.optInt("lateLimit", 15) + 5);
                candidates.add(ScreenTime.NIGHT_END + 5);
            }
        }
        // Steps from a band / ring: Health Connect can't tell us when they arrive, so during the
        // day look every quarter hour instead of every hour (a cheap aggregate read).
        boolean stepsHabit = false;
        for (int i = 0; i < rows.length() && !stepsHabit; i++) {
            stepsHabit = "steps".equals(rows.optJSONObject(i).optString("source"));
        }
        if (stepsHabit && nowMin >= wake(s) && nowMin < bedtime(s)) candidates.add((nowMin / STEPS_EVERY_MIN + 1) * STEPS_EVERY_MIN);
        for (int m : candidates) if (m > nowMin && m < next) next = m;

        Calendar at = (Calendar) now.clone();
        at.set(Calendar.SECOND, 5);
        at.set(Calendar.MILLISECOND, 0);
        at.set(Calendar.HOUR_OF_DAY, 0);
        at.set(Calendar.MINUTE, 0);
        at.add(Calendar.MINUTE, next);

        Intent tick = new Intent(c, NotifierReceiver.class);
        tick.setAction(ACTION_TICK);
        PendingIntent pi = PendingIntent.getBroadcast(c, 7000, tick,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        try {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at.getTimeInMillis(), pi);
            Diagnostics.markNextAlarm(c, at.getTimeInMillis());
        } catch (Exception ignored) {
        }
    }
}
