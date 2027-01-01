import { describe, expect, test } from "bun:test";
import { addDays } from "date-fns";
import { progressAt, todayProgress, yesterdayAt, yesterdayCurve } from "@/lib/habits/utils";
import { entry, habit } from "./helpers";

// Friday 2026-11-27, 14:00; yesterday = Thursday.
const NOW = new Date(2026, 10, 27, 14, 0);
const Y = addDays(NOW, -1);

describe("wczoraj o tej porze", () => {
  const water = habit(
    { name: "Woda", goal: { type: "count", target: 8, step: 1, unit: "szklanek" } },
    30,
    NOW,
  );
  const read = habit({ name: "Czytanie" }, 30, NOW);
  // yesterday: 4 glasses by 10:00, 8 by 20:00; reading at 21:00
  const done = [
    entry(water, Y, {
      amount: 8,
      log: [
        [600, 4],
        [1200, 8],
      ],
    }),
    entry(read, Y, { amount: 1, log: [[1260, 1]] }),
    entry(water, NOW, { amount: 2, log: [[540, 2]] }),
  ];

  test("yesterday as it stood at this very minute", () => {
    // 14:00 yesterday: water 4/8 (minimum 2) = 0.7 + 0.3 * 2/6 = 0.8, reading not yet -> 40%
    expect(yesterdayAt([water, read], done, NOW)).toBe(40);
    // the whole of yesterday: 100%
    expect(Math.round(progressAt([water, read], done, Y, NOW).fraction * 100)).toBe(100);
    // today now: water 2/8 = the minimum = 0.7, reading 0 -> 35%
    expect(Math.round(todayProgress([water, read], done, NOW).fraction * 1000)).toBe(350);
  });

  test("the curve for the native side: one value per 15 minutes", () => {
    const curve = yesterdayCurve([water, read], done, NOW)!;
    expect(curve).toHaveLength(97);
    expect(curve[0]).toBe(0);
    expect(curve[40]).toBe(40); // 10:00
    expect(curve[80]).toBe(50); // 20:00: water full, reading not yet
    expect(curve[84]).toBe(100); // 21:00: reading too
    expect(curve[96]).toBe(100);
    // nothing due yesterday -> no curve
    const fresh = habit({ name: "Nowe" }, 0, NOW);
    expect(yesterdayCurve([fresh], [], NOW)).toBeNull();
  });
});
