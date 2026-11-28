// "Diagnostyka": what silently breaks Szpila on a phone (HyperOS putting it to sleep, a
// permission gone, the ring not syncing, the AI server down), judged from the native report
// (Diagnostics.java). Each problem says what it breaks and how to fix it; the fix opens the
// right settings screen - Szpila never flips a system switch itself.
import { Capacitor, registerPlugin } from "@capacitor/core";
import { L } from "@/lib/i18n";
import { lastSeen } from "@/lib/steps";

export interface DiagReport {
  now: number;
  sdk: number;
  xiaomi: boolean;
  version?: string;
  notifications: boolean;
  blockedChannels?: string[];
  /** Szpila is exempt from battery optimisation. */
  batteryFree: boolean;
  /** "Restricted" background (Android 9+). */
  restricted?: boolean;
  /** App standby bucket: 10 active, 20 working set, 30 frequent, 40 rare, 45 restricted. */
  bucket?: number;
  exactAlarms?: boolean;
  overlay?: boolean;
  /** The background alarm: when it last ran / is armed for (ms, 0 = never). */
  lastTick: number;
  nextAlarm: number;
  healthConnect: boolean;
  steps?: boolean;
  stepsBackground?: boolean;
  sleep?: boolean;
  stepsSource?: { pkg: string; label: string; today: number; last: number };
  stepHabits: number;
  stepsSync?: { at: number; steps: number };
  usageAccess: boolean;
  coach: boolean;
  coachLast?: { at: number; path: string; ok: boolean; ms: number; error?: string };
  widgets: number;
}

export type Level = "ok" | "info" | "warn" | "bad";

/** What a "Napraw" button does: a native settings screen, or something the app does itself. */
export type Fix =
  | "battery"
  | "autostart"
  | "notifications"
  | "app"
  | "exactAlarms"
  | "overlay"
  | "steps"
  | "usage"
  | "coachTest"
  | `open:${string}`;

export interface Check {
  id: string;
  level: Level;
  title: string;
  detail: string;
  fix?: Fix;
  fixLabel?: string;
}

/** The background alarm fires at least hourly; this long without it = asleep (2.5 h). */
export const TICK_STALE_MS = 150 * 60 * 1000;
/** The main step source quiet this long during the day (after 9:00). */
export const STEPS_STALE_MS = 90 * 60 * 1000;

/** Battery is fine: exempt from optimisation and not "restricted". Pure. */
export function batteryOk(r: DiagReport): boolean {
  return r.batteryFree && !r.restricted;
}

