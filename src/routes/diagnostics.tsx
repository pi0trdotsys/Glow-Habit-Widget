import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ChevronLeft, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  evaluate,
  openFix,
  problems,
  readDiagnostics,
  type Check,
  type DiagReport,
  type Level,
} from "@/lib/diagnostics";
import { openApp, openUsageSettings, requestSteps } from "@/lib/sensors";
import { testCoach } from "@/lib/coach";
import { L } from "@/lib/i18n";

export const Route = createFileRoute("/diagnostics")({
  head: () => ({ meta: [{ title: L("Diagnostyka - Szpila", "Diagnostics - Szpila") }] }),
  component: DiagnosticsPage,
});

const DOT: Record<Level, string> = {
  bad: "var(--avoid)",
  warn: "#ffb547",
  info: "var(--muted-foreground)",
  ok: "var(--primary)",
};

/**
 * "Diagnostyka": everything that quietly breaks Szpila on this phone, green to red, with a
 * button that opens the right settings screen. Re-read on every return to the app.
 */
function DiagnosticsPage() {
  const [report, setReport] = useState<DiagReport | null | undefined>(undefined);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = () => void readDiagnostics().then(setReport);
  useEffect(() => {
    load();
    // back from a settings screen: show what changed
    const onVis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const fix = async (c: Check) => {
    if (!c.fix) return;
    setBusy(c.id);
    setNote("");
    try {
      if (c.fix === "steps") await requestSteps();
      else if (c.fix === "usage") await openUsageSettings();
      else if (c.fix === "coachTest") {
        const r = await testCoach();
        setNote(
          r.ok
            ? L(
                `Serwer AI odpowiada (${r.model ?? "model"}).`,
                `The AI server answers (${r.model ?? "model"}).`,
              )
            : L(
                `Serwer AI: ${r.error ?? "brak odpowiedzi"}.`,
                `AI server: ${r.error ?? "no answer"}.`,
              ),
        );
      } else if (c.fix.startsWith("open:")) await openApp(c.fix.slice(5));
      else if (!(await openFix(c.fix))) {
        setNote(L("Nie udało się otworzyć ustawień.", "Couldn't open the settings."));
      }
    } finally {
      setBusy(null);
      load();
    }
  };

  const checks = report ? evaluate(report) : [];
  const issues = problems(checks).length;

  return (
    <AppShell>
      <header className="flex items-center gap-2 px-5 pt-10 pb-2">
        <Link
          to="/settings"
          className="-ml-2 grid h-10 w-10 place-items-center rounded-full"
          aria-label={L("Wstecz", "Back")}
        >
          <ChevronLeft size={22} />
        </Link>
        <h1 className="flex-1 font-display text-2xl font-bold tracking-tight">
          {L("Diagnostyka", "Diagnostics")}
        </h1>
        <button
          type="button"
          onClick={load}
          className="grid h-10 w-10 place-items-center rounded-full"
          aria-label={L("Odśwież", "Refresh")}
        >
          <RefreshCw size={18} />
        </button>
      </header>
      <div className="px-5" data-diagnostics>
        {report === undefined ? null : report === null ? (
          <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground">
            {L(
              "Diagnostyka działa w aplikacji na telefonie.",
              "Diagnostics work in the phone app.",
            )}
          </p>
        ) : (
          <>
            <p className="mb-3 text-sm text-muted-foreground" data-diag-summary>
              {issues === 0
                ? L("Wszystko działa, jak trzeba.", "Everything works as it should.")
                : L(
                    `${issues} ${issues === 1 ? "rzecz wymaga" : issues < 5 ? "rzeczy wymagają" : "rzeczy wymaga"} uwagi.`,
                    `${issues} ${issues === 1 ? "thing needs" : "things need"} attention.`,
                  )}
              {report.version ? ` · Szpila ${report.version}` : ""}
            </p>
            {note && (
              <p className="mb-3 rounded-xl bg-card p-3 text-xs" data-diag-note>
                {note}
              </p>
            )}
            <div className="space-y-2">
              {checks.map((c) => (
                <div
                  key={c.id}
                  className="flex items-start gap-3 rounded-2xl bg-card p-3"
                  data-diag={c.id}
                  data-level={c.level}
                >
                  <span
                    className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: DOT[c.level] }}
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{c.title}</div>
                    <div className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      {c.detail}
                    </div>
                  </div>
                  {c.fix && (
                    <button
                      type="button"
                      disabled={busy === c.id}
                      onClick={() => void fix(c)}
                      className="shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                      style={
                        c.level === "bad" || c.level === "warn"
                          ? {
                              backgroundColor: "var(--primary)",
                              color: "var(--primary-foreground)",
                            }
                          : { backgroundColor: "var(--background)" }
                      }
                    >
                      {c.fixLabel ?? L("Napraw", "Fix")}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
