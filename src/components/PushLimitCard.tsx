import { BellOff } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { openFix } from "@/lib/diagnostics";
import { L } from "@/lib/i18n";

/** Settings: the daily notification limit (PushBudget.java) + the way to the system's channels. */
export function PushLimitCard({
  limit,
  disabled,
  onChange,
}: {
  limit: number;
  disabled: boolean;
  onChange: (n: number) => void;
}) {
  return (
    <div className="rounded-2xl bg-card p-4" data-push-limit>
      <div>
        <div className="flex items-center gap-3">
          <BellOff size={18} className="shrink-0 text-primary" />
          <span className="font-medium">
            {L("Najwyżej powiadomień dziennie", "Most notifications a day")}
          </span>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-2">
          {[1, 3, 5, 8].map((n) => (
            <button
              key={n}
              type="button"
              disabled={disabled}
              aria-pressed={limit === n}
              onClick={() => onChange(n)}
              className="rounded-full py-2 text-xs font-semibold disabled:opacity-40"
              style={
                limit === n
                  ? { backgroundColor: "var(--primary)", color: "var(--primary-foreground)" }
                  : { backgroundColor: "var(--background)" }
              }
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {L(
          "Razem: poranny raport, szpile i kroki, podsumowanie. Wieczorne podsumowanie zawsze ma swoje miejsce. Gdy szpile nic nie dają, Szpila robi przerwę na dzień albo dłużej. Strażnik telefonu i przypomnienia z własną godziną nie wchodzą do limitu.",
          "All together: the morning report, jabs and steps, the recap. The evening recap always keeps its place. When jabs don't help, Szpila takes a day off or more. The phone guard and reminders with their own time aren't counted.",
        )}
      </p>
      {Capacitor.isNativePlatform() && (
        <button
          type="button"
          onClick={() => void openFix("notifications")}
          className="mt-3 w-full rounded-xl border border-border py-2 text-xs font-semibold"
        >
          {L("Wycisz wybrane rodzaje w telefonie", "Mute chosen kinds in the phone's settings")}
        </button>
      )}
    </div>
  );
}
