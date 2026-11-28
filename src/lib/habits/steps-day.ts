// A steps habit's day: what the chosen source (Health Connect) reported and what was typed in
// by hand. The day counts the bigger one, so a correction stands only until the band / ring
// catches up with more. Mirrors WidgetShared.stepsAmount on the native side. Pure.
import type { Completion } from "./types";

/** The day's steps: the bigger of the source's count and the correction. */
export function stepsAmount(from: number, manual: number | null | undefined): number {
  return Math.max(0, Math.round(from), manual != null ? Math.round(manual) : 0);
}

/**
 * The day's source count and correction after `patch` (`manual: null` removes the correction).
 * An entry from before this existed has only an amount: that was the source's count.
 */
export function stepsDay(
  cur: Completion | undefined,
  patch: { from?: number; manual?: number | null },
): { from: number; manual: number | null } {
  const oldFrom = cur?.stepsFrom ?? (cur?.stepsManual == null ? (cur?.amount ?? 0) : 0);
  const from = patch.from != null ? Math.max(0, Math.round(patch.from)) : oldFrom;
  const manual =
    patch.manual !== undefined
      ? patch.manual == null
        ? null
        : Math.max(0, Math.round(patch.manual))
      : (cur?.stepsManual ?? null);
  return { from, manual };
}
