package app.lovable.glow_habit_widget;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;

/** The "Nowa Szpila" notification (UpdateNotice): when it is due and what it says. */
public class UpdateNoticeTest {
    /** A phone with 2.24.0 whose owner wants the notifications; each test changes one thing. */
    private static final class FakePhone implements UpdateNotice.Phone {
        boolean wanted = true;
        boolean allowed = true;
        boolean inUse;
        boolean online = true;
        boolean shows = true;
        String github = "";
        String found = "";
        String told = "";
        int asked;
        int cleared;
        final List<String> notices = new ArrayList<>();

        @Override public boolean wanted() { return wanted; }
        @Override public boolean allowed() { return allowed; }
        @Override public boolean inUse() { return inUse; }
        @Override public boolean refresh() {
            asked++;
            if (online) found = github;
            return online;
        }
        @Override public String found() { return found; }
        @Override public String told() { return told; }
        @Override public boolean show(String version) {
            if (shows) notices.add(version);
            return shows;
        }
        @Override public void remember(String version) { told = version; }
        @Override public void clear() { cleared++; }
    }

    private static FakePhone phone(String github) {
        FakePhone p = new FakePhone();
        p.github = github;
        return p;
    }

    @Test
    public void eachVersionIsAnnouncedOnce() {
        FakePhone p = phone("2.25.0");
        assertEquals(UpdateNotice.Result.TOLD, UpdateNotice.check(p));
        assertEquals(UpdateNotice.Result.ALREADY_TOLD, UpdateNotice.check(p));
        assertEquals("[2.25.0]", p.notices.toString());
        p.github = "2.26.0";
        assertEquals(UpdateNotice.Result.TOLD, UpdateNotice.check(p));
        assertEquals("[2.25.0, 2.26.0]", p.notices.toString());
    }

    @Test
    public void withoutConsentTheVersionIsNotLost() {
        FakePhone p = phone("2.25.0");
        p.allowed = false;
        assertEquals(UpdateNotice.Result.BLOCKED, UpdateNotice.check(p));
        assertEquals("", p.told);
        p.allowed = true;
        p.shows = false; // Android refused at the last moment
        assertEquals(UpdateNotice.Result.BLOCKED, UpdateNotice.check(p));
        assertEquals("", p.told);
        p.shows = true;
        assertEquals(UpdateNotice.Result.TOLD, UpdateNotice.check(p));
    }

    @Test
    public void silentWhileTheAppIsOnScreenAndToldLater() {
        FakePhone p = phone("2.25.0");
        p.inUse = true;
        assertEquals(UpdateNotice.Result.IN_APP, UpdateNotice.check(p));
        assertTrue(p.notices.isEmpty());
        assertEquals("", p.told);
        p.inUse = false;
        assertEquals(UpdateNotice.Result.TOLD, UpdateNotice.check(p));
    }

    @Test
    public void laterOrUpdateInTheAppMeansTheUserKnows() {
        FakePhone p = phone("2.25.0");
        p.remember("2.25.0");
        assertEquals(UpdateNotice.Result.ALREADY_TOLD, UpdateNotice.check(p));
        assertTrue(p.notices.isEmpty());
    }

    @Test
    public void switchedOffAsksNobodyAndTakesTheNotificationAway() {
        FakePhone p = phone("2.25.0");
        p.wanted = false;
        assertEquals(UpdateNotice.Result.SWITCHED_OFF, UpdateNotice.check(p));
        assertEquals(0, p.asked);
        assertEquals(1, p.cleared);
        assertTrue(p.notices.isEmpty());
    }

    @Test
    public void offlineIsSilentButAnEarlierFindStillCounts() {
        FakePhone p = phone("2.25.0");
        p.online = false;
        assertEquals(UpdateNotice.Result.FAILED, UpdateNotice.check(p));
        assertTrue(p.notices.isEmpty());
        assertEquals("", p.told);
        p.found = "2.25.0"; // found before the internet went away, not announced yet
        assertEquals(UpdateNotice.Result.TOLD, UpdateNotice.check(p));
    }

    @Test
    public void theNotificationGoesAwayAfterTheUpdate() {
        FakePhone p = phone("2.25.0");
        UpdateNotice.check(p);
        assertEquals(0, p.cleared);
        p.github = "";
        assertEquals(UpdateNotice.Result.UP_TO_DATE, UpdateNotice.check(p));
        assertEquals(1, p.cleared);
    }

    // ---- the text ----

    private static JSONArray changes(String... versionAndNotes) throws Exception {
        JSONArray a = new JSONArray();
        for (int i = 0; i < versionAndNotes.length; i += 2) {
            a.put(new JSONObject().put("version", versionAndNotes[i]).put("notes", versionAndNotes[i + 1]));
        }
        return a;
    }

    @Test
    public void oneVersionIsAPlainList() throws Exception {
        JSONArray c = changes("2.25.0", "- **Kot / Cat** - miauczy. / Meows.\n- Reszta. / The rest.");
        assertEquals("• Kot - miauczy.\n• Reszta.", UpdateNotice.summary(c, false, 1000));
        assertEquals("• Cat - Meows.\n• The rest.", UpdateNotice.summary(c, true, 1000));
    }

