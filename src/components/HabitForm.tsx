import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import {
  DEFAULT_LATE_AFTER,
  DEFAULT_LATE_LIMIT,
  openUsageSettings,
  requestSteps,
  screenGranted,
  syncAppsNow,
} from "@/lib/sensors";
import { Ban, EyeOff, Sparkles } from "lucide-react";
import { HabitIcon } from "./HabitIcon";
import { AVOID_COLOR, HABIT_COLOR_VAR, HABIT_COLORS, HABIT_ICONS } from "@/lib/habits/colors";
import { translateName, translateUnit } from "@/lib/habits/seed-names";
import { getLang, L, pick } from "@/lib/i18n";
import { useHabits } from "@/lib/habits/store";
import { goalOf } from "@/lib/habits/utils";
import { looksSensitive } from "@/lib/habits/discreet";
import { inThousands, stepsGoal } from "@/lib/steps";
import { appsList, suggestedApps } from "@/lib/apps";
import { AppPicker } from "./AppSources";
import { autoMinimum } from "@/lib/habits/rescue";
import type {
  GoalType,
  HabitSource,
  Habit,
  HabitColor,
  HabitKind,
  HabitScheduleType,
  LimitPeriod,
  TimeOfDay,
} from "@/lib/habits/types";

export type HabitDraft = Omit<Habit, "id" | "createdAt">;

// Mon-first display; values are JS getDay() (0 = Sunday). Functions, so the
// labels follow the current language.
const DAYS = () => [
  { label: L("Pn", "Mo"), v: 1 },
  { label: L("Wt", "Tu"), v: 2 },
  { label: L("Śr", "We"), v: 3 },
  { label: L("Cz", "Th"), v: 4 },
  { label: L("Pt", "Fr"), v: 5 },
  { label: L("Sb", "Sa"), v: 6 },
  { label: L("Nd", "Su"), v: 0 },
];

const COLOR_NAMES = (): Record<HabitColor, string> => ({
  mint: L("miętowy", "mint"),
  coral: L("koralowy", "coral"),
  amber: L("bursztynowy", "amber"),
  violet: L("fioletowy", "violet"),
  sky: L("błękitny", "sky blue"),
  rose: L("różowy", "pink"),
  lime: L("limonkowy", "lime"),
  sand: L("piaskowy", "sand"),
});

const periodLabel = (p: LimitPeriod) =>
  p === "day"
    ? L("dziennie", "per day")
    : p === "week"
      ? L("w tygodniu", "per week")
      : L("w miesiącu", "per month");

/**
 * One-tap starting points, tuned so the planner and Szpila recognise them.
 * Names/units are kept in Polish here; every one has an English pair in
 * seed-names.ts (NAME_PAIRS / UNIT_PAIRS), picked at render/apply time.
 */
const A = (
  name: string,
  icon: string,
  times: number,
  period: "day" | "week" | "month" = "week",
): HabitDraft => ({
  name,
  icon,
  color: "rose",
  schedule: { type: "daily" },
  kind: "avoid",
  limit: { times, period },
});

const TEMPLATES: HabitDraft[] = [
  {
    name: "Mycie zębów",
    icon: "Tooth",
    color: "mint",
    schedule: { type: "daily" },
    goal: { type: "count", target: 2, step: 1, unit: "razy" },
  },
  {
    name: "Picie wody",
    icon: "GlassWater",
    color: "sky",
    schedule: { type: "daily" },
    goal: { type: "count", target: 8, step: 1, unit: "szklanek" },
  },
  {
    name: "8000 kroków",
    icon: "Footprints",
    color: "lime",
    schedule: { type: "daily" },
    goal: { type: "count", target: 8000, step: 1000, unit: "kroków" },
  },
  {
    name: "Czytanie książki",
    icon: "BookOpen",
    color: "amber",
    schedule: { type: "daily" },
    goal: { type: "minutes", target: 20, step: 10 },
    timeOfDay: "evening",
  },
  {
    name: "Programuj",
    icon: "Code",
    color: "violet",
    schedule: { type: "daily" },
    goal: { type: "minutes", target: 30, step: 15 },
  },
  {
    name: "Ucz się języka obcego",
    icon: "Languages",
    color: "coral",
    schedule: { type: "daily" },
    goal: { type: "minutes", target: 15, step: 5 },
  },
  {
    name: "Medytacja",
    icon: "Sparkles",
    color: "violet",
    schedule: { type: "daily" },
    goal: { type: "minutes", target: 10, step: 5 },
    timeOfDay: "morning",
  },
  {
    name: "Siłownia",
    icon: "Dumbbell",
    color: "coral",
    schedule: { type: "timesPerWeek", target: 3 },
  },
  {
    name: "Witaminy",
    icon: "Pill",
    color: "sand",
    schedule: { type: "daily" },
    timeOfDay: "morning",
  },
  A("Scrollowanie w łóżku", "Smartphone", 1),
  A("Fast food", "Hamburger", 1),
  A("Słodycze", "Candy", 2),
  A("Pornografia", "EyeOff", 0),
  A("Pomijanie posiłków", "UtensilsCrossed", 0),
  A("Alkohol", "Beer", 1),
  A("Papierosy", "Cigarette", 0),
  A("Energetyki", "Zap", 0),
  A("Scrollowanie rolek", "Film", 0),
  A("Seriale do nocy", "Tv", 1),
  A("Zakupy impulsywne", "ShoppingCart", 0),
  A("Hazard", "Dice5", 0),
  A("Drzemka budzika", "AlarmClockOff", 1),
  A("Obgryzanie paznokci", "Hand", 0),
  A("Kawa po 16:00", "Coffee", 1),
  A("Prokrastynacja", "Hourglass", 1),
];

