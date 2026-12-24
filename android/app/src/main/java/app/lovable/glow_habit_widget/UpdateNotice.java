package app.lovable.glow_habit_widget;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * "Nowa Szpila": when the background check tells about a new version and what the notification
 * says. Pure (UpdateNoticeTest); UpdateManager asks GitHub, HabitNotifier shows it.
 */
final class UpdateNotice {
    /** Android cuts a notification text at 1024 characters, also in the middle of a word. */
    static final int MAX_TEXT = 1000;
    /** No sound from 22:00 to 8:00, whatever the quiet hours in the app are. */
    private static final int NIGHT_FROM = 22 * 60;
    private static final int NIGHT_TO = 8 * 60;

    enum Result { SWITCHED_OFF, FAILED, UP_TO_DATE, IN_APP, ALREADY_TOLD, BLOCKED, TOLD }

    interface Phone {
        /** The switch in Settings -> Powiadomienia. */
        boolean wanted();
        /** Android lets Szpila show this notification. */
        boolean allowed();
        /** Szpila is on the screen: the "Nowa wersja" sheet is the place for it there. */
        boolean inUse();
        /** Asks GitHub when it's time to; false = no answer (offline, limit). */
        boolean refresh();
        /** The newest version found so far that isn't installed yet, or "". */
        String found();
        /** The version the user already knows about, or "". */
        String told();
        /** false = Android refused to show it. */
        boolean show(String version);
        void remember(String version);
        /** Takes the notification away. */
        void clear();
    }

    private UpdateNotice() {}

    /** One look; "told" is saved only once the notification is really there, so no version gets lost. */
    static Result check(Phone p) {
        if (!p.wanted()) {
            p.clear();
            return Result.SWITCHED_OFF;
        }
        boolean answered = p.refresh();
        String version = p.found();
        if (version.isEmpty()) {
            if (!answered) return Result.FAILED;
            p.clear();
            return Result.UP_TO_DATE;
        }
        if (p.inUse()) return Result.IN_APP;
        if (version.equals(p.told())) return Result.ALREADY_TOLD;
        if (!p.allowed() || !p.show(version)) return Result.BLOCKED;
        p.remember(version);
        return Result.TOLD;
    }

    /** Is `now` (minutes) in the night or in the user's own quiet hours? Then no sound. */
    static boolean quiet(int now, int quietFrom, int quietTo) {
        return HabitNotifier.isQuiet(NIGHT_FROM, NIGHT_TO, now) || HabitNotifier.isQuiet(quietFrom, quietTo, now);
    }

    /**
     * The changes ([{version, notes}], newest first) as the text of the expanded notification, at
     * most `max` characters: whole items, then how many are left (the app lists them all).
     * "" = the releases say nothing.
     */
    static String summary(JSONArray changes, boolean en, int max) {
        List<String> lines = new ArrayList<>();
        for (int i = 0; i < changes.length(); i++) {
            JSONObject c = changes.optJSONObject(i);
            if (c == null) continue;
            String heading = changes.length() > 1 ? (en ? "Version " : "Wersja ") + c.optString("version") + "\n" : "";
            for (String note : notesFor(c.optString("notes"), en)) {
                lines.add(heading + "• " + note);
                heading = "";
            }
        }
        String all = join(lines, lines.size());
        if (all.length() <= max) return all;
        for (int n = lines.size() - 1; n > 0; n--) {
            String text = join(lines, n) + "\n" + more(lines.size() - n, en);
            if (text.length() <= max) return text;
        }
        // not even one whole item fits
        String first = lines.get(0);
        String rest = lines.size() > 1 ? "\n" + more(lines.size() - 1, en) : "";
        int end = Math.max(0, Math.min(first.length(), max - 1 - rest.length()));
        if (end > 0 && Character.isHighSurrogate(first.charAt(end - 1))) end--;
        return first.substring(0, end) + "…" + rest;
    }

    private static String join(List<String> lines, int n) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < n; i++) b.append(i > 0 ? "\n" : "").append(lines.get(i));
        return b.toString();
    }

    /** "i jeszcze 3 zmiany" / "and 3 more changes". */
    static String more(int n, boolean en) {
        if (en) return "and " + n + (n == 1 ? " more change" : " more changes");
        int d = n % 10, dd = n % 100;
        String word = n == 1 ? "zmiana" : d >= 2 && d <= 4 && !(dd >= 12 && dd <= 14) ? "zmiany" : "zmian";
        return "i jeszcze " + n + " " + word;
    }

    private static final Pattern PREFIX = Pattern.compile("^[^\\p{L}\\p{N}]*");

    /**
     * Release notes in one language, one entry per change. Mirrors notesFor() in update.ts
     * (both are checked against tests/update-notes-vectors.json).
     */
    static List<String> notesFor(String notes, boolean en) {
        List<String> items = new ArrayList<>();
        boolean wraps = false; // may an indented line continue the last item?
        for (String line : notes.split("\\r?\\n")) {
            String text = line.trim();
            if (text.startsWith("- ") || text.startsWith("* ")) {
                items.add(text.substring(2));
                wraps = true;
            } else if (text.isEmpty() || text.startsWith("#")) {
                wraps = false;
            } else if (wraps && Character.isWhitespace(line.charAt(0))) {
                items.set(items.size() - 1, items.get(items.size() - 1) + " " + text);
            } else {
                items.add(text);
                wraps = false;
            }
        }
        List<String> out = new ArrayList<>();
        for (String item : items) {
            String text = item.replace("**", "").trim();
            int dash = text.indexOf(" - ");
            if (dash < 0) {
                out.add(side(text)[en ? 1 : 0]);
                continue;
            }
            String[] head = side(text.substring(0, dash));
            String[] body = side(text.substring(dash + 3));
            if (!en) {
                out.add(head[0] + " - " + body[0]);
                continue;
            }
            // the English title has no emoji of its own: reuse the Polish one's prefix
            Matcher m = PREFIX.matcher(head[0]);
            String prefix = head[1].equals(head[0]) || !m.find() ? "" : m.group();
            out.add(prefix + head[1] + " - " + body[1]);
        }
        return out;
    }

    /** "po polsku / in English" -> both sides; without the " / " the whole text twice. */
    private static String[] side(String s) {
        int i = s.lastIndexOf(" / ");
        return i < 0 ? new String[]{s, s} : new String[]{s.substring(0, i), s.substring(i + 3)};
    }
}
