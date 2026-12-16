# Kontroler wydatków walutowych

Aplikacja importuje wydatki z pliku CSV, przelicza je na PLN według historycznych kursów średnich NBP (tabela A) i pokazuje wykorzystanie budżetu.

- **Demo:** https://currencycontroller-9h4t6ch9p-borystest.vercel.app/
- **Repozytorium:** https://github.com/BorysCat/currency_controller
- **Plik testowy:** [`przyklad.csv`](przyklad.csv)

## Uruchomienie

Wymagany Node.js 20.19+ (zalecany 22+).

```bash
npm install
npm run dev        # aplikacja na http://localhost:5173
npm run test:run   # testy jednostkowe (79)
npm run build      # wersja produkcyjna w dist/
```

Nie trzeba kluczy API, logowania ani płatnych usług. Dane są zapisywane w `localStorage` przeglądarki.

## Co potrafi

- **Import CSV** (`date;amount;currency;category;description`, separator `;`, data `YYYY-MM-DD`, kropka dziesiętna; waluty PLN, EUR, USD; opis może być pusty). Przed zatwierdzeniem widać poprawne i błędne wiersze z numerem linii i przyczyną błędu. Import dodaje tylko poprawne.
- **Edycja i usuwanie** transakcji. Edycja ma tę samą walidację co import i od razu przelicza kurs i sumy.
- **Kursy NBP:** dla EUR i USD kurs `mid` z tabeli A z dnia transakcji albo najbliższego wcześniejszego notowania, maksymalnie 7 dni wstecz. Dla PLN kurs 1. Zapytania obejmują najwyżej 93 dni.
- **Tabela transakcji:** kwota oryginalna, kurs, data notowania, kwota w PLN i status rozliczenia.
- **Budżet w PLN:** suma wydatków, saldo albo przekroczenie oraz podsumowanie kategorii.
- **Brak kursu** oznacza transakcję nierozliczoną. Jest wyłączona z sumy, a podsumowanie jest oznaczone jako niepełne.
- **Awaria API:** dane zostają, transakcje są nierozliczone, a przycisk „Ponów” pozwala pobrać kursy jeszcze raz.
- **Zapis lokalny:** transakcje, budżet i pobrane kursy zostają po odświeżeniu strony.
- **Eksport CSV:** kwoty, kurs, data notowania, kwota PLN i status rozliczenia.
- **Tryb demonstracyjny**, wybierany na górze strony i wyraźnie oznaczony:
  - *Demo: zapisana odpowiedź NBP*: prawdziwe kursy EUR i USD z API NBP za okres 25.08–16.12.2026 zapisane w repozytorium ([`src/demo/`](src/demo/)), działa bez internetu;
  - *Demo: symulacja awarii API*: każde zapytanie o kurs kończy się błędem.

## Jak sprawdzić (scenariusze)

Do wszystkich scenariuszy służy plik [`przyklad.csv`](przyklad.csv): 9 poprawnych i 10 błędnych wierszy.

### 1. Główny scenariusz (tryb demo, wyniki powtarzalne)
1. Wybierz **Źródło kursów → Demo: zapisana odpowiedź NBP**.
2. Zaimportuj `przyklad.csv`. W podglądzie: **9 poprawnych, 10 błędnych**. Kliknij „Importuj poprawne (9)”.
3. Ustaw budżet **5000**.
4. Oczekiwany wynik:

| Transakcja | Kurs (data notowania) | PLN | Co pokazuje |
|---|---|---:|---|
| 100.00 EUR, 01.12 | 4.4522 (01.12) | 445.22 | kurs z dnia transakcji |
| 120.00 PLN, 02.12 | 1 (02.12) | 120.00 | PLN, kurs 1 |
| 45.99 USD, 05.12 (sobota) | 4.1175 (04.12) | 189.36 | weekend: kurs z piątku |
| 12.50 EUR, 13.12 (niedziela) | 4.4788 (11.12) | 55.99 | 55.985 → połówka w górę |
| 80.00 USD, 11.11 (święto) | 3.9099 (10.11) | 312.79 | święto: kurs z poprzedniego dnia |
| 250.00 PLN, 20.11 | 1 (20.11) | 250.00 | pusty opis |
| 1000 EUR, 15.10 | 4.3691 (15.10) | 4369.10 | kwota bez części dziesiętnej |
| 0.01 USD, 30.09 | 3.8449 (30.09) | 0.04 | zaokrąglenie małej kwoty |
| 19.99 USD, 15.06 | – | – | poza okresem demo: **nierozliczona** |

   **Suma 5742.50 PLN, przekroczenie budżetu o 742.50 PLN, podsumowanie niepełne (1 nierozliczona).**

5. Przełącz na **API NBP (na żywo)**: kursy pobiorą się z API i transakcja z 15.06 też zostanie rozliczona.
6. Odśwież stronę: transakcje, budżet i kursy zostają.
7. Edytuj dowolną transakcję, np. zmień walutę lub datę: kurs i sumy przeliczą się od razu. Usuń transakcję: sumy się zmniejszą.
8. Kliknij **Eksportuj CSV**.

**Przykład z treści zadania** (100 EUR × 4,12345 = 412,35 PLN; razem ze 120 PLN daje 532,35 PLN, czyli przekroczenie budżetu 500 PLN o 32,35 PLN) używa przykładowego kursu, którego nie ma w danych NBP. Dlatego sprawdzają go testy jednostkowe: `src/lib/money.test.ts`, `src/lib/ledger.test.ts` i `src/lib/export.test.ts`.

