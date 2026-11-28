export type HabitScheduleType = "daily" | "weekdays" | "timesPerWeek";

export interface HabitSchedule {
  type: HabitScheduleType;
  /** 0 = Sunday, 1 = Monday, ... 6 = Saturday. Used when type === "weekdays". */
  days?: number[];
  /** Number of completions per week. Used when type === "timesPerWeek". */
  target?: number;
}

export type HabitColor = "mint" | "coral" | "amber" | "violet" | "sky" | "rose" | "lime" | "sand";

/**
 * "build" = something to do (read, brush teeth, drink water).
 * "avoid" = something NOT to do (fast food, phone late at night). Avoid habits
 * are pessimistic: a day only counts as clean when the user confirms "nie
 * robiłem". An unconfirmed day is treated as a slip.
 */
export type HabitKind = "build" | "avoid";

/** How a build habit's daily amount is measured. */
export type GoalType = "check" | "count" | "minutes";

export interface HabitGoal {
  type: GoalType;
  /** Daily target: times (count) or minutes. Always 1 for "check". */
  target: number;
  /** How much one tap adds (e.g. 1 glass, 1000 steps, 10 minutes). */
  step?: number;
  /** Unit label for counts, e.g. "szklanek", "kroków". */
  unit?: string;
}

export type LimitPeriod = "day" | "week" | "month";

/** Allowance for an avoid habit: how many slip-days per period are OK. 0 = total ban. */
export interface HabitLimit {
  times: number;
  period: LimitPeriod;
}

export type TimeOfDay = "morning" | "midday" | "evening" | "anytime";

export interface Habit {
  id: string;
  name: string;
  icon: string; // lucide icon name
  color: HabitColor;
  schedule: HabitSchedule;
  createdAt: string; // ISO
  /** Optional per-habit reminder time, "HH:mm" local. Undefined = no reminder. */
  reminder?: string | null;
  /** Defaults to "build" for habits saved before avoid habits existed. */
  kind?: HabitKind;
  /** Daily goal for build habits. Missing = a single check per day. */
  goal?: HabitGoal;
  /**
   * Build habits: the "minimum version" for a bad day (e.g. 5 of 20 min) that keeps
   * the chain alive. Missing = automatic (a quarter of the goal), 0 = none.
   */
  minimum?: number;
  /** Allowance for avoid habits. Missing = total ban. */
  limit?: HabitLimit;
  /** Preferred part of the day - feeds the "next task" planner. */
  timeOfDay?: TimeOfDay;
  /**
   * Automatic tracking. "steps": build count habit filled from Health Connect.
   * "screen": avoid habit judged from late-night screen time (usage access).
   * "kropi": build count habit in ml, filled from the Kropi hydration app.
   * "apps": build minutes habit filled from the foreground time of `apps` (usage access).
   */
  source?: HabitSource;
  /** source "apps": packages whose foreground minutes count (e.g. com.duolingo). */
  apps?: string[];
  /** source "screen": screen use after this time ("HH:mm") counts as late. */
  lateAfter?: string;
  /** source "screen": minutes of late screen time tolerated before it's a slip. */
  lateLimit?: number;
  /**
   * source "screen": what counts as late use. "social" (default) = only social
   * media apps (an alarm, music or a podcast don't count); "screen" = any screen time.
   */
  lateBasis?: "social" | "screen";
  /**
   * Avoid habits only: "dyskretne" - never shown outside the app (notifications, lock
   * screen, widgets) and on the Today screen only below the fold. Missing = automatic:
   * on for names generally seen as sensitive (src/lib/habits/discreet.ts).
   */
  discreet?: boolean;
}

export type HabitSource = "steps" | "screen" | "kropi" | "apps";

export interface Completion {
  habitId: string;
  /** YYYY-MM-DD in local time */
  date: string;
  /**
   * Build habits: amount done that day (times or minutes). Missing = 1.
   * Avoid habits: ignored.
   */
  amount?: number;
  /** Avoid habits only: true = the user admitted the slip; otherwise the day is confirmed clean. */
  slipped?: boolean;
  /**
   * History of the day as [minuteOfDay, amountAfter] pairs (avoid habits:
   * amountAfter is 1 for clean, -1 for a slip). Lets the weekly report rewind
   * last week to the same minute. Missing on entries saved before this existed.
   */
  log?: [number, number][];
  /** Build habits: previous amounts of the day, newest last (undo stack, max UNDO_DEPTH). */
  prev?: number[];
  /** Set when the entry was judged automatically (screen time). Manual entries always win. */
  auto?: boolean;
  /**
   * source "apps": the app minutes `amount` is based on. The manual adjustment
   * is amount - appMin (can be negative); a sync moves amount with the apps and
   * keeps the adjustment (src/lib/apps.ts withAppMinutes).
   */
  appMin?: number;
  /** source "apps": the day's minutes per package (only apps with any). */
  appSplit?: Record<string, number>;
  /**
   * source "steps": the steps the chosen source (Health Connect) last reported, and the count
   * typed in by hand. The day counts the bigger one: a correction stands until the band /
   * ring catches up with more (stepsAmount).
   */
  stepsFrom?: number;
  stepsManual?: number;
}
