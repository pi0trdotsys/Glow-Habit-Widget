package app.lovable.glow_habit_widget;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.function.Predicate;

/** Pure step-source logic (HealthSteps), unit-tested in StepsPickTest. */
public final class StepsPick {
    static final String AUTO = "auto";

    private StepsPick() {}

    /**
     * "auto": Health Connect's de-duplicated total, unless one source alone
     * counted more (the total follows the app priority set in Health Connect,
     * which may put the phone ahead of the band that was on the wrist all day).
     */
    static long auto(long total, List<Long> perSource) {
        long best = Math.max(0, total);
        if (perSource != null) for (Long s : perSource) if (s != null && s > best) best = s;
        return best;
    }

    /** The stored source setting, "auto" for anything empty. */
    static String normalize(String source) {
        return source == null || source.trim().isEmpty() ? AUTO : source.trim();
    }

    /** A step writer seen in Health Connect lately: today's steps and its newest record's end (ms). */
    public static final class Source {
        final String pkg;
        final long today;
        final long last;

        Source(String pkg, long today, long last) {
            this.pkg = pkg;
            this.today = today;
            this.last = last;
        }
    }

    /** The phone's own counters and Health Connect itself: nothing to open for a sync. */
    static boolean isPhone(String pkg) {
        return pkg == null || pkg.isEmpty() || "android".equals(pkg)
            || pkg.startsWith("com.android.healthconnect") || "com.google.android.apps.healthdata".equals(pkg);
    }

    /**
     * Which app the "sync" button opens so the band / ring pushes fresh steps: the chosen source;
     * else the writer that counted the most today (then the most recent one) - so a ring app
     * nobody listed (RingConn) is found by what it writes; else the first installed known app.
     */
    static String syncApp(String chosen, List<Source> recent, List<String> known, Predicate<String> launchable) {
        if (chosen != null && !AUTO.equals(chosen) && !isPhone(chosen) && launchable.test(chosen)) return chosen;
        List<Source> sorted = new ArrayList<>(recent == null ? Collections.emptyList() : recent);
        sorted.sort((a, b) -> a.today != b.today ? Long.compare(b.today, a.today) : Long.compare(b.last, a.last));
        for (Source s : sorted) if (!isPhone(s.pkg) && launchable.test(s.pkg)) return s.pkg;
        if (known != null) for (String k : known) if (launchable.test(k)) return k;
        return null;
    }
}
