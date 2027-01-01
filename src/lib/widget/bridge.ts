// Bridges habit data between the web app and the native Android side (three
// home-screen widgets + the progress/Szpila notifications). Web data lives in
// zustand (localStorage); native code can only read Android SharedPreferences.
// @capacitor/preferences writes to the "CapacitorStorage" SharedPreferences
// file (keys stored raw), which the native code reads directly. No-op on
// web/PWA - only runs inside the native Capacitor app.
import { Capacitor, registerPlugin } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { addDays } from "date-fns";
import { useHabits } from "@/lib/habits/store";
import {
  amountOn,
  avoidAnswered,
  avoidStatus,
  createdKey,
  goalOf,
  habitWindow,
  indexEntries,
  kindOf,
  limitOf,
  scheduledOn,
  slipsInPeriod,
  slipsLeft,
  todayKey,
  todayProgress,
  yesterdayCurve,
  unitForms,
  unitLabel,
  unitsOf,
  weekDoneBefore,
  weekQuota,
} from "@/lib/habits/utils";
import {
  allDoneLines,
  caughtLines,
  eveningLines,
  memoryLines,
  nagLines,
  praiseFor,
  rageLines,
  weeklyRoast,
} from "@/lib/habits/szpila";
import { lateAfterMin, syncSensors, DEFAULT_LATE_LIMIT } from "@/lib/sensors";
import type { Habit, HabitColor } from "@/lib/habits/types";
import { BACKUP_PREF_KEY } from "@/lib/backup";
import { isAppsHabit } from "@/lib/apps";
import { liveState, liveStatus } from "@/lib/live";
import { billLines } from "@/lib/night";
import { forecastSnapshot } from "@/lib/habits/forecast";
import { catCondition, formaStreaks } from "@/lib/habits/gamification";
import { lateBasisOf } from "@/lib/sensors";
import { getLang, L } from "@/lib/i18n";
import { chainLines, focusPool } from "@/lib/habits/chain";
import { focusHabit } from "@/lib/habits/focus";
import { minimumOf, rescueOn } from "@/lib/habits/rescue";
import { isLightTheme, resolveTheme, systemPrefersDark } from "@/lib/theme";
import { contextPools, useLinesReady } from "@/lib/habits/szpila";
import { jabSnapshot } from "@/lib/habits/jabs";
import { syncJabs } from "@/lib/jab-sync";
import { pauseOn } from "@/lib/habits/pause";
import { discreetLabel, isDiscreet } from "@/lib/habits/discreet";
import { summarySnapshot } from "@/lib/habits/day-summary";
import { weekFacts } from "@/lib/habits/coach-facts";

const STATE_KEY = "widget_state";
const PENDING_KEY = "widget_pending";

// Hex equivalents of the --habit-* oklch tokens (dark theme), so the native
// widget can render habit colors without any web/CSS logic.
export const COLOR_HEX: Record<HabitColor, string> = {
  mint: "#59e0ad",
  coral: "#ff756f",
  amber: "#fdba2f",
  violet: "#b180fc",
  sky: "#55c4fe",
  rose: "#ff7d9c",
  lime: "#a9e85e",
  sand: "#d2b285",
};

/** Forbidden-habit red, shared with the native widgets. */
export const AVOID_HEX = "#ff4d5e";

interface HabitWidgetPlugin {
  refresh(): Promise<void>;
  pinWidget(opts: { kind: WidgetKind }): Promise<{ supported: boolean }>;
}

export type WidgetKind = "szpila" | "next" | "icons" | "list";

/** Ask the launcher to put a widget on the home screen. False when the launcher can't do it. */
export async function pinWidget(kind: WidgetKind): Promise<boolean> {
  if (!isNative()) return false;
  try {
    return (await HabitWidget.pinWidget({ kind })).supported;
  } catch {
    return false;
  }
}
// Native plugin (android/.../HabitWidgetPlugin.java). Absent on web → calls no-op.
const HabitWidget = registerPlugin<HabitWidgetPlugin>("HabitWidget");

export function isNative(): boolean {
  return Capacitor.isNativePlatform();
}

/**
 * A widget tap queued while the app was closed. Ops carry the absolute desired
 * state, so replaying them is idempotent. `done` is the legacy (v1) shape.
 */
export interface PendingOp {
  habitId: string;
  date: string;
  done?: boolean;
  amount?: number;
  status?: "clean" | "slip" | null;
  minute?: number;
  /** Judged automatically (screen time) - never overrides a manual answer. */
  auto?: boolean;
  /** Minutes from apps: the app minutes `amount` was based on natively (+ per-app split). */
  appMin?: number;
  appSplit?: Record<string, number>;
  /** Steps: the source's count read natively / a number typed into the "Kroki stoją" push. */
  stepsFrom?: number;
  stepsManual?: number;
}

