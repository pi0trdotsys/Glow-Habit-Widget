import { afterEach, describe, expect, test } from "bun:test";
import {
  checkDue,
  compareVersions,
  fetchReleases,
  laterFor,
  latestUpdate,
  notesFor,
  parseRelease,
  RELEASES_API,
  setLater,
  updateRequest,
} from "@/lib/update";
import noteVectors from "./update-notes-vectors.json";

// Shape of api.github.com/repos/.../releases/latest for v2.12.0 (trimmed; real values).
const RELEASE = {
  tag_name: "v2.12.0",
  name: "Szpila 2.12.0",
  draft: false,
  prerelease: false,
  published_at: "2026-11-15T20:40:00Z",
  body:
    "## Szpila 2.12 - postęp dnia na żywo / live daily progress\n\n" +
    '- 🔒 **Na żywo, jak w Duolingo / Live, like Duolingo** - na Androidzie 16+ „Postęp dnia” stoi na górze ekranu blokady. / On Android 16+ "Daily progress" sits at the top of the lock screen.\n' +
    "- Przełącznik: Ustawienia → Powiadomienia. / Toggle in Settings → Notifications.",
  assets: [
    {
      name: "szpila-2.12.0.apk",
      size: 6941048,
      digest: "sha256:f0c6f37cd660c097ffe9d8ee47e73006102103df5252ce46e539881cee2fd6d1",
      // GitHub uses the repository's display casing in asset URLs
      browser_download_url:
        "https://github.com/pi0trdotsys/Glow-Habit-Widget/releases/download/v2.12.0/szpila-2.12.0.apk",
    },
  ],
};

describe("in-app updates: release parsing", () => {
  test("the real release shape becomes an update", () => {
    const r = parseRelease(RELEASE)!;
    expect(r.version).toBe("2.12.0");
    expect(r.apkName).toBe("szpila-2.12.0.apk");
    expect(r.size).toBe(6941048);
    expect(r.sha256).toBe("f0c6f37cd660c097ffe9d8ee47e73006102103df5252ce46e539881cee2fd6d1");
    expect(r.apkUrl).toContain("/releases/download/v2.12.0/");
  });

  test("drafts, pre-releases, odd tags and foreign / non-APK assets are ignored", () => {
    expect(parseRelease({ ...RELEASE, draft: true })).toBeNull();
    expect(parseRelease({ ...RELEASE, prerelease: true })).toBeNull();
    expect(parseRelease({ ...RELEASE, tag_name: "nightly" })).toBeNull();
    expect(parseRelease(null)).toBeNull();
    const foreign = {
      ...RELEASE,
      assets: [{ ...RELEASE.assets[0], browser_download_url: "https://evil.example/szpila.apk" }],
    };
    expect(parseRelease(foreign)).toBeNull();
    const notApk = {
      ...RELEASE,
      assets: [
        {
          ...RELEASE.assets[0],
          browser_download_url: RELEASE.assets[0].browser_download_url + ".zip",
        },
      ],
    };
    expect(parseRelease(notApk)).toBeNull();
  });

  test("a missing or malformed digest just means no checksum (other checks still apply)", () => {
    expect(
      parseRelease({ ...RELEASE, assets: [{ ...RELEASE.assets[0], digest: null }] })!.sha256,
    ).toBe("");
    expect(
      parseRelease({ ...RELEASE, assets: [{ ...RELEASE.assets[0], digest: "md5:abc" }] })!.sha256,
    ).toBe("");
  });

  test("versions compare numerically", () => {
    expect(compareVersions("2.12.0", "2.11.0")).toBe(1);
    expect(compareVersions("2.10.0", "2.9.3")).toBe(1);
    expect(compareVersions("v2.12.0", "2.12.0")).toBe(0);
    expect(compareVersions("2.12", "2.12.0")).toBe(0);
    expect(compareVersions("2.11.9", "2.12.0")).toBe(-1);
  });

  test("release notes in one language, without markdown", () => {
    expect(notesFor(RELEASE.body, false)).toEqual([
      "🔒 Na żywo, jak w Duolingo - na Androidzie 16+ „Postęp dnia” stoi na górze ekranu blokady.",
      "Przełącznik: Ustawienia → Powiadomienia.",
    ]);
    expect(notesFor(RELEASE.body, true)).toEqual([
      '🔒 Live, like Duolingo - On Android 16+ "Daily progress" sits at the top of the lock screen.',
      "Toggle in Settings → Notifications.",
    ]);
  });

  test("the app checks on its own at most every 3 hours", () => {
    localStorage.removeItem("szpila-update-check");
    const now = Date.UTC(2026, 10, 15, 12);
    expect(checkDue(now)).toBe(true);
    localStorage.setItem("szpila-update-check", String(now - 60 * 60 * 1000));
    expect(checkDue(now)).toBe(false);
    localStorage.setItem("szpila-update-check", String(now - 3 * 60 * 60 * 1000 - 1));
    expect(checkDue(now)).toBe(true);
  });

  test("“Później” hides that version for a day, never a newer one", () => {
    const now = Date.UTC(2026, 10, 15, 12);
    setLater("2.15.0", now);
    expect(laterFor("2.15.0", now + 60 * 60 * 1000)).toBe(true);
    expect(laterFor("2.16.0", now + 60 * 60 * 1000)).toBe(false);
    expect(laterFor("2.15.0", now + 25 * 60 * 60 * 1000)).toBe(false);
  });
});

