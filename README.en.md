<div align="center">

<img src="public/icon-512.png" width="104" alt="Szpila" />

# Szpila (Glow-Habit-Widget)

**Szpila - offline Android habit tracker with a mean cat, streaks and widgets · Szpila - offline'owy tracker nawyków z wrednym kotem, seriami i widżetami**

**Habits with claws.**
Do what you want to do. Quit what you don't. Slack off, and a mean cat will remind you. Painfully.

🇬🇧 English · [🇵🇱 Polski](README.md)

<br />

[![Download APK](https://img.shields.io/github/v/release/pi0trdotsys/Glow-Habit-Widget?label=Download%20APK&style=for-the-badge&color=ff4d5e&labelColor=0b0d11)](https://github.com/pi0trdotsys/Glow-Habit-Widget/releases/latest)
&nbsp;
![Android](https://img.shields.io/badge/Android-7%2B-ff4d5e?style=for-the-badge&labelColor=0b0d11)
&nbsp;
![Offline](https://img.shields.io/badge/100%25-offline-ff4d5e?style=for-the-badge&labelColor=0b0d11)
&nbsp;
[![CI](https://github.com/pi0trdotsys/Glow-Habit-Widget/actions/workflows/ci.yml/badge.svg)](https://github.com/pi0trdotsys/Glow-Habit-Widget/actions/workflows/ci.yml)
&nbsp;
[![License](https://img.shields.io/github/license/pi0trdotsys/Glow-Habit-Widget)](LICENSE)

<br />

<img src="docs/screenshots/en/today.png" width="240" alt="Today: progress, a jab and one habit for right now" />
&nbsp;&nbsp;
<img src="docs/screenshots/en/cat.png" width="240" alt="Szpila tab: streak, weekly challenges, faces" />
&nbsp;&nbsp;
<img src="docs/screenshots/en/nights.png" width="240" alt="The bill for the last nights" />

</div>

<br />

## Features

- A mean cat with over 1,500 lines matched to the habit and the moment; a "Gentle" mode, 3/5/8 jabs a day and quiet hours.
- Habits to do and forbidden habits (daily "clean today" confirmation); discreet habits never show in notifications or on widgets.
- After-midnight tools: bedtime mode, night guard, app block, curfew and a morning "night bill".
- Morning lock for social media until morning habits are done, a daily social media limit and a minute bank.
- A self-planning day: hold a tile to complete, minimum versions that save a streak, rescue days, weekly focus and weekly challenges.
- Streaks that unlock new cat faces and moods; stats with fair week vs week, 90-day trend, month vs month, CSV export and a shareable week picture.
- Widgets (cat 4×1, next habit, icons with progress ring, list), an ongoing notification with quick buttons (live notification on Android 16+) and a Quick Settings tile.
- Steps and sleep from Health Connect (Mi Fitness, RingConn, Google Fit, Samsung Health, Garmin); calendar-aware jabs; water logged in Kropi.
- Optional AI coach on your own server ([`server/szpila-coach`](server/szpila-coach)).
- Polish and English, many themes; daily backups (last 14) and in-app updates verified by checksum and signature.
- 100% offline: no account, no cloud, no ads, no tracking.

## Tech stack

- **App UI:** React 19, TanStack Start, Tailwind CSS v4, in a **Capacitor 8** shell; Bun.
- **Native Android (Java/Kotlin):** widgets, notifications, night guard (foreground service + usage stats), overlay block, Health Connect, screen time. minSdk 24, compile/target SDK 36.
- **Optional coach server:** Python app with Docker files in `server/szpila-coach`.
- **CI:** GitHub Actions.

## Getting started

### Install the APK

1. Download **`szpila-….apk`** from [Releases](https://github.com/pi0trdotsys/Glow-Habit-Widget/releases/latest).
2. Open it on your phone and allow installs from this source.
3. Launch Szpila, pick a language, tell it your name and allow notifications.

Later versions install from inside the app: Szpila checks for a new release on
its own (when opened and in the background, even with the app closed), tells you
with a notification and offers **Update now**. It lists every change since your
version, including the versions you skipped, and checks the checksum and signature
before installing. By hand: **Settings → Data → App version**.

You start with ready-made habits: brush teeth, drink water, 8000 steps, read,
code, learn a language, scrolling in bed and fast food. Edit them, delete them
or add your own from 20+ templates.

> **Coming from Loop 2.x?** It's the same app under a new name. Install over
> it and your data stays. From 1.x, uninstall the old version first.

### Build from source

```bash
bun install
bun run dev              # web, http://localhost:8080
bun run test             # logic tests

bun run build:cap        # static build for Capacitor
bun x cap sync android
cd android
./gradlew :app:assembleRelease
```

JDK 21 required. Signing and the full list of test commands are in *For developers* at the bottom of this page.

## Project status

Active.

## License

MIT - see [LICENSE](LICENSE).

<br />

## ◉ Szpila 😼

_Szpila_ is Polish for "pin" - and for a cheap shot. It's a mean cat living in
your phone. It jabs you when habits are gathering dust, and it has a line for
everything: unbrushed teeth, 2,000 steps at 6 pm, fries. The longer you wait,
the harsher it gets. It remembers your slips. On Sunday it writes a weekly
roast you won't want to read.

Over 1,500 lines, matched to the habit and to the moment: one thing in the
morning with an empty glass, another at 3 pm with still nothing done, another
at 7 of 8 glasses, and another in the evening. Coding, learning a language,
spending, meals, porn - each gets its own repertoire.

Get it done and you get praise. Snarky, but praise.

> **Szpila swears by default.** Prefer it polite? Settings → Szpila → **"Gentle"**.
> Plus 3, 5 or 8 jabs a day and quiet hours.

## ◉ After midnight there's no mercy

- **Bedtime mode.** At 23:30 Szpila says _"put the phone down in 30 min"_
  and starts watching right away, counting down to midnight.
- **Night guard.** Opening TikTok at 00:40? **Szpila pops up instantly**,
  not tomorrow morning. A line for that exact app, harsher every 5 minutes.
- **The block.** Still scrolling after the third jab (the second before
  midnight)? The cat **covers the whole app**. Pick **"Going to bed"** or
  **hold a button for 10 seconds** if you really must - and look yourself in
  the eye while you do.
- **Curfew.** Want no phone at all after midnight? From 0:00 only the alarm,
  calls, the home screen and what you allow (e.g. sleep music) work. Any other
  app is covered at once. At midnight you won't beat the algorithm, so better
  not to have to fight it:
  - **Urgent?** Hold for 10 s and get 3 minutes on a screen darkening to red.
    Every next time that night you hold twice as long.
  - **The night costs the day.** Every social media minute after midnight
    takes 2 minutes off tomorrow's limit, every urgent pass 10 minutes.
  - **The charger.** Phone plugged in in the evening = praise and a time on
    the bill. Unplugged after midnight = a jab.
  - **A streak of clean nights** on the bill. Shame to break it.
- **The night bill.** Every morning: _"3× Instagram (22 min) · 1× YouTube
  (25 min) · 61 min on the phone after midnight · phone down around 1:40"_.
  With commentary.
- **Fair judging.** "Scrolling in bed" counts **social media only**. An alarm,
  music or a sleep podcast is not a slip. Only real phone sessions count: a
  notification lighting up the screen or a scheduled power-off doesn't pretend
  you're awake.

## ◉ By day too

- **Mornings: habits first, then Instagram.** From 5:00 social media stays
  blocked until you tick off your morning habits (teeth and the first glass of
  water by default) - right from the block.
- **Daily limit**, e.g. 60 minutes of social media. A heads-up 10 minutes
  before, jabs past the limit, the block after the third. Today shows a
  _"42/60 min"_ counter (minus what the night took), the report how many days
  you stayed within it.

## ◉ A cat that grows with you

- **A day in form** = at least 80% of your habits. Streaks of those unlock
  **new faces** (Nerd, Devil, King, Golden, DJ) and **moods**: the Coach yells
  like it's leg day, the Mafioso makes offers you can't refuse, and the Poet
  insults you in rhyme.
- **Three weekly challenges**, fresh every Monday: 5 out of 7 days, a clean
  week, zero social media after midnight, beat last week.
- **Cat at home**: on a streak it's groomed, glossy and wearing a bow tie.
  After a week of slips it's scruffy, band-aided and offended. You'll see it on
  the widget too.

<div align="center">
<img src="docs/screenshots/en/cat-faces.png" width="240" alt="Szpila's faces and moods" />
&nbsp;&nbsp;
<img src="docs/screenshots/en/trend.png" width="240" alt="90-day trend" />
&nbsp;&nbsp;
<img src="docs/screenshots/en/months.png" width="240" alt="Month vs month" />
</div>

## ◉ A day that plans itself

Open the app and see only what matters: today's progress, **one status card**
(the jab, the night bill, the morning lock, the limit - swipe sideways) and
**one habit for right now**. The rest of the day hides in a folding **plan**.
Eight glasses of water? Spread evenly from morning to night.

- **Hold** a tile: +1, done.
- **Hold longer**: +1 / +2 / +5 or a slider to enter an amount in one go.
- **Swipe sideways**: undo the last entry.
- A buzz on every step, **confetti when the day is complete**, and the cat on
  the card cheers every tick.

<div align="center">
<img src="docs/screenshots/en/sheet.png" width="240" alt="Hold longer: +1, +2, +5 or a slider" />
&nbsp;&nbsp;
<img src="docs/screenshots/en/today-glitch.png" width="240" alt="Glitch Pixel theme" />
&nbsp;&nbsp;
<img src="docs/screenshots/en/today-light.png" width="240" alt="Light theme" />
</div>

## ◉ So the goals actually happen

- **Never twice in a row.** Every habit has a **minimum version** for a bad
  day (e.g. 5 of 20 min of reading) that saves the streak. After a missed day
  comes a **rescue day** 🛟: the habit goes to the top of the plan and Szpila
  pushes exactly the minimum.
- **Weekly focus** 🎯: one habit that matters most this week. A badge, first
  place in the plan, its own jabs, a bonus challenge and a verdict in Sunday's
  roast.
- **24 h to think it over** 🛒: Allegro, AliExpress, Vinted, Zalando and other
  shops get covered by the cat. Put the thing on a list and come back after
  24 hours: "Buying it" or "Don't want it anymore" (Szpila counts the money
  saved).
- **Sleep from your band** 😴: Mi Fitness writes sleep to Health Connect, and
  the night bill shows how long you really slept and how many minutes after
  putting the phone down you fall asleep.
- **Minute bank** 💰: social media isn't free. You start with 5 minutes, get
  +10 for every habit done and +5 per 1000 steps, and a night of scrolling
  takes from the bank. Empty bank = blocked.
- **Today's forecast** 🔮: in the morning Szpila tells you what you'll most
  likely skip today and why (_"after a night with 40 min of scrolling and
  5.5 h of sleep you usually skip reading (78%)"_), while you can still act.
- **Szpila learns what works**: it remembers which jabs actually get you
  moving within 30 minutes and hits your sore spots more and more often.
- **Minutes from apps**: "Learn a language" counts itself from Duolingo and
  Busuu (reading e.g. from Kindle), and your own additions add up.
- **Calendar** 🗓: no jabs during meetings (work calendars synced to the
  phone too) and suggestions for free windows.
- **A fair week vs week**: forbidden habits count too. A clean day adds, a
  slip over the allowance subtracts, an unanswered day doesn't count yet.

## ◉ Forbidden. In red.

Fast food, scrolling in bed, sweets, porn, skipping meals, impulse shopping,
gambling. Add what you **don't** want to do and set a limit, e.g. "at most once
a week".

The rule is simple and merciless: every day you confirm **"clean today"**.
No confirmation = a slip. You can still settle yesterday in the morning, until
noon.

**Discreet.** Some forbidden habits are nobody's business. Such a habit never
shows in notifications, on the lock screen or on widgets, and on the Today screen
it sits below the first screen: you only see it when you scroll down. Porn,
alcohol, cigarettes or gambling are discreet right away, any other one is a
switch away.

## ◉ Numbers that tell the truth

- **Week vs week**, but fair: Wednesday 14:35 against Wednesday 14:35 last
  week, not against a whole finished week.
- **90-day trend** with a 7-day average and the last 30 days vs the 30 before.
- **Month vs month** up to the same day, and 6 months on one chart.
- **Links between habits**: _"The day after a late night on the phone you walk
  4,000 fewer steps"_.
- **CSV export** in one tap, straight into Excel or Sheets.
- **The week as a picture** (Report → "Share the week"): the week's %, vs last week, day by
  day, what went best and worst, the streak and Sunday's 🤖 comment, in your theme's colours.
  No forbidden or discreet habit names on it.
- **Diagnostics** (Settings → Data): battery and autostart, notifications, background work,
  steps and sleep from Health Connect, the AI server, green to red, with a "Fix" button. Szpila
  asks by itself when the phone puts it to sleep, and warns when that setting changes.
- **A day recap from a mate**: in the evening Szpila tells you how it went, what
  got done, what was missing, and gives one tip for tomorrow from your own data
  (_"The gym lands at 20% on Wednesdays, tomorrow is Wednesday, do it in the
  morning"_). It picks the time itself, from when you usually wrap up the day.
  Optionally a small AI model on your own server writes the comment
  ([server/szpila-coach](server/szpila-coach)). Every recap, the 🤖 comments
  included, stays in the app: a card on the Today screen and the history in Report.
  The same server also writes Sunday's comment on the week and the morning forecast
  (in the morning notification and on the Today screen).

## ◉ No need to open the app

- **Four widgets**: the mean cat 4×1, next habit 1×1 or 2×1 (with the cat,
  the delay and a rotating line: a jab, your streak, progress, the limit,
  what's next), icons with a progress ring, and a list. You complete by
  holding, so an accidental tap breaks nothing.
- **Widget settings** when you add one: theme, background transparency to
  match your wallpaper, and what the rotating line shows.
- **Ongoing notification** with a progress bar, the plan and quick buttons:
  **"+1 glass"**, **"+15 min Read"**, **"✓ Brush"**. On Android 16+ it's a
  **live notification** (like Duolingo's): the next task and a colourful day bar
  at the top of the lock screen, with the % in the status bar.
- **Evening review** of forbidden habits in one notification.
- **Water from Kropi**: log water only in [Kropi](https://github.com/pi0trdotsys/Hydration-Buddy); the ml and the goal reach Szpila by themselves, right after each entry. Holding water in Szpila adds it in Kropi.
- **Forbidden habits never land on a widget**: anyone can see the home screen, so widgets only show habits to do.
- **Steps from your band or ring**: Mi Fitness (Xiaomi Smart Band), RingConn, Google
  Fit, Samsung Health or Garmin fill them in through Health Connect. You see how many
  each source counted and when it last sent anything, pick one or "automatic", and a
  button opens the app that writes them. A habit counted in thousands ("8 × 1000")
  links in one tap, history included.
- **Quick Settings tile** "Szpila: log it": the next habit with its progress, a tap logs
  one step (on the lock screen too), a long-press opens Szpila. Add it with one button in
  Settings → Notifications.
- **Correct steps by hand**: hold the steps tile and type in how many you really have.
  The number stands until the source counts more. When from 12:00 steps sit at zero or
  close, Szpila sends a notification you can type the number straight into.

## ◉ Polski i English, nine themes

The whole app, Szpila's jabs (yes, the swearing too), notifications and widgets
speak **Polish and English**. Pick the language at first launch or any time in
Settings.

Themes: **Like the phone, Dark, Light, AMOLED, Glitch Pixel** (a pixel font and
a magenta/cyan split), **Terminal, Ocean, Sunset, Sakura** and the seasonal
**Halloween** (pumpkin and violet, rising embers and bats), **Christmas** (pine
green, gold, falling snow) and **Winter** (icy blue, snowflakes). The app icon
changes with the theme. Widgets follow
the app or get their own. Settings are split into four tabs: Szpila, Guard,
Notifications, Data.

<div align="center">
<img src="docs/screenshots/en/themes.png" width="240" alt="Nine themes to pick from" />
</div>

<br />

---

<br />

## ▸ The first 2 minutes that make the difference

|     | Where                                                    | Why                                                                        |
| --- | -------------------------------------------------------- | -------------------------------------------------------------------------- |
| 🔔  | Allow notifications                                      | Jabs, progress bar, the night bill                                         |
| 📱  | Settings → Guard → Automatic tracking → **Open**         | Night guard, night bill, mornings, daily limit                             |
| 🛑  | Settings → Guard → Night guard → **Allow**               | Full-screen block after the 3rd jab                                        |
| 🌙  | Settings → Guard → **Curfew**                            | After midnight only the alarm, calls and what you allow work               |
| 🌅  | Settings → Guard → **Social media by day**               | Morning habits and the daily limit                                         |
| 👣  | Settings → Guard → Automatic tracking → **Connect**      | Band steps fill in by themselves (Mi Fitness: Profile → Health Connect)    |
| 🔋  | System settings → Battery → Szpila → **No restrictions** | Jabs and the night guard arrive on time (especially Xiaomi, POCO, Samsung) |
| ➕  | Long-press the home screen → **Widgets** → Szpila        | The cat always in sight                                                    |

## ▸ Your data is yours

Everything stays on your phone. No account, no cloud, no ads, no tracking.
Szpila makes a daily backup to **Download/Szpila/Kopie/Automatyczne** (last 14
days), backups you save go to **Download/Szpila/Kopie** and CSV exports to
**Download/Szpila/Eksport**. **Settings → Data** lists your backups by date:
restore or delete one in a tap (your current data is saved as a separate copy
before a restore). You can also send a backup to Drive or by email.

<br />

<div align="center">

**Szpila** · habits with claws

<img src="docs/screenshots/en/splash.png" width="160" alt="Szpila - habits with claws" />

</div>

<br />

<details>
<summary><b>For developers</b></summary>

<br />

React 19 + TanStack Start + Tailwind v4 in a **Capacitor 8** shell. Widgets,
notifications, the night guard (foreground service + usage stats), the block
(overlay over other apps), Health Connect and screen time are native
(Java/Kotlin). Data lives in `localStorage` and is mirrored to
`SharedPreferences`, where the native side reads it
([`src/lib/widget/bridge.ts`](src/lib/widget/bridge.ts)). Translations are
inline: `L("polski", "English")` ([`src/lib/i18n.ts`](src/lib/i18n.ts)), and
`WidgetShared.tr()` on the native side.

```bash
bun install
bun run dev              # web, http://localhost:8080
bun run test             # logic tests (planner, forbidden habits, gamification, stats, nights, guard, i18n, UX)
bun run test:e2e         # build + tests on the built app in headless Edge/Chrome

bun run build:cap        # static build for Capacitor
bun x cap sync android
cd android
./gradlew :app:assembleRelease
./gradlew testReleaseUnitTest   # native logic, e.g. the Java planner must match TS (tests/planner-vectors.json)
```

Signing: `android/keystore.properties` (not in git; `storeFile`, `storePassword`,
`keyAlias`, `keyPassword`). One key for every build, so updates install without
uninstalling. JDK 21 required.

</details>
