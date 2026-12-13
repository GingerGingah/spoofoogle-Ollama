# Rozwiązywanie problemów

Prawidłową kolejność opisuje [kreator pierwszej konfiguracji](first-run.md). **Szczegóły i diagnostyka** na karcie głośnika zawierają dane techniczne; wykonuj jedną bieżącą instrukcję wyświetlaną nad nimi.

| Objaw | Sprawdzenie lub dalsze działanie |
| --- | --- |
| Brak głośników w skanie | Ta sama podsieć L2, mDNS/UDP 5353, brak izolacji klientów, właściwy interfejs serwera oraz sparowanie i działające sterowanie w Google Home. Samo wykrywanie nie wymaga HA. |
| Parowanie w Google Home nie działa przy uruchomionym Spoofoogle | Wstrzymaj obsługę przyciskiem kreatora i poczekaj na zatrzymanie przechwytywania. Przed parowaniem sprawdź inne serwery Spoofoogle i ograniczenia Internetu na routerze. |
| Drugi głośnik nie przygotowuje się po skonfigurowaniu pierwszego | Pierwotny skan może mieć ponad pięć minut. Przygotowanie próbuje ponownie wykryć nieprzygotowane urządzenie; jeśli nadal się nie uda, ponów skan i wybierz aktualną tożsamość. Nie trzeba restartować całego kreatora. |
| Po restarcie nie dociera OAuth | Uruchom pobieranie przed restartem, poczekaj na uruchomienie głośnika i zadaj pytanie podczas odliczania. Sprawdź dostępność w Google Home, LAN, aktualne IP i diagnostykę przygotowania. Korzystaj z aktualnego kodu obsługującego własną odpowiedź baseconfig urządzenia. |
| Okno OAuth wygasło | Ponów przygotowanie/pobieranie dla tego głośnika. Późniejsze pytanie nie otwiera okna. Wystarczy restart zasilania; nie wykonuj resetu fabrycznego tylko z powodu tego błędu. |
| TLS jest gotowy, ale brakuje danych urządzenia | To osobne kontrole. Kreator automatycznie przygotowuje wspólny TLS; brakujące własne dane bootstrap/OAuth głośnika wymagają dozwolonego jednorazowego pobrania. |
| Głośnik odpowiedział, ale przygotowanie nadal czeka | Sprawdź, czy oczekuje na OAuth, czy na Twoje potwierdzenie słyszalnej odpowiedzi. Wysłanie głosu i pobranie OAuth to osobne etapy. Potwierdź wyłącznie odpowiedź rzeczywiście słyszalną i poprawną. |
| Po restarcie skonfigurowany głośnik czeka na połączenie głosowe | Zapisany test dotyczy wcześniejszego działania. Zadaj nowe pytanie i sprawdź aktualną gotowość transportu; sam działający proces nie potwierdza aktywnego połączenia głosowego. |
| Google mówi, że nie może połączyć się z Internetem | Sprawdź etap przygotowania/bootstrap oraz bieżące logi transportu. W razie potrzeby powtórz przygotowanie urządzenia. Działanie przez obejście internetowe nie jest dowodem działania lokalnego toru głosowego. |
| S3 odrzuca CA | Firmware może odrzucać łańcuch zgodności. Sprawdź zegar, audyt łańcucha i test tego urządzenia. Poprawne pliki nie zmieniają magazynu zaufania firmware. |
| Pomocnicze play/www Google API odrzuca TLS, a głos działa | Sprawdź diagnostykę; taki błąd nie dowodzi uszkodzenia głównego toru głosu. Nie zastępuj działających certyfikatów S3 tylko z tego powodu. |
| Brak pokoi HA / błąd sprawdzenia MCP | Do rozmów, timerów i lokalnych pokoi można pominąć HA. Dla HA zapisz pełny URL MCP wraz z tajną ścieżką, jeśli występuje, sprawdź wymagane narzędzia i odśwież pokoje. Adres panelu HA nie jest adresem MCP. |
| Nie można powiązać głośnika z HA | Dodaj Google Cast w HA i sprawdź UUID Cast, urządzenie i przypisany pokój. Przed zmianą trybu HA lub zapisem pokoju HA wyłącz obsługę tego głośnika. Nazwy lokalne nie służą do dopasowywania tożsamości. |
| Po resecie fabrycznym pozostał stary duplikat | Ponów skan i wybierz nowy UUID. Wyłącz i usuń nieaktywny stary profil w Spoofoogle. Usunięcie nie kasuje urządzenia w Google Home/HA, a OAuth nie jest kopiowane do nowej tożsamości. |
| Błąd pobierania lub brak modelu | Sprawdź miejsce na dysku i dostęp DNS/HTTPS do Hugging Face. Pobierz model w Mowa i pokoje przed zapisaniem wyboru. Zatrzymaj pobieranie przed przenoszeniem niepełnych plików. Czysta paczka źródeł nie zawiera wag. |
| Zły język odpowiedzi | Zapisz język odpowiedzi i pasujący głos Pipera; rozpoznawanie i panel mają osobne języki. Sprawdź nadpisania głośnika, własny kontekst i komendy kończące. |
| Polecenie HA przekracza czas | Sprawdź MCP oraz udostępnienie encji Assistowi dla lokalnego toru. Timeout nie dowodzi, że akcja nie została wykonana; przed ponowieniem sprawdź stan urządzenia. |
| Odpowiadają dwa głośniki / wygrywa dalszy | Testuj jedną wypowiedź naraz i porównuj oczyszczone czasy arbitrażu oraz tożsamości urządzeń. Wzmocnienie firmware i akustyka wpływają na wynik. Stały priorytet pokoju jedynie przenosi problem. |
| Wyłączenie timera jest niepotwierdzone | Mów przy głośniku będącym właścicielem timera. Natywne wyłączenie wymaga jego aktywnej sesji głosowej. Zdalne wyłączanie timera innego głośnika nie jest dostępne. |
| W panelu nie ma transkrypcji | Świeża instalacja zapisuje je na 6 godzin; aktualizacja zachowuje wcześniejsze wybory. Sprawdź zapis, termin i retencję w Ustawieniach. Późniejsze włączenie zapisu nie odzyska tekstu, który wygasł lub nie był zapisany. |
| Aktywność API pokazuje Brak środków API | Otwórz rozliczenia dostawcy. OpenAI `credit_balance_exhausted`/DeepSeek 402 różnią się od chwilowego limitu zapytań. Test listy/dostępu do modelu nie sprawdza środków. |
| Brak modelu Codexa w Odpowiedziach | Dostawcę i model wybiera się razem w Asystent AI → Połączenia. Odpowiedzi zawierają effort/styl. |
| Usuń klucz API jest nieaktywne | Nie ma klucza zapisanego w pliku dla dostawcy albo klucz pochodzi ze środowiska serwera. Usunięcie klucza nie zmienia backendu. |
| Brak dziennego limitu Codexa lub danych tokenów | Długości okien pochodzą z CLI, zwykle pięć godzin/tydzień. Dzienne tokeny są opcjonalne, a dane konta obejmują inne sesje. |
| Angielski panel pokazuje polski przykład timera | Sprawdź oznaczenie języka rozpoznawania. Polski Whisper korzysta z polskich fraz niezależnie od UI; własne komendy są danymi użytkownika. |
| Wersja firmware jest nieznana | Ponów skan z urządzeniem dostępnym w LAN. To opcjonalne metadane tylko do odczytu, a nie instalator firmware. |
| Długa strona sprawia wrażenie przeładowywania | Zwykłe odświeżanie zachowuje formularze, fokus, zaznaczenie i rozwinięte szczegóły. Jeśli je resetuje, podaj dokładną stronę/sekcję i kroki odtworzenia. |
| Wspólne ustawienia głosu są odrzucane | Sprawdź nadpisania głośników: głos Pipera musi pasować do języka odpowiedzi. Konflikt jest odrzucany przed zapisem; popraw nadpisanie lub zachowaj zgodny wspólny wybór. |
| Zapis ustawień został przerwany | Inicjalizacja odtwarza niedokończoną transakcję z prywatnej kopii. Zachowaj runtime/settings_transaction.json i settings_backups prywatnie; nie usuwaj danych odzyskiwania, żeby ominąć błąd. |
| Push na main nie pojawia się w Aktualizacjach | Aktualizator instaluje opublikowane, wersjonowane GitHub Releases, nie commity gałęzi. Wydanie wymaga sprawdzonego archiwum, metadanych i sum kontrolnych; zobacz instrukcję aktualizacji. |
| Nowe dane pozostały w kopii po błędzie wydania | Rollback przywraca poprzednią bieżącą konfigurację, a nowe/zastąpione obiekty zachowuje w rollback-new-data w kopii aktualizacji. quarantine.json wskazuje pierwotne ścieżki; przed ręcznym przywróceniem sprawdź zgodność. |