const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};

/** The app theme in the snapshot (widgets "like the app"). Exported for tests. */
export function themeFields() {
  const pref = useHabits.getState().theme;
  const theme = resolveTheme(pref, systemPrefersDark());
  return { theme, themePref: pref, themeLight: isLightTheme(theme) };
}

/** The snapshot every native surface reads (widgets, notifications). Exported for tests. */
export function buildState() {
  const { habits, completions, userName, notifications, autoBackup, szpila, stepsSource, focus } =
    useHabits.getState();
  const level = notifications.tauntLevel;
  const today = new Date();
  const key = todayKey(today);
  const idx = indexEntries(completions);
  const focusId = focusHabit(habits, focus, today)?.id ?? null;
  // The schedule alone: during a pause the rows are still published, the native side hides them
  // ("pause" below) and has them ready when it ends without the app being opened.
  const due = habits.filter((h) => key >= createdKey(h) && scheduledOn(h, today));
  // "Dyskretne" never leave the app: the snapshot only gets a stand-in name and no lines,
  // and the native side skips them (WidgetShared.isDiscreet). Counted, never named.
  const open = habits.filter((h) => !isDiscreet(h));
  const rows = due.map((h) => {
    if (isDiscreet(h)) return discreetRow(h, idx, today);
    const avoid = kindOf(h) === "avoid";
    const g = goalOf(h);
    const amount = avoid ? 0 : amountOn(h, idx, today);
    const status = avoid ? avoidStatus(h, idx, today, today) : undefined;
    const w = habitWindow(h, completions);
    return {
      id: h.id,
      name: h.name,
      icon: h.icon,
      colorHex: avoid ? AVOID_HEX : (COLOR_HEX[h.color] ?? COLOR_HEX.mint),
      kind: avoid ? "avoid" : "build",
      goal: avoid ? "check" : g.type,
      amount,
      target: avoid ? 1 : g.target,
      step: avoid ? 1 : g.step,
      unit: avoid ? "" : unitLabel(h, 5),
      // [1, 2-4, 5+] forms so native texts decline ("1 szklanka", "3 szklanki").
      unitForms: avoid ? [] : g.type === "minutes" ? ["min", "min", "min"] : unitForms(g.unit),
      units: avoid ? 1 : unitsOf(h),
      status: status ?? "",
      slipsLeft: avoid ? slipsLeft(h, idx, today) : 0,
      // a slip still within the limit counts as kept (like the app's dayScore): WidgetShared.fraction
      ...(avoid
        ? {
            slipLimit: limitOf(h).times,
            slipsBefore:
              slipsInPeriod(h, idx, today, today) -
              (avoidStatus(h, idx, today, today) === "slip" ? 1 : 0),
          }
        : {}),
      done: avoid ? status === "clean" : amount >= g.target,
      // Planner window (minutes of day) - see nextUnitMinute() / WidgetShared.nextMinute().
      start: w.start,
      end: w.end,
      nag: nagLines(h, level, userName),
      rage: rageLines(h, level, userName),
      memory: memoryLines(h, completions, level, userName),
      // Situation pools (zero / almost / late / morning), picked by HabitNotifier.contextOf().
      ctx: contextPools(h, level, userName),
      praise: praiseFor(h, level, userName),
      // "Nigdy dwa razy" + the weekly focus (HabitNotifier.lineFor, WidgetShared.boosted).
      minimum: minimumOf(h),
      // "N times a week": WidgetShared.optionalToday decides whether today needs it.
      ...(h.schedule.type === "timesPerWeek"
        ? { weekTarget: weekQuota(h, today), weekDone: weekDoneBefore(h, idx, today) }
        : {}),
      ...(avoid ? { answered: avoidAnswered(h, idx, today) } : {}),
      // the flag is re-derived natively on a new day (WidgetShared.normalizeIfStale)
      rescue: rescueOn(h, idx, today),
      rescueLines: chainLines(h, level).map((l) => l.replaceAll("{u}", userName || L("ty", "you"))),
      focus: h.id === focusId,
      focusLines: focusPool(h, focusId, level).map((l) =>
        l.replaceAll("{u}", userName || L("ty", "you")),
      ),
      boost: h.id === focusId || rescueOn(h, idx, today),
      source: h.source ?? "",
      // Steps: the source's count and the hand-typed correction (WidgetShared.syncSteps keeps the bigger).
      ...(h.source === "steps"
        ? {
            stepsFrom:
              idx.get(`${h.id}|${key}`)?.stepsFrom ??
              (idx.get(`${h.id}|${key}`)?.stepsManual == null ? amount : 0),
            ...(idx.get(`${h.id}|${key}`)?.stepsManual != null
              ? { stepsManual: idx.get(`${h.id}|${key}`)?.stepsManual }
              : {}),
          }
        : {}),
      // Minutes from apps (WidgetShared.syncApps): packages + the app minutes today's amount is based on.
      ...(isAppsHabit(h)
        ? {
            apps: h.apps ?? [],
            appMin: idx.get(`${h.id}|${key}`)?.appMin ?? 0,
            appSplit: idx.get(`${h.id}|${key}`)?.appSplit ?? {},
          }
        : {}),
      ...(h.source === "screen"
        ? {
            lateAfter: lateAfterMin(h),
            lateLimit: h.lateLimit ?? DEFAULT_LATE_LIMIT,
            lateBasis: lateBasisOf(h),
            caught: caughtLines(level, lateBasisOf(h)),
          }
        : {}),
    };
  });
  const p = todayProgress(habits, completions, today);
  return {
    v: 2,
    date: key,
    userName: userName ?? "",
    doneCount: rows.filter((r) => r.done).length,
    total: rows.length,
    fraction: p.fraction,
    settings: {
      progress: notifications.progress,
      progressLive: notifications.progressLive,
      taunts: notifications.taunts,
      tauntsPerDay: notifications.tauntsPerDay,
      pushLimit: notifications.pushLimit,
      autoBackup,
      quietFrom: toMin(notifications.quietFrom),
      quietTo: toMin(notifications.quietTo),
      review: notifications.review,
      daySummary: notifications.daySummary,
      stepsNudge: notifications.stepsNudge !== false,
      updates: notifications.updates,
    },
    // "Wczoraj o tej porze" for the live notification: yesterday's % every 15 min (yesterdayCurve).
    yesterdayCurve: yesterdayCurve(habits, completions, today),
    // "Podsumowanie dnia" (DaySummary.java): when to send it, openers, advice from the history.
    summary: summarySnapshot(habits, completions, level, userName, null, today),
    roast: weeklyRoast(open, completions, level, userName, focus),
    // Sunday's "Twój tydzień" (HabitNotifier.postWeek) and the coach's facts for it.
    week: weekFacts(open, completions, today),
    // Which day the rows' rescue flags speak about (Forecast.morningItems).
    yesterday: { date: todayKey(addDays(today, -1)) },
    // Holiday / sick days: no tasks and no notifications on them (WidgetShared.paused).
    pause: pauseOn(key) ?? null,
    // Night guard (LiveGuardService): window, ignored apps and per-app lines.
    live: liveState(
      notifications,
      level,
      userName,
      szpila.humor,
      habits,
      useHabits.getState().wishlist,
    ),
    // Unlocked look of the cat (widget drawables ic_szpila_<face>_<mood>).
    face: szpila.face,
    // App language for native texts (WidgetShared.tr).
    lang: getLang(),
    // App theme for widgets set to "like the app" (WidgetTheme.java): the palette shown now,
    // the preference ("system" = native follows the phone's night mode itself), light flag.
    ...themeFields(),
    // Health Connect steps: "auto" or one app's package (HealthSteps.source).
    stepsSource: stepsSource || "auto",
    // The phone's calendars (CalendarBusy.java): picked ids, quiet during meetings, free-window hint.
    calendar: {
      ids: useHabits.getState().calendars,
      quiet: notifications.meetingQuiet,
      windows: notifications.freeWindows,
    },
    // "Kot w domu": groomed / normal / neglected (widget overlay + mood).
    cat: catCondition(habits, completions, today),
    // Forma streak (current / best) for the widgets.
    forma: formaStreaks(habits, completions, today),
    // Morning "rachunek za noc" comments (HabitNotifier.billText).
    bill: billLines(level, userName),
    // "Prognoza na dziś": per-habit models + lines for the morning bill (Forecast.java).
    forecast: forecastSnapshot(open, idx, useHabits.getState().nightReports, level, today),
    allDone: allDoneLines(level),
    evening: eveningLines(level),
    // "Co na ciebie działa": learned arm stats (HabitNotifier.pickJab samples from these + newer native log).
    jabs: jabSnapshot(useHabits.getState().jabLearn),
    habits: rows,
  };
}

