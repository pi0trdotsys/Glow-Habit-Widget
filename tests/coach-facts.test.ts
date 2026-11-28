import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { addDays } from "date-fns";
import { forecastFacts, planBAmount, planBHabit, weekFacts } from "@/lib/habits/coach-facts";
import type { ForecastItem } from "@/lib/habits/forecast";
import { setLang } from "@/lib/i18n";
import { entry, habit } from "./helpers";

// Sunday 2026-11-15, 20:00 - when the week's comment goes out.
const SUNDAY = new Date(2026, 10, 15, 20, 0);

beforeEach(() => setLang("pl"));
afterAll(() => setLang("pl"));

describe("coach facts", () => {
  test("the week: percent vs last week, the best and the weakest habits", () => {
    const water = habit({ name: "Woda" }, 60, SUNDAY);
    const gym = habit({ name: "Siłownia" }, 60, SUNDAY);
    const done = [];
    // this week (Mon 9th - Sun 15th): water every day, the gym never
    for (let i = 0; i < 7; i++) done.push(entry(water, addDays(SUNDAY, -i)));
    // last week: both, every day
    for (let i = 7; i < 14; i++)
      done.push(entry(water, addDays(SUNDAY, -i)), entry(gym, addDays(SUNDAY, -i)));
    const f = weekFacts([water, gym], done, SUNDAY);
    expect(f.best).toEqual(["Woda"]);
    expect(f.worst).toEqual(["Siłownia"]);
    expect(f.prev).not.toBeNull();
    expect(f.pct).toBeLessThan(f.prev as number);
  });

  test("the first week has nothing to compare with", () => {
    const water = habit({ name: "Woda" }, 3, SUNDAY);
    const f = weekFacts([water], [entry(water, SUNDAY)], SUNDAY);
    expect(f.prev).toBeNull();
  });

  test("the forecast: risky habits and today's plan, never a discreet habit", () => {
    const gym = habit({ name: "Siłownia" }, 60, SUNDAY);
    const secret = habit({ name: "Coś wstydliwego", kind: "avoid", discreet: true }, 60, SUNDAY);
    const sweets = habit({ name: "Słodycze", kind: "avoid" }, 60, SUNDAY);
    const item = (
      h: typeof gym,
      kind: "build" | "avoid",
      reason: ForecastItem["reason"],
    ): ForecastItem => ({
      habitId: h.id,
      name: h.name,
      kind,
      p: 0.6,
      pct: 60,
      base: 0.3,
      reason,
      text: "",
    });
    const f = forecastFacts(
      [item(gym, "build", "sleep"), item(secret, "avoid", "rescue"), item(sweets, "avoid", "wd")],
      [gym, secret, sweets],
      SUNDAY,
      "hard",
      "Piotr",
    );
    expect(f.kind).toBe("forecast");
    expect(f.wd).toBe(0);
    expect(f.risks.map((r) => r.name)).toEqual(["Siłownia", "Słodycze"]);
    expect(f.plan).toEqual(["Siłownia"]);
    expect(JSON.stringify(f)).not.toContain("wstydliw");
  });

  test("pamięć coacha: last week's weakest habit, settled this week", () => {
    const water = habit({ name: "Woda" }, 60, SUNDAY);
    const gym = habit({ name: "Siłownia" }, 60, SUNDAY);
    const done = [];
    // last week (2-8 Nov): water daily, the gym never -> the coach pointed at the gym
    for (let i = 7; i < 14; i++) done.push(entry(water, addDays(SUNDAY, -i)));
    // this week: water daily, the gym on 3 days
    for (let i = 0; i < 7; i++) done.push(entry(water, addDays(SUNDAY, -i)));
    for (const i of [1, 3, 5]) done.push(entry(gym, addDays(SUNDAY, -i)));
    const f = weekFacts([water, gym], done, SUNDAY);
    expect(f.focus?.name).toBe("Siłownia");
    expect(f.focus?.done).toBe(3);
    expect(f.focus?.prevDone).toBe(0);
    expect(f.focus?.due).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(f)).not.toContain("perHabit"); // no report object in the snapshot
  });

  test("plan B: the riskiest habit done by hand, its minimum", () => {
    const steps = habit(
      { name: "Kroki", source: "steps", goal: { type: "count", target: 8000, step: 1000 } },
      60,
      SUNDAY,
    );
    const read = habit(
      { name: "Czytanie", goal: { type: "minutes", target: 20, step: 5 } },
      60,
      SUNDAY,
    );
    const gym = habit({ name: "Siłownia" }, 60, SUNDAY);
    const item = (h: typeof gym): ForecastItem => ({
      habitId: h.id,
      name: h.name,
      kind: "build",
      p: 0.7,
      pct: 70,
      base: 0.3,
      reason: "sleep",
      text: "",
    });
    const items = [item(steps), item(read), item(gym)];
    const b = planBHabit(items, [steps, read, gym], [], SUNDAY);
    expect(b?.name).toBe("Czytanie");
    expect(planBAmount(read)).toBe(5);
    expect(planBAmount(gym)).toBe(1); // a single check: the whole goal
    const f = forecastFacts(items, [steps, read, gym], SUNDAY, "hard", "Piotr", []);
    expect(f.planB).toEqual({ id: read.id, name: "Czytanie", minimum: "5 min" });
    // the minimum already done today: plan B moves on to the gym
    expect(
      planBHabit(items, [steps, read, gym], [entry(read, SUNDAY, { amount: 5 })], SUNDAY)?.name,
    ).toBe("Siłownia");
  });
});

describe("sleep from Health Connect", () => {
  test("short nights vs the next day from the sleep log alone (no night bills)", async () => {
    const { sleepInsights } = await import("@/lib/habits/insights");
    const gym = habit({ name: "Siłownia" }, 90, SUNDAY);
    const log: Record<string, { start: number; end: number; minutes: number; source: string }> = {};
    const done = [];
    for (let i = 1; i <= 40; i++) {
      const night = addDays(SUNDAY, -i - 1);
      const short = i % 2 === 0;
      const key = `${night.getFullYear()}-${String(night.getMonth() + 1).padStart(2, "0")}-${String(night.getDate()).padStart(2, "0")}`;
      log[key] = {
        start: 60,
        end: short ? 330 : 480,
        minutes: short ? 270 : 420,
        source: "com.example.ring",
      };
      // after a short night the gym falls through, after a good one it happens
      if (!short) done.push(entry(gym, addDays(night, 1)));
    }
    const out = sleepInsights([gym], done, {}, 60, SUNDAY, log);
    expect(out.some((i) => i.causeId === "sleep-short" && i.effectId === gym.id)).toBe(true);
    // without the log there's nothing to say
    expect(sleepInsights([gym], done, {}, 60, SUNDAY)).toEqual([]);
  });
});