## Czas OAuth i konfiguracja urządzenia

Głośnik może uruchomić się przed nadejściem żądania OAuth. Przygotowanie obsługuje jego własny baseconfig i OAuth przez ograniczonego pomocnika. Jeśli żądanie nie dociera, rozróżnij brak połączenia lokalnego, błąd pomocnika/pobrania i sam brak żądania OAuth. To kontrole konfiguracji/pobierania, osobne od wystawiania certyfikatów TLS.

Korzystaj z aktualnego pięciominutowego okna, nie z licznika poprzedniej próby. Pobieranie kończy się wcześniej po zapisaniu wymaganych danych; potem dokończ test głosowy i potwierdzenie słyszalnej odpowiedzi. Jeśli mimo dostępności LAN pobieranie stale się nie udaje, w zgłoszeniu podaj oczyszczony etap przygotowania, generację i czasy. Nie publikuj odpowiedzi OAuth.

## Sprawdzanie usług i zgłoszenia

```bash
systemctl status mini-panel mini-device-manager
journalctl -u mini-device-manager -u mini-panel -n 100 --no-pager
.venv/bin/python -m pip check
```

Logi mogą zawierać lokalne adresy i tożsamości urządzeń. Przejrzyj i oczyść je przed udostępnieniem; nie dołączaj runtime/, danych logowania, bootstrap/OAuth, transkrypcji, nagrań ani przechwyconego ruchu do publicznych zgłoszeń. Podaj system/Python, Gen1/Gen2, firmware, jeśli znany, dokładne kroki i informację, czy głośnik naprawdę odpowiedział. Testy automatyczne nie potwierdzają zgodności niesprawdzonego firmware/urządzenia.

