package app.lovable.glow_habit_widget;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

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
}
