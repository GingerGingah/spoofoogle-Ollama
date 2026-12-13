# Instalacja

Użyj zwykłego użytkownika Ubuntu 24.04+ lub Debiana 13. Katalog projektu musi należeć do niego. Wymagany jest Python 3.12+; domyślny Python Debiana 12 jest za stary. Można wskazać osobny interpreter przez `--python /pełna/ścieżka/python3.12`, bez zastępowania Pythona systemowego. Działająca aplikacja nie wymaga Node.js.

**Konfiguracja głośników:** najpierw dodaj każdy głośnik w **aplikacji Google Home** i połącz go z Wi-Fi. Spoofoogle nie zastępuje pierwszego parowania w Google Home. Głośniki i serwer muszą znajdować się w tej samej sieci lokalnej.

Po udanym przygotowaniu i teście głosowym w Spoofoogle możesz zablokować głośnikowi Internet na routerze. Pozostaw lokalne wykrywanie urządzeń oraz komunikację ze Spoofoogle i Home Assistant. Nie izoluj głośnika od sieci LAN. Serwer nadal potrzebuje Internetu do AI w chmurze i pobierania plików. Ponowne przygotowanie urządzenia może wymagać dostosowania reguł routera do tymczasowego pobrania konfiguracji przez kreator.

1. Rozpakuj źródła i sprawdź plan:
   ```bash
   bash install.sh --dry-run --speech-language pl --whisper-model base
   ```
2. Zainstaluj:
   ```bash
   bash install.sh --speech-language pl
   ```
   Skrypt pyta o język mowy, model i hasło panelu. Sudo jest potrzebne tylko do apt i instalacji usług systemd. Biblioteki Pythona oraz modele pozostają w katalogu projektu. Wykrywanie sieci tworzy konfigurację; niejednoznaczny interfejs lub trasę trzeba wybrać w Ustawieniach. Instalator nie resetuje ani nie dodaje automatycznie głośników.
3. Otwórz `http://IP_SERWERA_LAN:8088`, wybierz PL/EN i zaloguj się. Język panelu zapisuje się w tej przeglądarce.
4. Przejdź automatycznie otwarty [kreator pierwszej konfiguracji](first-run.md): Google Home → AI → skan i wybór głośników → opcjonalne HA i lokalne pokoje → przygotowanie i potwierdzenie każdego urządzenia. Bez HA wybierz tryb samodzielny do rozmów i natywnych timerów.

Świeża instalacja włącza **transkrypcje w panelu z retencją 6 godzin**; nagrania dźwięku pozostają wyłączone. Zmienisz to w **Ustawieniach**. Instalator zachowuje istniejącą konfigurację prywatności, również wyłączone transkrypcje.

Gdy kreator poprosi o restart, najpierw uruchom okno pobierania, odłącz wskazany głośnik na 10 sekund i podłącz ponownie. Gdy już się uruchomi, powiedz „Hey Google” i zadaj pytanie podczas odliczania. Okno pobierania konfiguracji urządzenia trwa **do 5 minut** i kończy się wcześniej po udanym zapisie. Brakujące dane to bootstrap/OAuth urządzenia, osobne od automatycznego przygotowania TLS. Potwierdź słyszalną odpowiedź każdego głośnika; same pliki TLS nie oznaczają udanego testu.

Domyślnym backendem AI jest Codex CLI. Jeśli nie zostanie wykryty, instalator pobiera przypiętą oficjalną paczkę, sprawdza SHA-256, instaluje ją w `~/.local/lib/mini-codex-WERSJA` i tworzy `~/bin/codex`. Obecny CLI jest zachowywany. Po instalacji zaloguj się przez panel; logowanie nie jest automatyzowane ani kopiowane. Home Assistant jest opcjonalny: przygotuj głośnik bez HA albo skonfiguruj wspólne połączenie w Asystent AI → Połączenia → Połączenie z Home Assistant.

OpenAI API i DeepSeek API są opcjonalnymi backendami: `bash install.sh --ai-backend openai` albo `bash install.sh --ai-backend deepseek`. Po instalacji skonfiguruj własny klucz/model dostawcy w **Asystent AI → Połączenia**. Domyślny pozostaje Codex CLI. Adaptery mają testy automatyczne; pełną udaną odpowiedź API na fizycznym głośniku trzeba sprawdzić we własnej instalacji. Ponowne uruchomienie instalatora zachowuje wybrany backend; zmieniaj go w panelu.

## Opcje

```bash
bash install.sh --speech-language pl --whisper-language pl --whisper-model small
bash install.sh --speech-language de --piper-voice de_DE-thorsten-medium
bash install.sh --ai-backend deepseek
bash install.sh --skip-system-deps --no-services
```

`--skip-system-deps`: zależności systemowe są już zainstalowane. `--no-services`: przygotowanie plików bez instalowania i włączania usług. `--skip-models`: tryb pakowania/testów; obsługa głosu wymaga później modeli. `--dry-run`: brak zmian, pobierania i uruchamiania usług. `--yes`: pomija pytania o mowę; pierwsza instalacja bezobsługowa wymaga zmiennej środowiskowej `SPOOFOOGLE_PANEL_PASSWORD` z co najmniej 12 znakami. Przekaż hasło przez menedżer sekretów lub ukryty odczyt w powłoce, zamiast wpisywać jego treść w poleceniu.