### Środki API i limity zapytań

**Brak środków API** oznacza jednoznaczną odpowiedź dostawcy o wyczerpanym saldzie (OpenAI `credit_balance_exhausted`, DeepSeek HTTP 402). **Limit wydatków** i **Środki / limit API** wskazują ograniczenia rozliczeń; **Limit zapytań** oznacza chwilowe ograniczenie liczby żądań. Sprawdź rozliczenia albo odczekaj zgodnie z komunikatem. Opisy są widoczne w aktywności, diagnostyce i stanie połączenia AI oraz w odpowiedzi głosowej. Ostatni błąd dostawcy znika po udanej odpowiedzi głosowego API albo zmianie klucza; test dostępu do modelu nie sprawdza środków. Starsze wpisy bez kodu pozostają ogólnym błędem API. Jeśli wysłano już akcję HA, pierwszeństwo ma ostrzeżenie o braku potwierdzenia — sprawdź stan urządzenia przed ponowieniem. Logi zachowują tylko dozwolone kategorie, status i kody, bez surowej treści odpowiedzi dostawcy.

### Test dzwonka timera

Gen1/Gen2 korzystają z natywnych timerów. Polecenia ustawienia i zatrzymania są wysyłane wewnątrz rozmowy głosowej, więc wybór głośnika nie udostępnia testu z panelu poza rozmową. Zakładka Timery pokazuje pięciosekundowy test głosowy z fraz i jednostki sekund skonfigurowanych dla tego głośnika. Obudź wybrany głośnik, wypowiedz pokazaną komendę, odczekaj do dzwonka i użyj pokazanej frazy zatrzymania. Dawny trzysekundowy test z panelu dotyczy starszego transportu lokalnego/Cast i nie jest oferowany dla głośników z timerami natywnymi.