/** A discreet avoid habit's row: status only, a stand-in name, no lines that could name it. */
function discreetRow(h: Habit, idx: ReturnType<typeof indexEntries>, today: Date) {
  const status = avoidStatus(h, idx, today, today);
  const w = habitWindow(h, useHabits.getState().completions);
  return {
    id: h.id,
    name: discreetLabel(),
    icon: "EyeOff",
    colorHex: AVOID_HEX,
    kind: "avoid",
    discreet: true,
    goal: "check",
    amount: 0,
    target: 1,
    step: 1,
    unit: "",
    unitForms: [],
    units: 1,
    status,
    slipsLeft: slipsLeft(h, idx, today),
    done: status === "clean",
    start: w.start,
    end: w.end,
    nag: [],
    rage: [],
    memory: [],
    ctx: {},
    praise: "",
    minimum: 0,
    rescue: false,
    rescueLines: [],
    focus: false,
    focusLines: [],
    boost: false,
    source: h.source ?? "",
    ...(h.source === "screen"
      ? {
          lateAfter: lateAfterMin(h),
          lateLimit: h.lateLimit ?? DEFAULT_LATE_LIMIT,
          lateBasis: lateBasisOf(h),
          caught: [],
        }
      : {}),
  };
}

async function mirror(): Promise<void> {
  await Preferences.set({ key: STATE_KEY, value: JSON.stringify(buildState()) });
  // Latest full backup for the native daily copy (BackupStore.java).
  await Preferences.set({ key: BACKUP_PREF_KEY, value: useHabits.getState().exportData() });
  try {
    await HabitWidget.refresh();
  } catch {
    // plugin missing or no widget placed - fine
  }
}

