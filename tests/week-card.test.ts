import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { addDays } from "date-fns";
import { weekCardData } from "@/lib/week-card";
import { setLang } from "@/lib/i18n";
import type { Recap } from "@/lib/coach";
import { entry, habit } from "./helpers";

// Saturday 2026-11-28, 15:00 (the week of 23-29 November).
const NOW = new Date(2026, 10, 28, 15, 0);

beforeEach(() => setLang("pl"));
afterAll(() => setLang("pl"));

describe("the week as a picture", () => {
  const water = habit({ name: "Woda" }, 60, NOW);
  const gym = habit({ name: "Siłownia" }, 60, NOW);
  const food = habit({ name: "Fast food", kind: "avoid" }, 60, NOW);
  const secret = habit({ name: "Sekret", kind: "avoid", discreet: true }, 60, NOW);
  const done = [] as ReturnType<typeof entry>[];
  for (let i = 0; i < 12; i++) done.push(entry(water, addDays(NOW, -i)));
  done.push(entry(gym, addDays(NOW, -8)), entry(food, addDays(NOW, -1), { slipped: true }));

  test("the week's numbers, never a forbidden or discreet habit's name", () => {
    const d = weekCardData([water, gym, food, secret], done, NOW, "Piotr");
    expect(d.range).toBe("23-29 listopada");
    expect(d.name).toBe("Piotr");
    expect(d.days).toHaveLength(7);
    expect(d.days[5].today).toBe(true);
    expect(d.days[6].pct).toBeNull(); // Sunday hasn't happened yet
    expect(d.best).toEqual(["Woda"]);
    expect(d.worst).toEqual(["Siłownia"]);
    const all = JSON.stringify(d);
    expect(all).not.toContain("Fast food");
    expect(all).not.toContain("Sekret");
  });

  test("this week's 🤖 comment, not last week's", () => {
    const r = (day: string, text: string): Recap => ({
      day,
      kind: "week",
      title: "t",
      text,
      at: 0,
      ai: true,
    });
    const last = r("2026-11-22", "🤖 stary komentarz\n\n📊 40%");
    expect(weekCardData([water], done, NOW, null, [last]).comment).toBe("");
    const mine = r("2026-11-23", "🤖 nowy komentarz\n\n📊 60%");
    expect(weekCardData([water], done, NOW, null, [mine, last]).comment).toBe("🤖 nowy komentarz");
  });
});
