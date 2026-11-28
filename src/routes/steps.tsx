import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, Footprints } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useHabits } from "@/lib/habits/store";
import { fmtNum, goalOf, isDueOn, kindOf, todayKey } from "@/lib/habits/utils";
import { stepsAmount, stepsDay } from "@/lib/habits/steps-day";
import { syncStepsNow } from "@/lib/sensors";
import { L, plural } from "@/lib/i18n";

export const Route = createFileRoute("/steps")({
  head: () => ({ meta: [{ title: L("Popraw kroki - Szpila", "Correct steps - Szpila") }] }),
  component: StepsPage,
});

const stepsWord = (n: number) => plural(n, ["krok", "kroki", "kroków"], ["step", "steps"]);

/**
 * "Popraw kroki": today's steps typed in by hand (the ring wasn't on, didn't sync...). The
 * number stands until the chosen source counts more - then the source wins (stepsAmount).
 * Opened by holding the steps tile, from the habit's page and from the "Kroki stoją" push.
 */
function StepsPage() {
  const navigate = useNavigate();
  const habits = useHabits((s) => s.habits);
  const completions = useHabits((s) => s.completions);
  const setSteps = useHabits((s) => s.setSteps);
  const today = new Date();
  const key = todayKey(today);
  const stepHabits = useMemo(
    () => habits.filter((h) => kindOf(h) === "build" && h.source === "steps" && isDueOn(h, today)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [habits, key],
  );
  const first = stepHabits[0];
  const cur = first ? completions.find((c) => c.habitId === first.id && c.date === key) : undefined;
  const { from, manual } = stepsDay(cur, {});
  const counted = stepsAmount(from, manual);
  const [value, setValue] = useState(manual != null ? String(manual) : "");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void syncStepsNow(); // the freshest source count first
    setTimeout(() => input.current?.focus(), 150);
  }, []);

  const typed = Number(value.replace(/[^\d]/g, ""));
  const valid = value.trim() !== "" && Number.isFinite(typed) && typed <= 200000;
  const save = () => {
    if (!valid) return;
    for (const h of stepHabits) setSteps(h.id, key, { manual: typed });
    void navigate({ to: "/" });
  };
  const clear = () => {
    for (const h of stepHabits) setSteps(h.id, key, { manual: null });
    setValue("");
  };

  return (
    <AppShell>
      <header className="flex items-center gap-2 px-5 pt-10 pb-4">
        <Link
          to="/"
          className="-ml-2 grid h-10 w-10 place-items-center rounded-full"
          aria-label={L("Wstecz", "Back")}
        >
          <ChevronLeft size={22} />
        </Link>
        <h1 className="font-display text-2xl font-bold tracking-tight">
          {L("Popraw kroki", "Correct steps")}
        </h1>
      </header>
      <div className="space-y-3 px-5" data-steps-entry>
        {!first ? (
          <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground">
            {L(
              "Nie masz dziś zadania z krokami z Health Connect.",
              "You have no habit counting steps from Health Connect today.",
            )}
          </p>
        ) : (
          <>
            <div className="rounded-2xl bg-card p-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Footprints size={16} className="text-primary" />
                {L("Teraz liczy się", "Counted now")}:{" "}
                <span className="font-semibold text-foreground" data-steps-counted>
                  {fmtNum(counted)} {stepsWord(counted)}
                </span>
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                {L("ze źródła", "from the source")}: {fmtNum(from)}
                {manual != null && ` · ${L("wpisane", "typed in")}: ${fmtNum(manual)}`}
                {` · ${L("cel", "goal")}: ${fmtNum(goalOf(first).target)}`}
              </div>
            </div>
            <label className="block rounded-2xl bg-card p-4">
              <span className="text-sm font-medium">
                {L("Ile masz dziś kroków?", "How many steps today?")}
              </span>
              <input
                ref={input}
                inputMode="numeric"
                pattern="[0-9]*"
                value={value}
                onChange={(e) => setValue(e.target.value.replace(/[^\d\s]/g, ""))}
                onKeyDown={(e) => e.key === "Enter" && save()}
                placeholder={fmtNum(Math.max(counted, 0))}
                className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-3 text-2xl font-semibold outline-none focus:border-primary"
                data-steps-input
              />
              <span className="mt-2 block text-xs text-muted-foreground">
                {L(
                  "Ta liczba zostaje, dopóki pierścień albo opaska nie naliczy więcej. Wtedy Szpila bierze ich liczbę.",
                  "This number stays until your ring or band counts more. Then Szpila takes theirs.",
                )}
              </span>
            </label>
            <button
              type="button"
              disabled={!valid}
              onClick={save}
              className="w-full rounded-xl py-3 text-sm font-semibold disabled:opacity-50"
              style={{ backgroundColor: "var(--primary)", color: "var(--primary-foreground)" }}
              data-steps-save
            >
              {L("Zapisz", "Save")}
            </button>
            {manual != null && (
              <button
                type="button"
                onClick={clear}
                className="w-full py-2 text-sm text-muted-foreground"
                data-steps-clear
              >
                {L(
                  "Usuń korektę (licz tylko ze źródła)",
                  "Remove the correction (count the source only)",
                )}
              </button>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
