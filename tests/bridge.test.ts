import { beforeEach, describe, expect, test } from "bun:test";
import { addDays } from "date-fns";
import { applyPendingOps, buildState, AVOID_HEX } from "@/lib/widget/bridge";
import { useHabits } from "@/lib/habits/store";
import { todayKey } from "@/lib/habits/utils";
import { entry, habit } from "./helpers";

const today = new Date();
const water = habit(
  {
    name: "Picie wody",
    icon: "GlassWater",
    color: "sky",
    goal: { type: "count", target: 8, step: 1, unit: "szklanek" },
  },
  10,
  today,
);
const food = habit(
  { name: "Fast food", icon: "Hamburger", kind: "avoid", limit: { times: 1, period: "week" } },
  10,
  today,
);
const bed = habit(
  {
    name: "Scrollowanie w łóżku",
    icon: "Smartphone",
    kind: "avoid",
    source: "screen",
    lateAfter: "00:00",
  },
  10,
  today,
);

beforeEach(() => {
  useHabits.setState({
    habits: [water, food, bed],
    completions: [entry(water, today, { amount: 3 })],
    seeded: true,
    userName: "Ola",
  });
});

describe("widget snapshot (read by widgets + notifications)", () => {
  test("rows carry everything the native side needs", () => {
    const s = buildState();
    expect(s.v).toBe(2);
    expect(s.date).toBe(todayKey(today));
    const w = s.habits.find((r) => r.id === water.id)!;
    expect(w).toMatchObject({
      kind: "build",
      goal: "count",
      amount: 3,
      target: 8,
      step: 1,
      done: false,
      units: 8,
    });
    expect(w.unitForms).toEqual(["szklanka", "szklanki", "szklanek"]);
    expect(w.nag.length).toBeGreaterThan(5);
    expect(w.nag.join(" ")).not.toContain("{name}"); // resolved; amounts stay as {done}/{left}
    const f = s.habits.find((r) => r.id === food.id)!;
    expect(f).toMatchObject({
      kind: "avoid",
      colorHex: AVOID_HEX,
      status: "clean",
      answered: false,
      slipsLeft: 1,
    });
    const b = s.habits.find((r) => r.id === bed.id)!;
    expect(b).toMatchObject({ source: "screen", lateAfter: 0, lateLimit: 15 });
  });

  test("settings are passed in minutes", () => {
    const s = buildState();
    expect(s.settings).toMatchObject({
      quietFrom: 22 * 60,
      quietTo: 9 * 60,
      pushLimit: 3,
      taunts: true,
    });
  });

  test("the “Nowa wersja Szpili” switch reaches the background check, on by default", () => {
    expect(buildState().settings.updates).toBe(true);
    const { notifications, setNotifications } = useHabits.getState();
    setNotifications({ ...notifications, updates: false });
    expect(buildState().settings.updates).toBe(false);
    setNotifications(notifications);
  });

  test("a weekly habit carries its quota; a pause is published with the rows still there", () => {
    const gym = habit(
      { name: "Siłownia", schedule: { type: "timesPerWeek", target: 3 } },
      30,
      today,
    );
    useHabits.setState({ habits: [water, gym], completions: [] });
    expect(buildState().habits.find((r) => r.id === gym.id)).toMatchObject({
      weekTarget: 3,
      weekDone: 0,
    });
    expect(buildState().pause).toBeNull();
    useHabits.getState().startPause(3, "holiday");
    const s = buildState();
    expect(s.pause).toMatchObject({ from: todayKey(today), to: todayKey(addDays(today, 2)) });
    expect(s.habits).toHaveLength(2);
    useHabits.getState().stopPause();
    expect(buildState().pause).toBeNull();
  });
});

describe("ops from widgets and notifications", () => {
  test("absolute amounts, confirmations and legacy ops apply idempotently", () => {
    const d = todayKey(today);
    applyPendingOps([
      { habitId: water.id, date: d, amount: 5, minute: 600 },
      { habitId: water.id, date: d, amount: 5, minute: 600 },
      { habitId: food.id, date: d, status: "clean", minute: 700 },
      { habitId: "gone", date: d, amount: 1 },
    ]);
    const c = useHabits.getState().completions;
    expect(c.find((x) => x.habitId === water.id)!.amount).toBe(5);
    expect(c.find((x) => x.habitId === food.id)!.slipped).toBeUndefined();
    applyPendingOps([{ habitId: water.id, date: d, done: true }]);
    expect(useHabits.getState().completions.find((x) => x.habitId === water.id)!.amount).toBe(8);
  });

  test("an automatic screen verdict never overrides a manual answer", () => {
    const y = todayKey(addDays(today, -1));
    useHabits.getState().setAvoid(bed.id, y, "clean"); // answered by hand
    applyPendingOps([{ habitId: bed.id, date: y, status: "slip", auto: true }]);
    expect(
      useHabits.getState().completions.find((x) => x.habitId === bed.id && x.date === y)!.slipped,
    ).toBeUndefined();
  });
});
