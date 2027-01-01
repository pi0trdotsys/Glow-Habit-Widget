import { describe, expect, test } from "bun:test";
import { addDays, startOfWeek } from "date-fns";
import { dayWindow, indexEntries, weeklyReport } from "@/lib/habits/utils";
import type { Completion } from "@/lib/habits/types";
import { entry, habit } from "./helpers";

// Thursday 2026-10-01 20:00: this week Mon..Thu vs last week Mon..Thu 20:00
const now = new Date(2026, 9, 1, 20, 0);
const mon = startOfWeek(now, { weekStartsOn: 1 });
const lastMon = addDays(mon, -7);
const read = habit({ name: "Czytanie", goal: { type: "minutes", target: 20, step: 10 } }, 60, now);
const porn = habit({ name: "Porno", kind: "avoid" }, 60, now); // total ban
const food = habit(
  { name: "Fast food", kind: "avoid", limit: { times: 1, period: "week" } },
  60,
  now,
);

describe("forbidden habits in week vs week", () => {
  test("their own row: 1 for a clean day or a slip within the limit, 0 over it", () => {
    const d = addDays(mon, 1);
    const at = (cs: Completion[], h = porn, day = d) => dayWindow(h, indexEntries(cs), day, now);
    expect(at([])).toEqual({ score: 1, due: 1 });
    expect(at([entry(porn, d, { slipped: true })])).toEqual({ score: 0, due: 1 });
    expect(at([entry(food, d, { slipped: true })], food)).toEqual({ score: 1, due: 1 });
  });

  test("slips are counted next to the percent, never inside it", () => {
    const reading: Completion[] = [];
    for (let i = 0; i < 4; i++) {
      reading.push(entry(read, addDays(mon, i), { amount: 20 }));
      reading.push(entry(read, addDays(lastMon, i), { amount: 20 }));
    }
    const slips = [0, 1, 2].map((i) => entry(porn, addDays(mon, i), { slipped: true }));
    const r = weeklyReport([read, porn], [...reading, ...slips], now);
    expect(r.slips).toEqual({ this: 3, last: 0 });
    expect(r.thisWeek.rate).toBe(100);
    expect(r.delta).toBe(0);
  });

  test("clean forbidden habits don't lift a week with nothing done", () => {
    const many = [1, 2, 3, 4].map((i) => habit({ name: `Zakaz ${i}`, kind: "avoid" }, 60, now));
    expect(weeklyReport([read, ...many], [], now).thisWeek.rate).toBe(0);
  });

  test("with nothing but forbidden habits they are the score", () => {
    const r = weeklyReport([porn], [entry(porn, mon, { slipped: true })], now);
    expect(r.thisWeek.rate).toBe(75); // 3 of 4 days
  });
});