Apt instaluje: python3-venv, python3-dev, build-essential, iproute2, nftables, libsndfile1, ffmpeg, polkitd i libpcap0.8t64. Biblioteka libpcap jest potrzebna Scapy do kompilowania filtrów pakietów. Własny Python może wymagać pasujących pakietów venv/dev.

Modele pochodzą z ograniczonego publicznego katalogu. Piper korzysta z przypiętej rewizji, rozmiarów i sum kontrolnych, a potem przechodzi próbę syntezy. Whisper pobiera konkretną rewizję i przechodzi próbę lokalnego załadowania. Obok modeli zapisywane jest pochodzenie. Przed rozpowszechnianiem głosu przeczytaj jego kartę modelu.

Ponowne uruchomienie zachowuje ustawienia i hasło. Zmiany języka istniejącej instalacji zapisuj w panelu. Do zmiany wersji używaj [Aktualizacji](updates.md); ponowny instalator przygotowuje lub naprawia bieżące źródła, a nie resetuje aplikację. Czysta paczka źródeł nie jest kopią ustawień. Przed ręczną wymianą kodu wykonaj prywatną kopię, zatrzymaj procesy i zachowaj konfigurację/modele/runtime, a potem uruchom usługi i powtórz test głosowy.

Jawne wartości `--speech-language`, `--whisper-language` i `--whisper-model` pomijają odpowiadające im pytania. Pominięte wybory pozostają interaktywne, chyba że podasz `--yes`. Pierwsza instalacja nadal wymaga własnego hasła panelu. Instalacja pakietów czeka do 180 sekund na zakończenie innej operacji apt/dpkg. Jeśli upłynie ten limit, zaczekaj na jej zakończenie i ponów `bash install.sh` w tym samym katalogu; nie usuwaj blokad dpkg ani nie powtarzaj czyszczenia danych.

## Restart i ponowna konfiguracja

Zainstalowane usługi startują wraz z serwerem. Po restarcie zaloguj się pod aktualnym adresem LAN i wróć do kreatora lub panelu; skonfigurowany głośnik może czekać na nowe pytanie głosowe. Zarezerwuj adres serwera w DHCP.

**Uruchom kreator ponownie** rozpoczyna nowe przejście kreatora, a nie reinstalację programu: dane logowania, OAuth urządzeń i lokalne pokoje pozostają zachowane; wymagane są nowe potwierdzenia odpowiedzi. Te same zapisane ustawienia zmienisz bez kreatora w AI, Głośnikach, Mowa i pokoje oraz Ustawieniach.

Ponowne `bash install.sh` przygotowuje lub aktualizuje istniejący katalog i zachowuje ustawienia/hasło; nie jest resetem aplikacji. Świeża instalacja wymaga zatrzymania obecnych usług, prywatnej kopii zapasowej i czystego katalogu źródeł. Przed przełączeniem sprawdź ścieżki usług i nie uruchamiaj dwóch instancji przechwytujących te same głośniki. Sama reinstalacja panelu nie wymaga usuwania sparowania w Google Home.

Czysty katalog aplikacji nie usuwa zewnętrznej sesji Codexa ani ustawień MCP użytkownika Linux w `~/.codex/config.toml`. Instalator celowo korzysta z istniejącego CLI i go nie wylogowuje. Całkowicie odizolowany test pierwszego uruchomienia wymaga osobnego konta Linux albo zatrzymania usług i prywatnego zarchiwizowania/przeniesienia również `~/.codex` tego użytkownika, obok katalogu aplikacji. Przeniesienie resetuje także jego pozostałe ustawienia i historię Codexa. Nie kopiuj tych archiwów do repozytorium ani wydania.

## Usługi

```bash
systemctl status mini-panel mini-device-manager
journalctl -u mini-device-manager -n 100 --no-pager
```

Nie uruchamiaj aplikacji jako root ani nie czyść całej zapory. Każdy głośnik dostaje osobne zasoby transportu. Serwer i urządzenia powinny być w tej samej sieci L2, z mDNS i rezerwacją adresu serwera w DHCP. Więcej: [diagnostyka](troubleshooting.md).

## Zatrzymanie i usunięcie

Najpierw wyłącz obsługę głośników w panelu. Sprawdź `bash update.sh status`: nie usuwaj instalacji podczas aktywnej lub nierozwiązanej aktualizacji. Zachowaj prywatną kopię potrzebnych danych.

Po sprawdzeniu, że jednostki należą do tej instalacji, zatrzymaj i wyłącz jej zarządzane usługi:

```bash
sudo systemctl disable --now mini-device-manager.service mini-panel.service mini-update.service mini-update-recovery.service
```

Potwierdź usunięcie reguł przechwytywania ruchu tych głośników. Usuń wyłącznie cztery sprawdzone pliki jednostek tej instalacji z `/etc/systemd/system/` i wykonaj `sudo systemctl daemon-reload`. Starsze usługi voice/network wymagają osobnego sprawdzenia właściciela i zatrzymania, jeśli występują. Plik `/etc/polkit-1/rules.d/49-mini-speakers.rules` usuń dopiero po potwierdzeniu zgodności z użytkownikiem usług i braku użycia przez inną instalację.

Usunięcie katalogu projektu usuwa też lokalne dane urządzeń, kopie, środowiska aktualizatora i pobrane modele. Wcześniej zachowaj potrzebną prywatną kopię. Nie usuwaj środowiska wskazywanego przez `.venv`, gdy usługi nadal działają.
