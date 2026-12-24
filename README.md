<div align="center">

<img src="public/icon-512.png" width="104" alt="Szpila" />

# Szpila (Glow-Habit-Widget)

**Szpila - offline Android habit tracker with a mean cat, streaks and widgets · Szpila - offline'owy tracker nawyków z wrednym kotem, seriami i widżetami**

**Nawyki z pazurem.**
Rób to, co chcesz robić. Rzuć to, czego nie chcesz. A jak odpuścisz, wredny kot ci o tym przypomni. Boleśnie.

[🇬🇧 English](README.en.md) · 🇵🇱 Polski

<br />

[![Pobierz APK](https://img.shields.io/github/v/release/pi0trdotsys/Glow-Habit-Widget?label=Pobierz%20APK&style=for-the-badge&color=ff4d5e&labelColor=0b0d11)](https://github.com/pi0trdotsys/Glow-Habit-Widget/releases/latest)
&nbsp;
![Android](https://img.shields.io/badge/Android-7%2B-ff4d5e?style=for-the-badge&labelColor=0b0d11)
&nbsp;
![Offline](https://img.shields.io/badge/100%25-offline-ff4d5e?style=for-the-badge&labelColor=0b0d11)
&nbsp;
[![CI](https://github.com/pi0trdotsys/Glow-Habit-Widget/actions/workflows/ci.yml/badge.svg)](https://github.com/pi0trdotsys/Glow-Habit-Widget/actions/workflows/ci.yml)
&nbsp;
[![License](https://img.shields.io/github/license/pi0trdotsys/Glow-Habit-Widget)](LICENSE)
&nbsp;
[![OpenSSF Scorecard](https://img.shields.io/ossf-scorecard/github.com/pi0trdotsys/Glow-Habit-Widget?style=for-the-badge)](https://scorecard.dev/viewer/?uri=github.com/pi0trdotsys/Glow-Habit-Widget)

<br />

<img src="docs/screenshots/today.png" width="240" alt="Ekran Dziś: postęp, szpila i jedno zadanie na teraz" />
&nbsp;&nbsp;
<img src="docs/screenshots/cat.png" width="240" alt="Zakładka Szpila: seria, wyzwania tygodnia, miny" />
&nbsp;&nbsp;
<img src="docs/screenshots/nights.png" width="240" alt="Rachunek za ostatnie noce" />

</div>

<br />

## Funkcje

- Wredny kot z ponad 1500 tekstów dopasowanych do nawyku i sytuacji; tryb „Łagodny”, 3/5/8 docinków dziennie i godziny ciszy.
- Nawyki do zrobienia i nawyki zakazane (codzienne potwierdzenie „czysto dziś”); dyskretne nawyki nigdy nie pokazują się w powiadomieniach ani na widgetach.
- Narzędzia po północy: tryb przed snem, strażnik nocy, blokada aplikacji, godzina policyjna i poranny „rachunek za noc”.
- Poranna blokada social mediów do czasu wykonania porannych nawyków, dzienny limit social mediów i bank minut.
- Dzień, który układa się sam: przytrzymanie kafelka kończy zadanie, wersje minimum ratujące serię, dni ratunkowe, fokus tygodnia i wyzwania tygodnia.
- Serie odblokowujące nowe miny i nastroje kota; statystyki z uczciwym porównaniem tydzień do tygodnia, trend 90 dni, miesiąc do miesiąca, eksport CSV i obrazek tygodnia do udostępnienia.
- Widgety (kot 4×1, następny nawyk, ikony z pierścieniem postępu, lista), stałe powiadomienie z szybkimi przyciskami (powiadomienie na żywo na Androidzie 16+) i kafelek w Szybkich ustawieniach.
- Kroki i sen z Health Connect (Mi Fitness, RingConn, Google Fit, Samsung Health, Garmin); docinki świadome kalendarza; woda logowana w Kropi.
- Opcjonalny trener AI na własnym serwerze ([`server/szpila-coach`](server/szpila-coach)).
- Polski i English, wiele motywów; codzienne kopie zapasowe (ostatnie 14) i aktualizacje w aplikacji weryfikowane sumą kontrolną i podpisem.
- 100% offline: bez konta, chmury, reklam i śledzenia.

## Technologie

- **Interfejs aplikacji:** React 19, TanStack Start, Tailwind CSS v4, w powłoce **Capacitor 8**; Bun.
- **Natywny Android (Java/Kotlin):** widgety, powiadomienia, strażnik nocy (usługa pierwszoplanowa + statystyki użycia), blokada nakładką, Health Connect, czas przed ekranem. minSdk 24, compile/target SDK 36.
- **Opcjonalny serwer trenera:** aplikacja w Pythonie z plikami Dockera w `server/szpila-coach`.
- **CI:** GitHub Actions.

## Jak zacząć

### Instalacja APK

1. Pobierz plik **`szpila-….apk`** z [Releases](https://github.com/pi0trdotsys/Glow-Habit-Widget/releases/latest).
2. Otwórz go na telefonie i zezwól na instalację z tego źródła.
3. Uruchom Szpilę, wybierz język, podaj imię i zgódź się na powiadomienia.

Kolejne wersje instalujesz już z aplikacji: Szpila sama sprawdza, czy jest nowe
wydanie (przy otwarciu i w tle, także gdy aplikacja jest zamknięta), daje znać
powiadomieniem i proponuje **Zaktualizuj teraz**. Wypisuje przy tym wszystkie zmiany
od twojej wersji do najnowszej, także z wersji pominiętych po drodze. Przed instalacją
sprawdza sumę kontrolną i podpis. Ręcznie: **Ustawienia → Dane → Wersja aplikacji**.

Na start dostajesz gotowe zadania: mycie zębów, wodę, 8000 kroków, czytanie,
programowanie, naukę języka, scrollowanie w łóżku i fast food. Zmieniasz je,
usuwasz albo dodajesz własne z ponad 20 szablonów.

> **Masz Loop 2.x?** To ta sama aplikacja pod nową nazwą. Instaluj na
> obecną, a dane zostaną. Z wersji 1.x najpierw odinstaluj starą.

### Budowanie ze źródeł

```bash
bun install
bun run dev              # web, http://localhost:8080
bun run test             # testy logiki

bun run build:cap        # statyczny build dla Capacitora
bun x cap sync android
cd android
./gradlew :app:assembleRelease
```

Wymagany JDK 21. Podpis i pełna lista komend testowych są w sekcji *Dla programistów* na końcu strony.

## Status projektu

Aktywny.

## Licencja

MIT - zobacz [LICENSE](LICENSE).

<br />

## ◉ Szpila 😼

Wredny kot, który mieszka w twoim telefonie. Wbija szpile, gdy zadania leżą
odłogiem, i ma tekst na wszystko: na nieumyte zęby, na 2000 kroków o 18:00,
na frytki. Im dłużej zwlekasz, tym ostrzej. Pamięta twoje wpadki. W niedzielę
robi podsumowanie tygodnia, którego nie chcesz czytać.

Ponad 1500 tekstów, dopasowanych do zadania i do sytuacji: inaczej rano przy
pustym kubku, inaczej o 15:00, gdy dalej zero, inaczej przy 7 z 8 szklanek, a
jeszcze inaczej wieczorem. Programowanie, nauka języka, wydatki, posiłki,
porno - każde ma swój repertuar.

Zrobisz swoje, dostaniesz pochwałę. Złośliwą, ale zawsze.

> **Szpila domyślnie przeklina.** Wolisz grzeczniej? Ustawienia → Szpila → **„Łagodny”**.
> Do tego 3, 5 albo 8 szpil dziennie i godziny ciszy.

## ◉ Po północy nie ma zmiłuj

**Tryb przed snem.** O 23:30 Szpila mówi _„odłóż telefon za 30 min”_ i od razu
zaczyna pilnować, odliczając do północy.

Otwierasz TikToka o 0:40? **Szpila wyskakuje od razu**, a nie dopiero rano.
Tekst pod konkretną aplikację, a co 5 minut ostrzej.

Nie pomogło? Po trzeciej szpili kot **zasłania całą aplikację** (przed
północą już po drugiej). Do wyboru: **„Idę spać”** albo **przytrzymaj guzik
10 sekund**, jeśli naprawdę musisz. I spójrz sobie przy tym w oczy.

**Cisza nocna.** Chcesz po północy w ogóle nie siedzieć w telefonie? Od 0:00
działa tylko budzik, telefon, ekran główny i to, co sam dopuścisz (np. muzyka
do snu). Każda inna aplikacja zasłania się od razu. Bo o północy z algorytmem
nie wygrasz, więc lepiej nie musieć z nim walczyć:

- **Pilne?** Przytrzymaj 10 s, a dostaniesz 3 minuty przy ciemniejącym na
  czerwono ekranie. Każdy kolejny raz tej nocy trzymasz dwa razy dłużej.
- **Noc kosztuje dzień.** Każda minuta social mediów po północy zabiera 2
  minuty z jutrzejszego limitu, każdy wyjątek 10 minut.
- **Ładowarka.** Telefon podłączony wieczorem = pochwała i godzina w
  rachunku. Odłączony po północy = szpila.
- **Seria czystych nocy** na rachunku. Szkoda ją przerwać.

Rano czeka **rachunek za noc**: _„3× Instagram (22 min) · 1× YouTube (25 min)
· 61 min z telefonem po północy · telefon odłożony ok. 1:40”_. Z komentarzem.

„Scrollowanie w łóżku” ocenia się samo i uczciwie: liczą się **tylko social
media**. Budzik, muzyka i podcast do snu to nie wpadka. Liczą się tylko
prawdziwe sesje z telefonem: powiadomienie, które zapali ekran, albo
zaplanowane wyłączenie telefonu nie udają, że nie śpisz.

## ◉ W dzień też

- **Rano najpierw zadania, potem Instagram.** Od 5:00 social media są
  zablokowane, dopóki nie odhaczysz porannych zadań (domyślnie zęby i pierwsza
  szklanka wody). Odhaczasz je prosto z blokady.
- **Dzienny limit**, np. 60 minut social mediów. Za 10 minut do końca
  ostrzeżenie, po limicie szpile, a po trzeciej blokada. Na ekranie Dziś
  widzisz licznik _„42/60 min”_ (minus to, co zabrała noc), a w raporcie, w ilu
  dniach udało się zmieścić w limicie.

## ◉ Kot, który rośnie razem z tobą

- **Dzień w formie** = co najmniej 80% zadań. Seria takich dni odblokowuje
  **nowe miny** (Kujon, Diabeł, Król, Złoty, DJ) i **humory**. Trener drze się
  jak na siłowni, Mafioso składa propozycje nie do odrzucenia, a Poeta
  obraża cię wierszem.
- **Trzy wyzwania tygodnia**, nowe w każdy poniedziałek: 5 z 7 dni, czysty
  tydzień, zero social mediów po północy, pobicie zeszłego tygodnia.
- **Kot w domu**: z serią jest zadbany, błyszczący i w muszce. Po tygodniu
  wpadek jest zaniedbany, potargany, z plastrem i obrażony. Widać to też na
  widżecie.

<div align="center">
<img src="docs/screenshots/cat-faces.png" width="240" alt="Miny i humory Szpili" />
&nbsp;&nbsp;
<img src="docs/screenshots/trend.png" width="240" alt="Trend z 90 dni" />
&nbsp;&nbsp;
<img src="docs/screenshots/months.png" width="240" alt="Miesiąc do miesiąca" />
</div>

## ◉ Dzień, który układa się sam

Otwierasz aplikację i widzisz tylko to, co ważne: postęp dnia, **jedną kartę
stanu** (szpila, rachunek za noc, poranna blokada, limit - przesuwasz w bok) i
**jedno zadanie na teraz**. Resztę dnia chowa zwijany **plan**. Osiem
szklanek wody? Rozłożone równo od rana do wieczora.

- **Przytrzymaj** kafelek: +1 i gotowe.
- **Trzymaj dłużej**: +1 / +2 / +5 albo suwak, żeby wpisać ilość jednym ruchem.
- **Przesuń w bok**: cofasz ostatni wpis.
- Wibracja przy każdym kroku, **konfetti przy komplecie dnia**, a kot na
  karcie cieszy się z każdego zaliczenia.

<div align="center">
<img src="docs/screenshots/sheet.png" width="240" alt="Przytrzymaj dłużej: +1, +2, +5 albo suwak" />
&nbsp;&nbsp;
<img src="docs/screenshots/today-glitch.png" width="240" alt="Motyw Glitch Pixel" />
&nbsp;&nbsp;
<img src="docs/screenshots/today-light.png" width="240" alt="Jasny motyw" />
</div>

## ◉ Żeby cele naprawdę się działy

- **Nigdy dwa razy z rzędu.** Każde zadanie ma **wersję minimum** na gorszy
  dzień (np. 5 z 20 min czytania), która ratuje serię. Po opuszczonym dniu
  przychodzi **dzień ratunkowy** 🛟: zadanie idzie na początek planu, a Szpila
  pilnuje właśnie minimum.
- **Cel tygodnia** 🎯: jedno zadanie, które w tym tygodniu jest najważniejsze.
  Ma odznakę, pierwszeństwo w planie, własne szpile, osobne wyzwanie i ocenę
  w niedzielnym podsumowaniu.
- **24 h do namysłu** 🛒: Allegro, AliExpress, Vinted, OLX, Zalando i inne
  sklepy zasłania kot. Dopisujesz rzecz do listy i wracasz po 24 godzinach:
  „Kupuję” albo „Już nie chcę” (Szpila liczy uratowane złotówki).
- **Sen z opaski** 😴: Mi Fitness zapisuje sen w Health Connect, a rachunek
  za noc pokazuje, ile naprawdę śpisz i ile minut po odłożeniu telefonu
  zasypiasz.
- **Bank minut** 💰: social mediów nie dostajesz za darmo. Start to 5 minut,
  +10 za każde zrobione zadanie, +5 za każde 1000 kroków, a noc ze
  scrollowaniem zabiera z banku. Pusty bank = blokada.
- **Prognoza na dziś** 🔮: rano Szpila mówi, co dziś najpewniej odpuścisz i
  dlaczego (_„po nocy z 40 min scrollowania i 5,5 h snu zwykle odpuszczasz
  czytanie (78%)”_), póki da się jeszcze zareagować.
- **Szpila uczy się, co działa**: zapamiętuje, po których szpilach naprawdę
  ruszasz w ciągu 30 minut, i coraz częściej trafia w Twoje czułe punkty.
- **Minuty z aplikacji**: „Ucz się języka” liczy się samo z Duolingo i Busuu
  (czytanie np. z Kindle czy Legimi), a własne dopiski się sumują.
- **Kalendarz** 🗓: Szpila nie szpiluje w trakcie spotkań (także z kalendarza
  służbowego zsynchronizowanego na telefonie) i podpowiada wolne okna na zadania.
- **Uczciwy tydzień do tygodnia**: zakazane też się liczą. Czysty dzień na
  plus, wpadka ponad limit na minus, a niepotwierdzony dzień jeszcze wcale.

## ◉ Zakazane. Na czerwono.

Fast food, scrollowanie w łóżku, słodycze, pornografia, pomijanie posiłków,
impulsywne zakupy, hazard. Dodaj to, czego **nie** chcesz robić, i ustaw limit,
np. „najwyżej raz w tygodniu”.

Zasada jest prosta i bezlitosna: codziennie potwierdzasz **„dziś czysto”**.
Brak potwierdzenia = wpadka. Wczoraj rozliczysz jeszcze rano, do 12:00.

**Dyskretne.** Niektóre zakazane to niczyja sprawa. Takie zadanie nie pojawia się
w powiadomieniach, na ekranie blokady ani na widżetach, a na ekranie „Dziś” leży
pod pierwszym ekranem: widzisz je dopiero, gdy przewiniesz w dół. Pornografia,
alkohol, papierosy czy hazard są dyskretne od razu, każde inne włączysz jednym
przełącznikiem.

## ◉ Liczby, które mówią prawdę

- **Tydzień do tygodnia**, ale uczciwie: środa 14:35 kontra środa 14:35 sprzed
  tygodnia, a nie cały zakończony tydzień.
- **Trend z 90 dni** ze średnią z 7 dni i porównaniem ostatnich 30 dni z
  poprzednimi 30.
- **Miesiąc do miesiąca** do tego samego dnia i 6 miesięcy na jednym wykresie.
- **Powiązania między nawykami**: _„Dzień po nocy z telefonem robisz o 4000
  kroków mniej”_.
- **Eksport do CSV** jednym dotknięciem, prosto do Excela albo Arkuszy.
- **Tydzień jako obrazek** (Raport → „Udostępnij tydzień”): procent tygodnia, różnica do
  poprzedniego, dzień po dniu, co szło najlepiej i najsłabiej, seria i niedzielny komentarz 🤖,
  w kolorach twojego motywu. Bez nazw zakazanych i dyskretnych zadań.
- **Diagnostyka** (Ustawienia → Dane): bateria i autostart, powiadomienia, praca w tle, kroki
  i sen z Health Connect, serwer AI, na zielono albo czerwono, z przyciskiem „Napraw”. Szpila
  sama zapyta, jeśli telefon usypia ją w tle, i ostrzeże, gdy to ustawienie się zmieni.
- **Podsumowanie dnia jak od kumpla**: wieczorem Szpila pisze, jak ci poszło, co
  zrobione, czego zabrakło, i daje jedną radę na jutro z twoich danych (_„Siłownia
  w środę wychodzi ci na 20%, jutro środa, zrób to rano”_). Godzinę dobiera sama,
  z tego, kiedy zwykle kończysz dzień. Opcjonalnie komentarz dopisuje mały model AI
  na twoim własnym serwerze ([server/szpila-coach](server/szpila-coach)). Wszystkie
  podsumowania, razem z komentarzami 🤖, zostają w aplikacji: karta na ekranie Dziś
  i historia w Raporcie. Ten sam serwer pisze też niedzielny komentarz do tygodnia
  i poranną prognozę na dziś (w porannym powiadomieniu i na ekranie Dziś).

## ◉ Bez otwierania aplikacji

- **Cztery widżety**: wredny kot 4×1, następne zadanie 1×1 albo 2×1 (z kotem,
  opóźnieniem i zmieniającą się linijką: szpila, seria, postęp, limit, co
  potem), ikony z pierścieniem postępu i lista. Zaliczasz przytrzymaniem, więc
  przypadkowe dotknięcie niczego nie psuje.
- **Ustawienia widżetu** przy dodawaniu: motyw, przezroczystość tła pod twoją
  tapetę i co ma pokazywać zmieniająca się linijka.
- **Stałe powiadomienie** z paskiem postępu, planem i szybkimi przyciskami:
  **„+1 szklanka”**, **„+15 min Czytanie”**, **„✓ Mycie”**. Na Androidzie 16+
  to **powiadomienie na żywo** (jak w Duolingo): następne zadanie i kolorowy
  pasek dnia na górze ekranu blokady, a procent w pasku statusu.
- **Wieczorne rozliczenie** zakazanych jednym powiadomieniem.
- **Woda z Kropi**: wodę logujesz tylko w [Kropi](https://github.com/pi0trdotsys/Hydration-Buddy), a ml i cel trafiają do Szpili same, od razu po wpisie. Przytrzymanie wody w Szpili dolewa w Kropi.
- **Zakazane nigdy nie lądują na widżecie**: ekran główny widzi każdy, więc widżety pokazują tylko zadania do zrobienia.
- **Kroki z opaski albo pierścienia**: Mi Fitness (Xiaomi Smart Band), RingConn, Google
  Fit, Samsung Health czy Garmin wpisują je za ciebie przez Health Connect. Widzisz, ile
  naliczyło każde źródło i kiedy ostatnio coś wysłało, wybierasz jedno albo
  „automatycznie”, a przycisk otwiera aplikację, która je zapisuje. Zadanie liczone
  w tysiącach („8 × 1000”) podłączasz jednym dotknięciem, razem z historią.
- **Kafelek w szybkich ustawieniach** „Szpila: odhacz”: następne zadanie z postępem,
  stuknięcie odhacza jeden krok (także na zablokowanym telefonie), przytrzymanie otwiera
  Szpilę. Dodasz go jednym przyciskiem w Ustawienia → Powiadomienia.
- **Ręczna korekta kroków**: przytrzymaj kafelek kroków i wpisz, ile masz naprawdę.
  Ta liczba zostaje, dopóki źródło nie naliczy więcej. Gdy od 12:00 kroki stoją na zerze
  albo prawie, Szpila wyśle powiadomienie, w którym od razu wpiszesz liczbę.

## ◉ Polski i English, dziewięć motywów

Cała aplikacja, szpile (tak, przekleństwa też), powiadomienia i widżety mówią
**po polsku i po angielsku**. Język wybierasz przy pierwszym uruchomieniu albo
w każdej chwili w Ustawieniach.

Motywy: **Jak telefon, Ciemny, Jasny, AMOLED, Glitch Pixel** (pikselowa
czcionka i rozszczepienie magenta/cyjan), **Terminal, Ocean, Zachód,
Sakura** oraz sezonowe **Halloween** (dynia i fiolet, unoszące się iskry i
nietoperze), **Święta** (choinkowa zieleń, złoto, padający śnieg) i **Zima**
(lodowy błękit, płatki śniegu). Ikona aplikacji zmienia się razem z motywem. Widżety biorą motyw aplikacji albo każdy swój. Ustawienia są
podzielone na cztery zakładki: Szpila, Strażnik, Powiadomienia, Dane.

<div align="center">
<img src="docs/screenshots/themes.png" width="240" alt="Dziewięć motywów do wyboru" />
</div>

<br />

---

<br />

## ▸ Pierwsze 2 minuty, które robią różnicę

|     | Gdzie                                                       | Po co                                                                            |
| --- | ----------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 🔔  | Zgoda na powiadomienia                                      | Szpile, pasek postępu, rachunek za noc                                           |
| 📱  | Ustawienia → Strażnik → Automatyczne śledzenie → **Otwórz** | Szpila na żywo, rachunek za noc, poranek, limit dzienny                          |
| 🛑  | Ustawienia → Strażnik → Szpila na żywo → **Zezwól**         | Pełnoekranowa blokada po 3. szpili                                               |
| 🌙  | Ustawienia → Strażnik → **Cisza nocna**                     | Po północy działa tylko budzik, telefon i to, co dopuścisz                       |
| 🌅  | Ustawienia → Strażnik → **Social media w dzień**            | Poranne zadania i dzienny limit                                                  |
| 👣  | Ustawienia → Strażnik → Automatyczne śledzenie → **Połącz** | Kroki z opaski wpisują się same (w Mi Fitness: Profil → Health Connect)          |
| 🔋  | Ustawienia systemu → Bateria → Szpila → **Bez ograniczeń**  | Szpile i nocny strażnik działają punktualnie (szczególnie Xiaomi, POCO, Samsung) |
| ➕  | Przytrzymaj ekran główny → **Widżety** → Szpila             | Kot zawsze na widoku                                                             |

## ▸ Twoje dane są twoje

Wszystko zostaje na telefonie. Bez konta, bez chmury, bez reklam, bez
śledzenia. Szpila codziennie robi kopię do **Pobrane/Szpila/Kopie/Automatyczne**
(ostatnie 14 dni), kopie zapisane ręcznie trafiają do **Pobrane/Szpila/Kopie**,
a eksporty CSV do **Pobrane/Szpila/Eksport**. W **Ustawienia → Dane** widzisz
listę kopii z datami: przywracasz albo usuwasz jednym dotknięciem (przed
przywróceniem obecne dane lądują w osobnej kopii). Kopię możesz też wysłać na
Dysk albo mailem.

<br />

<div align="center">

**Szpila** · nawyki z pazurem

<img src="docs/screenshots/splash.png" width="160" alt="Szpila - nawyki z pazurem" />

</div>

<br />

<details>
<summary><b>Dla programistów</b></summary>

<br />

React 19 + TanStack Start + Tailwind v4 w powłoce **Capacitor 8**. Widżety,
powiadomienia, nocny strażnik (foreground service + usage stats), blokada
(nakładka nad aplikacjami), Health Connect i czas ekranu są natywne
(Java/Kotlin). Dane żyją w `localStorage` i są lustrzane do
`SharedPreferences`, skąd czyta je strona natywna
([`src/lib/widget/bridge.ts`](src/lib/widget/bridge.ts)). Tłumaczenia są
w kodzie: `L("polski", "English")` ([`src/lib/i18n.ts`](src/lib/i18n.ts)),
po stronie natywnej `WidgetShared.tr()`.

```bash
bun install
bun run dev              # web, http://localhost:8080
bun run test             # testy logiki (planer, zakazane, grywalizacja, statystyki, noce, strażnik, i18n, UX)
bun run test:e2e         # build + testy na zbudowanej aplikacji w headless Edge/Chrome

bun run build:cap        # statyczny build dla Capacitora
bun x cap sync android
cd android
./gradlew :app:assembleRelease
./gradlew testReleaseUnitTest   # logika natywna, m.in. planer musi liczyć jak TS (tests/planner-vectors.json)
```

Podpis: `android/keystore.properties` (poza gitem; `storeFile`, `storePassword`,
`keyAlias`, `keyPassword`). Jeden klucz dla wszystkich buildów, więc
aktualizacje instalują się bez odinstalowania. Wymagany JDK 21.

</details>
