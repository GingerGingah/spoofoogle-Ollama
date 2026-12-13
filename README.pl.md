# Spoofoogle

> ⚠️ Zgodność firmware: Spoofoogle obecnie działa tylko z **3.78.540761**. Firmware **3.79.564706 nie jest obsługiwane**. Trwają prace nad rozwiązaniem.

[![License: MIT](https://img.shields.io/github/license/bskrobek/spoofoogle?style=flat-square)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/bskrobek/spoofoogle?include_prereleases&style=flat-square&label=release)](https://github.com/bskrobek/spoofoogle/releases)
[![Tests](https://img.shields.io/github/actions/workflow/status/bskrobek/spoofoogle/tests.yml?branch=main&style=flat-square&label=tests)](https://github.com/bskrobek/spoofoogle/actions/workflows/tests.yml?query=branch%3Amain)
[![GitHub stars](https://img.shields.io/github/stars/bskrobek/spoofoogle?style=flat-square)](https://github.com/bskrobek/spoofoogle/stargazers)
[![Status: experimental alpha](https://img.shields.io/badge/status-experimental%20alpha-orange?style=flat-square)](https://github.com/bskrobek/spoofoogle/releases)

[Opis wydania · 0.8.0-alpha.5](docs/pl/releases/0.8.0-alpha.5.md)

[English](README.md) · [Kreator konfiguracji](docs/pl/first-run.md) · [Instalacja](docs/pl/installation.md) · [Konfiguracja](docs/pl/configuration.md) · [Aktualizacje](docs/pl/updates.md) · [Rozwiązywanie problemów](docs/pl/troubleshooting.md)

> **Projekt w aktywnym rozwoju · eksperymentalna wersja alfa.** Funkcje, instalacja i konfiguracja mogą się zmieniać. Mogą występować błędy i niedopracowane ścieżki obsługi; zgodność z każdym głośnikiem i wersją firmware nie jest gwarantowana. Sprawdź działanie u siebie przed codziennym użytkowaniem. Zgłoszenia błędów i pomoc w rozwoju są mile widziane.

Lokalny most asystenta głosowego dla Google Home Mini (Gen1) i Nest Mini (Gen2), korzystający z wbudowanego **wybudzania „Hey Google”**, lokalnego Whispera, lokalnej syntezy Piper i opcjonalnego sterowania Home Assistant. Odpowiedzi korzystają z **natywnego połączenia głosowego**. Podtrzymywanie rozmowy pozwala zadawać kolejne pytania bez ponownego wybudzania, dopóki trwa okno nasłuchu kontynuacji. Każdy głośnik zachowuje własną rozmowę i przypisany pokój.

**Natywne timery korzystają z protokołu głośnika i jego własnego dzwonka, zamiast dźwięku przesyłanego przez Cast.** Cast służy do odtwarzania muzyki i multimediów oraz wykrywania głośników; odpowiedzi głosowe i dzwonki natywnych timerów nie korzystają z Cast TTS. Projekt działa z oryginalnym firmware, bez instalowania własnego mechanizmu wybudzania.

**Zgodność firmware i TLS.** Zgodność zależy od firmware. Mechanizm zgodności TLS zawiera znany unieważniony certyfikat pośredni. Wygenerowanie plików nie potwierdza, że głośnik je zaakceptuje. Każde urządzenie musi przejść test głosowy w konfiguratorze. Projekt nie jest alternatywnym firmware ani oficjalną integracją Google.

<p align="center"><img src="docs/assets/spoofoogle-logo.png" alt="Asystent głosowy Spoofoogle" width="720"></p>

Jeśli Spoofoogle Ci się przydaje, możesz wesprzeć jego rozwój:

[![Postaw mi kawę](https://img.shields.io/badge/Buy_me_a_coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/bskrobek)

## Zobacz panel

[![Panel Spoofoogle: przegląd, głośniki i ustawienia mowy](docs/assets/ui-collage-pl.png)](docs/assets/ui-overview-pl.png)

Rzeczywisty panel z **syntetycznymi danymi demonstracyjnymi**. Zrzuty są ilustracją; karty konfiguracji mogą się różnić w miarę rozwoju aplikacji. Nazwy urządzeń, aktywność i czasy są przykładami, a nie benchmarkiem ani potwierdzeniem zgodności sprzętu. Osobne widoki: [Przegląd](docs/assets/ui-overview-pl.png) · [Głośniki](docs/assets/ui-speakers-pl.png) · [Mowa i pokoje](docs/assets/ui-speech-pl.png).

## Jak to działa

[![Jak działa Spoofoogle - otwórz diagram w pełnym rozmiarze](docs/assets/how-it-works-pl.svg)](docs/assets/how-it-works-pl.svg)

Rozpoznawanie i synteza mowy działają lokalnie. AI w chmurze może korzystać z Codex CLI, OpenAI API lub DeepSeek API; domyślny po instalacji jest Codex CLI. Timery natywne korzystają z protokołu timerów głośnika. Diagram pokazuje główny przepływ, bez wszystkich etapów transportu; odpowiedzi nie korzystają z Cast TTS.

Przerywana ramka obejmuje Twój serwer Linux i sieć lokalną; AI w chmurze znajduje się poza nią. Panel WWW służy do konfiguracji i diagnostyki. Wybrany klient AI korzysta ze zgodnych narzędzi Home Assistant przez MCP; HA jest opcjonalny do rozmów i natywnych timerów.

## Wymagania

- Głośniki wcześniej skonfigurowane w **aplikacji Google Home** i połączone z Twoim Wi-Fi. Najpierw wykonaj pierwsze parowanie w Google Home — Spoofoogle nie zastępuje tej konfiguracji.
- Po konfiguracji w Google Home oraz udanym przygotowaniu i teście głosowym w Spoofoogle możesz zablokować **dostęp głośnika do Internetu** na routerze. Pozostaw komunikację lokalną z serwerem Spoofoogle i Home Assistant, również wykrywanie urządzeń. Serwer Linux nadal potrzebuje Internetu do AI w chmurze i pobierania plików. Przy ponownym przygotowaniu reguły routera muszą umożliwić prowadzony przez kreator, tymczasowy etap pobrania konfiguracji.
- Stale włączony host Linux: Ubuntu 24.04+ lub Debian 13, Python 3.12+, systemd i prywatna sieć IPv4 LAN.
- Serwer i głośniki w tej samej sieci lokalnej, działające mDNS i bezpośrednia komunikacja. Sieć gościnna, izolacja klientów i routowane VLAN-y wymagają dodatkowej konfiguracji.
- Opcjonalnie, do sterowania domem przez HA i powiązania pokoi HA: Home Assistant z głośnikami wykrytymi przez Google Cast oraz zgodny serwer HA MCP udostępniający `ha_search`, `ha_get_state`, `ha_call_service`, `ha_get_device`, `ha_list_floors_areas`, `ha_set_device`, `ha_set_area_or_floor` i `ha_get_skill_guide`. Sama wbudowana integracja MCP w HA nie zapewnia tego samego zestawu narzędzi.
- Codex CLI z własnym obsługiwanym logowaniem ChatGPT (domyślny backend; instalowany automatycznie, jeśli go brakuje). OpenAI API i DeepSeek API są opcjami z osobnym rozliczeniem.
- Internet do instalacji zależności, pobrania modeli, AI i jednorazowego pobrania własnej konfiguracji głośnika po wyraźnym uruchomieniu tego etapu. Whisper i Piper działają lokalnie. Cały asystent nie jest w pełni offline.

Na początek zalecany jest procesor x86-64. Zużycie RAM zależy od wybranych modeli Whisper/Piper i liczby jednocześnie przetwarzanych wypowiedzi; sama liczba skonfigurowanych głośników nie określa wymaganej pamięci. ARM64 zależy od dostępności pakietów i wydajności CPU.

## Instalacja

Pobierz źródła na serwer Linux i uruchom instalator jako zwykły użytkownik:

```bash
git clone https://github.com/bskrobek/spoofoogle.git
cd spoofoogle
bash install.sh --speech-language pl
```

Katalog musi należeć do tego użytkownika. Możesz też pobrać i rozpakować archiwum źródeł, wejść do jego katalogu i uruchomić `bash install.sh --speech-language pl`.

Wybierz język odpowiedzi i model Whispera, ustaw hasło panelu i otwórz `http://IP_SERWERA_LAN:8088`. Wybierz **PL** albo **EN** na ekranie logowania. Automatycznie otworzy się [kreator pierwszej konfiguracji](docs/pl/first-run.md):

1. Potwierdź sparowanie w Google Home; w razie potrzeby wstrzymaj lokalne przechwytywanie.
2. Połącz AI, następnie przeskanuj sieć i wybierz głośniki.
3. Połącz HA i wybierz pokoje bezpośrednio albo pomiń ten krok i użyj opcjonalnych pokoi lokalnych.
4. Przygotuj każdy głośnik, wykonaj restart i pobieranie według instrukcji, a potem potwierdź słyszalną odpowiedź.

Okno pobierania danych urządzenia trwa **do 5 minut**. Po restarcie powiedz „Hey Google” i zadaj pytanie podczas odliczania. Zgoda na jednorazowe pobranie jest domyślnie zaznaczona i można ją odznaczyć; wspólny TLS przygotowuje się automatycznie.


Kreator można uruchomić ponownie, a te same ustawienia zmieniać również w zwykłych zakładkach panelu. Paczka nie zawiera prywatnej konfiguracji, danych logowania ani wag modeli.

[Szczegółowa instalacja, tryb bezobsługowy i usuwanie](docs/pl/installation.md).

Przy dostępnych pokojach HA wybierz pokój bezpośrednio przy głośniku; pokoje lokalne są w opcjonalnej rozwijanej sekcji. Bez HA, przy pustej/niedostępnej liście HA albo niemapowanym lokalnym przypisaniu nadal można używać pokoi lokalnych. Zapis pokoju HA aktualizuje również przypisanie urządzenia w HA i wymaga potwierdzonego odczytu. Ponowne sprawdzenie aktywnego głośnika zachowuje jego proces; brak połączenia głosowego po wstrzymaniu otrzymuje osobną wskazówkę i ograniczone odliczanie.

## Backend AI i stan konta

Dostawcę **i model wybierasz razem w Asystent AI → Połączenia**. Ten wybór jest wspólny dla całego domu; głośniki zachowują osobne rozmowy. **Odpowiedzi** zawierają effort i styl z możliwością ustawienia osobno dla urządzeń.

| Backend | Konfiguracja | Saldo i limity |
| --- | --- | --- |
| **Codex CLI**, domyślny | Zaloguj własne obsługiwane konto ChatGPT; wybierz model z listy CLI | Rzeczywiste okna limitów/odnowienia oraz tokeny dziś i z ostatnich siedmiu dni, jeśli CLI je udostępnia |
| **OpenAI API** | Zapisz klucz OpenAI API i wybierz dostępny model | Link do rozliczeń OpenAI; bez odczytu salda zwykłym kluczem projektu |
| **DeepSeek API** | Zapisz osobny klucz DeepSeek i wybierz dostępny model; początkowo `deepseek-flash` | Saldo i waluta konta odczytywane na żądanie |

Modele i klucze API są zachowywane osobno dla dostawców. **Usuń klucz API** usuwa tylko lokalnie zapisany klucz i nie przełącza backendu; bez zapisanego klucza przycisk jest nieaktywny. HA MCP jest opcjonalny dla wszystkich trzech backendów i ma niezależny formularz w Połączeniach.

**Połączono** oznacza logowanie Codexa albo udany test dostępu do API, a nie słyszalną odpowiedź czy dostępne środki. Błędy rozliczeń, limity zapytań i odrzucony klucz mają konkretne opisy w aktywności, diagnostyce, stanie połączenia i mowie. Odczyty salda/limitów mają cache 60 sekund; dane Codexa dotyczą całego konta, nie tylko Spoofoogle. [Konfiguracja i informacje o koncie](docs/pl/configuration.md).

Instalator zachowuje obecny Codex CLI lub instaluje przypiętą oficjalną paczkę po sprawdzeniu SHA-256. Backend API wybiera się świadomie (`--ai-backend openai` / `--ai-backend deepseek`); rozliczenie jest oddzielne od ChatGPT. Automatyczne testy adapterów nie potwierdzają pełnej obsługi głosowej fizycznego głośnika. Sprawdź własne konto, model i urządzenie; paczka nie zawiera danych logowania.

## Języki i modele

Cały panel obsługuje PL/EN niezależnie od języka mowy. Katalog głosów obejmuje polski, angielski, niemiecki, francuski, hiszpański, włoski i niderlandzki. Whisper może rozpoznawać wybrany język lub wykrywać go automatycznie. Modele: `tiny`, `base`, `small`, `medium`. Głosy Pipera można pobierać i odsłuchiwać w przeglądarce. Pobranie modelu nie zmienia głosu urządzenia; wybór trzeba zapisać po zakończeniu pobierania.

Komendy wynikają z **języka rozpoznawania Whispera**: wczytują pasujący katalog JSON, a gdy go brakuje — angielski (`auto` zawsze używa EN). To wydanie zawiera zestawy PL, EN, DE, FR, ES, IT i NL dla timerów, kończenia rozmowy i synchronizacji HA. Własne zmiany są osobne i pozostają zachowane po aktualizacji katalogu. W **Mowa i pokoje → Komendy lokalne** pola są już wypełnione bieżącymi frazami, jednostkami czasu i liczebnikami. Zmień, usuń lub dopisz linie i zapisz; **Przywróć domyślne** ponownie wypełni zestaw wybranego języka. Każdy język rozpoznawania zachowuje osobny profil, wspólny dla domu lub nadpisany dla głośnika.

Panel obsługuje PL/EN; lokalne komendy timerów, kończenia rozmowy i synchronizacji HA — PL/EN/DE/FR/ES/IT/NL. Komendy muzyczne mają osobne zestawy PL/EN/DE/FR/ES/IT/NL. Język rozpoznawania (Whisper) i odpowiedzi (Piper) są niezależne. Zobacz [gotowe przykłady i edycję komend](docs/pl/voice-commands.md#gotowe-przykłady).

Dostosujesz tworzenie/anulowanie timerów, zatrzymywanie dzwonka, kończenie rozmowy i synchronizację urządzeń HA. Szablony timerów przyjmują `{duration}` i opcjonalnie `{name}`; jednostki i liczebniki też można edytować. Dawne własne frazy kończenia rozmowy są przenoszone do obecnych profili komend bez usuwania zmian użytkownika. [Przykłady i ustawienia komend](docs/pl/voice-commands.md).

Dostępność języka nie oznacza testów sprzętowych wszystkich poleceń w każdym języku. Podstawowe komendy timerów mają testy automatyczne; interpretacja HA zależy od konfiguracji HA. Więcej: [konfiguracja](docs/pl/configuration.md).

Dla francuskiego zapisz w **Mowa i pokoje → Głos**: **język rozpoznawania Whispera: FR**, **język odpowiedzi asystenta: FR** oraz pobrany francuski głos Pipera, np. `fr_FR-siwis-medium`. Język muzyki zostaw jako **Według języka rozpoznawania Whispera** albo jawnie wybierz FR. Ustawienia wspólne obowiązują głośniki bez nadpisań; osobne nadpisania sprawdź przy danym urządzeniu. Własne instrukcje, fakty domu, aliasy i nazwy pozostają zapisane w oryginalnym brzmieniu, bez automatycznego tłumaczenia.

Fabryczne komunikaty głosowe są w [katalogu komunikatów systemowych](app/assets/speech_messages/system.json): 18 identyfikatorów, każdy w siedmiu językach. Komunikaty błędów API i słownictwo ponownego rozpoznawania mają osobne katalogi JSON w tym samym folderze. Program wybiera język odpowiedzi i podstawia np. liczbę timerów lub nazwy głośników; pliki fabryczne pozostają oddzielone od prywatnej konfiguracji użytkownika.

## Preferencje i instrukcje asystenta

Nazwę i formę wypowiedzi asystenta ustawisz w **Asystent AI → Kontekst**, a Celsjusze/Fahrenheity, format 12/24 h i strefę serwera lub IANA w **Odpowiedziach**. Wspólne ustawienia i nadpisania głośników trafiają do tego samego kontekstu Codex CLI, OpenAI i DeepSeek. Nazwa wpływa na odpowiedzi; wybudzanie nadal używa **Hey Google**, a głos wynika z wybranego modelu Pipera.

Bazowe instrukcje są widoczne w Kontekście. Odblokuj je do edycji i zapisz albo przywróć fabryczne jako wersję roboczą przed zapisem. Każdy język odpowiedzi zachowuje własną wersję w danych użytkownika. Fabryczne instrukcje bazowe, preferencje asystenta i zasady API mają zestawy PL/EN/DE/FR/ES/IT/NL wybierane według języka odpowiedzi. Dopiero brak katalogu oznacza EN. Fakty o domu są osobne od instrukcji bazowych i automatycznych danych urządzenia/czasu. [Szczegóły ustawień](docs/pl/configuration.md).

## Panel i timery

Połączenie/model AI są wspólne; ustawienia odpowiedzi, mowy i komend obsługują wartości domyślne lub nadpisania głośnika. **Mowa i pokoje** ma sekcje Głos, Komendy i Pokoje. Wersja firmware/kompilacji to odczytane metadane z ostatniego skanu. Odświeżanie w tle zachowuje edycję i miejsce czytania; panel ma ciemny motyw.

Natywne timery należą do głośnika. W **Timerach** wybierz urządzenie i wykonaj pięciosekundowy **test głosowy** według zapisanych fraz. Ustawianie z panelu i dawny trzysekundowy test Cast nie są dostępne dla timerów natywnych; zdalne wyłączanie timera innego głośnika nie jest zaimplementowane. Niepotwierdzona akcja HA lub anulowanie timera nie są przedstawiane jako potwierdzone. [Problemy timerów i API](docs/pl/troubleshooting.md).

Język panelu nie zmienia Whispera ani własnych komend: angielski panel z polskim rozpoznawaniem pokazuje polskie przykłady mówienia, z oznaczeniem języka rozpoznawania.

## Aktualizacje

Na ekranie **Aktualizacje** sprawdzisz i zainstalujesz wydania GitHub Releases, z lokalną kopią i automatycznym odzyskiwaniem po nieudanym starcie. Konfiguracja, klucze, modele i profile pozostają zachowane. Istniejąca instalacja wymaga jednorazowej rejestracji aktualizatora. [Instrukcja aktualizacji](docs/pl/updates.md).

Publikowanie wydania uruchamia testy dokładnego commita tagu i sprawdza przesłane pliki w szkicu, zanim staną się publiczne. Proces dla autora opisuje instrukcja aktualizacji.

Aktualizator korzysta z opublikowanych, wersjonowanych Releases; sam push na main nie tworzy aktualizacji. Konflikt wspólnych ustawień z nadpisaniem głośnika jest odrzucany przed zapisem, a nieudany zapis może przywrócić wcześniejsze wartości. Odzyskiwanie po błędzie wydania zachowuje nowo utworzone lub zastąpione dane prywatnie, poza przywróconą bieżącą konfiguracją.

Kopie zawierają dane prywatne i pozostają w instalacji. Instrukcja aktualizacji opisuje przygotowanie, odzyskiwanie i publikowanie wydań; pierwszą opublikowaną aktualizację sprawdź na osobnej instalacji.

## Bezpieczeństwo i prywatność

Po świeżej instalacji transkrypcje w panelu są włączone z **retencją 6 godzin**; zapis wyłączysz lub zmienisz retencję w **Ustawieniach**. Nagrania dźwięku są domyślnie wyłączone. Ponowna instalacja na istniejącym katalogu zachowuje wybory prywatności.

Korzystaj wyłącznie z własnych lub administrowanych urządzeń i sieci. Transport ma ograniczone uprawnienia sieciowe, a procesy nie działają jako root. Nie wystawiaj portu 8088 do Internetu. OAuth urządzeń oraz klucze AI/MCP pozostają w lokalnych ignorowanych plikach. Nigdy nie publikuj katalogu działającej instalacji. Zobacz [SECURITY.md](SECURITY.md) i [prywatność](docs/pl/privacy.md).

Kod projektu: [MIT](LICENSE). Zależności i modele mają osobne licencje: [informacje o komponentach](THIRD_PARTY_NOTICES.md). Projekt nie jest powiązany z Google.

Zmiany rozwijamy na osobnych gałęziach od `develop`, integrujemy przez PR i kierujemy zatwierdzone wydanie do `main` przed utworzeniem tagu. Panel aktualizuje tylko opublikowane Releases, nie dowolne commity gałęzi. Zobacz [flow gałęzi i wydań](docs/pl/development.md#gałęzie-i-wydania).

Testy i przygotowanie czystej paczki opisuje [dokumentacja dla współtwórców](docs/pl/development.md).

Publiczny szablon protokołu ma usunięty historyczny kontekst sesji/logowania i syntetyczne identyfikatory. Na świeżej instalacji sprawdzono przygotowanie przez kreator i natywne odpowiedzi głosowe Gen1 i Gen2 z Codex CLI. To dowód działania w sprawdzonym zakresie, a nie gwarancja dla innych firmware, sieci czy backendów API. Wykonaj test każdego własnego urządzenia.

Zacznij od instrukcji [Kreator pierwszej konfiguracji](docs/pl/first-run.md).

## Diagnostyka głośników

Po zakończeniu próby przygotowania wybierz **Pobierz raport diagnostyczny** na karcie głośnika. Ograniczony raport JSON zawiera etapy i kody błędów, pomija dane logowania i rozmowy oraz nie jest wysyłany automatycznie. [Szczegóły raportu](docs/pl/troubleshooting.md#raport-przygotowania-głośnika).

Przycisk pobrania pojawia się po udanej, błędnej, anulowanej lub przerwanej próbie. Jest ukryty przed pierwszą próbą i w trakcie przygotowania.

Raport zawiera też fingerprinty skonfigurowanych łańcuchów certyfikatów i ograniczone obserwacje ClientHello/alertów TLS. Po aktualizacji ponów przygotowanie lub sprawdzenie głośnika, aby zebrać nowe dane negocjacji, i dołącz pobrany raport do zgłoszenia. Samo EOF nie dowodzi odrzucenia certyfikatu. Nie jest wymagany osobny skrypt diagnostyczny.

Analiza jednego z przypadków nieudanego przygotowania OAuth/TLS jest śledzona w [issue #12](https://github.com/bskrobek/spoofoogle/issues/12). Rozszerzenie diagnostyki służy temu badaniu; poprawne parowanie na wskazanym firmware nie zostało jeszcze potwierdzone.
