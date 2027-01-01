import { addDays, differenceInCalendarDays, parseISO, startOfMonth, startOfWeek } from "date-fns";
import { isPausedKey } from "./pause";
import type {
  Completion,
  Habit,
  HabitGoal,
  HabitKind,
  HabitLimit,
  LimitPeriod,
  TimeOfDay,
} from "./types";
import { intlLocale, isEn, L, pick } from "@/lib/i18n";

/** Local calendar day "yyyy-MM-dd". Hand-rolled: it runs in every hot loop (date-fns format is ~20x slower). */
export function todayKey(d: Date = new Date()): string {
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return `${d.getFullYear()}-${m < 10 ? "0" : ""}${m}-${day < 10 ? "0" : ""}${day}`;
}

/** Minutes since local midnight. */
export function minuteOfDay(d: Date = new Date()): number {
  return d.getHours() * 60 + d.getMinutes();
}

export function formatMinute(m: number): string {
  const h = Math.floor(m / 60) % 24;
  const mm = Math.round(m % 60);
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

/** Polish plural: plural(5, "dzień", "dni", "dni"). */
export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n);
  if (a === 1) return one;
  const d = a % 10;
  const dd = a % 100;
  if (d >= 2 && d <= 4 && !(dd >= 12 && dd <= 14)) return few;
  return many;
}

/** English plural: enPlural(3, "day", "days"). */
function enPlural(n: number, one: string, many: string): string {
  return Math.abs(n) === 1 ? one : many;
}

/** "3 dni" / "3 days". */
export const daysLabel = (n: number) =>
  isEn() ? `${n} ${enPlural(n, "day", "days")}` : `${n} ${plural(n, "dzień", "dni", "dni")}`;

/** "2 razy" / "twice". */
export const timesLabel = (n: number) => {
  if (!isEn()) return `${n} ${plural(n, "raz", "razy", "razy")}`;
  if (n === 1) return "once";
  if (n === 2) return "twice";
  return `${n} times`;
};

// ---------------------------------------------------------------------------
// Habit shape helpers (older saves lack kind/goal/limit)
// ---------------------------------------------------------------------------

export function kindOf(h: Habit): HabitKind {
  return h.kind ?? "build";
}

export function goalOf(h: Habit): Required<Omit<HabitGoal, "unit">> & { unit?: string } {
  const g = h.goal;
  if (!g || g.type === "check") return { type: "check", target: 1, step: 1 };
  const target = Math.max(1, Math.round(g.target || 1));
  const step = Math.max(1, Math.round(g.step || (g.type === "minutes" ? Math.min(10, target) : 1)));
  return { type: g.type, target, step, unit: g.unit };
}

/** Minimum version of a build habit (0 = none: avoid habits, single checks, target 1). */
export function minimumOf(h: Habit): number {
  if (kindOf(h) === "avoid") return 0;
  const g = goalOf(h);
  if (g.type === "check" || g.target <= 1) return 0;
  if (h.minimum != null) return h.minimum > 0 ? Math.min(Math.round(h.minimum), g.target) : 0;
  return autoMinimum(g.type, g.target, g.step);
}

/** A quarter of the goal: minutes rounded up to 5, counts up to whole steps. */
export function autoMinimum(type: "count" | "minutes", target: number, step: number): number {
  if (target <= 1) return 0;
  const quarter = target / 4;
  let m =
    type === "minutes"
      ? Math.max(5, Math.ceil(quarter / 5) * 5)
      : step > 1 && step < target
        ? Math.max(step, Math.ceil(quarter / step) * step)
        : Math.max(1, Math.ceil(quarter));
  if (m >= target) m = type === "minutes" ? Math.max(1, Math.floor(target / 2)) : 0;
  return m;
}

/** Avoid habit judged automatically from late-night screen time (see src/lib/sensors.ts). */
export function isAutoScreen(h: Habit): boolean {
  return kindOf(h) === "avoid" && h.source === "screen";
}

export function limitOf(h: Habit): HabitLimit {
  return h.limit ?? { times: 0, period: "week" };
}

/** Polish forms [1, 2-4, 5+] of common units, found by any of their forms. */
const UNIT_FORMS: [string, string, string][] = [
  ["raz", "razy", "razy"],
  ["szklanka", "szklanki", "szklanek"],
  ["krok", "kroki", "kroków"],
  ["strona", "strony", "stron"],
  ["minuta", "minuty", "minut"],
  ["godzina", "godziny", "godzin"],
  ["litr", "litry", "litrów"],
  ["tabletka", "tabletki", "tabletek"],
  ["kapsułka", "kapsułki", "kapsułek"],
  ["pompka", "pompki", "pompek"],
  ["przysiad", "przysiady", "przysiadów"],
  ["powtórzenie", "powtórzenia", "powtórzeń"],
  ["seria", "serie", "serii"],
  ["słowo", "słowa", "słów"],
  ["lekcja", "lekcje", "lekcji"],
  ["kawa", "kawy", "kaw"],
  ["owoc", "owoce", "owoców"],
  ["porcja", "porcje", "porcji"],
  ["słówko", "słówka", "słówek"],
  ["zadanie", "zadania", "zadań"],
];