/** A release as the list endpoint returns it, with `n` numbered changes. */
const release = (version: string, n: number, over: object = {}) => ({
  tag_name: `v${version}`,
  name: `Szpila ${version}`,
  draft: false,
  prerelease: false,
  published_at: "2026-11-28T14:00:00Z",
  body: Array.from(
    { length: n },
    (_, i) => `- **Zmiana ${version}.${i} / Change ${version}.${i}** - opis. / Description.`,
  ).join("\n"),
  assets: [
    {
      name: `szpila-${version}.apk`,
      size: 1,
      digest: null,
      browser_download_url: `https://github.com/pi0trdotsys/Glow-Habit-Widget/releases/download/v${version}/szpila-${version}.apk`,
    },
  ],
  ...over,
});

describe("in-app updates: every change since the installed version", () => {
  const LIST = [
    release("2.24.0", 2),
    release("2.23.1", 2),
    release("2.23.0", 9),
    release("2.22.0", 1),
    release("2.21.0", 1),
  ];

  test("skipped versions are listed too, newest first, up to the installed one", () => {
    const u = latestUpdate(LIST, "2.22.0")!;
    expect(u.version).toBe("2.24.0");
    expect(u.apkName).toBe("szpila-2.24.0.apk");
    expect(u.changes.map((c) => c.version)).toEqual(["2.24.0", "2.23.1", "2.23.0"]);
  });

  test("no change is cut off, however long the list", () => {
    const u = latestUpdate(LIST, "2.20.0")!;
    const all = u.changes.flatMap((c) => notesFor(c.notes, false));
    expect(all).toHaveLength(2 + 2 + 9 + 1 + 1);
    expect(all).toContain("Zmiana 2.23.0.8 - opis.");
  });

  test("the order GitHub returns does not matter; versions compare numerically", () => {
    const u = latestUpdate(
      [release("2.9.0", 1), release("2.10.0", 1), release("2.8.0", 1)],
      "2.8.0",
    )!;
    expect(u.version).toBe("2.10.0");
    expect(u.changes.map((c) => c.version)).toEqual(["2.10.0", "2.9.0"]);
  });

  test("a skipped version without an APK still shows its changes, but is never the update", () => {
    const u = latestUpdate(
      [
        release("2.25.0", 1, { assets: [] }),
        release("2.24.0", 1),
        release("2.23.0", 1, { assets: [] }),
      ],
      "2.22.0",
    )!;
    expect(u.version).toBe("2.24.0");
    expect(u.changes.map((c) => c.version)).toEqual(["2.24.0", "2.23.0"]);
  });

  test("drafts, pre-releases and odd tags stay out of the list", () => {
    const u = latestUpdate(
      [
        release("2.24.0", 1),
        release("2.23.5", 1, { draft: true }),
        release("2.23.4", 1, { prerelease: true }),
        release("2.23.3", 1, { tag_name: "nightly" }),
      ],
      "2.23.0",
    )!;
    expect(u.changes.map((c) => c.version)).toEqual(["2.24.0"]);
  });

  test("no releases, no update", () => {
    expect(latestUpdate([], "2.24.0")).toBeNull();
  });

  test("text outside bullets and wrapped bullets are kept", () => {
    const body =
      "## Szpila 2.15\n\n- **Tytuł / Title** - opis\n  ciąg dalszy. / text\n  goes on.\n\nMasz 2.13? / On 2.13?";
    expect(notesFor(body, false)).toEqual(["Tytuł - opis ciąg dalszy.", "Masz 2.13?"]);
    expect(notesFor(body, true)).toEqual(["Title - text goes on.", "On 2.13?"]);
  });
});

describe("in-app updates: the notification", () => {
  test("a tap shows the sheet, its button also starts the download", () => {
    expect(updateRequest("/update")).toBe("show");
    expect(updateRequest("/update?install=1")).toBe("install");
    expect(updateRequest("/update?install=0")).toBe("show");
  });

  test("other screens stay ordinary routes", () => {
    for (const r of ["", "/", "/recap", "/updates", "/wishlist?add=1&app=/update"]) {
      expect(updateRequest(r)).toBeNull();
    }
  });

  // UpdateNoticeTest.java checks the Java copy of notesFor() against the same file.
  test("the notification lists the same changes as the app", () => {
    for (const v of noteVectors) {
      expect(notesFor(v.notes, false)).toEqual(v.pl);
      expect(notesFor(v.notes, true)).toEqual(v.en);
    }
  });
});

describe("in-app updates: reading the release list", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });
  const serve = (pages: object[][]) => {
    const asked: string[] = [];
    globalThis.fetch = (async (url: string) => {
      asked.push(url);
      const page = Number(new URL(url).searchParams.get("page"));
      return new Response(JSON.stringify(pages[page - 1] ?? []));
    }) as unknown as typeof fetch;
    return asked;
  };

  test("one request while everything fits on one page", async () => {
    const asked = serve([[release("2.24.0", 1), release("2.23.0", 1)]]);
    expect(await fetchReleases()).toHaveLength(2);
    expect(asked).toEqual([`${RELEASES_API}&page=1`]);
  });

  test("a full page means there may be more", async () => {
    const page = Array.from({ length: 100 }, (_, i) => release(`3.${200 - i}.0`, 1));
    const asked = serve([page, [release("3.100.0", 1)]]);
    expect(await fetchReleases()).toHaveLength(101);
    expect(asked).toHaveLength(2);
  });

  test("an HTTP error is reported, not shown as “no update”", async () => {
    globalThis.fetch = (async () => new Response("", { status: 403 })) as unknown as typeof fetch;
    expect(fetchReleases()).rejects.toThrow("HTTP 403");
  });
});