## Ponowne sprawdzenie przygotowanego głośnika

Sprawdzanie aktywnego głośnika zachowuje jego proces i wymaga nowej wysłanej odpowiedzi oraz potwierdzenia słyszalności. Po wstrzymaniu obsługi głośnik może nie odtworzyć od razu S3 i powiedzieć „Something went wrong”. Panel pokazuje wtedy **Przywróć połączenie głosowe**, wskazówkę restartu zasilania i ograniczone odliczanie. Wykonaj ją podczas aktywnego sprawdzenia; pobrane wcześniej OAuth zostaje zachowane. Końcowy błąd rozróżnia brak połączenia głosowego, brak audio pytania i brak wysłanej odpowiedzi. Sam błąd HTTP/TLS usługi pomocniczej nie dowodzi awarii toru głosowego. Podczas pierwszego przygotowania ograniczony pomocnik na serwerze może pobrać własny baseconfig i OAuth urządzenia, zachowując blokadę WAN głośnika.

## Raport przygotowania głośnika

W **Głośnikach** wybierz **Pobierz raport diagnostyczny** przy urządzeniu, z którym jest problem. Plik JSON zawiera wersję aplikacji i firmware, etapy przygotowania, ograniczone liczniki połączeń oraz kody błędów. Rozróżnia błędy toru głosowego S3 od błędów TLS usług pomocniczych. Nie zawiera surowych logów, danych logowania, nazw głośników i pokoi, adresów sieciowych ani treści rozmów. Nie jest wysyłany automatycznie. Przejrzyj plik przed dołączeniem do zgłoszenia. To odczyt stanu, a nie aktywny test sieci; starsze próby mogą nie mieć historii etapów.

Schemat 2 dodaje czasy etapów bieżącej próby, powód zatrzymania, potwierdzenia użytkownika i pierwsze zaobserwowanie OAuth/S3/audio/odpowiedzi. Liczniki są porównywane ze stanem na początku próby, więc wcześniejsze odpowiedzi aktywnego głośnika nie zaliczają nowego testu. Raport oddziela logi zakończonej próby od świeżości bieżących połączeń głosowych. Brak czasu oznacza „nie zmierzono”, a nie „brak połączenia”. Zawiera wybrane informacje o systemie, usługach, narzędziach i nasłuchujących portach; obecność portu nie potwierdza, do którego procesu należy. Sprawdzenie usług jest ograniczone czasowo i tylko do odczytu. Nie zmienia konfiguracji. Opisy podsumowania są w osobnych katalogach PL/EN. Historia ma limit 160 zdarzeń na głośnik i może być niepełna. Nie odtwarza zdarzeń sprzed instalacji diagnostyki. Nowe czasy audio/S3 będą dostępne po zwykłym ponownym uruchomieniu procesu obsługi głośnika; pobranie raportu nigdy go nie restartuje.

Przycisk pobrania pojawia się po udanej, błędnej, anulowanej lub przerwanej próbie. Jest ukryty przed pierwszą próbą i w trakcie przygotowania.