/**
 * English units as [singular, plural, plural] - the same [1, 2-4, 5+] shape as
 * the Polish table, so the Polish plural rule (and the native widgets) pick
 * the right English form too (1 -> singular, anything else -> plural).
 */
const UNIT_FORMS_EN: [string, string, string][] = [
  ["time", "times", "times"],
  ["glass", "glasses", "glasses"],
  ["step", "steps", "steps"],
  ["page", "pages", "pages"],
  ["minute", "minutes", "minutes"],
  ["hour", "hours", "hours"],
  ["liter", "liters", "liters"],
  ["litre", "litres", "litres"],
  ["pill", "pills", "pills"],
  ["capsule", "capsules", "capsules"],
  ["push-up", "push-ups", "push-ups"],
  ["squat", "squats", "squats"],
  ["rep", "reps", "reps"],
  ["set", "sets", "sets"],
  ["word", "words", "words"],
  ["lesson", "lessons", "lessons"],
  ["coffee", "coffees", "coffees"],
  ["fruit", "fruits", "fruits"],
  ["serving", "servings", "servings"],
  ["task", "tasks", "tasks"],
  ["cup", "cups", "cups"],
  ["km", "km", "km"],
];

/**
 * [1, 2-4, 5+] forms of a count unit, found by any of their forms. Units keep
 * their own language (Polish habits have Polish units, English ones English
 * units - see seed-names.ts); unknown units stay as typed, except that in
 * English a plain "laps"-style word gets its singular by dropping the "s".
 */
export function unitForms(unit: string | undefined): [string, string, string] {
  const u = unit?.trim() ?? "";
  if (!u) return isEn() ? UNIT_FORMS_EN[0] : UNIT_FORMS[0];
  const low = u.toLowerCase();
  const known =
    UNIT_FORMS.find((f) => f.includes(low)) ?? UNIT_FORMS_EN.find((f) => f.includes(low));
  if (known) return known;
  if (isEn() && /^[a-z-]*[a-rt-z]s$/i.test(u)) return [u.slice(0, -1), u, u];
  return [u, u, u];
}

export function unitLabel(h: Habit, n: number): string {
  const g = goalOf(h);
  if (g.type === "minutes") return "min";
  if (g.type === "count") return plural(n, ...unitForms(g.unit));
  return "";
}

/** "3/8 szklanek", "20/30 min", "" for single checks. */
export function amountText(h: Habit, amount: number): string {
  const g = goalOf(h);
  if (g.type === "check") return "";
  return `${fmtNum(amount)}/${fmtNum(g.target)} ${unitLabel(h, g.target)}`;
}

/** Big numbers grouped ("12 000" / "12,000"); decimal comma in Polish, dot in English. */
export function fmtNum(n: number): string {
  if (n >= 10000) return n.toLocaleString(intlLocale());
  const s = String(n);
  return isEn() ? s : s.replace(".", ",");
}

export function scheduleLabel(h: Habit): string {
  const s = h.schedule;
  const daily = L("Codziennie", "Every day");
  if (s.type === "daily") return daily;
  if (s.type === "weekdays") {
    const n = s.days?.length ?? 0;
    if (n === 7) return daily;
    return isEn()
      ? `${daysLabel(n)} a week`
      : `${n} ${plural(n, "dzień", "dni", "dni")} w tygodniu`;
  }
  return `${timesLabel(s.target ?? 1)} ${L("w tygodniu", "a week")}`;
}

export function limitLabel(l: HabitLimit): string {
  if (l.times <= 0) return L("Całkowity zakaz", "Total ban");
  const per =
    l.period === "day"
      ? L("dziennie", "a day")
      : l.period === "week"
        ? L("w tygodniu", "a week")
        : L("w miesiącu", "a month");
  return `Max ${timesLabel(l.times)} ${per}`;
}

export function goalLabel(h: Habit): string {
  if (kindOf(h) === "avoid") return limitLabel(limitOf(h));
  const g = goalOf(h);
  if (g.type === "check") return L("Raz dziennie", "Once a day");
  const perDay = L("dziennie", "a day");
  if (g.type === "minutes") return `${g.target} min ${perDay}`;
  return `${fmtNum(g.target)} ${unitLabel(h, g.target)} ${perDay}`;
}

// ---------------------------------------------------------------------------
// Entries
// ---------------------------------------------------------------------------

export type EntryIndex = Map<string, Completion>;

/** Index completions by `${habitId}|${date}` for O(1) lookups in hot loops. */
export function indexEntries(completions: Completion[]): EntryIndex {
  const m: EntryIndex = new Map();
  for (const c of completions) m.set(`${c.habitId}|${c.date}`, c);
  return m;
}

function entryOf(
  idx: EntryIndex | Completion[],
  habitId: string,
  key: string,
): Completion | undefined {
  if (idx instanceof Map) return idx.get(`${habitId}|${key}`);
  return idx.find((c) => c.habitId === habitId && c.date === key);
}