interface Props {
  initial?: Habit;
  onSave: (draft: HabitDraft) => void;
  onCancel: () => void;
  saveLabel?: string;
  disabledReason?: string | null;
}

export function HabitForm({
  initial,
  onSave,
  onCancel,
  saveLabel = L("Zapisz", "Save"),
  disabledReason,
}: Props) {
  const [kind, setKind] = useState<HabitKind>(initial?.kind ?? "build");
  const [name, setName] = useState(initial?.name ?? "");
  const [icon, setIcon] = useState<string>(initial?.icon ?? "Sparkles");
  const [color, setColor] = useState<HabitColor>(initial?.color ?? "mint");
  const [type, setType] = useState<HabitScheduleType>(initial?.schedule.type ?? "daily");
  const [days, setDays] = useState<number[]>(initial?.schedule.days ?? [1, 2, 3, 4, 5]);
  const [weekTarget, setWeekTarget] = useState(initial?.schedule.target ?? 3);
  const [goalType, setGoalType] = useState<GoalType>(initial?.goal?.type ?? "check");
  const [goalTarget, setGoalTarget] = useState(initial?.goal?.target ?? 8);
  const [goalStep, setGoalStep] = useState(initial?.goal?.step ?? 1);
  const [goalUnit, setGoalUnit] = useState(initial?.goal?.unit ?? "");
  /** null = automatic (a quarter of the goal), 0 = no minimum. */
  const [minimum, setMinimum] = useState<number | null>(initial?.minimum ?? null);
  const autoMin = autoMinimum(goalType === "minutes" ? "minutes" : "count", goalTarget, goalStep);
  const shownMin = Math.min(minimum ?? autoMin, Math.max(0, goalTarget - 1));
  const [limitTimes, setLimitTimes] = useState(initial?.limit?.times ?? 0);
  const [limitPeriod, setLimitPeriod] = useState<LimitPeriod>(initial?.limit?.period ?? "week");
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>(initial?.timeOfDay ?? "anytime");
  const [reminderOn, setReminderOn] = useState(!!initial?.reminder);
  const [reminderTime, setReminderTime] = useState(initial?.reminder ?? "08:00");
  const [source, setSource] = useState<HabitSource | undefined>(initial?.source);
  const [apps, setApps] = useState<string[]>(initial?.apps ?? []);
  const [lateAfter, setLateAfter] = useState(initial?.lateAfter ?? DEFAULT_LATE_AFTER);
  const [lateLimit, setLateLimit] = useState(initial?.lateLimit ?? DEFAULT_LATE_LIMIT);
  const [lateBasis, setLateBasis] = useState<"social" | "screen">(initial?.lateBasis ?? "social");
  /** null = automatic (on for sensitive names, see discreet.ts) until the switch is touched. */
  const [discreet, setDiscreet] = useState<boolean | null>(initial?.discreet ?? null);
  const isNative = Capacitor.isNativePlatform();

  const avoid = kind === "avoid";
  const accent = avoid ? AVOID_COLOR : HABIT_COLOR_VAR[color];
  const canSave = name.trim().length > 0 && !disabledReason;

  const lang = getLang();
  const colorNames = COLOR_NAMES();
  const applyTemplate = (t: HabitDraft) => {
    setKind(t.kind ?? "build");
    setName(translateName(t.name, lang));
    setIcon(t.icon);
    setColor(t.color);
    setType(t.schedule.type);
    if (t.schedule.target) setWeekTarget(t.schedule.target);
    setGoalType(t.goal?.type ?? "check");
    if (t.goal) {
      setGoalTarget(t.goal.target);
      setGoalStep(t.goal.step ?? 1);
      setGoalUnit(t.goal.unit ? translateUnit(t.goal.unit, lang) : "");
    }
    setLimitTimes(t.limit?.times ?? 0);
    setLimitPeriod(t.limit?.period ?? "week");
    setTimeOfDay(t.timeOfDay ?? "anytime");
  };

  const save = () => {
    if (!canSave) return;
    // Linking a goal kept in thousands ("8" × 1000) to the band: scale its history to real steps too.
    if (
      initial &&
      initial.source !== "steps" &&
      source === "steps" &&
      !avoid &&
      inThousands(goalOf(initial))
    )
      useHabits.getState().linkSteps(initial.id);
    onSave({
      name: name.trim(),
      icon,
      color,
      kind,
      schedule:
        type === "daily"
          ? { type: "daily" }
          : type === "weekdays"
            ? { type: "weekdays", days }
            : { type: "timesPerWeek", target: weekTarget },
      goal:
        avoid || goalType === "check"
          ? undefined
          : {
              type: goalType,
              target: Math.max(1, goalTarget),
              step: Math.max(1, Math.min(goalStep, goalTarget)),
              unit: goalType === "count" ? goalUnit.trim() || undefined : undefined,
            },
      limit: avoid ? { times: limitTimes, period: limitPeriod } : undefined,
      minimum: avoid || goalType === "check" || minimum == null ? undefined : shownMin,
      timeOfDay,
      // A source only makes sense for its kind: steps / kropi -> build count, apps -> build
      // minutes (with apps picked), screen -> avoid.
      source:
        ((source === "steps" || source === "kropi") && !avoid && goalType === "count") ||
        (source === "apps" && !avoid && goalType === "minutes" && apps.length > 0) ||
        (source === "screen" && avoid)
          ? source
          : undefined,
      apps: source === "apps" && !avoid && goalType === "minutes" && apps.length ? apps : undefined,
      lateAfter: source === "screen" && avoid ? lateAfter : undefined,
      lateLimit: source === "screen" && avoid ? lateLimit : undefined,
      lateBasis: source === "screen" && avoid ? lateBasis : undefined,
      discreet: avoid && discreet !== null ? discreet : undefined,
      reminder: reminderOn ? reminderTime : null,
    });
    if (source === "apps" && !avoid && goalType === "minutes" && apps.length)
      setTimeout(() => void syncAppsNow(), 250);
  };

  return (
    <>
      <header className="flex items-center justify-between px-5 pt-8 pb-4">
        <button onClick={onCancel} className="rounded-full bg-card px-4 py-2 text-sm font-medium">
          {L("Anuluj", "Cancel")}
        </button>
        <button
          onClick={save}
          disabled={!canSave}
          className="rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-40"
          style={{
            backgroundColor: avoid ? AVOID_COLOR : "var(--primary)",
            color: "var(--primary-foreground)",
          }}
        >
          {saveLabel}
        </button>
      </header>

      <div className="px-5 pb-10">
        <div className="grid grid-cols-2 gap-2 rounded-full bg-card p-1">
          {(["build", "avoid"] as const).map((k) => (
            <button
              key={k}
              onClick={() => setKind(k)}
              className="flex items-center justify-center gap-1.5 rounded-full py-2 text-sm font-semibold transition-colors"
              style={{
                backgroundColor:
                  kind === k ? (k === "avoid" ? AVOID_COLOR : "var(--primary)") : "transparent",
                color: kind === k ? "var(--primary-foreground)" : "var(--muted-foreground)",
              }}
            >
              {k === "avoid" ? <Ban size={15} /> : <Sparkles size={15} />}
              {k === "avoid"
                ? L("Nie chcę robić", "I don't want to do")
                : L("Chcę robić", "I want to do")}
            </button>
          ))}
        </div>
        {avoid && (
          <p className="mt-2 text-center text-xs" style={{ color: AVOID_COLOR }}>
            {L(
              "Dzień jest czysty, dopóki nie zgłosisz wpadki. Nie wlicza się do procentu dnia.",
              "A day is clean unless you report a slip. It doesn't go into the day's percent.",
            )}
          </p>
        )}

        {!initial && (
          <Section title={L("Szablony", "Templates")}>
            <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
              {TEMPLATES.filter((t) => (t.kind ?? "build") === kind).map((t) => (
                <button
                  key={t.name}
                  onClick={() => applyTemplate(t)}
                  className="flex shrink-0 items-center gap-1.5 rounded-full bg-card px-3 py-2 text-xs font-medium"
                >
                  <HabitIcon
                    name={t.icon}
                    size={14}
                    style={{ color: t.kind === "avoid" ? AVOID_COLOR : HABIT_COLOR_VAR[t.color] }}
                  />
                  {translateName(t.name, lang)}
                </button>
              ))}
            </div>
          </Section>
        )}

        <div className="flex flex-col items-center gap-4 py-5">
          <div
            className="grid h-24 w-24 place-items-center rounded-full"
            style={{
              backgroundColor: `color-mix(in oklab, ${accent} 22%, transparent)`,
              boxShadow: `0 0 0 2px ${accent}`,
            }}
          >
            <HabitIcon
              name={icon}
              size={42}
              strokeWidth={1.8}
              style={avoid ? { color: AVOID_COLOR } : undefined}
            />
          </div>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              avoid
                ? L("Czego nie chcesz robić?", "What don't you want to do?")
                : L("Nazwa zadania", "Habit name")
            }
            className="w-full rounded-2xl bg-card px-4 py-3 text-center text-lg font-medium outline-none placeholder:text-muted-foreground/60 focus:ring-2 focus:ring-ring"
            maxLength={40}
          />
        </div>

        {avoid ? (
          <Section title="Limit">
            <div className="rounded-2xl bg-card p-4">
              <div className="flex items-center justify-center gap-4">
                <Stepper
                  value={limitTimes}
                  min={0}
                  max={30}
                  onChange={setLimitTimes}
                  label={limitTimes === 0 ? "0×" : `${limitTimes}×`}
                />
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {(["day", "week", "month"] as const).map((p) => (
                  <Chip
                    key={p}
                    on={limitPeriod === p}
                    onClick={() => setLimitPeriod(p)}
                    accent={AVOID_COLOR}
                  >
                    {periodLabel(p)}
                  </Chip>
                ))}
              </div>
              <p className="mt-3 text-center text-xs text-muted-foreground">
                {limitTimes === 0
                  ? L("Całkowity zakaz - każda wpadka się liczy.", "Total ban - every slip counts.")
                  : pick(
                      `Dozwolone ${limitTimes} ${limitTimes === 1 ? "raz" : "razy"} ${periodLabel(
                        limitPeriod,
                      )}. Powyżej - Szpila się nie hamuje.`,
                      `Allowed ${limitTimes} ${limitTimes === 1 ? "time" : "times"} ${periodLabel(
                        limitPeriod,
                      )}. Go over and Szpila won't hold back.`,
                    )}
              </p>
            </div>
            {isNative && (
              <ScreenSourceBox
                on={source === "screen"}
                onToggle={(on) => setSource(on ? "screen" : undefined)}
                lateAfter={lateAfter}
                setLateAfter={setLateAfter}
                lateLimit={lateLimit}
                setLateLimit={setLateLimit}
                lateBasis={lateBasis}
                setLateBasis={setLateBasis}
              />
            )}
            <DiscreetBox
              on={discreet ?? looksSensitive(name)}
              auto={discreet === null && looksSensitive(name)}
              onToggle={setDiscreet}
            />
          </Section>
        ) : (
          <Section title={L("Cel dzienny", "Daily goal")}>
            <div className="grid grid-cols-3 gap-2">
              {(["check", "count", "minutes"] as const).map((g) => (
                <Chip key={g} on={goalType === g} onClick={() => setGoalType(g)}>
                  {g === "check"
                    ? L("Raz", "Once")
                    : g === "count"
                      ? L("Ile razy", "How many")
                      : L("Ile minut", "Minutes")}
                </Chip>
              ))}
            </div>
            {goalType !== "check" && (
              <div className="mt-3 space-y-3 rounded-2xl bg-card p-4">
                <Row
                  label={
                    goalType === "minutes"
                      ? L("Minut dziennie", "Minutes a day")
                      : L("Ile dziennie", "How many a day")
                  }
                >
                  <NumberInput value={goalTarget} onChange={setGoalTarget} max={100000} />
                </Row>
                {goalType === "count" && (
                  <Row label={L("Jednostka", "Unit")}>
                    <input
                      value={goalUnit}
                      onChange={(e) => setGoalUnit(e.target.value)}
                      placeholder={L("np. szklanek, kroków", "e.g. glasses, steps")}
                      maxLength={16}
                      className="w-40 rounded-xl border border-border bg-background px-3 py-1.5 text-right text-sm outline-none"
                    />
                  </Row>
                )}
                {goalTarget > 1 && (
                  <div data-minimum>
                    <Row label={L("Wersja minimum", "Minimum version")}>
                      <NumberInput
                        value={shownMin}
                        onChange={setMinimum}
                        max={Math.max(0, goalTarget - 1)}
                        allowZero
                      />
                    </Row>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {L(
                        `Na gorszy dzień: ${shownMin || "brak"}${shownMin ? (goalType === "minutes" ? " min" : ` ${goalUnit}`.trimEnd()) : ""} też ratuje serię. Nigdy dwa razy z rzędu - po opuszczonym dniu Szpila pilnuje właśnie minimum.${minimum == null ? " (ustawione automatycznie)" : ""}`,
                        `For a bad day: ${shownMin || "none"}${shownMin ? (goalType === "minutes" ? " min" : ` ${goalUnit}`.trimEnd()) : ""} still saves the streak. Never twice in a row - after a missed day Szpila pushes exactly the minimum.${minimum == null ? " (set automatically)" : ""}`,
                      )}
                    </p>
                  </div>
                )}
                <Row label={L("Jedno przytrzymanie dodaje", "One long-press adds")}>
                  <NumberInput
                    value={goalStep}
                    onChange={setGoalStep}
                    max={Math.max(1, goalTarget)}
                  />
                </Row>
                <p className="text-xs text-muted-foreground">
                  {pick(
                    <>
                      Przytrzymaj kafelek, by dodać {goalStep}{" "}
                      {goalType === "minutes" ? "min" : goalUnit || "raz(y)"}. Dokładną ilość
                      wpiszesz na stronie zadania.
                    </>,
                    <>
                      Long-press the tile to add {goalStep}{" "}
                      {goalType === "minutes" ? "min" : goalUnit || "time(s)"}. Enter the exact
                      amount on the habit&apos;s page.
                    </>,
                  )}
                </p>
                {isNative && goalType === "count" && (
                  <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
                    <div>
                      <div className="text-sm font-medium">
                        {L("Kroki z Health Connect", "Steps from Health Connect")}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {L(
                          "Ilość uzupełnia się sama z opaski (Mi Fitness), Google Fit, Samsung Health albo Garmina.",
                          "Fills in by itself from your band (Mi Fitness), Google Fit, Samsung Health or Garmin.",
                        )}
                      </div>
                    </div>
                    <Toggle
                      checked={source === "steps"}
                      onChange={async (on) => {
                        if (!on) return setSource(undefined);
                        const s = await requestSteps();
                        if (!s.available)
                          return alert(
                            L(
                              "Health Connect jest niedostępny na tym telefonie.",
                              "Health Connect isn't available on this phone.",
                            ),
                          );
                        if (!s.granted)
                          return alert(
                            L(
                              "Bez zgody na odczyt kroków nie da się ich pobierać.",
                              "No permission to read steps, no steps. Simple as that.",
                            ),
                          );
                        setSource("steps");
                        const g = {
                          type: "count" as const,
                          target: goalTarget,
                          step: goalStep,
                          unit: goalUnit,
                        };
                        if (inThousands(g)) {
                          // "8" with unit "1000" -> 8000 steps
                          const n = stepsGoal(g);
                          setGoalTarget(n.target);
                          setGoalStep(n.step ?? 1000);
                          setGoalUnit(n.unit ?? "");
                          return;
                        }
                        if (!goalUnit) setGoalUnit(L("kroków", "steps"));
                        if (goalStep === 1 && goalTarget >= 1000) setGoalStep(1000);
                      }}
                    />
                  </div>
                )}
                {isNative && goalType === "minutes" && (
                  <AppsSourceBox
                    draft={{ name, icon, kind }}
                    on={source === "apps"}
                    onToggle={(on) => {
                      if (!on) return setSource(undefined);
                      setSource("apps");
                      if (apps.length === 0) setApps(suggestedApps({ name, icon, kind }, null));
                    }}
                    apps={apps}
                    setApps={setApps}
                  />
                )}
              </div>
            )}
          </Section>
        )}

        {!avoid && (
          <Section title={L("Kolor", "Color")}>
            <div className="flex flex-wrap gap-3">
              {HABIT_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  className="h-10 w-10 rounded-full transition"
                  style={{
                    backgroundColor: HABIT_COLOR_VAR[c],
                    outline: color === c ? "3px solid var(--foreground)" : "none",
                    outlineOffset: 2,
                  }}
                  aria-label={colorNames[c]}
                />
              ))}
            </div>
          </Section>
        )}

        <Section title={L("Ikona", "Icon")}>
          <div className="grid grid-cols-6 gap-2">
            {HABIT_ICONS.map((i) => (
              <button
                key={i}
                onClick={() => setIcon(i)}
                className="grid aspect-square place-items-center rounded-xl bg-card transition"
                style={{
                  outline:
                    icon === i ? `2px solid ${avoid ? AVOID_COLOR : "var(--primary)"}` : "none",
                }}
              >
                <HabitIcon name={i} size={20} strokeWidth={1.8} />
              </button>
            ))}
          </div>
        </Section>

        <Section title={L("Harmonogram", "Schedule")}>
          <div className="grid grid-cols-3 gap-2">
            {(["daily", "weekdays", "timesPerWeek"] as const).map((t) => (
              <Chip
                key={t}
                on={type === t}
                onClick={() => setType(t)}
                accent={avoid ? AVOID_COLOR : undefined}
              >
                {t === "daily"
                  ? L("Codziennie", "Daily")
                  : t === "weekdays"
                    ? L("Wybrane dni", "Pick days")
                    : L("X / tydzień", "X / week")}
              </Chip>
            ))}
          </div>

          {type === "weekdays" && (
            <div className="mt-3 flex justify-between">
              {DAYS().map(({ label, v }) => {
                const on = days.includes(v);
                return (
                  <button
                    key={v}
                    onClick={() =>
                      setDays((d) => (on ? d.filter((x) => x !== v) : [...d, v].sort()))
                    }
                    className="h-10 w-10 rounded-full text-xs font-semibold"
                    style={{
                      backgroundColor: on ? "var(--primary)" : "var(--card)",
                      color: on ? "var(--primary-foreground)" : "var(--muted-foreground)",
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          {type === "timesPerWeek" && (
            <div className="mt-3 flex items-center justify-center rounded-2xl bg-card py-4">
              <Stepper
                value={weekTarget}
                min={1}
                max={7}
                onChange={setWeekTarget}
                label={`${weekTarget}×`}
              />
            </div>
          )}
        </Section>

        <Section title={L("Pora dnia", "Time of day")}>
          <div className="grid grid-cols-4 gap-2">
            {(["morning", "midday", "evening", "anytime"] as const).map((t) => (
              <Chip
                key={t}
                on={timeOfDay === t}
                onClick={() => setTimeOfDay(t)}
                accent={avoid ? AVOID_COLOR : undefined}
              >
                {t === "morning"
                  ? L("Rano", "Morning")
                  : t === "midday"
                    ? L("W dzień", "Daytime")
                    : t === "evening"
                      ? L("Wieczór", "Evening")
                      : L("Obojętnie", "Anytime")}
              </Chip>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {L(
              "Na tej podstawie widżet „Następne zadanie” i plan dnia podpowiadają, co robić teraz. „Obojętnie” = aplikacja uczy się, kiedy zwykle to robisz.",
              "The “Next habit” widget and the day plan use this to suggest what to do now. “Anytime” = the app learns when you usually do it.",
            )}
          </p>
        </Section>

        <Section title={L("Przypomnienie", "Reminder")}>
          <div className="rounded-2xl bg-card p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">
                {L("Przypominaj codziennie", "Remind me daily")}
              </span>
              <Toggle checked={reminderOn} onChange={setReminderOn} />
            </div>
            {reminderOn && (
              <div className="mt-3 flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{L("Godzina", "Time")}</span>
                <input
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="rounded-xl border border-border bg-background px-3 py-1.5 text-sm outline-none"
                />
              </div>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              {L(
                "Powiadomienie o tej godzinie każdego dnia. Włącz powiadomienia w Ustawieniach.",
                "A notification at this time every day. Turn on notifications in Settings.",
              )}
            </p>
          </div>
        </Section>

        {disabledReason && (
          <p className="mt-4 text-center text-xs text-destructive">{disabledReason}</p>
        )}
      </div>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Chip({
  on,
  onClick,
  accent,
  children,
}: {
  on: boolean;
  onClick: () => void;
  accent?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className="rounded-full px-2 py-2 text-xs font-medium"
      style={{
        backgroundColor: on ? (accent ?? "var(--primary)") : "var(--card)",
        color: on ? "var(--primary-foreground)" : "var(--foreground)",
      }}
    >
      {children}
    </button>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm">{label}</span>
      {children}
    </div>
  );
}

function NumberInput({
  value,
  onChange,
  max,
  allowZero = false,
}: {
  value: number;
  onChange: (n: number) => void;
  max: number;
  allowZero?: boolean;
}) {
  return (
    <input
      type="number"
      inputMode="numeric"
      min={allowZero ? 0 : 1}
      max={max}
      value={Number.isFinite(value) ? value : ""}
      onChange={(e) =>
        onChange(Math.max(0, Math.min(max, Math.round(Number(e.target.value) || 0))))
      }
      onBlur={() => !allowZero && value < 1 && onChange(1)}
      className="w-28 rounded-xl border border-border bg-background px-3 py-1.5 text-right text-sm tabular-nums outline-none"
    />
  );
}

function Stepper({
  value,
  min,
  max,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  label: string;
}) {
  return (
    <div className="flex items-center gap-4">
      <button
        onClick={() => onChange(Math.max(min, value - 1))}
        className="h-9 w-9 rounded-full bg-secondary text-lg"
      >
        −
      </button>
      <span className="w-16 text-center text-2xl font-bold">{label}</span>
      <button
        onClick={() => onChange(Math.min(max, value + 1))}
        className="h-9 w-9 rounded-full bg-secondary text-lg"
      >
        +
      </button>
    </div>
  );
}

/** Avoid habits: "Dyskretne" - kept out of notifications, the lock screen and widgets. */
function DiscreetBox({
  on,
  auto,
  onToggle,
}: {
  on: boolean;
  auto: boolean;
  onToggle: (on: boolean) => void;
}) {
  return (
    <div className="mt-3 rounded-2xl bg-card p-4" data-discreet>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <EyeOff size={18} style={{ color: AVOID_COLOR }} />
          <span className="text-sm font-medium">{L("Dyskretne", "Discreet")}</span>
        </div>
        <Toggle checked={on} onChange={onToggle} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {L(
          "Nie pokazuje się w powiadomieniach, na ekranie blokady ani na widżetach. Na ekranie „Dziś” leży pod pierwszym ekranem: zobaczysz je, gdy przewiniesz w dół.",
          "Never shown in notifications, on the lock screen or on widgets. On the Today screen it sits below the first screen: scroll down to see it.",
        )}
        {auto &&
          L(
            " Włączone samo, bo nazwa wygląda na prywatną.",
            " Switched on automatically, the name looks private.",
          )}
      </p>
    </div>
  );
}

export function Toggle({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="relative inline-flex h-6 w-11 cursor-pointer items-center">
      <input
        type="checkbox"
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="absolute inset-0 rounded-full bg-muted peer-checked:bg-primary transition-colors" />
      <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-background transition-transform peer-checked:translate-x-5" />
    </label>
  );
}

/** Avoid habits: judge the day automatically from late-night screen time. */
/** "Minuty z aplikacji": count a minutes habit from apps (Duolingo, Busuu...), corrections by hand stay. */
function AppsSourceBox({
  draft,
  on,
  onToggle,
  apps,
  setApps,
}: {
  draft: Pick<Habit, "name" | "icon" | "kind">;
  on: boolean;
  onToggle: (on: boolean) => void;
  apps: string[];
  setApps: (a: string[]) => void;
}) {
  return (
    <div className="border-t border-border pt-3" data-apps-source>
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-sm font-medium">{L("Minuty z aplikacji", "Minutes from apps")}</div>
          <div className="text-xs text-muted-foreground">
            {on && apps.length
              ? L(
                  `Liczy czas w: ${appsList(apps)}. Przytrzymanie kafelka dalej dodaje minuty ręcznie.`,
                  `Counts time in: ${appsList(apps)}. Holding the tile still adds minutes by hand.`,
                )
              : L(
                  "Czas w wybranych aplikacjach (np. Duolingo, Kindle) wpisuje się sam. Wymaga dostępu do danych o użyciu.",
                  "Time in the apps you pick (e.g. Duolingo, Kindle) fills in by itself. Needs usage access.",
                )}
          </div>
        </div>
        <Toggle checked={on} onChange={onToggle} />
      </div>
      {on && <AppPicker habit={draft} selected={apps} onChange={setApps} />}
      {on && apps.length === 0 && (
        <p className="mt-2 text-xs" style={{ color: "var(--avoid)" }}>
          {L("Wybierz co najmniej jedną aplikację.", "Pick at least one app.")}
        </p>
      )}
    </div>
  );
}

function ScreenSourceBox({
  on,
  onToggle,
  lateAfter,
  setLateAfter,
  lateLimit,
  setLateLimit,
  lateBasis,
  setLateBasis,
}: {
  on: boolean;
  onToggle: (on: boolean) => void;
  lateAfter: string;
  setLateAfter: (v: string) => void;
  lateLimit: number;
  setLateLimit: (n: number) => void;
  lateBasis: "social" | "screen";
  setLateBasis: (b: "social" | "screen") => void;
}) {
  const [granted, setGranted] = useState<boolean | null>(null);
  useEffect(() => {
    const check = () => void screenGranted().then(setGranted);
    check();
    // Usage access is granted in system settings - re-check when we come back.
    const onVis = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  return (
    <div className="mt-3 rounded-2xl bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-sm font-medium">
            {L("Oceniaj z czasu ekranu", "Judge by screen time")}
          </div>
          <div className="text-xs text-muted-foreground">
            {L(
              "Bez klikania i bez domyślnego zaznaczenia: nocne scrollowanie dłuższe niż tolerancja = wpadka, spokojna noc = czysto (o 5:00). Do tego czasu dzień jest nierozstrzygnięty.",
              "No tapping, no default tick: late-night scrolling longer than the tolerance = slip, a quiet night = clean (at 5:00). Until then the day is undecided.",
            )}
          </div>
        </div>
        <Toggle checked={on} onChange={onToggle} />
      </div>
      {on && (
        <div className="mt-3 space-y-3 border-t border-border pt-3">
          <Row label={L("Późno, czyli po", "Late means after")}>
            <input
              type="time"
              value={lateAfter}
              onChange={(e) => e.target.value && setLateAfter(e.target.value)}
              className="rounded-xl border border-border bg-background px-3 py-1.5 text-sm outline-none"
            />
          </Row>
          <p className="text-xs text-muted-foreground">
            {L(
              "Godzina przed 5:00 (np. 00:00) oznacza tę noc po północy - liczy się noc z dnia na dzień.",
              "A time before 5:00 (e.g. 00:00) means that night after midnight - it's the night from one day into the next that counts.",
            )}
          </p>
          <Row label={L("Tolerancja (minut)", "Tolerance (minutes)")}>
            <NumberInput value={lateLimit} onChange={setLateLimit} max={240} />
          </Row>
          <div>
            <div className="mb-2 text-xs text-muted-foreground">
              {L("Co się liczy", "What counts")}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  [
                    "social",
                    L("Tylko social media", "Social media only"),
                    L(
                      "Budzik, muzyka czy podcast nie są wpadką",
                      "Alarms, music or podcasts aren't a slip",
                    ),
                  ],
                  [
                    "screen",
                    L("Cały czas ekranu", "All screen time"),
                    L("Każda minuta z włączonym ekranem", "Every minute with the screen on"),
                  ],
                ] as const
              ).map(([id, label, hint]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setLateBasis(id)}
                  aria-pressed={lateBasis === id}
                  className="rounded-xl border p-2.5 text-left transition"
                  style={{
                    borderColor: lateBasis === id ? AVOID_COLOR : "var(--border)",
                    backgroundColor:
                      lateBasis === id
                        ? "color-mix(in oklab, var(--avoid) 12%, transparent)"
                        : "transparent",
                  }}
                >
                  <div className="text-xs font-semibold">{label}</div>
                  <div className="mt-0.5 text-xs leading-snug text-muted-foreground">{hint}</div>
                </button>
              ))}
            </div>
            {lateBasis === "social" && (
              <p className="mt-2 text-xs text-muted-foreground">
                {L(
                  "Social media = TikTok, Instagram, Facebook, YouTube, X, Reddit, Snapchat, Pinterest, Twitch, LinkedIn, Threads (oprócz wyłączonych w „Szpila na żywo”).",
                  "Social media = TikTok, Instagram, Facebook, YouTube, X, Reddit, Snapchat, Pinterest, Twitch, LinkedIn, Threads (except the ones turned off in “Night guard”).",
                )}
              </p>
            )}
          </div>
          {granted === false && (
            <button
              onClick={() => void openUsageSettings()}
              className="w-full rounded-xl py-2 text-sm font-semibold"
              style={{ backgroundColor: AVOID_COLOR, color: "var(--primary-foreground)" }}
            >
              {L("Przyznaj „dostęp do danych o użyciu”", "Grant “usage access”")}
            </button>
          )}
          {granted && (
            <p className="text-xs text-muted-foreground">
              {L("Dostęp przyznany ✓", "Access granted ✓")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