Rozszerzenie danych TLS zawiera fingerprinty SHA-256, daty ważności i algorytmy kluczy publicznych/podpisów skonfigurowanych łańcuchów certyfikatów. Nie odczytuje kluczy prywatnych ani nie eksportuje pól subject/SAN. Publiczne nazwy SNI Google są zachowywane zamiast etykiety other; nazwy lokalne i dowolne inne domeny nadal są pomijane. Zapis przy starcie procesu opisuje pliki łańcucha oraz ustawienia TLS/ALPN/poziomu zabezpieczeń, a nie przechwycone pakiety czy zaufanie firmware. Starsze procesy nie mają tego zapisu. Aktualne pliki są pokazywane osobno, aby zmiany pliku nie uznać za przeładowanie działającego kontekstu. Kontrole instalacji wskazują nftables i dostępność nft; iptables nie jest mechanizmem sieciowym transportu. Wersja poprawkowa OpenSSL pochodzi z rzeczywistego tekstu wersji biblioteki.

Obserwacje początkowej negocjacji TLS korzystają z opcjonalnego callbacku komunikatów CPython/OpenSSL. Nie odczytują dodatkowych bajtów z gniazda, nie uruchamiają prób sieciowych ani nie zmieniają wersji TLS, szyfrów i weryfikacji. Raport zachowuje maksymalnie 16 grup ofert/wyników ClientHello z czasu życia procesu: publiczne SNI Google, identyfikatory wersji/szyfrów/podpisów/grup, znane nazwy ALPN, wybór ServerHello, osobną flagę HelloRetryRequest i numeryczne alerty klienta/serwera. Losowe wartości, identyfikatory sesji, bilety sesji, tożsamości/bindery PSK, bajty kluczy i surowe komunikaty są odrzucane. Nieznane ALPN ma wartość other, a prywatne SNI redacted. Powtarzające się obserwacje są zliczane; zmienne identyfikatory GREASE (RFC 8701) są normalizowane wyłącznie przy grupowaniu, a każda grupa zachowuje ostatnio zaobserwowane identyfikatory. Starsze odrębne grupy nadal mogą wypaść. Alert unknown-CA klienta, odrzucenie wersji/szyfru przez serwer, timeout i EOF mają osobne kategorie. EOF nigdy nie dowodzi odrzucenia certyfikatu; wspólne wersje/szyfry/ALPN nie gwarantują sukcesu, a brak ALPN nie jest automatycznie błędem. Obecność Encrypted ClientHello jest oznaczana; widoczne mogą być tylko metadane zewnętrzne. Brak obsługi callbacku lub starszy proces oznacza brak pomiaru. Po aktualizacji uruchom obsługę ponownie zwykłą drogą albo rozpocznij nową próbę przygotowania, aby zebrać te pola; pobranie raportu nie restartuje procesu.

### Zebranie raportu po aktualizacji

1. Zainstaluj opublikowane wydanie przez **Aktualizacje**. Nowe pola negocjacji wymagają procesu uruchomionego z nowym kodem; starszy raport nie otrzyma ich wstecz.
2. Ponów **Przygotuj głośnik** albo **Sprawdź przygotowanie głośnika** i wykonaj instrukcje panelu. Zachowaj istniejącą konfigurację urządzenia; wykonaj restart, gdy poprosi o niego kreator.
3. Po sukcesie, błędzie, anulowaniu lub przerwaniu próby wybierz **Pobierz raport diagnostyczny**. Przejrzyj JSON i dołącz go do zgłoszenia na GitHubie wraz z informacją, co powiedział głośnik.

Raport zapisuje kontekst faktycznie wybrany przez SNI. Gdy brakuje zapisu jego konfiguracji, porównania pozostają nieznane zamiast zakładać kontekst domyślny. Te obserwacje mogą wskazać konkretne alerty TLS lub niezgodność negocjacji; nie gwarantują naprawy ani nie odsłaniają wewnętrznych decyzji firmware o zaufaniu.

Wersja Cast jest zachowywana zarówno w formacie z kropkami, jak i zaobserwowanym YYYYMMDD_HHMM_RCnn. Starsze raporty mogą pokazywać null dla drugiego formatu, mimo odczytania go podczas wykrywania. Dozwolone typy wyjątków procesu/pomocnika obejmują błędy poleceń i brak programu; surowe polecenia oraz treść wyjątku nadal są pomijane.