const clock = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** The checks, worst first. Pure (tests/diagnostics.test.ts). */
export function evaluate(r: DiagReport, now: Date = new Date(r.now)): Check[] {
  const out: Check[] = [];
  const t = now.getTime();

  // notifications
  if (!r.notifications) {
    out.push({
      id: "notifications",
      level: "bad",
      title: L("Powiadomienia wyłączone", "Notifications off"),
      detail: L(
        "Bez nich nie ma podsumowania dnia, prognozy, szpil ani Planu B.",
        "Without them there's no day recap, forecast, jabs or Plan B.",
      ),
      fix: "notifications",
      fixLabel: L("Włącz", "Turn on"),
    });
  } else if (r.blockedChannels?.length) {
    out.push({
      id: "notifications",
      level: "warn",
      title: L("Część powiadomień wyłączona", "Some notifications off"),
      detail: r.blockedChannels.join(", "),
      fix: "notifications",
      fixLabel: L("Ustawienia", "Settings"),
    });
  } else {
    out.push({
      id: "notifications",
      level: "ok",
      title: L("Powiadomienia", "Notifications"),
      detail: L("włączone", "on"),
    });
  }

  // battery
  if (r.restricted) {
    out.push({
      id: "battery",
      level: "bad",
      title: L("Bateria: Szpila ograniczona", "Battery: Szpila restricted"),
      detail: L(
        "Telefon nie pozwala Szpili działać w tle: przepadają powiadomienia, kroki i widżety stoją. W informacjach o aplikacji ustaw baterię na „Bez ograniczeń”.",
        "The phone won't let Szpila run in the background: notifications get lost, steps and widgets stall. In app info set battery to “No restrictions”.",
      ),
      fix: "app",
      fixLabel: L("Otwórz", "Open"),
    });
  } else if (!r.batteryFree) {
    out.push({
      id: "battery",
      level: "bad",
      title: L("Bateria: Szpila może być usypiana", "Battery: Szpila may be put to sleep"),
      detail: L(
        "System oszczędza baterię kosztem Szpili: powiadomienia przychodzą z opóźnieniem albo wcale, kroki odświeżają się rzadko.",
        "The system saves battery at Szpila's cost: notifications come late or not at all, steps refresh rarely.",
      ),
      fix: "battery",
      fixLabel: L("Bez ograniczeń", "No restrictions"),
    });
  } else {
    out.push({
      id: "battery",
      level: r.bucket != null && r.bucket >= 40 ? "warn" : "ok",
      title: L("Bateria", "Battery"),
      detail:
        r.bucket != null && r.bucket >= 40
          ? L(
              "bez ograniczeń, ale system uznał Szpilę za rzadko używaną",
              "no restrictions, but the system counts Szpila as rarely used",
            )
          : L("bez ograniczeń", "no restrictions"),
    });
  }
  if (r.xiaomi) {
    out.push({
      id: "autostart",
      level: "info",
      title: L("Autostart (HyperOS)", "Autostart (HyperOS)"),
      detail: L(
        "Tego telefon nie zdradza: sprawdź, czy Szpila ma włączony autostart, inaczej po restarcie telefonu nie wstanie w tle.",
        "The phone doesn't tell: check that Szpila has autostart on, or it won't start in the background after a reboot.",
      ),
      fix: "autostart",
      fixLabel: L("Sprawdź", "Check"),
    });
  }

  // the background alarm
  if (!r.lastTick) {
    out.push({
      id: "background",
      level: "warn",
      title: L("Praca w tle", "Background work"),
      detail: L(
        "Szpila jeszcze nie budziła się w tle. Zajrzyj tu za godzinę.",
        "Szpila hasn't woken up in the background yet. Look again in an hour.",
      ),
    });
  } else if (t - r.lastTick > TICK_STALE_MS) {
    out.push({
      id: "background",
      level: "bad",
      title: L("Szpila nie budzi się w tle", "Szpila doesn't wake up in the background"),
      detail: L(
        `Ostatnio ${lastSeen(r.lastTick, now)}, a powinna co najmniej co godzinę. Zwykle to bateria albo autostart.`,
        `Last ${lastSeen(r.lastTick, now)}, it should be at least hourly. Usually battery or autostart.`,
      ),
      fix: r.batteryFree ? (r.xiaomi ? "autostart" : "app") : "battery",
      fixLabel: L("Napraw", "Fix"),
    });
  } else {
    const next =
      r.nextAlarm > t ? L(`, następnie ${clock(r.nextAlarm)}`, `, next ${clock(r.nextAlarm)}`) : "";
    out.push({
      id: "background",
      level: "ok",
      title: L("Praca w tle", "Background work"),
      detail: L(
        `ostatnio ${lastSeen(r.lastTick, now)}${next}`,
        `last ${lastSeen(r.lastTick, now)}${next}`,
      ),
    });
  }
  if (r.exactAlarms === false) {
    out.push({
      id: "exactAlarms",
      level: "warn",
      title: L("Dokładne alarmy wyłączone", "Exact alarms off"),
      detail: L(
        "Nocny strażnik i godzina snu mogą się spóźniać.",
        "The night guard and bedtime may run late.",
      ),
      fix: "exactAlarms",
      fixLabel: L("Włącz", "Turn on"),
    });
  }

  // steps
  if (r.stepHabits > 0) {
    if (!r.healthConnect) {
      out.push({
        id: "steps",
        level: "bad",
        title: L("Brak Health Connect", "No Health Connect"),
        detail: L(
          "Bez niego kroki się nie liczą same.",
          "Without it steps don't count themselves.",
        ),
      });
    } else if (!r.steps) {
      out.push({
        id: "steps",
        level: "bad",
        title: L("Kroki: brak dostępu", "Steps: no access"),
        detail: L(
          "Szpila nie może czytać kroków z Health Connect.",
          "Szpila can't read steps from Health Connect.",
        ),
        fix: "steps",
        fixLabel: L("Połącz", "Connect"),
      });
    } else {
      const src = r.stepsSource;
      const stale = src && now.getHours() >= 9 && t - src.last > STEPS_STALE_MS;
      const read = r.stepsSync
        ? L(
            ` · Szpila czytała ${lastSeen(r.stepsSync.at, now)}`,
            ` · Szpila read ${lastSeen(r.stepsSync.at, now)}`,
          )
        : "";
      out.push({
        id: "steps",
        level: stale ? "warn" : "ok",
        title: src ? L(`Kroki z ${src.label}`, `Steps from ${src.label}`) : L("Kroki", "Steps"),
        detail: src
          ? stale
            ? L(
                `${src.label} nie wysłał kroków do Health Connect od ${lastSeen(src.last, now).replace(" temu", "")}. Otwórz go, żeby zsynchronizował; jeśli to częste, zdejmij mu ograniczenia baterii.`,
                `${src.label} hasn't sent steps to Health Connect since ${lastSeen(src.last, now).replace(" ago", "")}. Open it so it syncs; if it's frequent, lift its battery limits.`,
              )
            : L(
                `ostatni zapis ${lastSeen(src.last, now)}${read}`,
                `last synced ${lastSeen(src.last, now)}${read}`,
              )
          : L(
              `żadna opaska ani pierścień nie zapisuje kroków${read}`,
              `no band or ring writes steps${read}`,
            ),
        ...(stale && src ? { fix: `open:${src.pkg}` as Fix, fixLabel: L("Otwórz", "Open") } : {}),
      });
      if (!r.stepsBackground) {
        out.push({
          id: "stepsBackground",
          level: "warn",
          title: L("Kroki tylko przy otwartej Szpili", "Steps only with Szpila open"),
          detail: L(
            "Bez odczytu w tle widżety i powiadomienia nie widzą nowych kroków.",
            "Without background reads widgets and notifications don't see new steps.",
          ),
          fix: "steps",
          fixLabel: L("Włącz", "Turn on"),
        });
      }
    }
  }
  if (r.healthConnect && r.sleep === false) {
    out.push({
      id: "sleep",
      level: "info",
      title: L("Sen: brak dostępu", "Sleep: no access"),
      detail: L(
        "Bez snu z opaski albo pierścienia nie ma zależności snu w Raporcie.",
        "Without sleep from a band or ring there are no sleep insights in Report.",
      ),
      fix: "steps",
      fixLabel: L("Połącz", "Connect"),
    });
  }
  if (!r.usageAccess) {
    out.push({
      id: "usage",
      level: "info",
      title: L("Czas ekranu: brak dostępu", "Screen time: no access"),
      detail: L(
        "Potrzebny do rachunku za noc, limitu social mediów i nocnego strażnika.",
        "Needed for the night bill, the social media limit and the night guard.",
      ),
      fix: "usage",
      fixLabel: L("Włącz", "Turn on"),
    });
  }

  // the AI server
  if (!r.coach) {
    out.push({
      id: "coach",
      level: "info",
      title: L("AI wyłączone", "AI off"),
      detail: L(
        "Bez serwera AI teksty pisze sama aplikacja.",
        "Without the AI server the app writes the texts itself.",
      ),
    });
  } else {
    const c = r.coachLast;
    const why = (e?: string) =>
      e === "token"
        ? L("serwer odrzucił token", "the server rejected the token")
        : e === "rejected"
          ? L("model nie dał dobrej odpowiedzi", "the model gave no usable answer")
          : e || L("brak odpowiedzi", "no answer");
    out.push({
      id: "coach",
      level: !c ? "info" : c.ok ? "ok" : "warn",
      title: L("Serwer AI", "AI server"),
      detail: !c
        ? L("jeszcze nie pytany", "not asked yet")
        : c.ok
          ? L(
              `ostatnio ${lastSeen(c.at, now)} · ${Math.round(c.ms / 1000)} s`,
              `last ${lastSeen(c.at, now)} · ${Math.round(c.ms / 1000)} s`,
            )
          : L(`${lastSeen(c.at, now)}: ${why(c.error)}`, `${lastSeen(c.at, now)}: ${why(c.error)}`),
      fix: "coachTest",
      fixLabel: L("Sprawdź", "Check"),
    });
  }

  out.push({
    id: "widgets",
    level: "info",
    title: L("Widżety", "Widgets"),
    detail:
      r.widgets > 0
        ? L(`na ekranie głównym: ${r.widgets}`, `on the home screen: ${r.widgets}`)
        : L("żadnego na ekranie głównym", "none on the home screen"),
  });

  const rank: Record<Level, number> = { bad: 0, warn: 1, info: 2, ok: 3 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

/** Problems to flag in Settings (bad + warn). Pure. */
export const problems = (checks: Check[]) =>
  checks.filter((c) => c.level === "bad" || c.level === "warn");

interface DiagPlugin {
  diagnostics(): Promise<DiagReport>;
  diagFix(opts: { what: string }): Promise<{ opened: boolean }>;
}
const Native = registerPlugin<DiagPlugin>("HabitWidget");

/** The native report, or null outside the app / on an older native side. */
export async function readDiagnostics(): Promise<DiagReport | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const r = await Native.diagnostics();
    return typeof r?.now === "number" ? r : null;
  } catch {
    return null;
  }
}

/** Opens the settings screen for a native fix; false when nothing opened. */
export async function openFix(what: string): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    return (await Native.diagFix({ what })).opened;
  } catch {
    return false;
  }
}

/** What the battery prompt remembers on this phone. */
export interface BatteryMemo {
  /** Asked at least once. */
  asked: boolean;
  /** Battery was fine the last time it was looked at (null = never looked). */
  lastOk: boolean | null;
}

/**
 * The battery prompt: ask once when Szpila may be put to sleep, and again only if it was fine
 * and got limited since (a HyperOS update or a "battery saver" clean-up). Pure.
 * Returns whether to show it, whether it's the "changed" variant, and the memo to keep.
 */
export function batteryPrompt(
  r: DiagReport,
  memo: BatteryMemo,
): { show: boolean; changed: boolean; memo: BatteryMemo } {
  if (batteryOk(r)) return { show: false, changed: false, memo: { ...memo, lastOk: true } };
  const changed = memo.asked && memo.lastOk === true;
  const show = !memo.asked || changed;
  return { show, changed, memo: { asked: memo.asked || show, lastOk: false } };
}
