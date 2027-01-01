package app.lovable.glow_habit_widget;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

/** The daily notification limit, "behind" habits, days off, and the day's percent rules. */
public class PushBudgetTest {
    private static JSONObject row(int amount, int target, int units, int start, int end) throws Exception {
        return new JSONObject().put("kind", "build").put("amount", amount).put("target", target)
            .put("step", Math.max(1, target / units)).put("units", units).put("start", start).put("end", end);
    }

    @Test
    public void theEveningRecapAlwaysKeepsItsPlace() {
        assertTrue(PushBudget.allow(3, 1, 1));   // morning sent, recap waiting: one jab fits
        assertFalse(PushBudget.allow(3, 2, 1));  // ...a second one doesn't
        assertTrue(PushBudget.allow(3, 2, 0));   // the recap itself
        assertFalse(PushBudget.allow(1, 0, 1));  // limit 1: only the recap
        assertTrue(PushBudget.allow(0, 0, 0));   // never below one
    }

    @Test
    public void onlyWhatIsReallyLateIsBehind() throws Exception {
        JSONObject read = row(0, 1, 1, 18 * 60, 18 * 60);
        assertFalse(PushBudget.behind(read, 18 * 60 + 30));
        assertTrue(PushBudget.behind(read, 19 * 60));
        assertFalse(PushBudget.behind(row(1, 1, 1, 18 * 60, 18 * 60), 22 * 60)); // done
        // 8 glasses 8:00-20:00; by 14:00 (an hour's grace) 3 are expected
        assertEquals(3, PushBudget.expectedUnits(8 * 60, 20 * 60, 8, 13 * 60));
        assertTrue(PushBudget.behind(row(2, 8, 8, 8 * 60, 20 * 60), 14 * 60));
        assertFalse(PushBudget.behind(row(3, 8, 8, 8 * 60, 20 * 60), 14 * 60));
    }

    @Test
    public void ignoredJabsEarnDaysOff() throws Exception {
        JSONArray log = new JSONArray();
        for (int o : new int[]{1, 0, 0, 0, -1}) log.put(new JSONObject().put("outcome", o));
        assertEquals(3, PushBudget.ignored(log)); // the undecided one is skipped
        assertTrue(PushBudget.resting(3, 1));
        assertFalse(PushBudget.resting(3, 2));
        assertTrue(PushBudget.resting(6, 3));
        assertFalse(PushBudget.resting(6, 4));
        assertFalse(PushBudget.resting(2, 0));
        assertEquals(0, PushBudget.ignored(log.put(new JSONObject().put("outcome", 1))));
    }

    @Test
    public void theMinimumIsWorthMostOfTheHabit() throws Exception {
        JSONObject read = row(5, 20, 4, 0, 0).put("minimum", 5);
        assertEquals(0.7f, WidgetShared.credit(read), 1e-6);
        assertEquals(0.8f, WidgetShared.credit(read.put("amount", 10)), 1e-6);
        assertEquals(1f, WidgetShared.credit(read.put("amount", 20)), 1e-6);
        assertEquals(0.5f, WidgetShared.credit(row(4, 8, 8, 0, 0)), 1e-6); // no minimum version
    }

    @Test
    public void aWeeklyHabitCountsOnlyWhenItCannotWait() throws Exception {
        JSONObject gym = row(0, 1, 1, 0, 0).put("weekTarget", 3).put("weekDone", 0);
        assertTrue(WidgetShared.optionalOn(gym, 2));   // Wednesday: 5 days for 3
        assertFalse(WidgetShared.optionalOn(gym, 4));  // Friday: 3 days for 3
        assertTrue(WidgetShared.optionalOn(gym.put("weekDone", 3), 6));
        assertTrue(WidgetShared.quotaMet(gym));
        JSONArray rows = new JSONArray().put(row(1, 1, 1, 0, 0)).put(gym);
        assertEquals(1, WidgetShared.dayRows(rows, 2).length());
        assertEquals(2, WidgetShared.dayRows(new JSONArray().put(rows.get(0)).put(gym.put("amount", 1)), 2).length());
    }

    @Test
    public void aPauseCoversItsDays() throws Exception {
        JSONObject p = new JSONObject().put("from", "2027-01-02").put("to", "2027-01-04");
        assertFalse(WidgetShared.pausedOn(p, "2027-01-01"));
        assertTrue(WidgetShared.pausedOn(p, "2027-01-04"));
        assertFalse(WidgetShared.pausedOn(p, "2027-01-05"));
        assertTrue(WidgetShared.pausedOn(p.put("to", JSONObject.NULL), "2028-01-01"));
        assertFalse(WidgetShared.pausedOn(null, "2027-01-03"));
    }
}
