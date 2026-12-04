# Art-Net: testování a provoz

Stav kontroly: 3. 12. 2026. Týká se této pracovní kopie V3.

## Výsledek auditu

Softwarové testy lze spustit příkazem `npm.cmd run check:artnet`.
Obsahují skutečný UDP přenos na loopback: MASTER RGB → sender → datagram → přijímač,
hlavičku ArtDmx, universe, výpadek zdroje, blackout, obnovení obrazu a STOP.
Další testy kontrolují mapování, vícenásobné cíle a ArtSync při přípravě paketů,
frontu browser mirroru, source policy, konfiguraci a diagnostické endpointy.
Loopback neověřuje fyzický řadič, firewall, kabel, Wi-Fi ani zobrazení na LED.

Opraveno:

- Master-driven výstup měl při úplném výpadku browseru nulový počet dalších
  událostí, a tedy ani příležitost poslat blackout. Nyní běží kontrola po 100 ms.
  Při zapnutém `blackoutAfterHold` odešle černou po `masterMaxAgeMs`; u
  `master-with-cache` přičte `lastGoodHoldMs`. Černou opakuje do návratu dat nebo STOP.
- Sender přijímá pro blackout jak boolean `true`, tak `on`; ukládání správně
  rozlišuje `off` a `false` od zapnutí.
- `/api/artnet/live-config/apply` skutečně nastaví zastavený sender. Za běhu
  vrátí HTTP 409 a nic neuloží. Postup je STOP → apply → START.
  Prázdné tělo apply načte uložené hodnoty; částečné tělo je doplní.
  Prosté POST `/api/artnet/live-config` zůstává pouze uložením.
- Ukládají se také `masterDriven` a `artSyncEveryN`.
- Readiness a truth-smoke měly chybějící import MASTER store a hlásily chybějící
  zdroj i při jeho existenci.
- Test continuous packing měl neúplný fixture bez explicitní IP. Doplněna IP;
  produkční pravidlo „bez cíle se neposílá“ zůstává zachováno.

## Síť před zapnutím

Spusť `npm.cmd run artnet:preflight`. Jde pouze o čtení konfigurace a lokálních
adres, žádný UDP paket neposílá. Návratový kód 1 znamená nalezený problém.

Konfigurace nyní neobsahuje žádný cíl ani bind. Tyto hodnoty musí obsluha
vyplnit v Settings podle skutečné sítě; aplikace je sama nedoplňuje.

Cílovou IP zjisti na řadiči. Nenahrazuj ji adresou PC. `bindIp` je PC,
`outputIp` je přijímač. Pro přímé spojení nastav obě zařízení do stejné podsítě.
Pro první test použij jednu kartu a jeden unicast cíl. Ověř povolení UDP
v místním firewallu a případnou izolaci klientů Wi-Fi.

Firmware musí umět Art-Net. Port `21324` ze staršího Scenes zapojení sám
o sobě nepotvrzuje podporu Art-Net; změna portu nemění formát datagramu.
Zjisti protokol přijímače před připojením této větve výstupu.

## Cesta obrazu a mapování

Performance / Generator → MASTER frame → browser mirror → server MASTER store
→ explicitní Mapping patch → ArtDmx UDP → řadič → LED.

Settings používá `/api/artnet/sync-live/*`. Starší adapter/control-service je
oddělená větev; jeho počítadla nejsou důkazem průchodu aktuálního MASTER výstupu.

Každý aktivní Art-Net strip musí mít explicitní IP v Mapping. Samotná globální
IP v Settings nenahrazuje chybějící cíle stripů. Kontroluj také porty jednotlivých
tras: ty mohou přebít globální port. Při více řadičích smí být stejné universe
na různých cílech, ale nechtěné překryvy kanálů na stejném cíli přepisují data.

Výchozí RGB balení používá 170 pixelů = 510 kanálů na universe.
Souvislých 8 × 300 pixelů znamená 15 universe; samostatné rozdělení každého
300pixelového stripu do dvou universe znamená 16. Rozhodující je Mapping
patch a nastavení přijímače. V interním patchi je `startAddress` offset pixelu,
nikoli číslo DMX kanálu. Ověř také číslování universe od 0/1 na přijímači,
pořadí RGB, směr stripu a délku.

## Test na skutečných LED

1. Restartuj server této pracovní kopie (`npm.cmd start`), obnov browser.
   Nejprve proveď preflight a softwarovou sadu výše.
2. V Settings / Mapping nastav skutečnou kartu, cílovou IP a explicitní trasy.
   Pro začátek jeden krátký strip, nízký jas, unicast, ArtSync off.
3. Použij ARTNET START. Ověř `running`, `socketReady`, skutečné IP/porty a
   nulové UDP chyby v GET `/api/artnet/sync-live/status`.
