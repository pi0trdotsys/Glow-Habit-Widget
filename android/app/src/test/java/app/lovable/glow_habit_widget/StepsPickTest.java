package app.lovable.glow_habit_widget;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Which app the "sync the band" button opens (StepsPick.syncApp). */
public class StepsPickTest {
    private static final String RING = "com.example.ringapp";
    private static final String PHONE = "com.android.healthconnect.phone.abc123";
    private static final List<String> KNOWN = Arrays.asList(HealthSteps.MI_FITNESS, "com.google.android.apps.fitness");

    private static StepsPick.Source src(String pkg, long today, long last) {
        return new StepsPick.Source(pkg, today, last);
    }

    private static String pick(String chosen, List<StepsPick.Source> recent, String... installed) {
        Set<String> apps = new HashSet<>(Arrays.asList(installed));
        return StepsPick.syncApp(chosen, recent, KNOWN, apps::contains);
    }

    @Test
    public void aRingAppNobodyListedIsFoundByWhatItWrites() {
        // the ring wrote the most today; Mi Fitness is installed but not used
        List<StepsPick.Source> recent = Arrays.asList(src(PHONE, 3000, 900), src(RING, 7200, 800));
        assertEquals(RING, pick("auto", recent, RING, HealthSteps.MI_FITNESS));
    }

    @Test
    public void noStepsTodayYetTheMostRecentWriterWins() {
        // nothing synced today: yesterday's ring beats the older band
        List<StepsPick.Source> recent = Arrays.asList(src(HealthSteps.MI_FITNESS, 0, 100), src(RING, 0, 500));
        assertEquals(RING, pick("auto", recent, RING, HealthSteps.MI_FITNESS));
    }

    @Test
    public void theChosenSourceComesFirstAndThePhoneIsNeverOpened() {
        List<StepsPick.Source> recent = Arrays.asList(src(RING, 7200, 800));
        assertEquals(HealthSteps.MI_FITNESS, pick(HealthSteps.MI_FITNESS, recent, RING, HealthSteps.MI_FITNESS));
        // only the phone wrote: fall back to a known installed app
        assertEquals(HealthSteps.MI_FITNESS, pick("auto", Collections.singletonList(src(PHONE, 5000, 900)),
            PHONE, HealthSteps.MI_FITNESS));
        assertTrue(StepsPick.isPhone(PHONE));
        assertTrue(StepsPick.isPhone("com.google.android.apps.healthdata"));
        // nothing installed to open
        assertNull(pick("auto", Collections.singletonList(src(RING, 10, 10))));
    }

    @Test
    public void aCorrectionStandsUntilTheSourceCountsMore() throws Exception {
        assertEquals(6500, WidgetShared.stepsAmount(1200, 6500));
        assertEquals(7100, WidgetShared.stepsAmount(7100, 6500)); // the ring caught up
        assertEquals(1200, WidgetShared.stepsAmount(1200, -1));   // no correction
        // the source's count on a row: stored, or (older rows) the amount unless corrected
        assertEquals(800, WidgetShared.stepsFrom(new JSONObject().put("amount", 900).put("stepsFrom", 800)));
        assertEquals(900, WidgetShared.stepsFrom(new JSONObject().put("amount", 900)));
        assertEquals(0, WidgetShared.stepsFrom(new JSONObject().put("amount", 900).put("stepsManual", 900)));
    }

    @Test
    public void whatCountsAsANumberTypedIntoThePush() {
        assertEquals(6500, WidgetShared.parseSteps("6500"));
        assertEquals(6500, WidgetShared.parseSteps(" 6 500 kroków"));
        assertEquals(6500, WidgetShared.parseSteps("6,5k"));
        assertEquals(12000, WidgetShared.parseSteps("12k"));
        assertEquals(-1, WidgetShared.parseSteps("dużo"));
        assertEquals(-1, WidgetShared.parseSteps(null));
    }

    @Test
    public void thePushWhenStepsStandStill() {
        int noon = 12 * 60;
        assertTrue(HabitNotifier.stepsLow(0, 8000));
        assertTrue(HabitNotifier.stepsLow(500, 8000));   // under 8% of 8000 = 640
        assertFalse(HabitNotifier.stepsLow(700, 8000));
        assertTrue(HabitNotifier.stepsLow(250, 2000));   // at least 300
        assertFalse(HabitNotifier.stepsNudgeDue(11 * 60, 0, 8000, 0, 0)); // too early
        assertTrue(HabitNotifier.stepsNudgeDue(noon, 0, 8000, 0, 0));
        assertFalse(HabitNotifier.stepsNudgeDue(noon + 60, 3000, 8000, 0, 0)); // fine
        // a second one only from 18:00, 4 h after the first, and never after 21:30
        assertFalse(HabitNotifier.stepsNudgeDue(17 * 60, 0, 8000, 1, noon));
        assertTrue(HabitNotifier.stepsNudgeDue(18 * 60, 0, 8000, 1, noon));
        assertFalse(HabitNotifier.stepsNudgeDue(18 * 60, 0, 8000, 1, 15 * 60));
        assertFalse(HabitNotifier.stepsNudgeDue(19 * 60, 0, 8000, 2, noon));
        assertFalse(HabitNotifier.stepsNudgeDue(21 * 60 + 40, 0, 8000, 0, 0));
    }

    @Test
    public void whatATapOnTheQuickSettingsTileDoes() throws Exception {
        assertEquals("log", QuickTileService.actionFor(new JSONObject().put("kind", "build").put("name", "Czytanie")));
        assertEquals("steps", QuickTileService.actionFor(new JSONObject().put("kind", "build").put("source", "steps")));
        assertEquals("kropi", QuickTileService.actionFor(new JSONObject().put("kind", "build").put("source", Kropi.SOURCE)));
        assertEquals("open", QuickTileService.actionFor(new JSONObject().put("kind", "avoid")));
        assertEquals("open", QuickTileService.actionFor(null));
    }
}
