// Regenerates tests/update-notes-vectors.json from notesFor() in src/lib/update.ts. The
// notification (UpdateNotice.java, checked by UpdateNoticeTest) must read the same notes the same way.
// Run: bun tests/gen-update-notes-vectors.ts && prettier --write tests/update-notes-vectors.json
import { writeFileSync } from "node:fs";
import { notesFor } from "@/lib/update";

const notes = [
  // real releases: 2.24.0, 2.23.1 and 2.13.0
  '- 🖼️ **Tydzień jako obrazek / The week as a picture** - w Raporcie przycisk "Udostępnij tydzień": karta z procentem tygodnia, różnicą do poprzedniego, słupkami dzień po dniu, tym co szło najlepiej i najsłabiej, serią i niedzielnym komentarzem 🤖, w kolorach twojego motywu. Najpierw podgląd, potem udostępnianie do dowolnej aplikacji. / In Report, "Share the week": a card with the week\'s %, vs last week, day-by-day bars, what went best and worst, the streak and Sunday\'s 🤖 comment, in your theme\'s colours. A preview first, then share to any app.\n- 🔒 **Prywatnie / Private** - na obrazku nie ma nazw zakazanych ani dyskretnych zadań. / No forbidden or discreet habit names on the picture.\n',
  '- 🟰 **Ten sam procent wszędzie / The same percent everywhere** - powiadomienie na żywo (HyperIsland), widżety i aplikacja liczą postęp tak samo: wszystkie zadania (dyskretne bez nazw), a wpadka w ramach limitu liczy się jako zaliczona. / The live notification (HyperIsland), widgets and the app count progress the same way: every habit (discreet ones unnamed), and a slip within the limit counts as kept.\n- 📈 **Wczoraj o tej porze / Yesterday at this time** - pod postępem na ekranie Dziś i w powiadomieniu: "wczoraj o tej porze 25%", w aplikacji z różnicą ▲/▼. / Under the progress on Today and in the notification: "yesterday at this time 25%", in the app with the ▲/▼ difference.\n',
  '## Szpila 2.13 - aktualizacja z aplikacji / in-app updates\n\n- ⬆️ **Aktualizacja z aplikacji / In-app updates** - Ustawienia → Dane → „Wersja aplikacji”: sprawdź, pobierz i zainstaluj bez wchodzenia na GitHuba. Raz dziennie Szpila sama da znać o nowej wersji. / Settings → Data → "App version": check, download and install without visiting GitHub. Once a day Szpila tells you about a new version.\n- 🔐 **Bezpiecznie / Safe** - przed instalacją sprawdza sumę SHA-256, nazwę paczki, numer wersji i klucz podpisu. Dane zostają. / Before installing it checks the SHA-256, package name, version and signing key. Your data stays.\n- 🗂️ **Porządek w kopiach / Tidy backups** - Pobrane/Szpila/Kopie (twoje), Kopie/Automatyczne (codzienne, ostatnie 14 dni, z datą w nazwie) i Eksport (CSV). Stare pliki same trafią na miejsce. / Download/Szpila/Kopie (yours), Kopie/Automatyczne (daily, last 14 days, dated names) and Eksport (CSV). Old files move into place on their own.\n- 📋 **Lista kopii / Backup list** - w Ustawienia → Dane widzisz kopie z datami: przywróć albo usuń jednym dotknięciem. Przed przywróceniem obecne dane trafiają do osobnej kopii. / Settings → Data lists your backups by date: restore or delete in one tap. Your current data is saved as a separate copy before a restore.\n\nOstatni raz pobierz APK ręcznie; kolejne wersje zainstalujesz już z aplikacji. / Download this APK by hand one last time; later versions install from inside the app.\n',
  // odd ones: nothing, wrapped lines, other bullets, no translation, dashes and slashes in the text
  "",
  "## Szpila 2.15\n\n- **Tytuł / Title** - opis\n  ciąg dalszy. / text\n  goes on.\n\nMasz 2.13? / On 2.13?",
  "* gwiazdka / star\r\n- bez tłumaczenia\r\n\r\n  osobny akapit",
  "- 🔒 **Tylko tytuł** - ten sam. / The same.",
  "- **1. Numer / 1. Number** - a - b / c - d",
  "### Nagłówek\n- a / b / c\n\tz tabulatorem",
];

writeFileSync(
  new URL("./update-notes-vectors.json", import.meta.url),
  JSON.stringify(notes.map((n) => ({ notes: n, pl: notesFor(n, false), en: notesFor(n, true) }))),
);