/** Local calendar day the habit was created (createdAt is UTC ISO). */
export function createdKey(h: Habit): string {
  return h.createdAt ? todayKey(new Date(h.createdAt)) : "0000-00-00";
}

export function isDueOn(habit: Habit, date: Date): boolean {
  // A habit isn't due before the day it was created - otherwise avoid habits
  // would retroactively rack up "slips" and weekly comparisons would be skewed.
  if (habit.createdAt && todayKey(date) < createdKey(habit)) return false;
  // Holiday / sick days are off the record.
  if (isPausedKey(todayKey(date))) return false;
  return scheduledOn(habit, date);
}

/** The schedule alone: no creation day, no pause (the native snapshot, which checks the pause itself). */
export function scheduledOn(habit: Habit, date: Date): boolean {
  const s = habit.schedule;
  if (s.type === "daily") return true;
  if (s.type === "weekdays") {
    const days = s.days ?? [1, 2, 3, 4, 5];
    return days.includes(date.getDay());
  }
  // timesPerWeek - always "due" (user picks any day), tile shows weekly target
  return true;
}

/**
 * Amount logged for a build habit at a given point of the day. With `cutoffMin`
 * the amount is rewound to what it was at that minute (using the entry's log),
 * so this week can be compared to "the same moment last week".
 */
export function amountOn(
  h: Habit,
  idx: EntryIndex | Completion[],
  date: Date,
  cutoffMin?: number,
): number {
  const e = entryOf(idx, h.id, todayKey(date));
  if (!e) return 0;
  const full = e.amount ?? 1;
  if (cutoffMin == null || !e.log?.length) return full;
  let v = 0;
  for (const [m, a] of e.log) if (m <= cutoffMin) v = a;
  return v;
}

export type AvoidStatus = "clean" | "slip" | "pending";

/**
 * Avoid habit status for a day: clean unless a slip was reported - no daily confirming.
 * Screen-judged habits are the exception: they stay "pending" (undecided, not counted) until
 * the night's screen time decides. Mirrored by WidgetShared.avoidStatus (Java).
 */
export function avoidStatus(
  h: Habit,
  idx: EntryIndex | Completion[],
  date: Date,
  _now: Date = new Date(),
  cutoffMin?: number,
): AvoidStatus {
  const e = entryOf(idx, h.id, todayKey(date));
  const answered =
    !!e && (cutoffMin == null || !e.log?.length || e.log.some(([m]) => m <= cutoffMin));
  if (!answered) return isAutoScreen(h) ? "pending" : "clean";
  return e!.slipped ? "slip" : "clean";
}

/** The day was answered by hand or by the screen time (not just clean by default). */
export function avoidAnswered(h: Habit, idx: EntryIndex | Completion[], date: Date): boolean {
  return entryOf(idx, h.id, todayKey(date)) != null;
}

function periodStart(date: Date, period: LimitPeriod): Date {
  if (period === "day") return date;
  if (period === "week") return startOfWeek(date, { weekStartsOn: 1 });
  return startOfMonth(date);
}

/** Slip-days in the avoid habit's limit period, up to and including `date`. */
export function slipsInPeriod(
  h: Habit,
  idx: EntryIndex | Completion[],
  date: Date,
  now: Date = new Date(),
): number {
  const l = limitOf(h);
  let cursor = periodStart(date, l.period);
  let n = 0;
  while (todayKey(cursor) <= todayKey(date)) {
    if (isDueOn(h, cursor) && avoidStatus(h, idx, cursor, now) === "slip") n++;
    cursor = addDays(cursor, 1);
  }
  return n;
}

/** Remaining allowed slips in the current period (0 = none left). */
export function slipsLeft(
  h: Habit,
  idx: EntryIndex | Completion[],
  now: Date = new Date(),
): number {
  return Math.max(0, limitOf(h).times - slipsInPeriod(h, idx, now, now));
}

/**
 * Score for one habit on one day, 0..1.
 * Build: fraction of the daily goal. Avoid: 1 when clean, or when the slip fits
 * within the allowance; 0 otherwise (and 0 while still pending).
 */
export function dayScore(
  h: Habit,
  idx: EntryIndex | Completion[],
  date: Date,
  now: Date = new Date(),
  cutoffMin?: number,
): number {
  if (kindOf(h) === "avoid") {
    const st = avoidStatus(h, idx, date, now, cutoffMin);
    if (st === "clean") return 1;
    if (st === "pending") return 0;
    return slipsInPeriod(h, idx, date, now) <= limitOf(h).times ? 1 : 0;
  }
  const g = goalOf(h);
  return Math.min(1, amountOn(h, idx, date, cutoffMin) / g.target);
}

/** What reaching the minimum version is worth in the day's percent. */
export const MIN_CREDIT = 0.7;

/**
 * A build habit's share of the day's percent, 0..1. With a minimum version the way there earns
 * up to MIN_CREDIT and the way from it to the goal the rest, so a "bad day" version counts as
 * most of the habit. Mirrored by WidgetShared.credit (Java).
 */
