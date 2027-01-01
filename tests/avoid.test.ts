import { describe, expect, test } from "bun:test";
import { addDays } from "date-fns";
import {
  avoidStatus,
  countsOn,
  dayScore,
  isDueOn,
  slipsInPeriod,
  todayProgress,
} from "@/lib/habits/utils";
import { WED_1540, entry, habit } from "./helpers";

describe("forbidden habits", () => {
  const now = WED_1540;
  const ff = habit(
    { name: "Fast food", kind: "avoid", limit: { times: 1, period: "week" } },
    30,
    now,
  );

  test("every day is clean until a slip is reported", () => {
    const y = addDays(now, -1);
    expect(avoidStatus(ff, [], y, now)).toBe("clean");
    expect(avoidStatus(ff, [], now, now)).toBe("clean");
    expect(avoidStatus(ff, [entry(ff, y)], y, now)).toBe("clean");
    expect(avoidStatus(ff, [entry(ff, y, { slipped: true })], y, now)).toBe("slip");
    // rewound to a minute before the slip was reported: still clean
    const late = [entry(ff, y, { slipped: true, log: [[1200, -1]] })];
    expect(avoidStatus(ff, late, y, now, 600)).toBe("clean");
    expect(avoidStatus(ff, late, y, now, 1200)).toBe("slip");
  });

  test("the weekly allowance forgives the first slip only", () => {
    // Mon slip #1, Tue clean, today slip #2
    const c = [entry(ff, addDays(now, -2), { slipped: true }), entry(ff, now, { slipped: true })];
    expect(slipsInPeriod(ff, c, now, now)).toBe(2);
    expect(dayScore(ff, c, addDays(now, -2), now)).toBe(1); // within the allowance
    expect(dayScore(ff, c, now, now)).toBe(0); // over the limit
  });

  test("days before the habit existed are never slips", () => {
    const fresh = habit({ name: "Słodycze", kind: "avoid" }, 0, now);
    expect(slipsInPeriod(fresh, [], now, now)).toBe(0);
  });

  test("screen-judged habits are never pre-decided: undecided nights don't count at all", () => {
    const phone = habit({ name: "Scrollowanie w łóżku", kind: "avoid", source: "screen" }, 30, now);
    // today and even past days without a verdict stay undecided - not done, not a slip
    expect(avoidStatus(phone, [], now, now)).toBe("pending");
    expect(avoidStatus(phone, [], addDays(now, -3), now)).toBe("pending");
    expect(countsOn(phone, [], now, now)).toBe(false);
    expect(slipsInPeriod(phone, [], now, now)).toBe(0);
    // only forbidden habits tracked: they are the score, without the undecided night
    expect(todayProgress([phone, ff], [], now)).toEqual({ done: 1, total: 1, fraction: 1 });
    // once the screen time decides, it counts like any other day
    const decided = [entry(phone, now, { slipped: true, auto: true })];
    expect(countsOn(phone, decided, now, now)).toBe(true);
    expect(dayScore(phone, decided, now, now)).toBe(0);
    expect(todayProgress([phone], [entry(phone, now, { auto: true })], now).done).toBe(1);
  });
});

describe("creation day", () => {
  test("the creation day uses the local date, not UTC", () => {
    const justAfterMidnight = new Date(2026, 8, 22, 0, 20); // UTC is still the 21st
    const h = {
      ...habit({ name: "Słodycze", kind: "avoid" }),
      createdAt: justAfterMidnight.toISOString(),
    };
    expect(isDueOn(h, addDays(justAfterMidnight, -1))).toBe(false);
    expect(isDueOn(h, justAfterMidnight)).toBe(true);
  });
});
