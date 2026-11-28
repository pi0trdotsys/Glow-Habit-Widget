// "Udostępnij tydzień": the week as a picture (1080x1350, good for stories and chats) - the
// week's %, vs last week, day by day, what went best / worst, the forma streak and Sunday's
// 🤖 comment. Only build habits are named, never a forbidden or discreet one: the picture
// leaves the phone. Drawn on a canvas in the app's own colours and fonts.
import { Capacitor, registerPlugin } from "@capacitor/core";
import { addDays, format, startOfWeek } from "date-fns";
import type { Completion, Habit } from "./habits/types";
import { weeklyReport } from "./habits/utils";
import { weekFacts } from "./habits/coach-facts";
import { formaStreaks } from "./habits/gamification";
import { dateLocale, isEn, L } from "./i18n";
import type { Recap } from "./coach";
import { recapBlocks, recapDay } from "./coach";

export interface WeekCard {
  /** "24-30 listopada". */
  range: string;
  name: string;
  pct: number;
  /** Last week up to the same point, null in the first week. */
  prev: number | null;
  days: { label: string; pct: number | null; today: boolean }[];
  best: string[];
  worst: string[];
  streak: number;
  /** This week's 🤖 comment (Sunday's recap), or "". */
  comment: string;
}

/** What goes on the picture. Pure. */
export function weekCardData(
  habits: Habit[],
  completions: Completion[],
  now: Date,
  userName: string | null,
  recaps: Recap[] = [],
): WeekCard {
  const r = weeklyReport(habits, completions, now);
  const f = weekFacts(habits, completions, now);
  const start = startOfWeek(now, { weekStartsOn: 1 });
  const end = addDays(start, 6);
  const sameMonth = start.getMonth() === end.getMonth();
  const range = sameMonth
    ? `${format(start, "d")}-${format(end, isEn() ? "d MMMM" : "d MMMM", { locale: dateLocale() })}`
    : `${format(start, "d MMM", { locale: dateLocale() })} - ${format(end, "d MMM", { locale: dateLocale() })}`;
  const weekKey = format(start, "yyyy-MM-dd");
  const week = recaps.find((x) => x.kind === "week" && recapDay(x) >= weekKey && x.ai);
  return {
    range,
    name: userName ?? "",
    pct: r.thisWeek.rate,
    prev: r.noBaseline ? null : r.lastWeek.rate,
    days: r.days.map((d) => ({ label: d.label, pct: d.now, today: d.isToday })),
    best: f.best,
    worst: f.worst,
    streak: formaStreaks(habits, completions, now).current,
    comment: week ? (recapBlocks(week.text)[0] ?? "") : "",
  };
}

export const CARD_W = 1080;
export const CARD_H = 1350;

interface Palette {
  bg: string;
  card: string;
  fg: string;
  muted: string;
  primary: string;
  avoid: string;
  font: string;
  display: string;
}

/** The app's colours and fonts right now (theme), with safe fallbacks. */
export function appPalette(): Palette {
  const fallback: Palette = {
    bg: "#16151d",
    card: "#22202c",
    fg: "#f4f5f9",
    muted: "#a9afbf",
    primary: "#59e0ad",
    avoid: "#ff5a6e",
    font: "system-ui, sans-serif",
    display: "system-ui, sans-serif",
  };
  if (typeof document === "undefined") return fallback;
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fb: string) => css.getPropertyValue(name).trim() || fb;
  const h1 = document.querySelector("h1");
  return {
    bg: v("--background", fallback.bg),
    card: v("--card", fallback.card),
    fg: v("--foreground", fallback.fg),
    muted: v("--muted-foreground", fallback.muted),
    primary: v("--primary", fallback.primary),
    avoid: v("--avoid", fallback.avoid),
    font: getComputedStyle(document.body).fontFamily || fallback.font,
    display: h1 ? getComputedStyle(h1).fontFamily : fallback.display,
  };
}

/** Lines of `text` that fit `width` (at most `max`, the last one ends with "…"). */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width <= width) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = w;
    if (lines.length === max) break;
  }
  if (lines.length < max && line) lines.push(line);
  if (lines.length === max && words.join(" ") !== lines.join(" ")) {
    let last = lines[max - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1);
    lines[max - 1] = `${last.replace(/[\s,.;:-]+$/, "")}…`;
  }
  return lines;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draws the card on a CARD_W x CARD_H canvas. */
