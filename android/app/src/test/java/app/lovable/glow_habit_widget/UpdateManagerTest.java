package app.lovable.glow_habit_widget;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

/** The background update check (UpdateManager): which releases count and how versions compare. */
public class UpdateManagerTest {
    private static JSONObject release(String tag, String url) throws Exception {
        return new JSONObject().put("tag_name", tag).put("draft", false).put("prerelease", false)
            .put("assets", new JSONArray().put(new JSONObject().put("browser_download_url", url)));
    }

    private static final String APK =
        "https://github.com/pi0trdotsys/Glow-Habit-Widget/releases/download/v2.15.0/szpila-2.15.0.apk";

    @Test
    public void versionsCompareNumericallyLikeTheApp() {
        assertEquals(1, UpdateManager.compare("2.10.0", "2.9.3"));
        assertEquals(0, UpdateManager.compare("v2.14.0", "2.14"));
        assertEquals(-1, UpdateManager.compare("2.13.9", "2.14.0"));
        assertEquals(1, UpdateManager.compare("2.15.0", "2.14.0"));
    }

    @Test
    public void onlyRealReleasesWithOurApkAreUpdates() throws Exception {
        assertEquals("2.15.0", UpdateManager.usableVersion(release("v2.15.0", APK)));
        assertEquals("", UpdateManager.usableVersion(release("v2.15.0", APK).put("draft", true)));
        assertEquals("", UpdateManager.usableVersion(release("v2.15.0", APK).put("prerelease", true)));
        assertEquals("", UpdateManager.usableVersion(release("nightly", APK)));
        assertEquals("", UpdateManager.usableVersion(release("v2.15.0", "https://evil.example/szpila.apk")));
        assertEquals("", UpdateManager.usableVersion(null));
    }

    private static JSONObject release(String version) throws Exception {
        return release("v" + version, APK.replace("2.15.0", version)).put("body", "- " + version);
    }

    @Test
    public void everySkippedVersionIsKeptNewestFirst() throws Exception {
        JSONArray list = new JSONArray().put(release("2.9.0")).put(release("2.10.0")).put(release("2.8.0")).put(release("2.7.0"));
        JSONArray c = UpdateManager.changes(list, "2.8.0");
        assertEquals("[{\"version\":\"2.10.0\",\"notes\":\"- 2.10.0\"},{\"version\":\"2.9.0\",\"notes\":\"- 2.9.0\"}]",
            sorted(c));
        assertEquals(0, UpdateManager.changes(list, "2.10.0").length());
        assertEquals(0, UpdateManager.changes(new JSONArray(), "2.8.0").length());
    }

    @Test
    public void theNewestVersionHasAnApkButSkippedOnesNeedNot() throws Exception {
        JSONArray list = new JSONArray()
            .put(release("2.12.0").put("assets", new JSONArray()))
            .put(release("2.11.0"))
            .put(release("2.10.0").put("assets", new JSONArray()))
            .put(release("2.9.0").put("draft", true))
            .put(release("2.8.5").put("prerelease", true));
        JSONArray c = UpdateManager.changes(list, "2.8.0");
        assertEquals(2, c.length());
        assertEquals("2.11.0", c.getJSONObject(0).getString("version"));
        assertEquals("2.10.0", c.getJSONObject(1).getString("version"));
        assertEquals(0, UpdateManager.changes(new JSONArray().put(release("2.12.0").put("assets", new JSONArray())), "2.8.0").length());
    }

    @Test
    public void changesAlreadyInstalledAreDropped() throws Exception {
        JSONArray c = UpdateManager.changes(new JSONArray().put(release("2.10.0")).put(release("2.9.0")), "2.8.0");
        assertEquals(1, UpdateManager.newerThan(c, "2.9.0").length());
        assertEquals(0, UpdateManager.newerThan(c, "2.10.0").length());
    }

    @Test
    public void askedEverySixHoursAndAnHourAfterAFailure() {
        long now = 1_800_000_000_000L, hour = 3_600_000L;
        assertTrue(UpdateManager.due(0, now));
        assertFalse(UpdateManager.due(now - 5 * hour, now));
        assertTrue(UpdateManager.due(now - 6 * hour, now));
        assertTrue(UpdateManager.due(now + hour, now)); // the clock was moved back
        long failed = UpdateManager.afterFailure(now);
        assertFalse(UpdateManager.due(failed, now + hour / 2));
        assertTrue(UpdateManager.due(failed, now + hour));
    }

    /** The JSON with "version" first, whatever order the library keeps. */
    private static String sorted(JSONArray c) throws Exception {
        StringBuilder b = new StringBuilder("[");
        for (int i = 0; i < c.length(); i++) {
            JSONObject o = c.getJSONObject(i);
            assertEquals(2, o.length());
            b.append(i > 0 ? "," : "").append("{\"version\":\"").append(o.getString("version"))
                .append("\",\"notes\":\"").append(o.getString("notes")).append("\"}");
        }
        return b.append("]").toString();
    }
}
