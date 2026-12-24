<div align="center">

<img src="public/icon-192.png" width="96" alt="">

# Szpila

**An Android habit tracker with a mean cat that jabs you when you slack off.**

🇬🇧 English · [🇵🇱 Polski](README.pl.md)

[![CI](https://github.com/pi0trdotsys/Glow-Habit-Widget/actions/workflows/ci.yml/badge.svg)](https://github.com/pi0trdotsys/Glow-Habit-Widget/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/pi0trdotsys/Glow-Habit-Widget)](https://github.com/pi0trdotsys/Glow-Habit-Widget/releases/latest)
![Android 7+](https://img.shields.io/badge/Android-7%2B-3DDC84?logo=android&logoColor=white)
[![License](https://img.shields.io/github/license/pi0trdotsys/Glow-Habit-Widget)](LICENSE)
[![OpenSSF Scorecard](https://img.shields.io/ossf-scorecard/github.com/pi0trdotsys/Glow-Habit-Widget?label=scorecard)](https://scorecard.dev/viewer/?uri=github.com/pi0trdotsys/Glow-Habit-Widget)

[**Download**](https://github.com/pi0trdotsys/Glow-Habit-Widget/releases/latest) · [All features](docs/features.md) · [Changelog](https://github.com/pi0trdotsys/Glow-Habit-Widget/releases) · [Report a problem](https://github.com/pi0trdotsys/Glow-Habit-Widget/issues)

</div>

Habits with claws: do what you want to do, quit what you don't, and when you let go, a mean cat reminds you. Painfully. *Szpila* is Polish
for "pin", and for a cheap shot. The cat also keeps an eye on the phone itself: it steps in when you scroll after midnight and shows you
the bill in the morning.

The app speaks Polish and English, has eleven themes, works offline and needs no account. Everything you write down stays on your phone.

> **Szpila swears by default.** Prefer it polite? Choose **Settings → Szpila → Gentle**.

## Screenshots

| Today | The cat and its challenges | Recent nights | Week against week |
|:---:|:---:|:---:|:---:|
| <img src="docs/screenshots/en/today.png" width="200" alt="Today: 81% of the day done, a line from the cat, one habit for right now, six habit rings and the forbidden list"> | <img src="docs/screenshots/en/cat.png" width="200" alt="The Szpila tab: 17 days in form in a row, three weekly challenges and the first faces of the cat"> | <img src="docs/screenshots/en/nights.png" width="200" alt="Recent nights: how long you slept, when the phone went down, and social media after midnight on two of the five nights"> | <img src="docs/screenshots/en/report.png" width="200" alt="Week over week: 97% now and 85% a week ago, a chart day by day and connections between habits"> |

There are more pictures, also of the themes, in [Szpila in detail](docs/features.md).

## Features

- **A cat with a line for everything**: over 1,500 jabs matched to the habit and the moment, 3, 5 or 8 a day, with quiet hours and a gentle
  mode.
- **Habits to do and habits to quit**: for the forbidden ones you confirm "clean today" every day, and the private ones never show in
  notifications or on widgets.
- **Nights without scrolling**: a warning before midnight, jabs when you open social media, a full-screen block, an optional curfew and a
  bill in the morning.
- **Social media in moderation**: blocked in the morning until your first habits are done, then a daily limit or a bank of minutes that you
  earn with habits and steps.
- **A day that plans itself**: one habit for right now and the rest spread over the day. Hold a tile to log it, hold longer to enter an
  amount, swipe to undo.
- **Streaks that survive a bad day**: every habit has a minimum version, and after a missed day comes a rescue day.
- **A cat that grows with you**: good days unlock new faces and moods, and new challenges come every Monday.
- **Honest numbers**: this week against the same point of last week, a 90-day trend, months, links between habits, CSV export and a picture
  of the week to share.
- **No need to open the app**: four widgets, an ongoing notification with quick buttons (a live one on Android 16) and a Quick Settings
  tile.
- **Less typing**: steps and sleep from Health Connect, minutes from learning apps, water from
  [Kropi](https://github.com/pi0trdotsys/Hydration-Buddy), and no jabs during the meetings in your calendar.

How each of these works, with the exact rules and numbers: [Szpila in detail](docs/features.md).

## Getting started

### Install

You need Android 7.0 or newer.

1. Open the [latest release](https://github.com/pi0trdotsys/Glow-Habit-Widget/releases/latest) on your phone and download the
   `szpila-….apk` file.
2. Open the file. If Android asks, allow your browser to install apps.
3. Start Szpila, pick a language, type your name and allow notifications.

You start with ready-made habits: brushing teeth, water, 8000 steps, reading, coding, a foreign language, scrolling in bed and fast food.
Change them, delete them or add your own, also from more than 20 templates.

> **Coming from Loop 2.x?** It is the same app under a new name: install Szpila over it and your data stays. From version 1.x, uninstall
> the old app first.

### Two minutes that make the difference

| Where | What it gives you |
|---|---|
| The question about notifications → **Allow** | Jabs, the progress bar and the bill for the night |
| Settings → Guard → Auto-tracking → **Open** | The night guard, the bill, the morning block and the daily limit |
| Settings → Guard → Night guard → **Allow** | The full-screen block after the third jab |
| Settings → Guard → **Curfew** | After midnight only the alarm, calls and the apps you allow work |
| Settings → Guard → **Social media by day** | Morning habits first and the daily limit |
| Settings → Guard → Auto-tracking → **Connect** | Steps from your band fill in by themselves (in Mi Fitness: Profile → Health Connect) |
| Phone settings → Battery → Szpila → **No restrictions** | Jabs and the night guard come on time, which matters most on Xiaomi, POCO and Samsung |
| Hold the home screen → **Widgets** → Szpila | The cat always in sight |

### Update

From version 2.13 the app updates itself; older versions need a newer APK installed by hand once. Szpila asks GitHub for new versions when
you open it, at most every 3 hours, and in the background, at most every 6 hours, also when the app is closed. You then get a notification
and a list of everything that has changed since your version, including the versions you skipped. **Update now** downloads the file and
opens Android's installer. The notification shows the changes too and has an **Update** button; it comes once per version, without a sound at
night, and you can turn it off in **Settings → Notifications → New Szpila version**.

Before installing, Szpila checks that the file comes from this repository, matches the SHA-256 checksum given by GitHub and has the same
signature as the installed app. To check by hand, go to **Settings → Data → App version**.

### Build from source

You need [Bun](https://bun.sh), and for the Android app also JDK 21 and the Android SDK.

```bash
git clone https://github.com/pi0trdotsys/Glow-Habit-Widget.git
cd Glow-Habit-Widget
bun install
bun run dev         # the web version at http://localhost:8080

bun run build:cap   # static build for Capacitor
bun x cap sync android
cd android
./gradlew :app:assembleRelease
```

In a browser you get the habits, the cat and the reports. Widgets, notifications, the guard, automatic steps and updates need Android.

## Coach server (optional)

In the evening Szpila sums up your day on its own, with one tip for tomorrow. If you have a server at home, a small language model running
on it can add a comment in the style of a friend: to the day, to the week on Sunday, and to the morning forecast. You type its address and
token in Settings → Notifications → **Day recap**. The setup is described, in Polish, in [`server/szpila-coach`](server/szpila-coach).

## Privacy

Szpila has no account, no ads and no analytics, and your habits are kept only on your phone. Usage access, the calendar and Health Connect
are optional, and what the app reads there also stays on the phone.

The app connects to the internet in two cases:

- **Updates**: it asks GitHub for new versions and downloads one only after you tap **Update now**. GitHub then sees your IP address, as
  with any visit to a website, but gets nothing about you or your habits.
- **Your own coach server**: only if you set one up. It gets your name, percentages, the names of habits, never the private ones, and
  the reasons behind the forecast.

Every day Szpila saves a copy to `Download/Szpila/Kopie/Automatyczne` and keeps the last 14. Copies you make yourself go to
`Download/Szpila/Kopie`, and CSV files to `Download/Szpila/Eksport`. In **Settings → Data** you see all copies with their dates and restore
or delete them with one tap; before restoring, the current data is saved as a separate copy. You can also send a copy to a cloud drive or
by email. If you use Android's own backup, the system may save the app's data in your Google account too.

## Tech stack

- **Interface:** React 19, TypeScript, TanStack Start, Tailwind CSS 4, built with Vite and Bun
- **Android app:** Capacitor 8, with Java and Kotlin for the widgets, notifications, the night guard (a foreground service and usage
  statistics), the block over other apps, Health Connect and screen time; Gradle, minSdk 24, target SDK 36
- **Coach server:** Python, Docker and Ollama
- **Automation:** GitHub Actions for lint, tests, the web build and security checks

## Development

```bash
bun run test       # logic: planner, forbidden habits, statistics, nights, guard, translations
bun run test:e2e   # builds the app and tests it in headless Edge or Chrome
bun run lint
cd android && ./gradlew testReleaseUnitTest   # native logic, after "bun x cap sync android"
```

If the end-to-end tests do not find your browser, give its path in `E2E_BROWSER`.

- **Data** lives in `localStorage` and is mirrored to `SharedPreferences`, where the native side reads it:
  [`src/lib/widget/bridge.ts`](src/lib/widget/bridge.ts).
- **The day planner** exists twice, in TypeScript and in Java. Both must give the same results for
  [`tests/planner-vectors.json`](tests/planner-vectors.json).
- **Translations** are written in place, as `L("polski", "English")` ([`src/lib/i18n.ts`](src/lib/i18n.ts)) and `WidgetShared.tr()` on the
  native side.
- **Signing** needs the git-ignored file `android/keystore.properties` with `storeFile`, `storePassword`, `keyAlias` and `keyPassword`. All
  builds share one key, so updates install without removing the app. Without this file the release APK stays unsigned.

The repository is connected to [Lovable](https://lovable.dev). Changes pushed to `main` sync with its editor, so never rewrite the
published history.

## Project status

Active. Known limits:

- How punctual the jabs and the night guard are depends on the battery settings of the phone. **Settings → Data → Diagnostics** shows what
  is blocked and helps to fix it.
- Water from Kropi works only when both apps are signed with the same key, so a copy that you build yourself does not see the published
  Kropi.
- The names of the backup folders are Polish in both languages.

## License

MIT, see [LICENSE](LICENSE). The Pixelify Sans font of the Glitch Pixel theme is under the SIL Open Font License.