export function creditOf(amount: number, target: number, minimum: number): number {
  if (amount >= target) return 1;
  if (amount <= 0) return 0;
  if (minimum <= 0 || minimum >= target) return amount / target;
  return amount < minimum
    ? (MIN_CREDIT * amount) / minimum
    : MIN_CREDIT + ((1 - MIN_CREDIT) * (amount - minimum)) / (target - minimum);
}

export function dayCredit(
  h: Habit,
  idx: EntryIndex | Completion[],
  date: Date,
  cutoffMin?: number,
): number {
  return creditOf(amountOn(h, idx, date, cutoffMin), goalOf(h).target, minimumOf(h));
}

/**
 * "N times a week": must it happen on this day? Only when the days left in the week (this one
 * included) are all needed for the quota; until then, and once it's met, skipping is fine.
 * Mirrored by WidgetShared.optionalToday (Java).
 */
export function weeklyNeeded(target: number, doneBefore: number, daysLeft: number): boolean {
  const left = target - doneBefore;
  return left > 0 && left >= daysLeft;
}

/** Full days of `h` in the week of `date`, before `date`. */
export function weekDoneBefore(h: Habit, idx: EntryIndex | Completion[], date: Date): number {
  let n = 0;
  for (
    let d = startOfWeek(date, { weekStartsOn: 1 });
    todayKey(d) < todayKey(date);
    d = addDays(d, 1)
  ) {
    if (isDueOn(h, d) && amountOn(h, idx, d) >= goalOf(h).target) n++;
  }
  return n;
}

/** The week's quota, scaled down when part of the week is a holiday or a sick leave. */
export function weekQuota(h: Habit, date: Date): number {
  const target = h.schedule.target ?? 1;
  const monday = startOfWeek(date, { weekStartsOn: 1 });
  const paused = [0, 1, 2, 3, 4, 5, 6].filter((i) => isPausedKey(todayKey(addDays(monday, i))));
  return Math.round((target * (7 - paused.length)) / 7);
}

/**
 * Does this habit-day go into the day's percent? Habits to do only: forbidden ones have their
 * own counter (shieldOf), and an "N times a week" habit joins on the days it's done or can't
 * be put off any more.
 */
export function inDayPercent(
  h: Habit,
  idx: EntryIndex | Completion[],
  date: Date,
  cutoffMin?: number,
): boolean {
  if (kindOf(h) !== "build" || !isDueOn(h, date)) return false;
  if (h.schedule.type !== "timesPerWeek") return true;
  if (amountOn(h, idx, date, cutoffMin) >= goalOf(h).target) return true;
  const daysLeft = 7 - ((date.getDay() + 6) % 7);
  return weeklyNeeded(weekQuota(h, date), weekDoneBefore(h, idx, date), daysLeft);
}

/** "🛡️ 3/4 czysto": the day's forbidden habits, and how many stayed clean (or within the limit). */
export function shieldOf(
  habits: Habit[],
  completions: Completion[] | EntryIndex,
  date: Date = new Date(),
  now: Date = date,
): { clean: number; total: number } {
  const avoid = habits.filter((h) => kindOf(h) === "avoid" && countsOn(h, completions, date, now));
  return {
    clean: avoid.filter((h) => dayScore(h, completions, date, now) >= 1).length,
    total: avoid.length,
  };
}

/**
 * Does this habit-day count at all? Not when it isn't due, and not while a
 * screen-judged night is undecided (neither done nor missed).
 */
export function countsOn(
  h: Habit,
  idx: EntryIndex | Completion[],
  date: Date,
  now: Date = new Date(),
  cutoffMin?: number,
): boolean {
  if (!isDueOn(h, date)) return false;
  return !(isAutoScreen(h) && avoidStatus(h, idx, date, now, cutoffMin) === "pending");
}

export function isCompletedOn(
  habit: Habit,
  completions: Completion[] | EntryIndex,
  date: Date,
): boolean {
  return dayScore(habit, completions, date) >= 1;
}

/** Current consecutive-day streak counting today (or yesterday if today not done). */
export function currentStreak(habit: Habit, completions: Completion[]): number {
  const idx = indexEntries(completions);
  const now = new Date();
  let streak = 0;
  let cursor = now;
  // Grace: if today isn't done yet, count from yesterday.
  if (!isDueOn(habit, cursor) || dayScore(habit, idx, cursor, now) < 1)
    cursor = addDays(cursor, -1);
  for (let guard = 0; guard < 3650; guard++) {
    if (habit.createdAt && todayKey(cursor) < createdKey(habit)) break;
    if (!countsOn(habit, idx, cursor, now)) {
      cursor = addDays(cursor, -1);
      continue;
    }
    if (dayScore(habit, idx, cursor, now) >= 1) {
      streak += 1;
      cursor = addDays(cursor, -1);
    } else break;
  }
  return streak;
}

