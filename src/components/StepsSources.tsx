import { useEffect, useState } from "react";
import { RefreshCw, Watch } from "lucide-react";
import { useHabits } from "@/lib/habits/store";
import { Toggle } from "@/components/HabitForm";
import { Link } from "@tanstack/react-router";
import { L, plural } from "@/lib/i18n";
import { fmtNum } from "@/lib/habits/utils";
import { openApp, requestSteps, stepsSources, stepsStatus, syncStepsNow } from "@/lib/sensors";
import {
  lastSeen,
  sourceName,
  staleSource,
  unlinkedStepHabits,
  type StepsSource,
} from "@/lib/steps";

const stepsWord = (n: number) => plural(n, ["krok", "kroki", "kroków"], ["step", "steps"]);

/**
 * Settings → Auto-tracking, once steps are connected: which app the steps come
 * from (the band via Mi Fitness, the phone, a ring like RingConn...) with when each
 * last wrote to Health Connect, a warning when the main one went quiet, a "sync"
 * button that opens that app, background reads, and a one-tap link for step habits
 * still typed in by hand.
 */
export function StepsSources({ onMessage }: { onMessage: (m: string) => void }) {
  const habits = useHabits((s) => s.habits);
  const source = useHabits((s) => s.stepsSource);
  const setStepsSource = useHabits((s) => s.setStepsSource);
  const linkSteps = useHabits((s) => s.linkSteps);
  const notif = useHabits((s) => s.notifications);
  const setNotifications = useHabits((s) => s.setNotifications);
  const [list, setList] = useState<StepsSource[] | null>(null);
  const [wearable, setWearable] = useState<{ pkg: string; label: string } | null>(null);
  const [background, setBackground] = useState(true);

  const refresh = () => {
    void stepsSources().then((r) => {
      setList(r.sources);
      setWearable(r.wearable);
    });
    void stepsStatus().then((s) => setBackground(s.background));
  };
  useEffect(() => {
    refresh();
    // Back from the band's / ring's app: it has (probably) synced - read again.
    const onVis = () => {
      if (document.visibilityState !== "visible") return;
      refresh();
      void syncStepsNow();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const unlinked = unlinkedStepHabits(habits);
  const pickSource = (pkg: string) => {
    setStepsSource(pkg);
    // The snapshot follows in 200 ms; read with the new source right away.
    setTimeout(() => void syncStepsNow(), 250);
  };
  const best = list?.length ? Math.max(...list.map((s) => s.steps)) : 0;
  const now = new Date();
  const stale = list ? staleSource(list, source, now) : null;
  const seen = (s: StepsSource) =>
    s.last ? ` · ${L("zapis", "synced")} ${lastSeen(s.last, now)}` : "";

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-border p-3" data-steps-sources>
      {unlinked.map((h) => (
        <div key={h.id} className="flex items-center gap-3" data-steps-link={h.id}>
          <div className="min-w-0 flex-1 text-xs">
            <span className="font-semibold">„{h.name}”</span>{" "}
            {L(
              "wpisujesz ręcznie. Niech kroki z opaski wpisują się same.",
              "is typed in by hand. Let the band fill it in.",
            )}
          </div>
          <button
            onClick={() => {
              linkSteps(h.id);
              setTimeout(() => void syncStepsNow(), 250);
              onMessage(
                L(
                  `„${h.name}” liczy teraz kroki z opaski.`,
                  `“${h.name}” now counts your band's steps.`,
                ),
              );
            }}
            className="shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold"
            style={{ backgroundColor: "var(--primary)", color: "var(--primary-foreground)" }}
          >
            {L("Podłącz", "Link")}
          </button>
        </div>
      ))}

      <div>
        <div className="text-xs font-semibold text-muted-foreground">
          {L("Skąd brać kroki", "Where steps come from")}
        </div>
        <div
          className="mt-2 space-y-1.5"
          role="radiogroup"
          aria-label={L("Źródło kroków", "Steps source")}
        >
          <SourceRow
            id="auto"
            on={source === "auto"}
            onPick={pickSource}
            title={L("Automatycznie", "Automatic")}
            sub={
              list?.length
                ? L(
                    `źródło, które naliczyło najwięcej · ${fmtNum(best)} ${stepsWord(best)}`,
                    `whichever counted the most · ${fmtNum(best)} ${stepsWord(best)}`,
                  )
                : L("najwięcej z dostępnych źródeł", "the most of all sources")
            }
          />
          {(list ?? []).map((s) => (
            <SourceRow
              key={s.pkg}
              id={s.pkg}
              on={source === s.pkg}
              onPick={pickSource}
              title={sourceName(s)}
              sub={
                s.steps > 0
                  ? `${fmtNum(s.steps)} ${stepsWord(s.steps)} ${L("dziś", "today")}${seen(s)}`
                  : `${L("dziś jeszcze nic", "nothing yet today")}${seen(s)}`
              }
            />
          ))}
          {/* The chosen app wrote nothing today (yet) - keep it visible and pickable. */}
          {source !== "auto" && list && !list.some((s) => s.pkg === source) && (
            <SourceRow
              id={source}
              on
              onPick={pickSource}
              title={sourceName({ pkg: source, label: source })}
              sub={L("dziś jeszcze nic", "nothing yet today")}
            />
          )}
        </div>
        {list && list.length === 0 && (
          <p className="mt-2 text-xs text-muted-foreground">
            {L(
              "Przez ostatni tydzień żadna aplikacja nie zapisała kroków do Health Connect. W aplikacji opaski albo pierścienia włącz zapis kroków do Health Connect (Mi Fitness: Profil → Health Connect, RingConn: Me → Data Management → Health Connect) i zsynchronizuj.",
              "No app has written steps to Health Connect in the last week. In your band's or ring's app turn on writing steps to Health Connect (Mi Fitness: Profile → Health Connect, RingConn: Me → Data Management → Health Connect) and sync.",
            )}
          </p>
        )}
      </div>

      {stale && (
        <p
          className="rounded-lg p-2.5 text-xs leading-relaxed"
          style={{ background: "color-mix(in oklab, var(--avoid) 10%, transparent)" }}
          data-steps-stale={stale.pkg}
        >
          {L(
            `${sourceName(stale)} nie wysłał kroków do Health Connect od ${lastSeen(stale.last ?? 0, now).replace(" temu", "")}. Szpila widzi tylko to, co tam trafi: otwórz ${sourceName(stale)} przyciskiem niżej, żeby zsynchronizował. Jeśli to się powtarza, w ustawieniach telefonu wyłącz dla ${sourceName(stale)} optymalizację baterii (Bez ograniczeń) i włącz autostart.`,
            `${sourceName(stale)} hasn't sent steps to Health Connect since ${lastSeen(stale.last ?? 0, now).replace(" ago", "")}. Szpila only sees what lands there: open ${sourceName(stale)} with the button below so it syncs. If it keeps happening, turn off battery optimisation (No restrictions) and allow autostart for ${sourceName(stale)} in the phone's settings.`,
          )}
        </p>
      )}

      {!background && (
        <div className="flex items-center gap-3" data-steps-background>
          <p className="min-w-0 flex-1 text-xs text-muted-foreground">
            {L(
              "Odczyt w tle jest wyłączony: widżety i powiadomienia odświeżą kroki dopiero po otwarciu Szpili.",
              "Background reads are off: widgets and notifications refresh steps only when you open Szpila.",
            )}
          </p>
          <button
            onClick={async () => {
              const s = await requestSteps();
              setBackground(s.background);
              if (s.background)
                onMessage(
                  L("Kroki odświeżą się też w tle.", "Steps now refresh in the background too."),
                );
            }}
            className="shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold"
            style={{ backgroundColor: "var(--primary)", color: "var(--primary-foreground)" }}
          >
            {L("Włącz", "Turn on")}
          </button>
        </div>
      )}

      <div className="flex items-center gap-3" data-steps-nudge>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">
            {L("Pytaj, gdy kroki stoją", "Ask when steps stand still")}
          </div>
          <div className="text-xs text-muted-foreground">
            {L(
              "Od 12:00, gdy ze źródła jest 0 albo bardzo mało: powiadomienie z polem do wpisania kroków.",
              "From 12:00, when the source shows 0 or very few: a notification you can type the steps into.",
            )}
          </div>
        </div>
        <Toggle
          checked={notif.stepsNudge !== false}
          onChange={(on) => setNotifications({ ...notif, stepsNudge: on })}
        />
      </div>
      <Link
        to="/steps"
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-border py-2 text-xs font-semibold"
        data-steps-fix
      >
        {L("Popraw dzisiejsze kroki ręcznie", "Correct today's steps by hand")}
      </Link>

      {wearable && (
        <button
          onClick={async () => {
            const ok = await openApp(wearable.pkg);
            if (!ok) onMessage(L("Nie udało się otworzyć aplikacji.", "Couldn't open the app."));
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-border py-2 text-xs font-semibold"
          data-steps-sync
        >
          <RefreshCw size={14} />
          {L(
            `Pobierz świeże kroki: otwórz ${sourceName(wearable)}`,
            `Get fresh steps: open ${sourceName(wearable)}`,
          )}
        </button>
      )}
    </div>
  );
}

function SourceRow({
  id,
  on,
  onPick,
  title,
  sub,
}: {
  id: string;
  on: boolean;
  onPick: (id: string) => void;
  title: string;
  sub: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      data-steps-source={id}
      onClick={() => onPick(id)}
      className="flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left"
      style={{
        borderColor: on ? "var(--primary)" : "var(--border)",
        backgroundColor: on
          ? "color-mix(in oklab, var(--primary) 12%, transparent)"
          : "transparent",
      }}
    >
      <Watch size={15} className="shrink-0" style={{ color: on ? "var(--primary)" : undefined }} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{sub}</span>
      </span>
    </button>
  );
}
