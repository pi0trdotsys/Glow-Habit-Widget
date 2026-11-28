// What the optional coach server (szpila-coach) gets for the week and for the morning forecast:
// names and percentages only, never discreet habits (the callers pass habits without them).
import { addDays } from "date-fns";
import type { Completion, Habit } from "./types";
import { amountOn, goalOf, indexEntries, isDueOn, kindOf, weeklyReport } from "./utils";
import { minimumLabel, minimumOf } from "./rescue";
import type { ForecastItem } from "./forecast";
import type { TauntLevel } from "./store";
import { isDiscreet } from "./discreet";
import { getLang } from "@/lib/i18n";

export interface WeekFacts {
  /** This week so far (the same window as the report), 0-100. */
  pct: number;
  /** Last week up to the same point, or null in the first week. */
  prev: number | null;
  /** Build habits that went best / worst this week (up to 2 each). */
  best: string[];
  worst: string[];
  /** Forbidden-habit slips over the allowance. */
  slips: number;
  /**
   * "Pamięć coacha": last week's weakest habit (what the coach pointed at) and how it went this
   * week vs then - kept days of due days. Missing in the first weeks.
   */
  focus?: { name: string; done: number; due: number; prevDone: number; prevDue: number };
}

/** The week for Sunday's comment (snapshot "week", HabitNotifier.postWeek). Pure. */
export function weekFacts(habits: Habit[], completions: Completion[], now: Date): WeekFacts {
  const base = weekCore(habits, completions, now);
  // what the coach pointed at a week ago, settled now
  const before = weekCore(habits, completions, addDays(now, -7));
  const focusName = before.worst[0];
  if (!focusName) return strip(base);
  const mine = base.report.perHabit.find((p) => p.habit.name === focusName);
  const then = before.report.perHabit.find((p) => p.habit.name === focusName);
  if (!mine || !then || mine.dueThis <= 0) return strip(base);
  return {
    ...strip(base),
    focus: {
      name: focusName,
      done: Math.round(mine.this),
      due: Math.round(mine.dueThis),
      prevDone: Math.round(then.this),
      prevDue: Math.round(then.dueThis),
    },
  };
}

const strip = ({ report: _r, ...f }: WeekFacts & { report: unknown }): WeekFacts => f;

function weekCore(habits: Habit[], completions: Completion[], now: Date) {
  const r = weeklyReport(habits, completions, now);
  const rated = r.perHabit
    .filter((p) => kindOf(p.habit) === "build" && p.dueThis > 0 && !isDiscreet(p.habit))
    .map((p) => ({ name: p.habit.name, rate: p.this / p.dueThis }));
  const byRate = [...rated].sort((a, b) => b.rate - a.rate);
  const best = byRate.filter((h) => h.rate >= 0.6).slice(0, 2);
  const worst = [...byRate]
    .reverse()
    .filter((h) => h.rate < 0.8 && !best.includes(h))
    .slice(0, 2);
  return {
    pct: r.thisWeek.rate,
    prev: r.noBaseline ? null : r.lastWeek.rate,
    best: best.map((h) => h.name),
    worst: worst.map((h) => h.name),
    slips: r.slips.this,
    report: r,
  };
}

export interface ForecastFacts {
  kind: "forecast";
  lang: "pl" | "en";
  /** 0 = Sunday, like getDay(). */
  wd: number;
  name: string;
  level: TauntLevel;
  /** The rule-based forecast's habits and why (reason keys, worded by the server). */
  risks: { name: string; reason: string; kind: "build" | "avoid" }[];
  /** Today's habits still to do. */
  plan: string[];
  /** The riskiest habit that can take a plan B (its minimum, logged by hand) - see planBHabit. */
  planB?: { id: string; name: string; minimum: string };
}

/**
 * The habit a plan B goes to (mirrors Forecast.planB / WidgetShared.planBOk): the riskiest one
 * that is built by hand (no steps, Kropi, app minutes), not discreet, still below its minimum
 * (or its goal when it has none). Pure.
 */
export function planBHabit(
  items: ForecastItem[],
  habits: Habit[],
  completions: Completion[],
  now: Date,
): Habit | null {
  const idx = indexEntries(completions);
  for (const i of items) {
    const h = habits.find((x) => x.id === i.habitId);
    if (!h || kindOf(h) !== "build" || h.source || isDiscreet(h)) continue;
    if (amountOn(h, idx, now) < planBAmount(h)) return h;
  }
  return null;
}

/** What a plan B logs: the minimum, or the whole goal of a single check. */
export function planBAmount(h: Habit): number {
  const min = minimumOf(h);
  return min > 0 ? min : goalOf(h).target;
}

/** The morning forecast for the coach: the risky habits and today's plan. Pure. */
export function forecastFacts(
  items: ForecastItem[],
  habits: Habit[],
  now: Date,
  level: TauntLevel,
  userName: string | null,
  completions: Completion[] = [],
): ForecastFacts {
  const b = planBHabit(items, habits, completions, now);
  return {
    ...(b ? { planB: { id: b.id, name: b.name, minimum: minimumLabel(b) } } : {}),
    kind: "forecast",
    lang: getLang() === "en" ? "en" : "pl",
    wd: now.getDay(),
    name: userName ?? "",
    level,
    risks: items
      .filter((i) => {
        const h = habits.find((x) => x.id === i.habitId);
        return !h || !isDiscreet(h);
      })
      .slice(0, 3)
      .map((i) => ({ name: i.name, reason: i.reason, kind: i.kind })),
    plan: habits
      .filter((h) => !isDiscreet(h) && isDueOn(h, now) && kindOf(h) === "build")
      .map((h) => h.name)
      .slice(0, 8),
  };
}