export function longestStreak(habit: Habit, completions: Completion[]): number {
  const idx = indexEntries(completions);
  const now = new Date();
  const first = completions
    .filter((c) => c.habitId === habit.id)
    .map((c) => c.date)
    .concat(habit.createdAt ? [createdKey(habit)] : [])
    .sort()[0];
  if (!first) return 0;
  let cursor = parseISO(first);
  let best = 0;
  let run = 0;
  while (differenceInCalendarDays(now, cursor) >= 0) {
    if (countsOn(habit, idx, cursor, now)) {
      const isToday = todayKey(cursor) === todayKey(now);
      if (dayScore(habit, idx, cursor, now) >= 1) run += 1;
      else if (!isToday) run = 0;
      best = Math.max(best, run);
    }
    cursor = addDays(cursor, 1);
  }
  return best;
}

/** Successful days this calendar week (Mon-Sun). */
export function thisWeekCount(habit: Habit, completions: Completion[]): number {
  const idx = indexEntries(completions);
  const now = new Date();
  let cursor = startOfWeek(now, { weekStartsOn: 1 });
  let n = 0;
  while (todayKey(cursor) <= todayKey(now)) {
    if (countsOn(habit, idx, cursor, now) && dayScore(habit, idx, cursor, now) >= 1) n++;
    cursor = addDays(cursor, 1);
  }
  return n;
}

export interface HeatCell {
  date: string;
  /** 0..1 fill level. */
  level: number;
  done: boolean;
  due: boolean;
  /** Avoid habits only. */
  status?: AvoidStatus;
}

/** Returns last `days` dates with completion levels for the heatmap. */
export function heatmapData(habit: Habit, completions: Completion[], days = 84): HeatCell[] {
  const idx = indexEntries(completions);
  const today = new Date();
  const out: HeatCell[] = [];
  const avoid = kindOf(habit) === "avoid";
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(today, -i);
    const due = isDueOn(habit, d);
    const level = due || !avoid ? dayScore(habit, idx, d, today) : 0;
    out.push({
      date: todayKey(d),
      level,
      done: level >= 1,
      due,
      status: avoid && due ? avoidStatus(habit, idx, d, today) : undefined,
    });
  }
  return out;
}

/** Completion rate over last N days, considering schedule. Today counts only once it's done. */
export function completionRate(habit: Habit, completions: Completion[], days = 30): number {
  const idx = indexEntries(completions);
  const today = new Date();
  let due = 0;
  let done = 0;
  for (let i = 0; i < days; i++) {
    const d = addDays(today, -i);
    if (!countsOn(habit, idx, d, today)) continue;
    const s = dayScore(habit, idx, d, today);
    if (i === 0 && s < 1) continue;
    due += 1;
    done += s;
  }
  return due === 0 ? 0 : Math.round((done / due) * 100);
}

// ---------------------------------------------------------------------------
// Week vs week - compared only up to the same point of the week
// ---------------------------------------------------------------------------

export interface WeekTotals {
  /** Sum of day scores (fractional). */
  score: number;
  /** Number of habit-days due in the window. */
  due: number;
  rate: number;
}

export interface WeekDay {
  label: string;
  /** This week's rate for that day (null = future). */
  now: number | null;
  /** Last week's rate for that day (full day, or up to the same minute for today's weekday). */
  prev: number | null;
  isToday: boolean;
}

export interface WeeklyReport {
  thisWeek: WeekTotals & { done: number };
  lastWeek: WeekTotals & { done: number };
  /** Percentage-point difference (this - last); 0 when there is nothing to compare with. */
  delta: number;
  /** Forbidden-habit slips over the allowance in the window, this week vs last. */
  slips: { this: number; last: number };
  /** No habit was due last week in the same window (e.g. the first week of use). */
  noBaseline: boolean;
  /** Label for the window, e.g. "pon-śr do 15:40". */
  windowLabel: string;
  days: WeekDay[];
  perHabit: {
    habit: Habit;
    this: number;
    last: number;
    dueThis: number;
    dueLast: number;
  }[];
}

const DAY_SHORT_PL = ["pon", "wt", "śr", "czw", "pt", "sob", "nd"];
const DAY_SHORT_EN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * One habit-day in the weekly score: value and weight ("due"). Habits to do use the same credit
 * as the day's percent. A forbidden habit's day is 1 clean / 0 over the limit - shown in its own
 * row, never mixed into the week's percent. Exported for tests.
 */
export function dayWindow(
  h: Habit,
  idx: EntryIndex,
  d: Date,
  now: Date,
  cutoffMin?: number,
): { score: number; due: number } {
  if (!countsOn(h, idx, d, now, cutoffMin)) return { score: 0, due: 0 };
  if (kindOf(h) === "avoid") return { score: dayScore(h, idx, d, now, cutoffMin), due: 1 };
  if (h.schedule.type === "timesPerWeek") {
    // Weekly quota: every done day earns a point, the quota is spread evenly.
    const target = h.schedule.target ?? 1;
    return { score: dayScore(h, idx, d, now, cutoffMin) >= 1 ? 1 : 0, due: target / 7 };
  }
  return { score: dayCredit(h, idx, d, cutoffMin), due: 1 };
}

