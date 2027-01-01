package app.lovable.glow_habit_widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.Locale;
import java.util.Random;

/**
 * Shared state + helpers for the home-screen widgets and native notifications.
 * The web app mirrors a snapshot into SharedPreferences ("CapacitorStorage" /
 * "widget_state", see src/lib/widget/bridge.ts); everything native reads it.
 * Taps update the snapshot and queue an absolute-state op the app reconciles
 * on next open.
 *
 * Row fields (v2): id, name, icon, colorHex, kind ("build"|"avoid"), goal
 * ("check"|"count"|"minutes"), amount, target, step, unit, units, status
 * (avoid: "clean"|"slip"|"pending"), done, start, end (planner window,
 * minutes of day), nag[] (Szpila lines), praise.
 */
final class WidgetShared {
    static final String PREFS = "CapacitorStorage";
    static final String STATE_KEY = "widget_state";
    static final String PENDING_KEY = "widget_pending";
    static final String ACTION_TOGGLE = "app.lovable.glow_habit_widget.TOGGLE";
    static final String EXTRA_HABIT_ID = "habitId";
    static final String EXTRA_DONE = "done";

    static final int ACCENT = 0xFF60E7B4;
    static final int AVOID = 0xFFFF4D5E;
    static final int TRACK = 0xFF2A2E3A;
    static final int TEXT = 0xFFF4F5F9;

    private static final Random RNG = new Random();

    private WidgetShared() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** The snapshot as stored (the same String instance until it changes - cheap to compare). */
    static String rawState(Context c) {
        return prefs(c).getString(STATE_KEY, null);
    }

