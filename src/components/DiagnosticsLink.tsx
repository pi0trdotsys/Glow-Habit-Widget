import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ChevronRight, Stethoscope } from "lucide-react";
import { evaluate, problems, readDiagnostics } from "@/lib/diagnostics";
import { L } from "@/lib/i18n";

/** Settings → Dane: the way to "Diagnostyka", with how many things need attention. */
export function DiagnosticsLink() {
  const [issues, setIssues] = useState<number | null>(null);
  useEffect(() => {
    void readDiagnostics().then((r) => setIssues(r ? problems(evaluate(r)).length : null));
  }, []);
  return (
    <Link
      to="/diagnostics"
      className="flex items-center gap-3 rounded-2xl bg-card p-4"
      data-diagnostics-link
    >
      <Stethoscope size={18} className="shrink-0 text-primary" />
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{L("Diagnostyka", "Diagnostics")}</span>
        <span className="block text-xs text-muted-foreground">
          {issues == null
            ? L(
                "bateria, powiadomienia, kroki, serwer AI",
                "battery, notifications, steps, AI server",
              )
            : issues === 0
              ? L("wszystko działa", "everything works")
              : L(`do poprawy: ${issues}`, `to fix: ${issues}`)}
        </span>
      </span>
      {issues != null && issues > 0 && (
        <span
          className="grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold"
          style={{ backgroundColor: "var(--avoid)", color: "white" }}
        >
          {issues}
        </span>
      )}
      <ChevronRight size={18} className="shrink-0 text-muted-foreground" />
    </Link>
  );
}