/**
 * Compares this week (Mon -> now) against last week over the SAME window
 * (Mon -> same weekday, same minute). Early in the week you're never compared
 * to last week's finished total.
 */
export function weeklyReport(
  habits: Habit[],
  completions: Completion[],
  now: Date = new Date(),
): WeeklyReport {
  const idx = indexEntries(completions);
  const DAY_SHORT = pick(DAY_SHORT_PL, DAY_SHORT_EN);
  const startThis = startOfWeek(now, { weekStartsOn: 1 });
  const startLast = addDays(startThis, -7);
  const todayIdx = differenceInCalendarDays(now, startThis); // 0..6
  const cutoff = minuteOfDay(now);
  const lastWeekNow = addDays(now, -7);

  let sT = 0,
    dT = 0,
    sL = 0,
    dL = 0;
  const perHabit: WeeklyReport["perHabit"] = [];
  const days: WeekDay[] = [];
  // Only forbidden habits tracked: then they are the score.
  const builds = habits.filter((h) => kindOf(h) === "build");
  const scored = builds.length ? builds : habits;

  for (let i = 0; i < 7; i++) {
    let dsT = 0,
      ddT = 0,
      dsL = 0,
      ddL = 0;
    for (const h of scored) {
      const cut = i === todayIdx ? cutoff : undefined;
      if (i <= todayIdx) {
        const t = dayWindow(h, idx, addDays(startThis, i), now, cut);
        dsT += t.score;
        ddT += t.due;
      }
      const l = dayWindow(h, idx, addDays(startLast, i), lastWeekNow, cut);
      dsL += l.score;
      ddL += l.due;
    }
    if (i <= todayIdx) {
      sT += dsT;
      dT += ddT;
      sL += dsL;
      dL += ddL;
    }
    days.push({
      label: DAY_SHORT[i],
      now: i <= todayIdx && ddT > 0 ? pct(dsT, ddT) : null,
      prev: ddL > 0 ? pct(dsL, ddL) : null,
      isToday: i === todayIdx,
    });
  }

  for (const h of habits) {
    let t = 0,
      l = 0,
      dueT = 0,
      dueL = 0;
    for (let i = 0; i <= todayIdx; i++) {
      const cut = i === todayIdx ? cutoff : undefined;
      const a = dayWindow(h, idx, addDays(startThis, i), now, cut);
      const b = dayWindow(h, idx, addDays(startLast, i), lastWeekNow, cut);
      t += a.score;
      dueT += a.due;
      l += b.score;
      dueL += b.due;
    }
    perHabit.push({
      habit: h,
      this: round1(t),
      last: round1(l),
      dueThis: round1(dueT),
      dueLast: round1(dueL),
    });
  }

  const rateT = dT === 0 ? 0 : pct(sT, dT);
  const rateL = dL === 0 ? 0 : pct(sL, dL);
  // Slips over the allowance in the same window (shown next to the score).
  let slipsT = 0,
    slipsL = 0;
  for (const h of habits) {
    if (kindOf(h) !== "avoid") continue;
    for (let i = 0; i <= todayIdx; i++) {
      const cut = i === todayIdx ? cutoff : undefined;
      const over = (d: Date, at: Date) => {
        const w = dayWindow(h, idx, d, at, cut);
        return w.due > 0 && w.score < 1;
      };
      if (over(addDays(startThis, i), now)) slipsT++;
      if (over(addDays(startLast, i), lastWeekNow)) slipsL++;
    }
  }
  const until = `${L("do", "until")} ${formatMinute(cutoff)}`;
  const windowLabel =
    todayIdx === 0
      ? `${L("poniedziałek", "Monday")} ${until}`
      : `${DAY_SHORT[0]}–${DAY_SHORT[todayIdx]} ${until}`;
  return {
    thisWeek: { score: round1(sT), due: round1(dT), rate: rateT, done: round1(sT) },
    lastWeek: { score: round1(sL), due: round1(dL), rate: rateL, done: round1(sL) },
    delta: dL === 0 ? 0 : rateT - rateL,
    slips: { this: slipsT, last: slipsL },
    noBaseline: dL === 0,
    windowLabel,
    days,
    perHabit,
  };
}

