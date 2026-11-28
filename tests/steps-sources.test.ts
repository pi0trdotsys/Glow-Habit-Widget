import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { lastSeen, staleSource, type StepsSource } from "@/lib/steps";
import { setLang } from "@/lib/i18n";

// Friday 2026-11-27, 14:00.
const NOW = new Date(2026, 10, 27, 14, 0);
const ago = (min: number) => NOW.getTime() - min * 60000;
const src = (pkg: string, steps: number, lastMin?: number): StepsSource => ({
  pkg,
  label: pkg,
  steps,
  last: lastMin == null ? undefined : ago(lastMin),
});

beforeEach(() => setLang("pl"));
afterAll(() => setLang("pl"));

describe("step sources", () => {
  test("when a source last wrote, in words", () => {
    expect(lastSeen(ago(1), NOW)).toBe("przed chwilą");
    expect(lastSeen(ago(12), NOW)).toBe("12 min temu");
    expect(lastSeen(ago(185), NOW)).toBe("3 h temu");
    expect(lastSeen(new Date(2026, 10, 26, 22, 10).getTime(), NOW)).toBe("wczoraj 22:10");
  });

  test("the ring went quiet: flagged after 90 minutes, the phone never", () => {
    const ring = src("com.example.ring", 6200, 200);
    const phone = src("com.android.healthconnect.phone.x", 7000, 1);
    expect(staleSource([phone, ring], "auto", NOW)?.pkg).toBe("com.example.ring");
    expect(staleSource([src("com.example.ring", 6200, 30)], "auto", NOW)).toBeNull();
    // the chosen source counts, even with no steps today
    expect(
      staleSource(
        [src("com.example.band", 9000, 5), src("com.example.ring", 0, 900)],
        "com.example.ring",
        NOW,
      )?.pkg,
    ).toBe("com.example.ring");
    // early in the morning nothing is judged yet
    expect(staleSource([ring], "auto", new Date(2026, 10, 27, 7, 0))).toBeNull();
    // an older native side without "last": nothing to judge
    expect(staleSource([src("com.example.ring", 100)], "auto", NOW)).toBeNull();
  });
});
