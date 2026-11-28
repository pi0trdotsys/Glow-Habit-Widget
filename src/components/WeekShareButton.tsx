import { createPortal } from "react-dom";
import { useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { Share2 } from "lucide-react";
import { useHabits } from "@/lib/habits/store";
import { useBackHandler } from "@/lib/back";
import { recaps } from "@/lib/coach";
import { L } from "@/lib/i18n";
import { renderWeekCard, shareWeekCard, weekCardData, type WeekCard } from "@/lib/week-card";

/**
 * "Udostępnij tydzień": draws the week card, shows it, then the share sheet. Only build habits
 * are named on it (weekCardData) - never a forbidden or discreet one.
 */
export function WeekShareButton({ className = "" }: { className?: string }) {
  const [card, setCard] = useState<{ url: string; data: WeekCard } | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const close = () => {
    setCard(null);
    setMsg("");
  };
  useBackHandler(!!card, close);

  const open = async () => {
    setBusy(true);
    try {
      const s = useHabits.getState();
      const data = weekCardData(s.habits, s.completions, new Date(), s.userName, await recaps());
      const url = renderWeekCard(data);
      if (url) setCard({ url, data });
    } finally {
      setBusy(false);
    }
  };
  const share = async () => {
    if (!card) return;
    const r = await shareWeekCard(card.url, card.data);
    if (r === "downloaded") setMsg(L("Zapisano obrazek.", "Picture saved."));
    else if (r === "failed") setMsg(L("Nie udało się udostępnić.", "Couldn't share."));
    else close();
  };

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => void open()}
        className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-50 ${className}`}
        style={{ backgroundColor: "var(--primary)", color: "var(--primary-foreground)" }}
        data-week-share
      >
        <Share2 size={16} /> {L("Udostępnij tydzień", "Share the week")}
      </button>
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {card && (
              <>
                <m.div
                  key="backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={close}
                  className="fixed inset-0 z-50 bg-black/60"
                />
                <m.div
                  key="sheet"
                  role="dialog"
                  aria-label={L("Udostępnij tydzień", "Share the week")}
                  data-week-share-sheet
                  initial={{ y: "110%" }}
                  animate={{ y: 0 }}
                  exit={{ y: "110%" }}
                  transition={{ type: "spring", stiffness: 420, damping: 36 }}
                  className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-md px-3"
                  style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}
                >
                  <div className="rounded-3xl border border-border bg-card p-4 shadow-2xl">
                    <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted" />
                    <img
                      src={card.url}
                      alt={L("Twój tydzień w Szpili", "Your week in Szpila")}
                      className="mx-auto max-h-[60vh] w-auto rounded-2xl"
                      data-week-card
                    />
                    {msg && <p className="mt-2 text-center text-xs text-muted-foreground">{msg}</p>}
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={close}
                        className="flex-1 rounded-xl border border-border py-2.5 text-sm"
                      >
                        {L("Anuluj", "Cancel")}
                      </button>
                      <button
                        type="button"
                        onClick={() => void share()}
                        className="flex-1 rounded-xl py-2.5 text-sm font-semibold"
                        style={{
                          backgroundColor: "var(--primary)",
                          color: "var(--primary-foreground)",
                        }}
                        data-week-share-go
                      >
                        {L("Udostępnij", "Share")}
                      </button>
                    </div>
                  </div>
                </m.div>
              </>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