// Drain widget taps queued while the app was closed.
async function reconcile(): Promise<void> {
  const { value } = await Preferences.get({ key: PENDING_KEY });
  if (!value) return;
  let ops: PendingOp[] = [];
  try {
    ops = JSON.parse(value) as PendingOp[];
  } catch {
    ops = [];
  }
  applyPendingOps(ops);
  await Preferences.remove({ key: PENDING_KEY });
}

/**
 * Apply widget/notification ops to the store. Ops carry absolute state, so
 * replaying is idempotent; automatic (screen-time) verdicts never override a
 * manual answer.
 */
export function applyPendingOps(ops: PendingOp[]): void {
  const s = useHabits.getState();
  for (const op of ops) {
    const h = s.habits.find((x) => x.id === op.habitId);
    if (!h) continue;
    if ((op.stepsFrom != null || op.stepsManual != null) && kindOf(h) === "build") {
      // steps from the background read / a number typed into the notification
      s.setSteps(op.habitId, op.date, { from: op.stepsFrom, manual: op.stepsManual }, op.minute);
    } else if (op.amount != null && kindOf(h) === "build") {
      // Apps habit: first the app minutes the widget saw, then its amount - so the
      // manual adjustment is exactly what the widget made it (amount - appMin).
      if (op.appMin != null && isAppsHabit(h))
        s.setAppMinutes(op.habitId, op.date, op.appMin, op.appSplit, op.minute);
      s.setAmount(op.habitId, op.date, op.amount, op.minute);
    } else if (op.status !== undefined && kindOf(h) === "avoid") {
      const existing = useHabits
        .getState()
        .completions.find((c) => c.habitId === op.habitId && c.date === op.date);
      if (op.auto && existing && !existing.auto) continue; // manual answers win
      s.setAvoid(op.habitId, op.date, op.status, op.minute, !!op.auto);
    } else if (op.done != null) {
      s.setCompletion(op.habitId, op.date, op.done);
    }
  }
}

/** Pull the night guard's visit counts into the store (stats, weekly challenges, backups). */
async function syncNightHits(): Promise<void> {
  const st = await liveStatus();
  if (st?.hits) useHabits.getState().mergeNightHits(st.hits);
  if (st?.day) useHabits.getState().mergeDaySocial(st.day);
  if (st?.dayLimit) useHabits.getState().mergeDayLimits(st.dayLimit);
}

let started = false;

export function startWidgetBridge(): void {
  if (started || !isNative()) return;
  started = true;

  // Apply any taps made on the widget, pull steps/screen time, then publish.
  // Jab outcomes after reconcile: the completions log they're judged by is complete then.
  const catchUp = () =>
    void reconcile().then(syncSensors).then(syncNightHits).then(syncJabs).then(mirror);
  catchUp();
  // Steps keep changing while the app is open.
  setInterval(() => {
    if (document.visibilityState === "visible") void syncSensors();
  }, 5 * 60_000);

  // Native texts need the English lines too once they've loaded.
  useLinesReady.subscribe(() => void mirror());

  // Keep the widget in sync with every store change (debounced).
  let t: ReturnType<typeof setTimeout> | undefined;
  useHabits.subscribe(() => {
    if (t) clearTimeout(t);
    t = setTimeout(() => void mirror(), 200);
  });

  // When the app returns to the foreground, pull in widget taps.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") catchUp();
  });
}

/** Re-publish the snapshot now (e.g. right after notification permission is granted). */
export function refreshNative(): void {
  if (started) void mirror();
}