/** Score as a percentage of the weight, 0..100 (penalties can't push it below 0). */
function pct(score: number, due: number): number {
  return Math.round((Math.max(0, Math.min(score, due)) / due) * 100);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

// ---------------------------------------------------------------------------
// Smart day planner - picks the next thing to do and plans the rest of the day
// ---------------------------------------------------------------------------

interface Window {
  start: number;
  end: number;
}

const TOD_WINDOW: Record<Exclude<TimeOfDay, "anytime">, Window> = {
  morning: { start: 7 * 60 + 30, end: 10 * 60 + 30 },
  midday: { start: 12 * 60, end: 16 * 60 },
  evening: { start: 19 * 60, end: 22 * 60 },
};

/** Keyword guess of a sensible time window when the user didn't pick one. */
function guessWindow(h: Habit): Window | null {
  const n = `${h.name} ${h.icon}`.toLowerCase();
  const g = goalOf(h);
  if (/z[ęe]b|tooth|brush|nitk/.test(n)) {
    return g.target >= 2
      ? { start: 7 * 60 + 30, end: 21 * 60 + 30 }
      : { start: 21 * 60 + 30, end: 21 * 60 + 30 };
  }
  if (/wod|water|droplet|glass|pij|pić/.test(n)) return { start: 8 * 60, end: 20 * 60 };
  if (/krok|step|footprint|spacer|walk/.test(n)) return { start: 9 * 60, end: 20 * 60 };
  if (/czyt|ksi[ąa]ż|read|book/.test(n)) return { start: 21 * 60, end: 21 * 60 };
  if (/program|kod|code|terminal/.test(n)) return { start: 18 * 60, end: 18 * 60 };
  if (/j[ęe]zyk|angiel|languages|duolingo/.test(n))
    return { start: 19 * 60 + 30, end: 19 * 60 + 30 };
  if (/medyt|meditat|oddech/.test(n)) return { start: 7 * 60 + 45, end: 7 * 60 + 45 };
  if (/si[łl]own|gym|trening|dumbbell|bieg|run/.test(n))
    return { start: 17 * 60 + 30, end: 17 * 60 + 30 };
  if (/witamin|suplement|pill|lek/.test(n)) return { start: 8 * 60 + 30, end: 8 * 60 + 30 };
  if (kindOf(h) === "avoid") {
    if (/telefon|phone|p[óo][źz]n|scroll|ekran/.test(n))
      return { start: 22 * 60 + 30, end: 22 * 60 + 30 };
    return { start: 21 * 60, end: 21 * 60 };
  }
  return null;
}

/** Median first-log minute over the last 3 weeks - learns when you actually do it. */
function learnedMinute(h: Habit, completions: Completion[]): number | null {
  const mins: number[] = [];
  for (const c of completions) {
    if (c.habitId !== h.id || !c.log?.length) continue;
    mins.push(c.log[0][0]);
  }
  if (mins.length < 3) return null;
  const recent = mins.slice(-21).sort((a, b) => a - b);
  return recent[Math.floor(recent.length / 2)];
}

export function habitWindow(h: Habit, completions: Completion[]): Window {
  const g = goalOf(h);
  const multi = kindOf(h) === "build" && g.type === "count" && Math.ceil(g.target / g.step) > 1;
  if (h.reminder) {
    const [hh, mm] = h.reminder.split(":").map(Number);
    const s = hh * 60 + (mm || 0);
    return multi
      ? { start: s, end: Math.max(s, Math.min(s + 12 * 60, 21 * 60)) }
      : { start: s, end: s };
  }
  if (h.timeOfDay && h.timeOfDay !== "anytime") {
    const w = TOD_WINDOW[h.timeOfDay];
    return multi ? w : { start: w.start, end: w.start };
  }
  if (!multi) {
    const learned = learnedMinute(h, completions);
    if (learned != null) return { start: learned, end: learned };
  }
  const guess = guessWindow(h);
  if (guess) return multi ? guess : { start: guess.start, end: guess.start };
  return multi ? { start: 9 * 60, end: 21 * 60 } : { start: 12 * 60, end: 12 * 60 };
}

/** Number of "taps" needed to hit the daily goal. */
export function unitsOf(h: Habit): number {
  const g = goalOf(h);
  return Math.max(1, Math.ceil(g.target / g.step));
}

/**
 * When the next unit is due. Counts are spread evenly over the window, e.g.
 * 8 glasses of water 8:00-20:00 -> one roughly every 1h40m.
 * Mirrored in WidgetShared.nextMinute (Java) - keep both in sync.
 */
export function nextUnitMinute(
  w: Window,
  units: number,
  doneUnits: number,
  nowMin?: number,
): number {
  if (units <= 1 || w.end <= w.start) return w.start;
  const at = (i: number) => Math.round(w.start + ((w.end - w.start) * i) / (units - 1));
  let i = Math.min(doneUnits, units - 1);
  // When behind, point at the latest slot that already passed (e.g. evening
  // brushing at 21:30), not the first missed one from the morning.
  if (nowMin != null) while (i < units - 1 && at(i + 1) <= nowMin) i++;
  return at(i);
}

/**
 * Ranking key - lower goes first. Overdue items come first (most overdue
 * first); a single-shot item overdue by 4h+ (e.g. missed morning brushing)
 * drops behind anything due within the hour. Multi-unit goals that fall
 * behind (water, steps) stay urgent.
 * Mirrored in WidgetShared.rankKey (Java).
 */
export function rankKey(dueMin: number, nowMin: number, avoid: boolean, multi = false): number {
  const d = dueMin - nowMin;
  if (avoid && d > 30) return 10000 + d; // confirmations only make sense near their time
  if (d < -240 && !multi) return 60 + -d / 1000;
  if (d <= 0) return d / 1000 - 1;
  return d;
}

/**
 * Rescue-day and weekly-focus habits jump to the front once they're due (or
 * overdue); later ones keep their place. Mirrored in WidgetShared.boosted (Java).
 */
export function boostKey(key: number, boost: boolean): number {
  return boost && key < 62 ? key / 1000 - 3 : key;
}

export interface PlanItem {
  habit: Habit;
  /** Suggested minute of day for the next action. */
  at: number;
  amount: number;
  /** Remaining amount to hit the goal (build) or 0 for avoid. */
  left: number;
  avoid: boolean;
  overdue: boolean;
  key: number;
}

/** Pending items for today, sorted by what to do next. */
export function planDay(
  habits: Habit[],
  completions: Completion[],
  now: Date = new Date(),
  /** Habit ids that go first when due: rescue day, weekly focus (see boostKey). */
  boost?: ReadonlySet<string>,
): PlanItem[] {
  const idx = indexEntries(completions);
  const nowMin = minuteOfDay(now);
  const out: PlanItem[] = [];
  for (const h of habits) {
    if (!isDueOn(h, now)) continue;
    // Forbidden habits are clean until a slip is reported: nothing to do about them.
    if (kindOf(h) === "avoid") continue;
    if (h.schedule.type === "timesPerWeek" && weekDoneBefore(h, idx, now) >= weekQuota(h, now))
      continue;
    const g = goalOf(h);
    const amount = amountOn(h, idx, now);
    if (amount >= g.target) continue;
    const units = unitsOf(h);
    const at = nextUnitMinute(
      habitWindow(h, completions),
      units,
      Math.floor(amount / g.step),
      nowMin,
    );
    out.push({
      habit: h,
      at,
      amount,
      left: g.target - amount,
      avoid: false,
      overdue: at <= nowMin,
      key: boostKey(rankKey(at, nowMin, false, units > 1), !!boost?.has(h.id)),
    });
  }
  return out.sort((a, b) => a.key - b.key);
}

export interface TodayProgress {
  done: number;
  total: number;
  /** 0..1 including partial progress of count/minute goals. */
  fraction: number;
}

export function todayProgress(
  habits: Habit[],
  completions: Completion[],
  now: Date = new Date(),
): TodayProgress {
  return progressAt(habits, completions, now, now);
}

/**
 * A day's progress as it stood at minute `cutoffMin` of that day (none = as it is now): the
 * habits to do that count that day (inDayPercent), each by its credit (dayCredit). The one rule
 * for the header, the live notification, the widgets and the history (WidgetShared.dayRows and
 * credit mirror it). With nothing but forbidden habits, those are the score.
 */
export function progressAt(
  habits: Habit[],
  completions: Completion[] | EntryIndex,
  date: Date,
  now: Date = new Date(),
  cutoffMin?: number,
): TodayProgress {
  const idx = completions instanceof Map ? completions : indexEntries(completions);
  const builds = habits.some((h) => kindOf(h) === "build");
  let done = 0;
  let total = 0;
  let sum = 0;
  for (const h of habits) {
    const counts = builds
      ? inDayPercent(h, idx, date, cutoffMin)
      : countsOn(h, idx, date, now, cutoffMin);
    if (!counts) continue;
    total++;
    const s = builds ? dayCredit(h, idx, date, cutoffMin) : dayScore(h, idx, date, now, cutoffMin);
    sum += s;
    if (s >= 1) done++;
  }
  return { done, total, fraction: total ? sum / total : 0 };
}

/** Yesterday at this very minute, 0-100, or null when nothing counted yesterday. */
export function yesterdayAt(
  habits: Habit[],
  completions: Completion[],
  now: Date = new Date(),
): number | null {
  const p = progressAt(habits, completions, addDays(now, -1), now, minuteOfDay(now));
  return p.total ? Math.round(p.fraction * 100) : null;
}

/** Slots of the yesterday curve (YESTERDAY_SLOT minutes each, 0..1440). */
export const YESTERDAY_SLOT = 15;

/**
 * Yesterday's progress (0-100) every YESTERDAY_SLOT minutes, for the native live notification
 * ("wczoraj o tej porze"): slot i = minute i * YESTERDAY_SLOT. null when nothing counted.
 */
export function yesterdayCurve(
  habits: Habit[],
  completions: Completion[],
  now: Date = new Date(),
): number[] | null {
  const idx = indexEntries(completions);
  const y = addDays(now, -1);
  const out: number[] = [];
  for (let m = 0; m <= 24 * 60; m += YESTERDAY_SLOT) {
    const p = progressAt(habits, idx, y, now, m);
    if (m === 0 && !p.total) return null;
    out.push(Math.round(p.fraction * 100));
  }
  return out;
}

export function greetingFor(date: Date = new Date()): string {
  const h = date.getHours();
  if (h < 5) return L("Jeszcze nie śpisz", "Still up");
  if (h < 12) return L("Dzień dobry", "Good morning");
  if (h < 18) return L("Cześć", "Hi");
  if (h < 22) return L("Dobry wieczór", "Good evening");
  return L("Dobranoc", "Good night");
}
