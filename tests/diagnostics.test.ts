import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { batteryPrompt, evaluate, problems, type DiagReport } from "@/lib/diagnostics";
import { setLang } from "@/lib/i18n";

// Friday 2026-11-27, 14:00.
const NOW = new Date(2026, 10, 27, 14, 0);
const ago = (min: number) => NOW.getTime() - min * 60000;

const healthy = (over: Partial<DiagReport> = {}): DiagReport => ({
  now: NOW.getTime(),
  sdk: 36,
  xiaomi: false,
  notifications: true,
  blockedChannels: [],
  batteryFree: true,
  restricted: false,
  bucket: 10,
  exactAlarms: true,
  lastTick: ago(20),
  nextAlarm: NOW.getTime() + 10 * 60000,
  healthConnect: true,
  steps: true,
  stepsBackground: true,
  sleep: true,
  stepsSource: { pkg: "com.example.ring", label: "RingConn", today: 5400, last: ago(10) },
  stepHabits: 1,
  stepsSync: { at: ago(5), steps: 5400 },
  usageAccess: true,
  coach: true,
  coachLast: { at: ago(60), path: "/v1/comment", ok: true, ms: 24000 },
  widgets: 2,
  ...over,
});

beforeEach(() => setLang("pl"));
afterAll(() => setLang("pl"));

describe("diagnostyka", () => {
  test("a healthy phone: nothing to fix", () => {
    const checks = evaluate(healthy(), NOW);
    expect(problems(checks)).toEqual([]);
    expect(checks.find((c) => c.id === "background")?.detail).toBe(
      "ostatnio 20 min temu, następnie 14:10",
    );
    expect(checks.find((c) => c.id === "steps")?.title).toBe("Kroki z RingConn");
  });

  test("battery, background and notifications problems come first, each with a fix", () => {
    const checks = evaluate(
      healthy({ batteryFree: false, lastTick: ago(5 * 60), notifications: false, xiaomi: true }),
      NOW,
    );
    expect(
      checks
        .slice(0, 3)
        .map((c) => c.id)
        .sort(),
    ).toEqual(["background", "battery", "notifications"]);
    expect(checks.find((c) => c.id === "battery")?.fix).toBe("battery");
    expect(checks.find((c) => c.id === "background")?.fix).toBe("battery");
    expect(checks.find((c) => c.id === "autostart")?.fix).toBe("autostart");
    // "restricted" background goes to app info (battery: no restrictions)
    expect(evaluate(healthy({ restricted: true }), NOW).find((c) => c.id === "battery")?.fix).toBe(
      "app",
    );
  });

  test("a quiet ring and missing background reads are warnings with a way out", () => {
    const checks = evaluate(
      healthy({
        stepsSource: { pkg: "com.example.ring", label: "RingConn", today: 0, last: ago(4 * 60) },
        stepsBackground: false,
      }),
      NOW,
    );
    const steps = checks.find((c) => c.id === "steps");
    expect(steps?.level).toBe("warn");
    expect(steps?.fix).toBe("open:com.example.ring");
    expect(checks.find((c) => c.id === "stepsBackground")?.fix).toBe("steps");
  });

  test("the AI server: the last answer, or why it failed", () => {
    const bad = evaluate(
      healthy({
        coachLast: { at: ago(30), path: "/v1/comment", ok: false, ms: 9000, error: "token" },
      }),
      NOW,
    );
    expect(bad.find((c) => c.id === "coach")?.detail).toBe("30 min temu: serwer odrzucił token");
    expect(evaluate(healthy({ coach: false }), NOW).find((c) => c.id === "coach")?.level).toBe(
      "info",
    );
  });

  test("the battery prompt: once, and again only when it got worse", () => {
    const limited = healthy({ batteryFree: false });
    let p = batteryPrompt(limited, { asked: false, lastOk: null });
    expect(p.show).toBe(true);
    expect(p.changed).toBe(false);
    // "Później": not asked again while it stays limited
    p = batteryPrompt(limited, p.memo);
    expect(p.show).toBe(false);
    // fixed...
    p = batteryPrompt(healthy(), p.memo);
    expect(p.show).toBe(false);
    expect(p.memo.lastOk).toBe(true);
    // ...and limited again later (a system update): asked again, the "changed" variant
    p = batteryPrompt(limited, p.memo);
    expect(p.show).toBe(true);
    expect(p.changed).toBe(true);
  });
});
