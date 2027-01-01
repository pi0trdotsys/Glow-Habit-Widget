import { afterEach, describe, expect, test } from "bun:test";
import { addDays } from "date-fns";
import { endPause, normalizePauses, setPauses } from "@/lib/habits/pause";
import {
  creditOf,
  currentStreak,
  inDayPercent,
  planDay,
  shieldOf,
  todayKey,
  todayProgress,
  weeklyNeeded,
} from "@/lib/habits/utils";
import { entry, habit } from "./helpers";

// Wednesday 2026-12-30, 20:30.
const NOW = new Date(2026, 11, 30, 20, 30);
const pct = (...a: Parameters<typeof todayProgress>) =>
  Math.round(todayProgress(...a).fraction * 100);

describe("the day's percent", () => {
  const water = habit({ name: "Woda", goal: { type: "count", target: 8, step: 1 } }, 60, NOW);
  const read = habit({ name: "Czytanie", goal: { type: "minutes", target: 20, step: 5 } }, 60, NOW);
  const avoid = ["Fast food", "Słodycze", "Papierosy"].map((name) =>
    habit({ name, kind: "avoid" }, 60, NOW),
  );
  const done = [entry(water, NOW, { amount: 8 }), entry(read, NOW, { amount: 20 })];

  test("forbidden habits never lower it, they have their own counter", () => {
    expect(pct([water, read, ...avoid], done, NOW)).toBe(100);
    expect(shieldOf([water, ...avoid], [], NOW)).toEqual({ clean: 3, total: 3 });
    const slip = [entry(avoid[0], NOW, { slipped: true })];
    expect(shieldOf(avoid, slip, NOW)).toEqual({ clean: 2, total: 3 });
    expect(pct([water, read, ...avoid], [...done, ...slip], NOW)).toBe(100);
  });

  test("the minimum is worth 70%, growing steadily on both sides of it", () => {
    expect(creditOf(0, 20, 5)).toBe(0);
    expect(creditOf(5, 20, 5)).toBeCloseTo(0.7);
    expect(creditOf(20, 20, 5)).toBe(1);
    expect(creditOf(10, 20, 0)).toBe(0.5); // no minimum version: a plain share
    for (let a = 1; a <= 20; a++)
      expect(creditOf(a, 20, 5)).toBeGreaterThan(creditOf(a - 1, 20, 5));
  });

  test("a weekly habit counts only when done or when it can't wait any longer", () => {
    expect(weeklyNeeded(3, 0, 5)).toBe(false);
    expect(weeklyNeeded(3, 1, 2)).toBe(true);
    expect(weeklyNeeded(3, 3, 1)).toBe(false);
    const gym = habit({ name: "Siłownia", schedule: { type: "timesPerWeek", target: 3 } }, 60, NOW);
    const all = [water, read, gym];
    expect(pct(all, done, NOW)).toBe(100); // Wednesday, 5 days left for 3
    const friday = addDays(NOW, 2); // 3 days left for 3: now it has to happen
    expect(inDayPercent(gym, [], friday)).toBe(true);
    const met = [1, 2].map((i) => entry(gym, addDays(NOW, -i)));
    expect(planDay([gym], [...met, entry(gym, NOW)], addDays(NOW, 1))).toEqual([]); // quota met
    expect(inDayPercent(gym, [...met, entry(gym, NOW)], addDays(NOW, 4))).toBe(false); // Sunday, met
  });
});

describe("holiday / sick leave", () => {
  const read = habit({ name: "Czytanie" }, 60, new Date());
  afterEach(() => setPauses([]));

  test("paused days neither break a streak nor count", () => {
    const now = new Date();
    const c = [1, 2, 6, 7].map((i) => entry(read, addDays(now, -i)));
    expect(currentStreak(read, c)).toBe(2);
    setPauses([{ from: todayKey(addDays(now, -5)), to: todayKey(addDays(now, -3)), why: "sick" }]);
    expect(currentStreak(read, c)).toBe(4);
    setPauses([{ from: todayKey(now), to: null, why: "holiday" }]);
    expect(todayProgress([read], [], now).total).toBe(0);
    expect(planDay([read], [], now)).toEqual([]);
  });

  test("ending it keeps the days before; one started today disappears", () => {
    const p = { from: "2026-12-28", to: null, why: "holiday" } as const;
    expect(endPause([p], "2026-12-30", "2026-12-29")).toEqual([{ ...p, to: "2026-12-29" }]);
    expect(endPause([p], "2026-12-28", "2026-12-27")).toEqual([]);
    expect(normalizePauses([p, { from: "x" }, null])).toEqual([p]);
  });
});