export function drawWeekCard(
  ctx: CanvasRenderingContext2D,
  d: WeekCard,
  p: Palette = appPalette(),
) {
  const W = CARD_W;
  const H = CARD_H;
  const PAD = 84;
  // background: the app's background with a soft glow of its accent
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.85, 120, 40, W * 0.85, 120, 760);
  glow.addColorStop(0, p.primary);
  glow.addColorStop(1, "transparent");
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;

  ctx.textBaseline = "alphabetic";
  // header
  ctx.fillStyle = p.muted;
  ctx.font = `600 30px ${p.font}`;
  ctx.fillText(L("SZPILA · MÓJ TYDZIEŃ", "SZPILA · MY WEEK"), PAD, PAD + 30);
  ctx.fillStyle = p.fg;
  ctx.font = `700 52px ${p.display}`;
  ctx.fillText(d.name ? `${d.name}, ${d.range}` : d.range, PAD, PAD + 100);

  // the big %
  ctx.font = `800 230px ${p.display}`;
  ctx.fillStyle = p.primary;
  const big = `${d.pct}%`;
  ctx.fillText(big, PAD - 8, PAD + 340);
  const bigW = ctx.measureText(big).width;
  if (d.prev != null) {
    const delta = d.pct - d.prev;
    const up = delta >= 0;
    const label =
      delta === 0
        ? L("tak samo jak tydzień temu", "same as last week")
        : `${up ? "▲" : "▼"} ${Math.abs(delta)} ${L("pkt", "pts")}`;
    ctx.font = `700 40px ${p.font}`;
    const x = PAD + bigW + 30;
    ctx.fillStyle = delta === 0 ? p.muted : up ? p.primary : p.avoid;
    ctx.fillText(label, x, PAD + 260);
    ctx.font = `500 30px ${p.font}`;
    ctx.fillStyle = p.muted;
    ctx.fillText(L(`tydzień temu ${d.prev}%`, `last week ${d.prev}%`), x, PAD + 310);
  }

  // day by day
  const chartTop = PAD + 420;
  // the bars take whatever the rows and the comment below leave (nothing overlaps)
  const rows = (d.best.length ? 1 : 0) + (d.worst.length ? 1 : 0) + (d.streak > 0 ? 1 : 0);
  ctx.font = `500 34px ${p.font}`;
  const commentLines = d.comment ? wrap(ctx, d.comment, W - PAD * 2 - 64, 3) : [];
  const boxH = commentLines.length ? 56 + commentLines.length * 48 : 0;
  const footerTop = H - PAD - 50;
  const below = 130 + rows * 62 + (boxH ? boxH + 24 : 0);
  const chartH = Math.max(150, Math.min(560, footerTop - chartTop - below));
  const gap = 22;
  const barW = (W - PAD * 2 - gap * 6) / 7;
  d.days.forEach((day, i) => {
    const x = PAD + i * (barW + gap);
    roundRect(ctx, x, chartTop, barW, chartH, 22);
    ctx.fillStyle = p.card;
    ctx.fill();
    if (day.pct != null) {
      const h = Math.max(14, (chartH * Math.min(100, day.pct)) / 100);
      roundRect(ctx, x, chartTop + chartH - h, barW, h, 22);
      ctx.fillStyle = p.primary;
      ctx.globalAlpha = day.today ? 1 : 0.75;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = p.fg;
      ctx.font = `700 30px ${p.font}`;
      const t = `${day.pct}`;
      ctx.fillText(t, x + (barW - ctx.measureText(t).width) / 2, chartTop - 16);
    }
    ctx.fillStyle = day.today ? p.fg : p.muted;
    ctx.font = `${day.today ? 700 : 500} 30px ${p.font}`;
    ctx.fillText(
      day.label,
      x + (barW - ctx.measureText(day.label).width) / 2,
      chartTop + chartH + 48,
    );
  });

  // best / to improve / forma
  let y = chartTop + chartH + 130;
  const row = (icon: string, title: string, value: string, color: string) => {
    ctx.font = `600 34px ${p.font}`;
    ctx.fillStyle = color;
    ctx.fillText(`${icon} ${title}`, PAD, y);
    const tw = ctx.measureText(`${icon} ${title}`).width;
    ctx.fillStyle = p.fg;
    ctx.font = `500 34px ${p.font}`;
    const line = wrap(ctx, value, W - PAD * 2 - tw - 16, 1)[0] ?? "";
    ctx.fillText(line, PAD + tw + 16, y);
    y += 62;
  };
  if (d.best.length) row("✅", L("Najlepiej:", "Best:"), d.best.join(", "), p.primary);
  if (d.worst.length) row("⏳", L("Do poprawy:", "To improve:"), d.worst.join(", "), p.muted);
  if (d.streak > 0) {
    row(
      "🔥",
      L("Forma:", "Streak:"),
      isEn()
        ? `${d.streak} day${d.streak === 1 ? "" : "s"}`
        : `${d.streak} ${d.streak === 1 ? "dzień" : "dni"}`,
      p.muted,
    );
  }

  // Sunday's 🤖 comment
  if (commentLines.length) {
    ctx.font = `500 34px ${p.font}`;
    const boxY = y - 30;
    roundRect(ctx, PAD, boxY, W - PAD * 2, boxH, 32);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.fillStyle = p.fg;
    commentLines.forEach((l, i) => ctx.fillText(l, PAD + 32, boxY + 62 + i * 48));
  }

  // footer
  ctx.font = `600 30px ${p.font}`;
  ctx.fillStyle = p.muted;
  ctx.fillText(
    L("Szpila 🐱 · nawyki z pazurem", "Szpila 🐱 · habits with claws"),
    PAD,
    H - PAD + 10,
  );
}

/** The card as a PNG data URL (null without a canvas, e.g. tests). */
export function renderWeekCard(d: WeekCard): string | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  drawWeekCard(ctx, d);
  return canvas.toDataURL("image/png");
}

const Native = registerPlugin<{
  shareImage(opts: { name: string; base64: string; caption?: string }): Promise<void>;
}>("HabitWidget");

/** Shares the card: the system share sheet in the app, the Web Share API or a download on the web. */
export async function shareWeekCard(
  dataUrl: string,
  d: WeekCard,
): Promise<"shared" | "downloaded" | "failed"> {
  const name = `szpila-tydzien-${d.range.replace(/\s+/g, "")}.png`;
  const caption = L(
    `Mój tydzień w Szpili: ${d.pct}%${d.prev != null ? ` (tydzień temu ${d.prev}%)` : ""}`,
    `My week in Szpila: ${d.pct}%${d.prev != null ? ` (last week ${d.prev}%)` : ""}`,
  );
  try {
    if (Capacitor.isNativePlatform()) {
      await Native.shareImage({ name, base64: dataUrl, caption });
      return "shared";
    }
    const blob = await (await fetch(dataUrl)).blob();
    const file = new File([blob], name, { type: "image/png" });
    if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text: caption });
      return "shared";
    }
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = name;
    a.click();
    return "downloaded";
  } catch {
    return "failed";
  }
}