4. SEND RED / GREEN / BLUE: fyzicky ověř barvy a délku. SEND BLACKOUT:
   ověř zhasnutí. Barevné testy dělej bez souběžného MASTER obrazu, který je
   může dalším snímkem přepsat.
5. Zapni MASTER scénu s pomalým pohybem. Zkontroluj hranice pixelů 169/170,
   299/300 a všechny přechody mezi stripy. Přidávej postupně další výstupy.
6. Při `blackoutAfterHold=true` přeruš zdroj MASTER snímků, ale nech server
   běžet. LED musí zhasnout po nastaveném timeoutu plus přibližně 100 ms.
   Obnov zdroj a ověř návrat obrazu.
7. Samostatně ověř STOP. STOP ukončuje vysílání, neposílá garantovaný poslední
   blackout. Pro zhasnutí použij nejprve BLACKOUT a ověř jej na LED.
   Při pádu serveru nebo odpojení kabelu musí zhasnutí řešit timeout přijímače.
8. Nech skutečnou scénu běžet alespoň 15 minut, měň scény, otevři Mapping a
   přepínej okna. Sleduj viditelné záškuby, chybějící stripy, UDP chyby,
   pending/skipped snímky a skutečné FPS. Opakuj s celou plánovanou zátěží.

Master-driven režim neposílá podle samostatného serverového FPS časovače.
Tempo určuje browser a příchozí snímky; server dokonce zvyšuje nižší
`maxLiveFps` zpět na 60. Samotné snížení serverového FPS tedy není spolehlivý
omezovač tohoto režimu. Ověř skutečná FPS a omez zdroj snímků v aplikaci.
Automatické adaptive FPS se v tomto režimu nepoužívá.

## Diagnostika a přejímka

- GET `/api/artnet/network/interfaces`: dostupné síťové karty.
- GET `/api/artnet/sync-live/status`: skutečný stav senderu a poslední cíle.
- GET `/api/artnet/sync-live/readiness`: stav zdroje a doporučení.
- GET `/api/artnet/sync-live/truth-smoke`: diagnostika MASTER větve.
- GET `/api/artnet/sync-live/long-run-report`: souhrn aktuálního běhu.
- POST `/api/artnet/sync-live/export-report`: uloží report; do poznámky zapiš
  firmware, IP, zapojení, počet LED, dobu běhu a vizuální výsledek.

Počítadlo odeslaných paketů ani úspěšný UDP callback nepotvrzuje přijetí na
řadiči. Výsledek readiness/stability-gate je softwarová diagnostika, nikoli
automatické potvrzení provozuschopnosti sestavy.

Přijmout do provozu až po ověření všech barev, hranic, výpadku a obnovy zdroje,
zhasnutí, opakovaného START/STOP a souvislého zatěžovacího běhu na fyzických LED.
Tato hardwarová přejímka při auditu provedena nebyla.

## Navazující kontrola serverové cesty

Rozšířená sada ověřuje reálný Express HTTP server a WebSocket kontrolér
na náhodném lokálním portu. JSON MASTER, binární HTTP MASTER a WebSocket
MF22 procházejí až do skutečného UDP přijímače. Test nemění uložený profil
a nevysílá do fyzické sítě.

Další opravy:

- JSON endpoint nyní po přijetí MASTER snímku vyvolá odeslání; dříve pouze
  uložil snímek, takže v master-driven režimu sám nevytvořil výstup.
- Binární HTTP předává senderu přímo přijatý snímek ze store.
- Chyba bind/socket zastaví sender a uvolní vlastnictví výstupu. Opakovaný
  STOP funguje i po neúspěšném bindu; návrat na platnou kartu je otestován.
- Události ze starého socketu nemohou přepsat stav nového socketu.
- Mapping nyní při prázdném `PATCH PARTS` automaticky materializuje route parts
  podle `PIXELS`, `START UNIVERSE`, `START ADDRESS` a `PIXELS PER UNIVERSE`.
  Pole se v editoru také zobrazí jako `U0:0:170 | U1:0:130`.
- Odložený první frame je součástí rušeného časovače, takže nemůže po
  STOP/START rozběhnout další smyčku ze starého běhu.
- Settings nepokračuje po neúspěšném prime a nehlásí LIVE ON při odmítnutém
  startu. Nehotový socket označí SOCKET WAIT.
- Ruční barevný test nese `operatorIntent=true`, aby prošel ochranou
  MASTER výstupu. Neodeslaný frame zobrazí jako chybu.

Logika tlačítek Settings je ověřena spuštěním jejich funkcí v izolovaném
JavaScript prostředí. Kompletní ovládání browseru a skutečné LED zatím
nejsou tímto testem ověřeny.
