import { useMemo } from "react";
import { useHabits } from "@/lib/habits/store";
import {
  dayForecast,
  forecastHitRate,
  hitRateText,
  showForecastAt,
  type ForecastItem,
} from "@/lib/habits/forecast";
import { todayKey } from "@/lib/habits/utils";
import { planBAmount, planBHabit } from "@/lib/habits/coach-facts";
import { minimumLabel } from "@/lib/habits/rescue";
import { L } from "@/lib/i18n";

/** Today's risk forecast (05:00-12:00): up to two habits likely to fall through today. */
export function useRiskForecast(now: Date): ForecastItem[] {
  const habits = useHabits((s) => s.habits);
  const completions = useHabits((s) => s.completions);
  const reports = useHabits((s) => s.nightReports);
  const level = useHabits((s) => s.notifications.tauntLevel);
  const show = showForecastAt(now);
  // Recomputed per day/hour and on data changes, not every render.
  const slot = `${todayKey(now)}T${now.getHours()}`;
  return useMemo(
    () => (show ? dayForecast(habits, completions, reports, level, now) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [show, slot, habits, completions, reports, level],
  );
}

/**
 * Today's slide: "Prognoza na dziś" with Szpila's warning per risky habit; with your own AI
 * server, its forecast (🤖, see ai-forecast.ts) leads and the app's numbers follow, smaller.
 */
export function RiskCard({ items, ai }: { items: ForecastItem[]; ai?: string | null }) {
  const habits = useHabits((s) => s.habits);
  const completions = useHabits((s) => s.completions);
  const setAmount = useHabits((s) => s.setAmount);
  // Plan B: the AI's forecast names a minimum for the riskiest habit - one tap logs it.
  const planB = ai ? planBHabit(items, habits, completions, new Date()) : null;
  if (items.length === 0 && !ai) return null;
  return (
    <section
      data-risk-slide
      className="h-full rounded-2xl p-3"
      style={{
        background: "color-mix(in oklab, var(--avoid) 9%, var(--card))",
        border: "1px solid color-mix(in oklab, var(--avoid) 24%, transparent)",
      }}
    >
      <div className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        🔮 {L("Prognoza na dziś", "Today's forecast")}
      </div>
      {ai && (
        <p className="mt-1.5 text-sm leading-snug" data-risk-ai>
          {ai}
        </p>
      )}
      {planB && (
        <button
          type="button"
          onClick={() => setAmount(planB.id, todayKey(new Date()), planBAmount(planB))}
          className="mt-2 rounded-full px-3 py-1.5 text-xs font-semibold"
          style={{ backgroundColor: "var(--primary)", color: "var(--primary-foreground)" }}
          data-plan-b={planB.id}
        >
          ✓ Plan B: {minimumLabel(planB) || planB.name}
        </button>
      )}
      <ul className={ai ? "mt-2 space-y-1" : "mt-1.5 space-y-1.5"}>
        {items.map((i) => (
          <li
            key={i.habitId}
            className={ai ? "text-xs leading-snug text-muted-foreground" : "text-sm leading-snug"}
            data-risk-item={i.habitId}
          >
            {i.text}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Report: "Prognoza się sprawdza" - how many of the last 30 days' warnings came true. */
export function ForecastHitRate() {
  const habits = useHabits((s) => s.habits);
  const completions = useHabits((s) => s.completions);
  const reports = useHabits((s) => s.nightReports);
  const text = useMemo(
    () => hitRateText(forecastHitRate(habits, completions, reports)),
    [habits, completions, reports],
  );
  if (!text) return null;
  return (
    <p className="mt-3 flex gap-2.5 text-xs text-muted-foreground" data-forecast-hits>
      <span className="shrink-0">🔮</span>
      <span>{text}</span>
    </p>
  );
}
