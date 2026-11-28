import { createPortal } from "react-dom";
import { useEffect, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { BatteryCharging } from "lucide-react";
import { useBackHandler } from "@/lib/back";
import { L } from "@/lib/i18n";
import {
  batteryOk,
  batteryPrompt,
  openFix,
  readDiagnostics,
  type BatteryMemo,
  type DiagReport,
} from "@/lib/diagnostics";

const KEY = "szpila.battery.v1";

function loadMemo(): BatteryMemo {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) ?? "null") as BatteryMemo | null;
    return m && typeof m.asked === "boolean" ? m : { asked: false, lastOk: null };
  } catch {
    return { asked: false, lastOk: null };
  }
}

function saveMemo(m: BatteryMemo) {
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    // no storage: it may ask again next time
  }
}

/**
 * "Pozwól Szpili działać w tle": HyperOS puts apps to sleep, and then notifications come late,
 * steps from the ring stop and widgets stall. Asked once a few seconds after start, and again
 * only when the setting got worse later. The buttons open the system screens - the user decides.
 * `hold` = another sheet (an update) is up: wait.
 */
export function BatterySheet({ hold }: { hold: boolean }) {
  const [report, setReport] = useState<DiagReport | null>(null);
  const [changed, setChanged] = useState(false);

  useEffect(() => {
    if (hold) return;
    const t = setTimeout(() => {
      void readDiagnostics().then((r) => {
        if (!r) return;
        const p = batteryPrompt(r, loadMemo());
        saveMemo(p.memo);
        if (p.show) {
          setChanged(p.changed);
          setReport(r);
        }
      });
    }, 4000);
    return () => clearTimeout(t);
  }, [hold]);

  // back from the settings screen: close once it's fixed
  useEffect(() => {
    if (!report) return;
    const onVis = () => {
      if (document.visibilityState !== "visible") return;
      void readDiagnostics().then((r) => {
        if (r && batteryOk(r)) {
          saveMemo({ asked: true, lastOk: true });
          setReport(null);
        } else if (r) setReport(r);
      });
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [report]);

  const close = () => setReport(null);
  useBackHandler(!!report, close);
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {report && (
        <>
          <m.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={close}
            className="fixed inset-0 z-50 bg-black/50"
          />
          <m.div
            key="sheet"
            role="dialog"
            aria-label={L("Bateria Szpili", "Szpila's battery")}
            data-battery-sheet
            initial={{ y: "110%" }}
            animate={{ y: 0 }}
            exit={{ y: "110%" }}
            transition={{ type: "spring", stiffness: 420, damping: 36 }}
            className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-md px-3"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}
          >
            <div className="rounded-3xl border border-border bg-card p-4 shadow-2xl">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted" />
              <div className="flex items-center gap-2 text-base font-semibold">
                <BatteryCharging size={20} className="text-primary" />
                {changed
                  ? L("Szpila znów ma ograniczoną baterię", "Szpila's battery is limited again")
                  : L("Pozwól Szpili działać w tle", "Let Szpila run in the background")}
              </div>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {changed
                  ? L(
                      "Ustawienie baterii zmieniło się (np. po aktualizacji systemu albo czyszczeniu baterii). ",
                      "The battery setting changed (e.g. after a system update or a battery clean-up). ",
                    )
                  : ""}
                {L(
                  "Telefon usypia aplikacje w tle. Wtedy powiadomienia przychodzą z opóźnieniem albo wcale, kroki z pierścienia się nie odświeżają, a widżety stoją w miejscu.",
                  "The phone puts apps to sleep in the background. Then notifications come late or not at all, steps from your ring don't refresh and widgets stall.",
                )}
              </p>
              <div className="mt-4 space-y-2">
                <button
                  type="button"
                  onClick={() => void openFix(report.restricted ? "app" : "battery")}
                  className="w-full rounded-xl py-2.5 text-sm font-semibold"
                  style={{ backgroundColor: "var(--primary)", color: "var(--primary-foreground)" }}
                  data-battery-fix
                >
                  {L("Bateria: bez ograniczeń", "Battery: no restrictions")}
                </button>
                {report.xiaomi && (
                  <button
                    type="button"
                    onClick={() => void openFix("autostart")}
                    className="w-full rounded-xl border border-border py-2.5 text-sm font-semibold"
                    data-battery-autostart
                  >
                    {L("Włącz autostart", "Turn on autostart")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={close}
                  className="w-full py-2 text-sm text-muted-foreground"
                >
                  {L(
                    "Później (jest w Ustawienia → Dane → Diagnostyka)",
                    "Later (it's in Settings → Data → Diagnostics)",
                  )}
                </button>
              </div>
            </div>
          </m.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}
