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
      source: "mbank" | "xtb" | "pko",
      account: "nazwa konta/opakowania", // np. IKE eMakler, XTB EUR
      wrapper: "zwykle" | "IKE" | "IKZE",
      category: "fundusze" | "akcje" | "etf" | "obligacje" | "oszczednosci" | "gotowka" | "inne",
      name: "…",
      value: 0,                        // zawsze PLN
      profit: 0,                       // PLN, opcjonalnie (brak = nieznany, nie 0)
      units: 0,                        // opcjonalnie
      currency: "PLN", valueOrig: 0,   // opcjonalnie dla walut
      maturity: "RRRR-MM-DD"           // opcjonalnie, obligacje
    }]
  }]
};
```

## Otwarte pytania
- Gdzie na dysku trzymać oba repozytoria na stałe.
- Czy konta oszczędnościowe wliczać do wartości portfela.