    static JSONObject state(Context c) {
        String json = prefs(c).getString(STATE_KEY, null);
        if (json == null) return new JSONObject();
        try {
            return new JSONObject(json);
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    /** The app language chosen in the web app (snapshot "lang"): "pl" (default) or "en". */
    static boolean en(Context c) {
        return "en".equals(state(c).optString("lang", "pl"));
    }

    /** Inline translation for native texts: the Polish or the English variant. */
    static String tr(Context c, String pl, String en) {
        return en(c) ? en : pl;
    }

    static JSONArray habits(Context c) {
        JSONObject s = state(c);
        // A holiday / sick day has no tasks anywhere: widgets, notifications, the morning lock.
        JSONArray a = pausedOn(s.optJSONObject("pause"), today()) ? null : s.optJSONArray("habits");
        return a != null ? a : new JSONArray();
    }

    /** Is `day` within the snapshot's "pause" ({from, to | null}, src/lib/habits/pause.ts)? Pure. */
    static boolean pausedOn(JSONObject pause, String day) {
        if (pause == null || pause.optString("from").isEmpty() || day.compareTo(pause.optString("from")) < 0) return false;
        return pause.isNull("to") || day.compareTo(pause.optString("to")) <= 0;
    }

    static boolean paused(Context c) {
        return pausedOn(state(c).optJSONObject("pause"), today());
    }

    /** Today's date as YYYY-MM-DD in local time (matches the web app's keys). */
    static String today() {
        Calendar c = Calendar.getInstance();
        return String.format(Locale.US, "%04d-%02d-%02d",
            c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
    }

    static int nowMinute() {
        Calendar c = Calendar.getInstance();
        return c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE);
    }

    // ------------------------------------------------------------------
    // Row helpers
    // ------------------------------------------------------------------

    static boolean isAvoid(JSONObject h) {
        return "avoid".equals(h.optString("kind"));
    }

    /**
     * "Dyskretne" (src/lib/habits/discreet.ts): a forbidden habit that never shows outside the
     * app. The snapshot already carries a stand-in name; native surfaces also skip it.
     */
    static boolean isDiscreet(JSONObject h) {
        return h != null && h.optBoolean("discreet", false);
    }

    /** Rows without discreet ones - what notifications and the lock screen may show and count. */
    static JSONArray withoutDiscreet(JSONArray a) {
        JSONArray out = new JSONArray();
        if (a == null) return out;
        for (int i = 0; i < a.length(); i++) {
            JSONObject h = a.optJSONObject(i);
            if (h != null && !isDiscreet(h)) out.put(h);
        }
        return out;
    }

    /** Avoid habit judged automatically from late-night screen time (ScreenTime). */
    static boolean isAutoScreen(JSONObject h) {
        return isAvoid(h) && "screen".equals(h.optString("source"));
    }

    /** v1 snapshots only had "done"; v2 rows carry amount/target/status. */
    static boolean isV2(JSONObject h) {
        return h.has("target");
    }

    static int amount(JSONObject h) {
        return h.optInt("amount", h.optBoolean("done") ? 1 : 0);
    }

    static int target(JSONObject h) {
        return Math.max(1, h.optInt("target", 1));
    }

    static int step(JSONObject h) {
        return Math.max(1, h.optInt("step", 1));
    }

    static boolean isDone(JSONObject h) {
        if (!isV2(h)) return h.optBoolean("done");
        if (isAvoid(h)) return "clean".equals(avoidStatus(h));
        return amount(h) >= target(h);
    }

    /**
     * "clean" unless a slip was reported (older snapshots: "pending" too); only a screen-judged
     * night stays "pending" until the screen time decides. Mirrors avoidStatus() in utils.ts.
     */
    static String avoidStatus(JSONObject h) {
        String st = h.optString("status");
        if ("slip".equals(st) || "clean".equals(st)) return st;
        return isAutoScreen(h) ? "pending" : "clean";
    }

    /** Monday = 0 .. Sunday = 6. */
    static int weekdayMon0(Calendar c) {
        return (c.get(Calendar.DAY_OF_WEEK) + 5) % 7;
    }

    /**
     * An "N times a week" row that may be skipped today: the quota is met or there are still more
     * days than times left. Mirrors weeklyNeeded() in utils.ts. Pure.
     */
    static boolean optionalOn(JSONObject h, int weekday) {
        if (!h.has("weekTarget")) return false;
        int left = h.optInt("weekTarget") - h.optInt("weekDone");
        return left <= 0 || left < 7 - weekday;
    }

    static boolean optionalToday(JSONObject h) {
        return optionalOn(h, weekdayMon0(Calendar.getInstance()));
    }

    /** The week's quota was met before today: nothing left to suggest. */
    static boolean quotaMet(JSONObject h) {
        return h.has("weekTarget") && h.optInt("weekDone") >= h.optInt("weekTarget");
    }

    /**
     * False for a screen-judged habit whose night isn't decided yet - it's neither
     * done nor a slip, so it stays out of every counter until the screen time decides.
     */
    static boolean counts(JSONObject h) {
        if (!isAutoScreen(h)) return true;
        String s = h.optString("status");
        return "clean".equals(s) || "slip".equals(s);
    }

    /**
     * Home-screen widgets never show forbidden ("avoid") habits - the screen is
     * visible to anyone, and some of those habits are personal. Build rows only.
     */
    static JSONArray withoutAvoid(JSONArray a) {
        JSONArray out = new JSONArray();
        if (a == null) return out;
        for (int i = 0; i < a.length(); i++) {
            JSONObject h = a.optJSONObject(i);
            if (h != null && !isAvoid(h)) out.put(h);
        }
        return out;
    }

    static JSONArray widgetHabits(Context c) {
        return withoutAvoid(habits(c));
    }

    /** plan() without forbidden habits, for widgets. */
    static java.util.List<JSONObject> widgetPlan(Context c) {
        java.util.List<JSONObject> out = new java.util.ArrayList<>();
        for (JSONObject h : plan(c)) if (!isAvoid(h)) out.add(h);
        return out;
    }

    /**
     * The rows in today's percent: habits to do, weekly ones only when done or due for real
     * (optionalToday). With nothing but forbidden habits, those. Mirrors progressAt() in utils.ts.
     */
    static JSONArray dayRows(JSONArray rows, int weekday) {
        JSONArray build = new JSONArray();
        JSONArray avoid = new JSONArray();
        boolean any = false;
        for (int i = 0; i < rows.length(); i++) {
            JSONObject h = rows.optJSONObject(i);
            if (h == null) continue;
            if (isAvoid(h)) {
                if (counts(h)) avoid.put(h);
                continue;
            }
            any = true;
            if (isDone(h) || !optionalOn(h, weekday)) build.put(h);
        }
        return any ? build : avoid;
    }

    static JSONArray dayRows(JSONArray rows) {
        return dayRows(rows, weekdayMon0(Calendar.getInstance()));
    }

    /** Today's totals for widgets, the same as in the app and the progress notification. */
    static int widgetTotal(Context c) {
        return dayRows(habits(c)).length();
    }

    static int widgetDone(Context c) {
        return keptCount(dayRows(habits(c)));
    }

    static int keptCount(JSONArray rows) {
        int n = 0;
        for (int i = 0; i < rows.length(); i++) if (kept(rows.optJSONObject(i))) n++;
        return n;
    }

    static float widgetFraction(Context c) {
        return dayFraction(dayRows(habits(c)));
    }

    /** Average credit of the day's rows (dayRows), 0..1. */
    static float dayFraction(JSONArray rows) {
        float sum = 0f;
        for (int i = 0; i < rows.length(); i++) sum += credit(rows.optJSONObject(i));
        return rows.length() == 0 ? 0f : sum / rows.length();
    }

    /** 0..1 -> rounded percent 0..100. */
    static int percentOf(float fraction) {
        return Math.round(100f * Math.max(0f, Math.min(1f, fraction)));
    }

    static boolean isPending(JSONObject h) {
        // Forbidden habits are clean until a slip is reported: nothing to do about them.
        return !isAvoid(h) && !isDone(h);
    }

    /**
     * A row's share of today, 0..1 - the app's dayScore: the amount of the goal, a forbidden
     * habit clean = 1, a slip still within its limit = 1 too (snapshot slipLimit / slipsBefore),
     * pending = 0. Drives the habit's own ring; the day's % uses credit().
     */
    static float fraction(JSONObject h) {
        if (isAvoid(h)) {
            String st = avoidStatus(h);
            if ("clean".equals(st)) return 1f;
            if ("slip".equals(st) && h.has("slipLimit")) {
                return h.optInt("slipsBefore", 0) + 1 <= h.optInt("slipLimit", 0) ? 1f : 0f;
            }
            return 0f;
        }
        return Math.min(1f, amount(h) / (float) target(h));
    }

    /** What reaching the minimum version is worth - MIN_CREDIT in utils.ts. */
    static final float MIN_CREDIT = 0.7f;

    /**
     * A row's share of the day's percent: up to MIN_CREDIT on the way to the minimum version, the
     * rest from it to the goal. Mirrors creditOf() in utils.ts. Pure.
     */
    static float credit(JSONObject h) {
        int min = h.optInt("minimum", 0);
        int target = target(h);
        int amount = amount(h);
        if (isAvoid(h) || min <= 0 || min >= target || amount <= 0 || amount >= target) return fraction(h);
        return amount < min ? MIN_CREDIT * amount / min
            : MIN_CREDIT + (1f - MIN_CREDIT) * (amount - min) / (target - min);
    }

    /** Kept for today's count ("2/8"): the row's whole share (see fraction). */
    static boolean kept(JSONObject h) {
        return fraction(h) >= 1f;
    }

    /**
     * Yesterday's % at this minute (snapshot "yesterdayCurve", one value per 15 min), or -1 when
     * the snapshot isn't today's or has none.
     */
    static int yesterdayPct(Context c) {
        JSONObject s = state(c);
        if (!today().equals(s.optString("date"))) return -1;
        JSONArray curve = s.optJSONArray("yesterdayCurve");
        return yesterdayPct(curve, nowMinute());
    }

    /** The curve's value for minute `now` (the slot that started last). Pure. */
    static int yesterdayPct(JSONArray curve, int now) {
        if (curve == null || curve.length() == 0) return -1;
        return curve.optInt(Math.min(curve.length() - 1, Math.max(0, now) / 15), -1);
    }

    static int color(JSONObject h) {
        try {
            return Color.parseColor(h.optString("colorHex", "#59e0ad"));
        } catch (Exception e) {
            return ACCENT;
        }
    }

    static String unit(JSONObject h) {
        return h.optString("unit", "");
    }

    /** Declined unit for `n` ("1 szklanka", "3 szklanki", "5 szklanek"); falls back to "unit". */
    static String unit(JSONObject h, int n) {
        JSONArray f = h.optJSONArray("unitForms");
        if (f == null || f.length() < 3) return unit(h);
        int a = Math.abs(n), d = a % 10, dd = a % 100;
        if (a == 1) return f.optString(0);
        if (d >= 2 && d <= 4 && !(dd >= 12 && dd <= 14)) return f.optString(1);
        return f.optString(2);
    }

    /** "3/8 szklanek", "" for single checks and avoid habits. */
    static String amountText(JSONObject h) {
        if (!isV2(h) || isAvoid(h) || "check".equals(h.optString("goal"))) return "";
        return amount(h) + "/" + target(h) + " " + unit(h, target(h));
    }

    static String leftText(JSONObject h) {
        int left = Math.max(0, target(h) - amount(h));
        return (left + " " + unit(h, left)).trim();
    }

    /** Resolve {done}/{left}/{target} (see fill() in src/lib/habits/szpila.ts). */
    static String fill(String line, JSONObject h) {
        return line
            .replace("{done}", String.valueOf(amount(h)))
            .replace("{target}", String.valueOf(target(h)))
            .replace("{left}", leftText(h));
    }

    static String fmtMinute(int m) {
        return String.format(Locale.US, "%02d:%02d", (m / 60) % 24, m % 60);
    }

    // ------------------------------------------------------------------
    // Planner - mirrors nextUnitMinute() / rankKey() in src/lib/habits/utils.ts
    // ------------------------------------------------------------------

    static int nextMinute(JSONObject h) {
        return nextMinute(h, nowMinute());
    }

    /** Same, at a given minute of the day (pure - for tests and callers that pass the time). */
    static int nextMinute(JSONObject h, int now) {
        int start = h.optInt("start", 12 * 60);
        if (isAvoid(h)) return start;
        return nextMinute(start, h.optInt("end", start), Math.max(1, h.optInt("units", 1)),
            amount(h) / step(h), now);
    }

    /**
     * When the next unit of a goal is due: units spread evenly over [start, end];
     * when behind, the latest slot that already passed. Pure - see
     * tests/planner-vectors.json (shared with nextUnitMinute() in utils.ts).
     */
    static int nextMinute(int start, int end, int units, int doneUnits, int now) {
        if (units <= 1 || end <= start) return start;
        int i = Math.min(doneUnits, units - 1);
        while (i < units - 1 && unitAt(start, end, units, i + 1) <= now) i++;
        return unitAt(start, end, units, i);
    }

    private static int unitAt(int start, int end, int units, int i) {
        return (int) Math.round(start + ((end - start) * (double) i) / (units - 1));
    }

    static double rankKey(int due, int now, boolean avoid, boolean multi) {
        int d = due - now;
        if (avoid && d > 30) return 10000 + d;
        if (d < -240 && !multi) return 60 + -d / 1000.0;
        if (d <= 0) return d / 1000.0 - 1;
        return d;
    }

    static double rankKey(JSONObject h, int now) {
        return boosted(rankKey(nextMinute(h), now, isAvoid(h), !isAvoid(h) && h.optInt("units", 1) > 1),
            h.optBoolean("boost", false));
    }

    /** Rescue-day / weekly-focus rows ("boost") go first once due. Mirrors boostKey() in utils.ts. */
    static double boosted(double key, boolean boost) {
        return boost && key < 62 ? key / 1000.0 - 3 : key;
    }

    /** Pending rows sorted by what to do next (never discreet ones: nothing outside the app names them). */
    static java.util.List<JSONObject> plan(Context c) {
        return plan(habits(c), nowMinute());
    }

    /** Pure: plan() over given rows at a given minute (JVM tests). */
    static java.util.List<JSONObject> plan(JSONArray a, int now) {
        java.util.List<JSONObject> out = new java.util.ArrayList<>();
        for (int i = 0; i < a.length(); i++) {
            JSONObject h = a.optJSONObject(i);
            if (h != null && isPending(h) && !isDiscreet(h) && !quotaMet(h)) out.add(h);
        }
        java.util.Collections.sort(out, (x, y) -> Double.compare(rankKey(x, now), rankKey(y, now)));
        return out;
    }

    /** "teraz", "za 20 min", "o 17:30", "zaległe od 13:00". */
    static String whenLabel(JSONObject h) {
        return whenLabel(h, false);
    }

    /** whenLabel in the app language ("now", "in 20 min", "at 17:30", "overdue since 13:00"). */
    static String whenLabel(JSONObject h, boolean en) {
        return whenLabel(nextMinute(h), nowMinute(), en);
    }

    /** Pure: label for a unit due at `at` when it's `now` (minutes of day). */
    static String whenLabel(int at, int now, boolean en) {
        int d = at - now;
        if (d <= 0 && d > -30) return en ? "now" : "teraz";
        if (d <= -30) return (en ? "overdue since " : "zaległe od ") + fmtMinute(at);
        if (d < 60) return en ? "in " + d + " min" : "za " + d + " min";
        return (en ? "at " : "o ") + fmtMinute(at);
    }

    /** Due now or overdue (whenLabel "teraz" / "zaległe od ..."). */
    static boolean isDueNow(JSONObject h) {
        return nextMinute(h) - nowMinute() <= 0;
    }

    static String pick(JSONArray arr) {
        if (arr == null || arr.length() == 0) return "";
        return arr.optString(RNG.nextInt(arr.length()), "");
    }

    // ------------------------------------------------------------------
    // Snapshot mutations
    // ------------------------------------------------------------------

    /**
     * If the mirrored snapshot is from a previous day, reset it for today:
     * clear amounts, "done" flags and avoid confirmations, and stamp today's
     * date. This makes the widgets show a fresh day at midnight even if the app
     * hasn't been opened. The app republishes the correct due-list on next open.
     * Pending taps are left untouched (they carry their own date).
     */
    static void normalizeIfStale(Context c) {
        SharedPreferences p = prefs(c);
        String json = p.getString(STATE_KEY, null);
        if (json == null) return;
        try {
            JSONObject o = new JSONObject(json);
            if (today().equals(o.optString("date", ""))) return;
            String oldDate = o.optString("date", "");
            o.put("date", today());
            JSONArray habits = o.optJSONArray("habits");
            Calendar cal = Calendar.getInstance();
            // Monday of this week: "N times a week" keeps its count within the week only.
            boolean sameWeek = oldDate.compareTo(dateKey(weekdayMon0(cal))) >= 0;
            if (habits != null) {
                for (int i = 0; i < habits.length(); i++) {
                    JSONObject h = habits.getJSONObject(i);
                    if (h.has("weekTarget")) {
                        h.put("weekDone", sameWeek ? h.optInt("weekDone") + (isDone(h) ? 1 : 0) : 0);
                    }
                    // "Nigdy dwa razy": yesterday below the minimum (or a slip) = a rescue day today.
                    boolean rescue = dateKey(1).equals(oldDate) && !isAvoid(h) && !h.has("weekTarget") && missed(h);
                    h.put("rescue", rescue);
                    h.put("boost", rescue || h.optBoolean("focus", false));
                    h.put("done", false);
                    h.put("amount", 0);
                    if (h.has("appMin")) {
                        h.put("appMin", 0);
                        h.put("appSplit", new JSONObject());
                    }
                    if (isAvoid(h)) {
                        h.put("status", isAutoScreen(h) ? "pending" : "clean");
                        h.put("answered", false);
                    }
                }
            }
            o.put("yesterday", new JSONObject().put("date", oldDate)); // the rescue flags' day (Forecast)
            o.put("doneCount", 0);
            o.put("fraction", 0);
            p.edit().putString(STATE_KEY, o.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    /**
     * The row's day didn't keep the chain: a build habit below its minimum (or the
     * goal when it has none), an avoid habit with a slip. Pending avoid = unknown, not a miss.
     */
    static boolean missed(JSONObject h) {
        if (h == null) return false;
        if (isAvoid(h)) return "slip".equals(h.optString("status"));
        int min = h.optInt("minimum", 0);
        return amount(h) < (min > 0 ? Math.min(min, target(h)) : target(h));
    }

    /**
     * Can this row take a "plan B" (its minimum version logged by hand from a notification)?
     * A build habit still below its minimum that the app doesn't count by itself (steps, Kropi's
     * water, app minutes, screen time). Pure.
     */
    static boolean planBOk(JSONObject h) {
        if (h == null || isAvoid(h) || isAutoScreen(h) || Kropi.isKropi(h) || AppMinutes.isApps(h)) return false;
        if ("steps".equals(h.optString("source"))) return false;
        return amount(h) < planBAmount(h);
    }

    /** What "plan B" logs: the minimum (or the whole goal of a single check). Pure. */
    static int planBAmount(JSONObject h) {
        int min = h.optInt("minimum", 0);
        return min > 0 ? Math.min(min, target(h)) : target(h);
    }

    /** "5 min", "2 szklanki" - the minimum in words, "" for a single check. Pure. */
    static String planBLabel(JSONObject h) {
        int min = h.optInt("minimum", 0);
        if (min <= 0 || min >= target(h)) return "";
        return (min + " " + unit(h, min)).trim();
    }

    /** "✓ Plan B": logs the minimum for today (a check habit: done). */
    static boolean applyPlanB(Context context, String habitId) {
        return edit(context, habitId, (h, date) -> {
            if (!planBOk(h)) return null;
            int v = planBAmount(h);
            h.put("amount", v);
            h.put("done", v >= target(h));
            return new JSONObject().put("amount", v);
        });
    }

    /** Today is still a rescue day for this row (flag set and the minimum not reached yet). */
    static boolean rescueNow(JSONObject h) {
        if (h == null || !h.optBoolean("rescue", false)) return false;
        if (isAvoid(h)) return !"clean".equals(h.optString("status"));
        int min = h.optInt("minimum", 0);
        return amount(h) < (min > 0 ? Math.min(min, target(h)) : target(h));
    }

    static int doneCount(Context c) {
        JSONArray h = habits(c);
        int d = 0;
        for (int i = 0; i < h.length(); i++) {
            if (isDone(h.optJSONObject(i))) d++;
        }
        return d;
    }

    static String userName(Context c) {
        return state(c).optString("userName", "");
    }

    /** "5 h 23 min do końca dnia"; computed natively so it's always current. */
    static String timeLeft() {
        return timeLeft(false);
    }

    /** timeLeft in the app language ("5 h 23 min left today"). */
    static String timeLeft(boolean en) {
        Calendar now = Calendar.getInstance();
        Calendar eod = (Calendar) now.clone();
        eod.set(Calendar.HOUR_OF_DAY, 23);
        eod.set(Calendar.MINUTE, 59);
        eod.set(Calendar.SECOND, 59);
        return timeLeft(eod.getTimeInMillis() - now.getTimeInMillis(), en);
    }

    /** Pure: `ms` until the end of the day as text. */
    static String timeLeft(long ms, boolean en) {
        if (ms < 0) ms = 0;
        long h = ms / 3600000L;
        long m = (ms % 3600000L) / 60000L;
        String span = h > 0 ? h + " h " + m + " min" : m + " min";
        return span + (en ? " left today" : " do końca dnia");
    }

    /**
     * Creates the notification channel, or re-creates it when its name/description
     * changed (e.g. the app language switched) - re-creating with the same id only
     * updates name and description, the user's channel settings stay.
     */
    @androidx.annotation.RequiresApi(26)
    static void upsertChannel(android.app.NotificationManager nm, android.app.NotificationChannel ch) {
        android.app.NotificationChannel old = nm.getNotificationChannel(ch.getId());
        if (old != null && String.valueOf(ch.getName()).equals(String.valueOf(old.getName()))
                && String.valueOf(ch.getDescription()).equals(String.valueOf(old.getDescription()))) {
            return;
        }
        nm.createNotificationChannel(ch);
    }

    /** Edits matching rows; returns the op to queue for the app, or null to skip that row. */
    interface RowEdit {
        JSONObject apply(JSONObject row, String date) throws Exception;
    }

    /**
     * Applies `edit` to every row (or just `habitId` when non-null), saves the
     * snapshot and queues the returned absolute-state ops for the app
     * (reconciled by src/lib/widget/bridge.ts). Synchronized: taps, alarm
     * ticks and notification actions can race on background threads.
     */
    static synchronized boolean edit(Context context, String habitId, RowEdit edit) {
        // A tap on a new day should act on today, not yesterday's snapshot.
        normalizeIfStale(context);
        SharedPreferences p = prefs(context);
        try {
            String json = p.getString(STATE_KEY, null);
            if (json == null) return false;
            JSONObject o = new JSONObject(json);
            String date = o.optString("date", "");
            JSONArray habits = o.optJSONArray("habits");
            if (habits == null) return false;
            JSONArray ops = new JSONArray();
            int done = 0;
            for (int i = 0; i < habits.length(); i++) {
                JSONObject h = habits.getJSONObject(i);
                if (habitId == null || habitId.equals(h.optString("id"))) {
                    JSONObject op = edit.apply(h, date);
                    if (op != null) {
                        op.put("habitId", h.optString("id"));
                        op.put("date", date);
                        op.put("minute", nowMinute());
                        ops.put(op);
                    }
                }
                if (isDone(h)) done++;
            }
            if (ops.length() == 0) return false;
            o.put("doneCount", done);
            o.put("total", habits.length());
            JSONArray pending;
            try {
                pending = new JSONArray(p.getString(PENDING_KEY, "[]"));
            } catch (Exception e) {
                pending = new JSONArray();
            }
            for (int i = 0; i < ops.length(); i++) pending.put(ops.get(i));
            p.edit().putString(STATE_KEY, o.toString()).putString(PENDING_KEY, pending.toString()).commit();
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    /**
     * Widget tap from a BroadcastReceiver: runs off the main thread (a Health
     * Connect step sync is IPC) while `pending` keeps the receiver alive.
     */
    static void tapInBackground(android.content.BroadcastReceiver.PendingResult pending, Context context,
                                String habitId, boolean forwardOnly) {
        final Context app = context.getApplicationContext();
        new Thread(() -> {
            try {
                if (habitId != null) applyTap(app, habitId, forwardOnly);
                updateAll(app);
            } finally {
                pending.finish();
            }
        }, "loop-widget-tap").start();
    }

    static void applyTap(Context context, String habitId) {
        applyTap(context, habitId, false);
    }

    /**
     * One tap on a widget/notification. Build habits add one step toward the
     * goal (a finished habit resets to 0, same as the in-app toggle); habits
     * fed by Health Connect re-sync instead. Avoid habits flip between "clean"
     * and unconfirmed.
     *
     * @param forwardOnly never undo: a finished habit stays finished (used by the
     *                    1x1 widget and notification buttons, which only ever
     *                    show pending items but may be tapped on a stale render).
     */
    static void applyTap(Context context, String habitId, boolean forwardOnly) {
        JSONObject row = row(context, habitId);
        // Water from Kropi: log it there (one place to log) - Kropi tells us back.
        if (Kropi.isKropi(row) && Kropi.installed(context)) {
            Kropi.quickAdd(context);
            return;
        }
        if (row != null && "steps".equals(row.optString("source")) && HealthSteps.available(context)
                && syncSteps(context)) {
            return;
        }
        // Minutes from apps (Duolingo...): fresh app minutes first, the tap adds on top (manual part).
        if (AppMinutes.isApps(row)) {
            syncApps(context);
            edit(context, habitId, (h, date) -> {
                if (forwardOnly && isDone(h)) return null;
                int appMin = h.optInt("appMin", 0);
                int a = AppMinutes.tapAmount(amount(h), appMin, target(h), step(h));
                if (a == amount(h)) return null;
                h.put("amount", a);
                h.put("done", a >= target(h));
                return new JSONObject().put("amount", a).put("appMin", appMin);
            });
            return;
        }
        edit(context, habitId, (h, date) -> {
            if (forwardOnly && isDone(h)) return null;
            JSONObject op = new JSONObject();
            if (!isV2(h)) {
                boolean nd = !h.optBoolean("done");
                h.put("done", nd);
                op.put("done", nd);
            } else if (isAvoid(h)) {
                boolean clean = !"clean".equals(h.optString("status"));
                h.put("status", clean ? "clean" : "pending");
                h.put("done", clean);
                op.put("status", clean ? "clean" : JSONObject.NULL);
            } else {
                int a = amount(h) >= target(h) ? 0 : Math.min(target(h), amount(h) + step(h));
                h.put("amount", a);
                h.put("done", a >= target(h));
                op.put("amount", a);
            }
            return op;
        });
    }

    /** Owns up to a slip on an avoid habit (notification "Była wpadka" button). */
    static void applySlip(Context context, String habitId) {
        edit(context, habitId, (h, date) -> {
            if (!isAvoid(h)) return null;
            h.put("status", "slip");
            h.put("done", false);
            return new JSONObject().put("status", "slip");
        });
    }

    /** Kropi's day into the "kropi" habits (amount = ml, target = Kropi's goal). True if anything changed. */
    static boolean syncWater(Context context, Kropi.Day day) {
        if (day == null) return false;
        boolean any = false;
        JSONArray a = habits(context);
        for (int i = 0; i < a.length(); i++) if (Kropi.isKropi(a.optJSONObject(i))) any = true;
        if (!any) return false;
        final boolean[] changed = {false};
        edit(context, null, (h, date) -> {
            if (!Kropi.applyTo(h, date, day)) return null;
            changed[0] = true;
            return new JSONObject().put("amount", h.optInt("amount"));
        });
        return changed[0];
    }

    /**
     * Today's foreground minutes of the chosen apps into habits with source
     * "apps" (usage access). The manual adjustment (amount - appMin) stays on
     * top. True if anything changed.
     */
    static boolean syncApps(Context context) {
        java.util.Set<String> watched = new java.util.HashSet<>();
        JSONArray a = habits(context);
        for (int i = 0; i < a.length(); i++) {
            JSONObject h = a.optJSONObject(i);
            if (AppMinutes.isApps(h)) watched.addAll(AppMinutes.apps(h));
        }
        if (watched.isEmpty()) return false;
        java.util.List<java.util.Map<String, Integer>> days = AppMinutes.perDay(context, watched, 0);
        if (days == null || days.isEmpty()) return false;
        final java.util.Map<String, Integer> today = days.get(0);
        final boolean[] changed = {false};
        edit(context, null, (h, date) -> {
            if (!AppMinutes.isApps(h)) return null;
            JSONObject op = AppMinutes.applyTo(h, today);
            if (op != null) changed[0] = true;
            return op;
        });
        return changed[0];
    }

    /** Pulls today's steps from Health Connect into habits with source "steps". */
    static boolean syncSteps(Context context) {
        boolean any = false;
        JSONArray a = habits(context);
        for (int i = 0; i < a.length(); i++) {
            if ("steps".equals(a.optJSONObject(i).optString("source"))) any = true;
        }
        if (!any) return false;
        long steps = HealthSteps.today(context);
        if (steps < 0) return false;
        Diagnostics.markSteps(context, steps);
        final int value = (int) Math.min(Integer.MAX_VALUE, steps);
        edit(context, null, (h, date) -> {
            if (!"steps".equals(h.optString("source"))) return null;
            // a hand-typed correction stays until the source counts more
            int manual = h.has("stepsManual") ? h.optInt("stepsManual") : -1;
            int amount = stepsAmount(value, manual);
            if (amount(h) == amount && h.optInt("stepsFrom", -1) == value) return null;
            h.put("stepsFrom", value);
            h.put("amount", amount);
            h.put("done", amount >= target(h));
            return new JSONObject().put("amount", amount).put("stepsFrom", value);
        });
        return true;
    }

    /** The day's steps: the bigger of the source's count and the correction (-1 = none). Pure. */
    static int stepsAmount(int from, int manual) {
        return Math.max(Math.max(0, from), manual);
    }

    /** The source's count on a row; an older row without it: its amount (unless corrected). Pure. */
    static int stepsFrom(JSONObject h) {
        if (h.has("stepsFrom")) return h.optInt("stepsFrom");
        return h.has("stepsManual") ? 0 : amount(h);
    }

    /** Today's steps typed in by hand (the "Kroki stoją" push): every steps habit, the bigger counts. */
    static boolean setManualSteps(Context context, int value) {
        final int v = Math.max(0, Math.min(200_000, value));
        return edit(context, null, (h, date) -> {
            if (!"steps".equals(h.optString("source"))) return null;
            int from = stepsFrom(h);
            int amount = stepsAmount(from, v);
            h.put("stepsManual", v);
            h.put("stepsFrom", from);
            h.put("amount", amount);
            h.put("done", amount >= target(h));
            return new JSONObject().put("amount", amount).put("stepsFrom", from).put("stepsManual", v);
        });
    }

    /** "6 500", "6500 kroków", "6,5k" -> 6500; -1 when there's no number. Pure. */
    static int parseSteps(CharSequence text) {
        if (text == null) return -1;
        String t = text.toString().trim().toLowerCase(Locale.ROOT).replace(',', '.');
        java.util.regex.Matcher k = java.util.regex.Pattern.compile("(\\d+(?:\\.\\d+)?)\\s*k\\b").matcher(t);
        if (k.find()) return (int) Math.round(Double.parseDouble(k.group(1)) * 1000);
        String digits = t.replaceAll("[^0-9]", "");
        if (digits.isEmpty() || digits.length() > 6) return -1;
        return Integer.parseInt(digits);
    }

    /** Queues an op for a date that's no longer in the snapshot (e.g. last night's screen time). */
    static synchronized void queueOp(Context context, JSONObject op) {
        SharedPreferences p = prefs(context);
        try {
            JSONArray pending;
            try {
                pending = new JSONArray(p.getString(PENDING_KEY, "[]"));
            } catch (Exception e) {
                pending = new JSONArray();
            }
            if (!op.has("minute")) op.put("minute", nowMinute());
            pending.put(op);
            p.edit().putString(PENDING_KEY, pending.toString()).commit();
        } catch (Exception ignored) {
        }
    }

    static String dateKey(int daysAgo) {
        Calendar c = Calendar.getInstance();
        c.add(Calendar.DAY_OF_YEAR, -daysAgo);
        return String.format(Locale.US, "%04d-%02d-%02d",
            c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
    }

    static JSONObject row(Context context, String habitId) {
        JSONArray a = habits(context);
        for (int i = 0; i < a.length(); i++) {
            JSONObject h = a.optJSONObject(i);
            if (h != null && habitId.equals(h.optString("id"))) return h;
        }
        return null;
    }

    /** Legacy entry point used by older PendingIntents still sitting on a launcher. */
    static void applyToggle(Context context, String habitId, boolean newDone) {
        applyTap(context, habitId);
    }

    // ------------------------------------------------------------------
    // Rendering helpers
    // ------------------------------------------------------------------

    /** Resolves a lucide icon name (e.g. "BookOpen") to ic_habit_book_open. */
    static int iconRes(Context c, String iconName) {
        String snake = pascalToSnake(iconName);
        int id = c.getResources().getIdentifier("ic_habit_" + snake, "drawable", c.getPackageName());
        if (id == 0) {
            id = c.getResources().getIdentifier("ic_habit_default", "drawable", c.getPackageName());
        }
        return id;
    }

    private static String pascalToSnake(String s) {
        if (s == null || s.isEmpty()) return "default";
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (Character.isUpperCase(ch)) {
                if (i > 0) b.append('_');
                b.append(Character.toLowerCase(ch));
            } else {
                b.append(ch);
            }
        }
        return b.toString();
    }

    static int dp(Context c, float v) {
        return Math.round(v * c.getResources().getDisplayMetrics().density);
    }

    /** Draws a circular progress ring with the "done/total" count in the centre. */
    static Bitmap progressRing(Context c, int done, int total) {
        return progressRing(c, done, total, WidgetTheme.DARK);
    }

    /** The progress ring in a widget palette (WidgetTheme: accent, track, text). */
    static Bitmap progressRing(Context c, int done, int total, WidgetTheme t) {
        return progressRing(c, total > 0 ? done / (float) total : 0f, done + "/" + total, t);
    }

    /**
     * The day's progress ring: fills by `fraction` (partial amounts count) with `label`
     * (e.g. "46%") in the centre; long labels ("100%") get a slightly smaller font.
     */
    static Bitmap progressRing(Context c, float fraction, String label, WidgetTheme t) {
        int size = dp(c, 60);
        Bitmap bmp = ring(c, 60, 6, fraction, t.accent, false, t.track);
        Canvas canvas = new Canvas(bmp);
        Paint txt = new Paint(Paint.ANTI_ALIAS_FLAG);
        txt.setColor(t.text);
        txt.setTextAlign(Paint.Align.CENTER);
        txt.setFakeBoldText(true);
        txt.setTextSize(dp(c, label.length() > 3 ? 13 : 15));
        float ty = size / 2f - (txt.descent() + txt.ascent()) / 2f;
        canvas.drawText(label, size / 2f, ty, txt);
        return bmp;
    }

    /** Plain ring bitmap. `dashed` draws a dotted track (unconfirmed avoid habit). */
    static Bitmap ring(Context c, int sizeDp, int strokeDp, float fraction, int color, boolean dashed) {
        return ring(c, sizeDp, strokeDp, fraction, color, dashed, TRACK);
    }

    /** Plain ring bitmap with the given track colour (the widget palette, WidgetTheme.track). */
    static Bitmap ring(Context c, int sizeDp, int strokeDp, float fraction, int color, boolean dashed,
                       int trackColor) {
        int size = dp(c, sizeDp);
        float stroke = dp(c, strokeDp);
        Bitmap bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        float pad = stroke / 2f + dp(c, 1);
        RectF r = new RectF(pad, pad, size - pad, size - pad);

        Paint track = new Paint(Paint.ANTI_ALIAS_FLAG);
        track.setStyle(Paint.Style.STROKE);
        track.setStrokeWidth(stroke);
        track.setColor(dashed ? (0x66000000 | (color & 0xFFFFFF)) : trackColor);
        if (dashed) {
            track.setPathEffect(new android.graphics.DashPathEffect(new float[]{dp(c, 3), dp(c, 4)}, 0));
        }
        canvas.drawArc(r, 0, 360, false, track);

        Paint prog = new Paint(Paint.ANTI_ALIAS_FLAG);
        prog.setStyle(Paint.Style.STROKE);
        prog.setStrokeWidth(stroke);
        prog.setStrokeCap(Paint.Cap.ROUND);
        prog.setColor(color);
        float sweep = 360f * Math.max(0f, Math.min(1f, fraction));
        if (sweep > 0) canvas.drawArc(r, -90, sweep, false, prog);
        return bmp;
    }

    static PendingIntent openAppIntent(Context context, int requestCode) {
        return openAppIntent(context, requestCode, null);
    }

    /** Extra for MainActivity: an app screen to open ("/recap"), see ShopGuard.setPendingRoute. */
    static final String EXTRA_ROUTE = "szpila_route";
    /** Not a screen but the "Nowa wersja" sheet; "?install=1" starts the download (updateRequest in update.ts). */
    static final String ROUTE_UPDATE = "/update";

    /** Opens the app on a given screen (null = wherever it was). */
    static PendingIntent openAppIntent(Context context, int requestCode, String route) {
        Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (open == null) return null;
        if (route != null) open.putExtra(EXTRA_ROUTE, route);
        return PendingIntent.getActivity(
            context, requestCode, open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Refreshes every widget instance and the native notifications. */
    static void updateAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        for (int id : mgr.getAppWidgetIds(new ComponentName(context, HabitWidgetProvider.class))) {
            HabitWidgetProvider.updateWidget(context, mgr, id);
        }
        for (int id : mgr.getAppWidgetIds(new ComponentName(context, HabitWidget2Provider.class))) {
            HabitWidget2Provider.updateWidget(context, mgr, id);
        }
        for (int id : mgr.getAppWidgetIds(new ComponentName(context, NextTaskWidgetProvider.class))) {
            NextTaskWidgetProvider.updateWidget(context, mgr, id);
        }
        for (int id : mgr.getAppWidgetIds(new ComponentName(context, SzpilaWidgetProvider.class))) {
            SzpilaWidgetProvider.updateWidget(context, mgr, id);
        }
        HabitNotifier.refresh(context);
    }
}
