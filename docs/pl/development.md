# Praca nad kodem i czysta paczka

## Gałęzie i wydania

`feature/*`, `fix/*` lub `chore/*` → pull request do `develop` → zatwierdzony pull request wydania do `main` → tag wersji → GitHub Release.

- `main` zawiera zatwierdzony kod. Nie rozwijamy ani nie wysyłamy zmian bezpośrednio na tę gałąź. Jej najnowszy commit nie staje się automatycznie aktualizacją w panelu.
- `develop` zbiera nadchodzące zmiany. Każde zadanie zaczyna się na osobnej gałęzi od `develop` i trafia tam przez PR po testach CI. Aktualizator nie oferuje kodu w trakcie prac.
- Poczekaj na scalenie planowanych PR-ów, a potem przygotuj wydanie na `release/WERSJA` od aktualnego `develop`: uruchom `tools/prepare_release.py --version WERSJA`, sprawdź testy i prywatność, a potem otwórz PR do `main`. Po zatwierdzeniu i CI scal PR i oznacz ten commit na `main` tagiem wersji. Uruchom świadomie workflow wydania z `main`. Po wydaniu przesuń `develop` do `main` zwykłym pushem fast-forward tylko wtedy, gdy `develop` jest przodkiem `main` i pozwalają na to reguły repozytorium. Zachowa to zmiany wersji bez dodatkowych commitów synchronizacji. Przy rozbieżności najpierw sprawdź różnice; nie wykonuj automatycznie force-pusha ani pustych scaleń.
- Pilna poprawka może powstać na `fix/*` od `main`, przejść sprawdzony PR do `main` i dostać nową wersję/tag. Poprawkę trzeba też przenieść do `develop`.
- Testowanie na prywatnym Ubuntu jest niezależne od scalania i publikacji. Nie commituj danych instalacji. Wysyłanie gałęzi, scalanie, tagi i Releases wymagają osobnego polecenia autora projektu.

Rozpoczęcie zadania:

```bash
git fetch origin
git switch develop
git pull --ff-only origin develop
git switch -c feature/krotka-nazwa-zadania
```

W GitHub **Settings → Rules → Rulesets** zabezpiecz `main`: wymagaj PR i udanych kontroli `ubuntu (3.12)` oraz `ubuntu (3.13)`, aktualnej gałęzi przed scaleniem, zablokuj wymuszony push i usuwanie gałęzi. Przy jednym autorze wymaganie zatwierdzenia przez inną osobę może blokować jego własne PR — włącz je dopiero, gdy jest drugi recenzent. Odpowiednio obejmij ochroną administratorów i uprawnienia omijania reguł. To ustawienia repozytorium: dokumentacja ani workflow nie włączają ich automatycznie. Dla `develop` również wymagaj CI i zablokuj wymuszony push/usuwanie.

