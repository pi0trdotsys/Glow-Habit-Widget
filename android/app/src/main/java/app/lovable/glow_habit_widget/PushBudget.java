package app.lovable.glow_habit_widget;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * When Szpila may send something: at most `limit` notifications a day for all kinds together
 * (the morning report, jabs and the steps question, the recaps), jabs only about what's really
 * behind, and days off when they go ignored. The guard's screens, updates and the silent
 * progress bar aren't counted. Pure (PushBudgetTest); HabitNotifier keeps the counters.
 */
final class PushBudget {
    static final int DEFAULT_LIMIT = 3;
    /** A habit is "behind" this long (minutes) after its time. */
    static final int BEHIND_MIN = 60;
    /** A count goal is behind under this share of what should be done by now. */
    static final double BEHIND_SHARE = 0.75;

    private PushBudget() {}

    /** Room for one more, keeping `reserved` places for what still comes today (the recaps). */
    static boolean allow(int limit, int sent, int reserved) {
        return sent + reserved < Math.max(1, limit);
    }

    /** Units of a row that should be done by `now` (mirrors the planner's even spread). */
    static int expectedUnits(int start, int end, int units, int now) {
        if (units <= 1 || end <= start) return now >= start ? 1 : 0;
        int n = 0;
        for (int i = 0; i < units; i++) {
            if (start + Math.round((end - start) * (double) i / (units - 1)) <= now) n++;
        }
        return n;
    }

    /** A habit to do that is really late: a single one an hour past its time, a count goal well below its pace. */
    static boolean behind(JSONObject h, int now) {
        if (h == null || WidgetShared.isAvoid(h) || WidgetShared.isDone(h)) return false;
        int start = h.optInt("start", 12 * 60);
        int expected = expectedUnits(start, h.optInt("end", start), Math.max(1, h.optInt("units", 1)), now - BEHIND_MIN);
        return WidgetShared.amount(h) / WidgetShared.step(h) < expected * BEHIND_SHARE;
    }

    /** Jabs in a row (newest first) that changed nothing; still undecided ones are skipped. */
    static int ignored(JSONArray log) {
        int n = 0;
        for (int i = log == null ? -1 : log.length() - 1; i >= 0; i--) {
            JSONObject e = log.optJSONObject(i);
            int o = e == null ? -1 : e.optInt("outcome", -1);
            if (o < 0) continue;
            if (o == 1) break;
            n++;
        }
        return n;
    }

    /** Days off after that many ignored jabs: 3 in a row = 1 day, 6 and more = 3 days. */
    static int daysOff(int ignored) {
        return ignored >= 6 ? 3 : ignored >= 3 ? 1 : 0;
    }

    /** Still on a day off? `daysSince` = calendar days since the last jab. */
    static boolean resting(int ignored, int daysSince) {
        return ignored >= 3 && daysSince <= daysOff(ignored);
    }
}
