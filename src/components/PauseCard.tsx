import { Palmtree, Thermometer } from "lucide-react";
import { useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { useHabits } from "@/lib/habits/store";
import { pauseOn, type Pause, type PauseWhy } from "@/lib/habits/pause";
import { todayKey } from "@/lib/habits/utils";
import { dateLocale, L } from "@/lib/i18n";

const whyLabel = (w: PauseWhy) =>
  w === "sick" ? L("Choroba", "Sick leave") : L("Urlop", "Holiday");

/** "do 5 stycznia" / "do odwołania". */
function untilLabel(p: Pause): string {
  if (p.to == null) return L("do odwołania", "until you end it");
  const d = format(parseISO(p.to), "d MMMM", { locale: dateLocale() });
  return L(`do ${d}`, `until ${d}`);
}

const primary = { backgroundColor: "var(--primary)", color: "var(--primary-foreground)" };

/** Settings: start or end a holiday / sick leave (src/lib/habits/pause.ts). */
export function PauseCard() {
  const pauses = useHabits((s) => s.pauses);
  const startPause = useHabits((s) => s.startPause);
  const stopPause = useHabits((s) => s.stopPause);
  const [why, setWhy] = useState<PauseWhy>("holiday");
  const now = new Date();
  const active = pauseOn(todayKey(now), pauses);
  const lengths: [number | null, string][] = [
    [1, L("Dziś", "Today")],
    [3, L("3 dni", "3 days")],
    [7, L("Tydzień", "A week")],
    [null, L("Do odwołania", "Open-ended")],
  ];
  return (
    <div className="rounded-2xl bg-card p-4" data-pause-card>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Palmtree size={18} className="text-primary" />
          <span className="font-medium">{L("Urlop albo choroba", "Holiday or sick leave")}</span>
        </div>
        {active && (
          <button
            type="button"
            onClick={() => stopPause()}
            className="shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold"
            style={primary}
            data-pause-stop
          >
            {L("Zakończ", "End")}
          </button>
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {active
          ? `${whyLabel(active.why)} ${untilLabel(active)}. ${L("Serie czekają.", "Your streaks are waiting.")}`
          : L(
              "Zadania i powiadomienia milkną, a serie i statystyki nic nie tracą.",
              "Habits and notifications go quiet, and streaks and stats lose nothing.",
            )}
      </p>
      {!active && (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {(["holiday", "sick"] as const).map((w) => (
              <button
                key={w}
                type="button"
                aria-pressed={why === w}
                onClick={() => setWhy(w)}
                className="flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold"
                style={why === w ? primary : { backgroundColor: "var(--background)" }}
              >
                {w === "sick" ? <Thermometer size={14} /> : <Palmtree size={14} />}
                {whyLabel(w)}
              </button>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {lengths.map(([days, label]) => (
              <button
                key={label}
                type="button"
                onClick={() => startPause(days, why)}
                className="rounded-full border border-border px-3 py-1.5 text-xs font-medium"
                data-pause-start={days ?? "open"}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** The home screen during a pause, instead of the tasks. */
export function PausedCard({ pause }: { pause: Pause }) {
  const stopPause = useHabits((s) => s.stopPause);
  const back = pause.to == null ? null : addDays(parseISO(pause.to), 1);
  return (
    <div className="mx-5 mt-6 rounded-3xl border border-border bg-card p-8 text-center" data-paused>
      <div className="text-3xl">{pause.why === "sick" ? "🤒" : "🏝️"}</div>
      <p className="mt-2 font-semibold">
        {whyLabel(pause.why)} {untilLabel(pause)}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        {back
          ? L(
              `Wracamy ${format(back, "EEEE, d MMMM", { locale: dateLocale() })}. Serie czekają.`,
              `Back on ${format(back, "EEEE, MMMM d", { locale: dateLocale() })}. Your streaks are waiting.`,
            )
          : L("Serie czekają na ciebie.", "Your streaks are waiting for you.")}
      </p>
      <button
        type="button"
        onClick={() => stopPause()}
        className="mt-4 rounded-full px-4 py-2 text-sm font-medium"
        style={primary}
      >
        {L("Zakończ przerwę", "End the break")}
      </button>
    </div>
  );
}
