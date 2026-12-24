# Ustalenia

Plik aktualizowany po każdej decyzji. W tym repo (publicznym) nie ma żadnych kwot, numerów kont ani danych osobowych.

## Decyzje
- 2026-12-24: dashboard inwestycji jako statyczny HTML, styl Apple, priorytet: czytelność, użyteczność, jakość. Język interfejsu: polski.
- Źródła: mBank (fundusze TFI, IKE eMakler, IKZE eMakler, konta oszczędnościowe), XTB (akcje, ETF, plany), PKO obligacje skarbowe.
- Aktualizacja danych zawsze przez sesję Chrome (Claude in Chrome). Logowanie wykonuje właściciel. Tylko odczyt: żadnych zleceń, przelewów, zmian ustawień ani ankiet.
- Kod: repo publiczne `portfel`. Dane i historia: repo prywatne `portfel-dane`.
- Oba repo leżą obok siebie; `index.html` czyta `../portfel-dane/data.js`, a bez niego pokazuje dane przykładowe z `demo/data.js`.
- Praca na równoległych agentach tam, gdzie się da; zalogowane sesje obsługuje jeden. Niejasności -> pytanie.

## Format danych (`data.js`)
```js
window.PORTFEL_DATA = {
  schema: 1,
  snapshots: [{                       // jeden na odczyt, rosnąco po dacie
    date: "RRRR-MM-DD",
    fx: { EUR: 0, USD: 0 },           // kurs do PLN
    positions: [{
      id: "stabilny-identyfikator",
      source: "mbank" | "xtb" | "pko" | "nn",
      account: "nazwa konta/opakowania", // np. IKE eMakler, XTB EUR
      wrapper: "zwykle" | "IKE" | "IKZE" | "PPK" | "OFE",
      category: "fundusze" | "akcje" | "etf" | "obligacje" | "oszczednosci" | "gotowka" | "inne",
      name: "…",
      value: 0,                        // zawsze PLN
      profit: 0,                       // PLN, opcjonalnie (brak = nieznany, nie 0)
      units: 0,                        // opcjonalnie
      currency: "PLN",                 // waluta instrumentu bazowego / notowania (ekspozycja); brak = PLN
      valueOrig: 0,                    // opcjonalnie: wartość w walucie currency
      assetClass: "akcje" | "obligacje" | "gotowka" | "inne",   // niezależne od category
      region: "swiat" | "usa" | "europa" | "em" | "polska" | "mieszane",
      theme: "technologie",            // opcjonalnie
      maturity: "RRRR-MM-DD"           // opcjonalnie, obligacje
    }],
    pension: {                         // opcjonalnie; NIE wchodzi do wartości portfela
      source: "ZUS", asOfYear: 0,
      account: 0, subaccount: 0, total: 0,   // PLN
      retirementAge: 0,
      forecastKeepWorking: 0, forecastStopNow: 0   // prognozowana emerytura miesięczna brutto, PLN
    }
  }],
  properties: [{                       // opcjonalnie: nieruchomości (poza wartością portfela)
    id: "…", name: "…", kind: "mieszkanie" | "dom",
    area: 0, built: 0,                 // m², rok budowy
    pricePerM2Low: 0, pricePerM2High: 0,   // widełki PLN/m²
    value: 0,                          // PLN, środek szacunku
    asOf: "RRRR-MM-DD", source: "…",
    loan: 0,                           // PLN do spłaty; 0 = bez kredytu, brak = nieznany
    rentMonthly: 0,                    // PLN brutto; brak = nie jest wynajmowana
    managementFee: 0.1                 // ułamek czynszu za zarządzanie
  }],
  plan: { age: 0, monthlySavings: 0, targetMonthly: 0 },   // opcjonalnie: domyślne wartości symulacji
  notes: [{ level: "wysokie" | "srednie" | "info", title: "…", text: "…" }]   // opcjonalnie: ryzyka i do rozważenia
};
```

## Widoki dodatkowe
- Podział aktywów: klasy, regiony, waluty, tematy i koncentracja (przełącznik oszczędności i gotówki działa tak jak w reszcie strony).
- „Ryzyka i do rozważenia”: tekst z `notes`; to obserwacje, nie porada inwestycyjna.
- „Emerytura”: prognoza ZUS brutto, osobno od wartości portfela.

## Decyzje z 2026-12-24 (cd.)
- Źródła dodatkowe: ZUS (eZUS: stan konta, subkonta i prognoza) oraz Nationale-Nederlanden (PPK, OFE).
- PPK i OFE wliczane do portfela (decyzja właściciela co do OFE: 2026-12-24). ZUS tylko w sekcji Emerytura, poza sumą. `pension.ofe` powtarza stan OFE informacyjnie. OFE liczone jako akcje polskie (przybliżenie), zysk nieznany.
- Właściciel chce podziału aktywów, ryzyk i sugestii do rozważenia (obserwacje, nie porada inwestycyjna).
- Migawki źródłowe w `portfel-dane/snapshots/`, `make_data.py` składa `data.js`.

## Nieruchomości i wygląd (2026-12-24)
- Sekcja „Nieruchomości”: szacunek wartości z widełkami, kredyt, najem, rentowność po zarządzaniu, przed podatkiem dochodowym.
- „Majątek łącznie” = wszystkie finanse (z gotówką) + nieruchomości − znane kredyty. Wartość portfela i jej podziały pozostają czysto finansowe.
- Zysk procentowy opisany słownie („o X% więcej, niż wpłacono”), bo „do kosztu” było niezrozumiałe.
- Właściciel: raport ma być bogaty i dopracowany, nie „ubogi”.

## Symulacja emerytury (`sim.js`, test: `node tools/test-sim.js`)
- Cały majątek, nieruchomości nie są sprzedawane (dają tylko czynsz). Kwoty w dzisiejszych pieniądzach, po podatkach (uproszczonych).
- Kapitał: finanse bez OFE i bez poduszki gotówkowej. IKE/IKZE/PPK rosną o stopę realną, reszta o stopę po 19% podatku od nominalnego zysku; IKZE −10% na starcie emerytury.
- OFE to osobny składnik: wartość × (1+r)^lata / 220 miesięcy × 0,79. Wniosek ze stron ZUS (nie zapis wprost): prognoza z konta i subkonta nie obejmuje salda OFE. Zostaje także przy wariancie „przestaję pracować”.
- ZUS netto = g − 9% − max(0, 12%·g − 300). Najem netto = po zarządzaniu − 8,5% czynszu brutto, potem koszty i pustostany.
- Ustawienia suwaków zapamiętuje przeglądarka.

## Decyzje o przechowywaniu i liczeniu
- Oba repo leżą na dysku w `Dokumenty/Inwestycje/` obok siebie.
- Oszczędności i gotówka domyślnie wliczane do portfela (przełącznik na stronie).
- Horyzont wypłat, wiek, dopłaty i cel są w prywatnym `plan.json`.
- Kwoty, adresy, data urodzenia i stan rzeczy do załatwienia: tylko w prywatnym repo (`STAN.md`).

## Sprawdzone i niesprawdzone
- Sprawdzone w Chromium (także bez interfejsu): dane, układ, testy `tools/check.js` i `tools/test-sim.js`.
- Niesprawdzone: Safari, Firefox, prawdziwy telefon, obsługa samą klawiaturą.