    @Test
    public void skippedVersionsHaveTheirOwnHeadings() throws Exception {
        JSONArray c = changes("2.26.0", "- b", "2.25.1", "", "2.25.0", "- a1\n- a2");
        assertEquals("Wersja 2.26.0\n• b\nWersja 2.25.0\n• a1\n• a2", UpdateNotice.summary(c, false, 1000));
        assertEquals("Version 2.26.0\n• b\nVersion 2.25.0\n• a1\n• a2", UpdateNotice.summary(c, true, 1000));
    }

    @Test
    public void aLongListEndsOnAWholeItemWithTheNumberOfTheRest() throws Exception {
        StringBuilder notes = new StringBuilder();
        for (int i = 0; i < 30; i++) notes.append("- zmiana numer ").append(i).append('\n');
        JSONArray c = changes("2.25.0", notes.toString());
        for (int max = 60; max < 700; max++) {
            String text = UpdateNotice.summary(c, false, max);
            assertTrue(max + ": " + text, text.length() <= max);
            String[] lines = text.split("\n");
            for (int i = 0; i < lines.length - 1; i++) assertEquals("• zmiana numer " + i, lines[i]);
            int left = 30 - (lines.length - 1);
            if (lines.length < 30) assertEquals(UpdateNotice.more(left, false), lines[lines.length - 1]);
        }
        assertEquals(30, UpdateNotice.summary(c, false, 5000).split("\n").length);
    }

    @Test
    public void aListThatFitsExactlyIsNotCut() throws Exception {
        assertEquals("• aaa\n• bbb", UpdateNotice.summary(changes("2.25.0", "- aaa\n- bbb"), false, 11));
    }

    @Test
    public void oneEndlessItemIsCutWithoutBreakingAnEmoji() throws Exception {
        StringBuilder cats = new StringBuilder("- ");
        for (int i = 0; i < 100; i++) cats.append("😼");
        for (int max = 40; max < 44; max++) {
            String text = UpdateNotice.summary(changes("2.25.0", cats.toString()), false, max);
            assertTrue(text.length() <= max);
            assertTrue(text.endsWith("😼…"));
        }
    }

    @Test
    public void noNotesNoList() throws Exception {
        assertEquals("", UpdateNotice.summary(changes("2.25.0", "## Szpila 2.25\n\n"), false, 1000));
        assertEquals("", UpdateNotice.summary(new JSONArray(), true, 1000));
    }

    @Test
    public void theRestIsCountedInBothLanguages() {
        assertEquals("i jeszcze 1 zmiana", UpdateNotice.more(1, false));
        assertEquals("i jeszcze 3 zmiany", UpdateNotice.more(3, false));
        assertEquals("i jeszcze 5 zmian", UpdateNotice.more(5, false));
        assertEquals("i jeszcze 12 zmian", UpdateNotice.more(12, false));
        assertEquals("i jeszcze 22 zmiany", UpdateNotice.more(22, false));
        assertEquals("and 1 more change", UpdateNotice.more(1, true));
        assertEquals("and 7 more changes", UpdateNotice.more(7, true));
    }

    /** The same notes must read the same in the app (notesFor in update.ts, tests/update.test.ts). */
    @Test
    public void notesReadTheSameAsInTheApp() throws Exception {
        JSONArray v = new JSONArray(new String(
            Files.readAllBytes(Paths.get("..", "..", "tests", "update-notes-vectors.json")), StandardCharsets.UTF_8));
        assertTrue(v.length() > 5);
        for (int i = 0; i < v.length(); i++) {
            JSONObject o = v.getJSONObject(i);
            String notes = o.getString("notes");
            assertEquals(notes, o.getJSONArray("pl").toString(), new JSONArray(UpdateNotice.notesFor(notes, false)).toString());
            assertEquals(notes, o.getJSONArray("en").toString(), new JSONArray(UpdateNotice.notesFor(notes, true)).toString());
        }
    }

    // ---- when it may make a sound ----

    @Test
    public void quietFromTenToEightAndInTheUsersOwnQuietHours() {
        int from = 22 * 60, to = 8 * 60;
        assertTrue(UpdateNotice.quiet(22 * 60, from, to));
        assertTrue(UpdateNotice.quiet(3 * 60, from, to));
        assertTrue(UpdateNotice.quiet(8 * 60 - 1, from, to));
        assertFalse(UpdateNotice.quiet(8 * 60, from, to));
        assertFalse(UpdateNotice.quiet(22 * 60 - 1, from, to));
        // "Cisza od - do" 21:00-10:00 in the app
        assertTrue(UpdateNotice.quiet(21 * 60, 21 * 60, 10 * 60));
        assertTrue(UpdateNotice.quiet(9 * 60, 21 * 60, 10 * 60));
        assertFalse(UpdateNotice.quiet(10 * 60, 21 * 60, 10 * 60));
    }
}