### 2. Błędne dane
Podgląd importu `przyklad.csv` pokazuje 10 błędnych wierszy (linie 11–20), każdy z przyczyną: ujemna kwota, zero, 3 miejsca po przecinku, przecinek zamiast kropki, nieobsługiwana waluta (GBP), data z przyszłości, nieistniejąca data (30.02), zły format daty, brak kategorii, zła liczba kolumn. Żaden z nich nie zostaje zaimportowany.

Ta sama walidacja działa przy edycji: np. kwota `1,5` albo pusta kategoria dają komunikat, a zmiana nie zostaje zapisana.

### 3. Awaria API
1. Przy zaimportowanych transakcjach wybierz **Demo: symulacja awarii API**.
2. Pojawia się komunikat „Nie udało się pobrać kursów…” i przycisk **Ponów**. Transakcje EUR i USD są nierozliczone („Kursu nie pobrano”), PLN dalej się liczą, a podsumowanie jest oznaczone jako niepełne. **Żadne dane nie znikają.**
3. Przełącz z powrotem na **API NBP**: kursy pobierają się ponownie.

Tak samo działa prawdziwa awaria, np. brak internetu w trybie API NBP: dane zostają, a „Ponów” ponawia pobranie.

## Decyzje

| Decyzja | Uzasadnienie |
|---|---|
| Kwoty jako grosze w `bigint`, kurs jako `bigint` × 10⁶ | Brak błędów zmiennoprzecinkowych. Zaokrąglenie połówek w górę: `(grosze × kurs + 500 000) / 1 000 000`. |
| Zaokrąglenie każdej transakcji, potem suma | Wymóg zadania „sumuj zaokrąglone wyniki”. |
| Logika w czystych funkcjach (`src/lib/`), UI tylko je wywołuje | Całą logikę da się przetestować bez przeglądarki i sieci. |
| `404` z NBP ≠ awaria | 404 oznacza „brak notowań w zakresie”, więc transakcja jest nierozliczona. Brak sieci, timeout (10 s) albo 5xx to awaria, którą można ponowić. |
| Pamięć kursów razem z zakresami, o które już pytano | Odróżnia „NBP nie ma kursu” od „jeszcze nie pobrano”. Po odświeżeniu nie trzeba ponownie pytać API. |
| „7 dni wstecz” liczone włącznie | Dla transakcji z 20.11 kurs z 13.11 jest jeszcze dobry, z 12.11 już nie. |
| Zmiana źródła kursów czyści pamięć kursów | Kursy z trybu demo i z API się nie mieszają. |
| React + TypeScript + Vite, bez bibliotek UI i bez backendu | Mało zależności. Wymagania spełnia zapis lokalny. |

## Ograniczenia

- Brak obsługi cudzysłowów w CSV: średnik w opisie jest traktowany jako separator. Edycja nie pozwala wpisać średnika.
- Transakcja z dzisiejszą datą dodana przed publikacją tabeli NBP (ok. 12:00) dostaje kurs z poprzedniego dnia roboczego. Ten kurs zostaje zapamiętany, a odświeżenie go nie zmienia.
- Tylko PLN, EUR i USD, tabela A, kurs średni, zgodnie z zadaniem.
- Dane są zapisywane tylko w `localStorage`, czyli w jednej przeglądarce na jednym urządzeniu.
- Eksport CSV ma dodatkowe kolumny, więc nie służy do ponownego importu.

## Testy

`npm run test:run` uruchamia 79 testów jednostkowych (Vitest):

| Plik | Co sprawdza |
|---|---|
| `money.test.ts` | grosze, zaokrąglanie połówek, przykład z zadania, formatowanie |
| `csv.test.ts` | wszystkie reguły walidacji, numery linii, BOM, `\r\n` |
| `nbp.test.ts` | wybór kursu (weekend, święto, granica 7 dni), zakresy ≤ 93 dni, 200 / 404 / 500 / brak sieci |
| `ledger.test.ts` | rozliczenie, pamięć kursów, podsumowanie (przykład z zadania), zapis i odczyt `localStorage` |
| `export.test.ts` | format eksportu CSV |
| `demo.test.ts` | tryb demo i symulacja awarii |
| `przyklad.test.ts` | plik `przyklad.csv`: liczba wierszy i wyniki z tabeli powyżej |

Poza testami jednostkowymi wszystkie scenariusze sprawdziłem ręcznie w przeglądarce: z prawdziwym API, w trybie demo, przy zablokowanej sieci, po odświeżeniu, przy edycji, usuwaniu i eksporcie.

## Czas pracy

ok. **4 h 30 min** (16.12.2026)

## Użycie AI

 Większość kodu i testów wygenerował Claude Code, krok po kroku według planu: najpierw przetestowana logika (`money`, `csv`, `nbp`, `ledger`), potem interfejs. Odpowiadałem za plan pracy, decyzje, przegląd kodu, uruchamianie testów, sprawdzanie aplikacji i commity. Zachowanie API NBP (200 / 404 / 400, CORS) zostało sprawdzone prawdziwymi zapytaniami, a wyniki z pliku przykładowego dodatkowo przeliczone niezależnie.

## Struktura

```
przyklad.csv              plik testowy do importu
src/lib/                  logika (bez Reacta) + testy
  money.ts                kwoty w groszach, przeliczanie, zaokrąglanie
  csv.ts                  parsowanie i walidacja CSV
  nbp.ts                  API NBP: zakresy zapytań, wybór kursu
  ledger.ts               rozliczenie, pamięć kursów, podsumowanie, zapis
  export.ts               eksport CSV
  demo.ts                 tryb demonstracyjny
src/demo/                 zapisane odpowiedzi API NBP (EUR, USD)
src/useAppState.ts        stan aplikacji: localStorage, pobieranie kursów
src/components/           komponenty UI
```
