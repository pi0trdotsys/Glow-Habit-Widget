import { beforeEach, describe, expect, test } from "bun:test";
import { applyPendingOps, buildState } from "@/lib/widget/bridge";
import { useHabits } from "@/lib/habits/store";
import { stepsAmount, stepsDay } from "@/lib/habits/steps-day";
import { todayKey } from "@/lib/habits/utils";
import { entry, habit } from "./helpers";

const today = new Date();
const key = todayKey(today);
const steps = habit(
  {
    name: "Kroki",
    source: "steps",
    goal: { type: "count", target: 8000, step: 1000, unit: "kroków" },
  },
  10,
  today,
);
const day = () =>
  useHabits.getState().completions.find((c) => c.habitId === steps.id && c.date === key);

beforeEach(() => {
  useHabits.setState({ habits: [steps], completions: [], seeded: true });
});

describe("steps typed in by hand", () => {
  test("pure: the bigger of the source and the correction counts", () => {
    expect(stepsAmount(1200, 6500)).toBe(6500);
    expect(stepsAmount(7100, 6500)).toBe(7100);
    expect(stepsAmount(300, null)).toBe(300);
    // an entry from before this existed: its amount was the source's count
    expect(stepsDay(entry(steps, today, { amount: 4000 }), {})).toEqual({
      from: 4000,
      manual: null,
    });
    expect(
      stepsDay(entry(steps, today, { amount: 4000, stepsFrom: 900, stepsManual: 4000 }), {
        manual: null,
      }),
    ).toEqual({
      from: 900,
      manual: null,
    });
  });

  test("a correction stands while the ring shows less, the ring wins once it counts more", () => {
    const s = useHabits.getState();
    s.setSteps(steps.id, key, { from: 300 });
    expect(day()?.amount).toBe(300);
    s.setSteps(steps.id, key, { manual: 6500 });
    expect(day()?.amount).toBe(6500);
    // a sync with a smaller count keeps the correction
    useHabits.getState().setSteps(steps.id, key, { from: 2000 });
    expect(day()?.amount).toBe(6500);
    expect(day()?.stepsFrom).toBe(2000);
    // the ring caught up
    useHabits.getState().setSteps(steps.id, key, { from: 7200 });
    expect(day()?.amount).toBe(7200);
    // removing the correction: the source only
    useHabits.getState().setSteps(steps.id, key, { from: 1500 });
    useHabits.getState().setSteps(steps.id, key, { manual: null });
    expect(day()?.amount).toBe(1500);
    expect(day()?.stepsManual).toBeUndefined();
  });

  test("the snapshot carries both numbers; a number typed into the push comes back as an op", () => {
    useHabits.getState().setSteps(steps.id, key, { from: 400 });
    useHabits.getState().setSteps(steps.id, key, { manual: 5000 });
    const row = buildState().habits.find((r) => r.id === steps.id) as Record<string, unknown>;
    expect(row.stepsFrom).toBe(400);
    expect(row.stepsManual).toBe(5000);
    expect(row.amount).toBe(5000);
    applyPendingOps([
      { habitId: steps.id, date: key, amount: 6100, stepsFrom: 400, stepsManual: 6100 },
    ]);
    expect(day()?.amount).toBe(6100);
    expect(day()?.stepsManual).toBe(6100);
    // a background read with more steps than the correction
    applyPendingOps([{ habitId: steps.id, date: key, amount: 8200, stepsFrom: 8200 }]);
    expect(day()?.amount).toBe(8200);
    expect(day()?.stepsManual).toBe(6100);
  });
});
