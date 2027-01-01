// "Urlop / choroba": days off the record. A paused day isn't due for any habit (isDueOn), so it
// neither breaks a streak nor lowers a percent, and nothing is asked for; the native side shows
// no tasks and sends nothing (snapshot "pause", WidgetShared.paused). The list lives in the
// store; setPauses mirrors it here so the date helpers stay plain functions.

export type PauseWhy = "holiday" | "sick";

export interface Pause {
  /** First paused day, "yyyy-MM-dd". */
  from: string;
  /** Last paused day, null = until switched off. */
  to: string | null;
  why: PauseWhy;
}

let current: readonly Pause[] = [];

export function setPauses(list: readonly Pause[]): void {
  current = list;
}

export const pauseOn = (key: string, list: readonly Pause[] = current): Pause | null =>
  list.find((p) => p.from <= key && (p.to == null || key <= p.to)) ?? null;

export const isPausedKey = (key: string): boolean => current.length > 0 && pauseOn(key) != null;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Valid entries only (a backup or an older save may hold anything), the newest 50. */
export function normalizePauses(v: unknown): Pause[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter(
      (p): p is Pause =>
        !!p &&
        typeof p === "object" &&
        DAY.test(String((p as Pause).from)) &&
        ((p as Pause).to == null || DAY.test(String((p as Pause).to))),
    )
    .map((p): Pause => ({
      from: p.from,
      to: p.to ?? null,
      why: p.why === "sick" ? "sick" : "holiday",
    }))
    .slice(-50);
}

/** Ends the pause running on `today`: today counts again, the days before stay off the record. */
export function endPause(list: readonly Pause[], today: string, yesterday: string): Pause[] {
  return list.flatMap((p) => {
    if (!(p.from <= today && (p.to == null || today <= p.to))) return [p];
    return p.from === today ? [] : [{ ...p, to: yesterday }];
  });
}