Workflow wydania odrzuca uruchomienie z gałęzi innej niż `main` oraz tag wskazujący commit spoza historii `origin/main`. Nie zastępuje to ochrony gałęzi w GitHub. Przed poleceniem nowej wersji sprawdź prerelease na osobnej instalacji; panel aktualizuje tylko opublikowane Releases, nie dowolne commity gałęzi. Zobacz [publikowanie wydania](updates.md#zgodność-i-publikowanie-wydań).

Użyj Pythona 3.12+ i venv. `.venv/bin/python tools/run_tests.py` eksportuje do katalogu tymczasowego dozwolone źródła, izoluje HOME i blokuje połączenia zewnętrzne, surowe gniazda oraz zmiany usług. Nie uruchamiaj testów wykrywania/transportu bezpośrednio na działającej instalacji.

Praca nad panelem wymaga Node 22+:

```bash
npm ci
npm run build:i18n
npm run check:i18n
npm run test:ui:unit
.venv/bin/python tools/check_backend_i18n.py
.venv/bin/python tools/check_docs.py
node node_modules/playwright-core/cli.js install chromium
.venv/bin/python tools/make_ui_fixture.py --output runtime/ui-test-fixtures.json
npm run test:ui
node tools/ui_onboarding_smoke.cjs runtime/ui-test-fixtures.json
node tools/ui_commands_smoke.cjs runtime/ui-test-fixtures.json
node tools/ui_deepseek_smoke.cjs runtime/ui-test-fixtures.json
node tools/ui_instructions_smoke.cjs runtime/ui-test-fixtures.json
node tools/ui_updates_smoke.cjs runtime/ui-test-fixtures.json
node tools/ui_room_ha_smoke.cjs runtime/ui-test-fixtures.json
node tools/ui_room_selection_smoke.cjs runtime/ui-test-fixtures.json
node tools/ui_setup_recovery_smoke.cjs runtime/ui-test-fixtures.json
node tools/ui_i18n_audit.cjs runtime/ui-test-fixtures.json
```

Teksty UI używają `uiT`, `uiH` i `uiText`. Tłumacz etykiety i komunikaty backendu w app/locales/ui.en.json. Nie tłumacz nazw głośników, pokoi, transkrypcji, własnego kontekstu ani identyfikatorów encji. `uiH` tłumaczy statyczny szkielet HTML przed wstawieniem zabezpieczonych danych. Po zmianie katalogu przebuduj pakiet JS. Język mowy jest niezależny od języka panelu.

Testy przeglądarkowe mają dane syntetyczne. Sprawdzają PL/EN, komputer/telefon, pustą listę i wykryte urządzenia, zablokowany storage, nieaktualny wybór głośnika oraz zmianę języka z niezapisanym formularzem. Osobny test kreatora sprawdza logowanie AI, wykrywanie i wybór, pominięcie HA, lokalne pokoje, potwierdzanie odpowiedzi każdego urządzenia, wznowienie po odświeżeniu i usuwanie starego profilu w PL/EN na komputerze/telefonie. Zmienione instrukcje konfiguracji muszą być spójne w app.js, onboarding.js, komunikatach backendu i angielskim katalogu tłumaczeń. Rzeczywiste modele testuje się osobno. Atrapy transportu nie potwierdzają zgodności firmware.

## Testy API i tłumaczeń

`ui_deepseek_smoke.cjs` sprawdza wybór dostawcy/modelu, osobne klucze, usuwanie klucza bez zmiany backendu, odczyt zapisanego konta, instrukcje natywnych timerów i opisy rozliczeń. `ui_i18n_audit.cjs` bada strony EN, rozwinięte sekcje i etapy kreatora oraz oznaczenie polskiej komendy jako danych profilu PL zamiast tłumaczenia jej na niewykonywalne polecenie. `check_backend_i18n.py` sprawdza literalne błędy i komunikaty stanu backendu w angielskim katalogu. Kontrole są w workflow CI; lokalna zmiana workflow nie publikuje projektu na GitHub.

Testy dostawców używają atrap/lokalnego HTTP, m.in. OpenAI HTTP 429 `credit_balance_exhausted`, DeepSeek HTTP 402, limitów zapytań, osobnych kluczy i pierwszeństwa niepotwierdzonej akcji. Sprawdzaj brak automatycznych ponowień, powtórzeń akcji i zmiany dostawcy po wysłaniu polecenia. Metryki zawierają wyłącznie bezpieczne kategorie/status/kody, nigdy surowe wyjątki SDK ani klucze. Dane salda dotyczą konta i mają cache w pamięci; ostatnie błędy są prywatnymi danymi runtime.

Backend/model AI są wspólne, effort/styl mają zakres głośnika. Sprawdzaj zachowanie dawnych modeli Codexa do jawnego zapisu wspólnego modelu oraz odczyt przez proces/sesję przy kolejnym pytaniu. public_state i UI muszą być spójne po usunięciu klucza aktywnego API: bez samoczynnego przełączenia na Codex.

Eksportuj do nowego katalogu:

```bash
.venv/bin/python tools/build_source.py --source . --output /tmp/Spoofoogle
.venv/bin/python tools/audit_release.py /tmp/Spoofoogle
```

Eksporter dopuszcza kod, dokumentację, protokołowe dane testowe i publiczne certyfikaty CA. Pomija konfigurację, sekrety, nagrania, wagi modeli, zależności i historię git. Tworzy SOURCE_MANIFEST.json i tar.gz. Audyt uruchamiaj na eksporcie, nie działającej instalacji. Prywatne `--denylist PLIK` pozwala szukać znanych identyfikatorów bez umieszczania ich w publicznym kodzie. Taki plik pozostaje poza eksportem. Przed wysłaniem obejrzyj manifest i zawartość archiwum.

Przed publikacją sprawdź licencję i informacje o komponentach, włącz prywatne zgłaszanie podatności GitHub i uruchom testy. Publiczne CI nie ma prawdziwego HA ani głośników. Oddzielaj wyniki testów sprzętowych/firmware od automatycznych. Nie dołączaj raportów prywatnej instalacji do źródeł.

Paczki aktualizacji publikuj przez przetestowany proces ze szkicem opisany w [instrukcji aktualizacji](updates.md). Wersje plików przygotuj przez `tools/prepare_release.py`; nie publikuj ręcznie niekompletnego wydania.

## Regresje konfiguracji i odzyskiwania

Izolowane testy obejmują dziedziczenie ustawień wspólnych/głośnika, odrzucanie niezgodnych nadpisań głosu przed zapisem, przywracanie częściowego zapisu i nieudanego odczytu kontrolnego oraz wznowienie przerwanej transakcji. Trwale zatwierdzony zapis musi pozostać poprawny, gdy nie powiedzie się sprzątanie pliku transakcji lub pomocniczy dziennik zmian.

Testy aktualizatora obejmują nowe dane użytkownika, dokładne odtworzenie zmienionych celów dowiązań, zastąpienie dowiązania plikiem/katalogiem, zastąpienie pliku katalogiem, niebezpieczne dowiązania nadrzędne i powtarzanie odzyskiwania. Przesunięte dane zachowuj jako osobne prywatne obiekty; nie przechodź przez zachowane dowiązania i nie uznawaj plików użytkownika za kod. Sprawdzenie właściciela usług musi akceptować ponowną instalację panelu/menedżera/aktualizatora/odzyskiwania w tym samym projekcie i odrzucać inny projekt. Timery mają testy anulowania wszystkich przy pustej bazie i zachowania operacji natywnych; komunikaty limitu czasu korzystają z języka odpowiedzi bez powtarzania poleceń.

Katalogi JSON komend, instrukcji i pomocniczego słownictwa HA są kodem zarządzanym; nadpisania użytkownika i pliki migracji/transakcji nim nie są. Nowe pliki fabryczne uwzględniaj w eksporterze, liście aktualizatora i identyfikatorze wersji procesu, jeśli dotyczy. `speech_pipeline.py` to wewnętrzny moduł routingu głosu; aplikację uruchamiaj przez zarządzane usługi/panel.

Katalogi komend lokalnych obejmują PL/EN/DE/FR/ES/IT/NL. `test_multilingual_local_commands.py` sprawdza liczebniki, nazwane timery z czasem złożonym, czynności, zapis słownictwa i istniejące nadpisania. `ui_commands_smoke.cjs` wyświetla rzeczywiste katalogi w obu językach panelu na komputerze i telefonie. Tłumaczenia odpowiedzi synchronizacji są osobno w `app/assets/ha_intents/ha_sync.json` i zależą od Pipera. Muzyka zachowuje własne zestawy PL/EN/DE/FR/ES/IT/NL oraz EN jako zestaw zapasowy w trybie automatycznym.

Testy wyboru pokoi i syntetyczne przejście przeglądarkowe obejmują bezpośrednie przypisanie HA, pustą/niedostępną listę pokoi, jawny wybór pokoju lokalnego, przygotowanie bez HA przy braku obszarów, zachowanie zwinięcia i wyrównanie formularzy. Testy przygotowania obejmują ograniczone pobieranie baseconfig/OAuth, walidację endpointu także dla zapisanych odpowiedzi, sprawdzanie aktywnego głośnika bez restartu, wymaganie nowej odpowiedzi, anulowanie, ograniczony czas odzyskiwania oraz osobne błędy połączenia/audio/odpowiedzi. Instalator rozróżnia jawne parametry i pominięte wybory; apt czeka do 180 sekund na blokadę pakietów.

Testy diagnostyki TLS wykonują rzeczywiste negocjacje MemoryBIO dla TLS 1.2/1.3, przełączania kontekstów SNI, nieznanego CA, odrzucenia wersji/szyfrów, różnic ALPN, EOF i HelloRetryRequest. Sprawdzają też izolację wyjątków callbacku, fuzzing parsera, niezaufane pola runtime, prywatne pola negocjacji i maksymalne rozmiary raportów. Działają bez ruchu w LAN i zmian firmware. Nowe moduły są objęte listą eksportu/aktualizatora i tożsamością źródeł agenta.

## Aktualność manifestu źródeł

Każda zmiana eksportowanych plików, także README i dokumentacji, wymaga odświeżenia `SOURCE_MANIFEST.json`. Przed commitem uruchom `python tools/prepare_release.py --version "$(cat VERSION)"`, a potem `python tools/check_source_manifest.py`. Odświeża to sumy kontrolne bez zmiany wersji. CI sprawdza zapisany manifest przed eksportem, więc ponowne zbudowanie paczki nie ukryje nieaktualnych sum (issue #21). Nie omijaj kontroli integralności instalatora/aktualizacji ani nie zmieniaj lokalnego rejestru własności plików.
