# Refactor a optimalizace — pracovní backlog

## Pixel Big bez nepravidelných spár — 2026-11-30

- Odstraněn pevný jednopixelový inset na každé straně LED buňky v Canvas 2D
  i WebGL rendereru. Tyto černé okraje se při zmenšení širokého canvasu
  měnily v nestejně široké svislé čáry a při protažení ve výrazné mezery řádků.
  Buňky nyní sdílejí hrany bez vložených černých spár.
- `test:pixel-preview-browser` ověřil ve skutečném headless Edge oba backendy:
  matice 300×16 při zobrazení 1007×427 nemá žádný černý šev v bílé ploše;
  střídavé barevné buňky zachovávají RGB hodnoty i pokrytí hran.
  Test prošel s běžným backendem Edge; pokus s vynuceným SwiftShader vypršel.
- Live okno nebylo obnoveno. Nový renderer se načte při obnovení zdrojové
  stránky Performance. Změna se týká kreslení preview, nikoli dat RGB pro výstup.

## Rozpracovaná diagnostika BPM — 2026-11-30

- Browser test má instrumentaci pouze v testem servírované kopii audio modulu:
  kandidát BPM, lag, skóre, interpolace a průměrný interval vzorkování.
- Potvrzeno přepínání mezi kandidáty přibližně 60 a 120 BPM i pomalá obnova
  publikovaného tempa. Samostatný deterministický pokus s nepravidelným
  vzorkováním reprodukoval chybný odhad. Změny algoritmu byly zatím zkoušeny
  pouze v paměti, neuloženy do runtime; nejnovější instrumentovaný browser
  běh splnil lifecycle, ale nesplnil přesnost BPM. Práce byla přednostně
  přesměrována na uživatelem hlášené mezery Pixel Big.

## Ověření ve skutečném Edge — 2026-11-30

- Přidán explicitní `npm run test:audio-browser`: produkční stránka Audio
  Analysis v headless Edge, izolovaný profil i HTTP origin, syntetický
  120 BPM signál přivedený přes Web Audio MediaStream. Test nespouští aplikační
  server ani hardwarové výstupní routy. Nevyužívá fyzický mikrofon.
- První běh: skrytý waveform 0 vykreslení, stáří stavu max. 33 ms, ale medián
  BPM po obnovení 110,6 překročil toleranci ±8 BPM. Kontrola správně selhala.
- Druhý běh dokončil i stop/restart: hidden 0 vykreslení / max. 33 ms stáří
  stavu / max. 641 ms stáří BPM zprávy / medián 116,7 BPM; shown 92 vykreslení
  za přibližně 3 s / max. 18 ms stáří stavu / medián 118,3 BPM. Audio hodiny
  proti reálnému času: hidden 0,9998, shown 0,9965. Stop ukončil vstupní
  tracks a další analýzu; restart obnovil vykreslování i analytické stavy.
- Druhý běh prošel, ale nevyvrací kolísání detektoru z prvního běhu.
  Stabilita odhadu BPM zůstává otevřená. Test zůstává explicitním browser
  testem mimo rychlé QA (vyžaduje Windows/Edge a reálný čas).
- Ověřeno CSS Hide/Show skutečným tlačítkem a zprávou, nikoli minimalizace
  okna OS, uspání stránky nebo fyzický audio/LED hardware. Další krok:
  zaznamenat onset envelope, kandidátní lagy a BPM na stejném signálu pro
  rozlišení kolísání detektoru od nepravidelného vzorkování.

## Audio Analysis: vlastní scheduler — 2026-11-30

- Analytický krok již nečeká na RAF. `audio_analysis_scheduler.js` používá
  monotónní čas a jediný timeout s cílem 30 Hz. Opakovaný start je idempotentní,
  stop ruší timer a generační token odmítne staré callbacky po restartu.
- Po opožděném probuzení nebo pomalém výpočtu se zmeškané vzorky nedohánějí.
  Chyba analytického kroku zastaví scheduler a spustí úklid audio session.
  Start tlačítkem je chráněn proti souběžným asynchronním požadavkům.
- Test s řízenými hodinami ověřuje 300 kroků za 10 sekund, opožděné callbacky,
  stop/restart, pomalý výpočet, chybu i skutečnou publikaci BPM bez RAF.
  Audio suite nyní obsahuje 26 kontrol.
- Tím je nahrazeno omezení RAF popsané v předchozím balíku. Prohlížeč však
  může omezit i timeouty na pozadí; nepřetržitou analýzu při uspání stránky
  ani přesnost detekce z mikrofonu tento test neprokazuje. Další ověření má
  zahrnout přehrání známého signálu a skrytí/minimalizaci v živém prohlížeči.

## Audio Analysis: oddělení kreslení — 2026-11-30

- Waveform a hlavní měřáky mají samostatné renderovací funkce. Skrytí přes
  `audio-ui-hidden` nebo `document.hidden` přeskočí waveform, čtení jeho layoutu,
  FFT pruhy, měřáky, beat panel a pravidelné obnovy diagnostiky. Stejná hranice
  omezuje vykreslování historie, band UI a výstupních hodnot mapování.
- RMS/peak, detekce, historie, mapování a publikace zůstávají aktivní při
  volání analytického kroku. Výpočet `phraseLockConfidence`, původně uvnitř
  renderu beat panelu, musí proběhnout i před návratem kvůli skrytému UI.
- Testy ověřují skrytí tlačítkem i stav dokumentu, nulové kreslení/čtení
  layoutu, pokračující mapování a historii i obnovení aktuálního waveformu.
  Audio suite má 25 kontrol a je nyní součástí hlavního QA jako skupina `audio`.
- RAF scheduler zůstává zachovaný. Tato změna nezaručuje interval analýzy
  v minimalizovaném okně: prohlížeč může RAF omezit nebo pozastavit. Přesun
  analýzy mimo RAF vyžaduje samostatné ověření časování a audio lifecycle.
  Mikrofon, živý prohlížeč a fyzický výstup zatím nebyly ověřeny.

## Optimalizace přípravy Scene Morph — 2026-11-30

- `blendGraph` normalizuje vstupní grafy jednou a znovu používá jejich mapy
  uzlů. U každé změny uzlu odpadá redundantní vstupní normalizace; výstup
  iterace už je normalizovaný. Zachováno průběžné řazení a přečíslování pořadí,
  protože hromadná aplikace všech změn pořadí by změnila chování morphu.
- `test:generator-morph-equivalence` porovnává veřejné morph API s původním
  algoritmem grafu uloženým jako testovací reference: 100 kompletních stavů
  a RGB snímků, pět křivek, mezní průběhy přechodu, změny pořadí, vlastní,
  vypnuté, smazané a pouze cílové uzly; kontroluje také neměnnost vstupu.
  Test je součástí QA skupiny `performance`.
- `benchmark:generator-morph`: střídavé měření původní a optimalizované
  přípravy, 800 vzorků na variantu po zahřátí. První lokální běh:
  medián 1,724 → 0,867 ms, p95 2,611 → 1,373 ms. Bez časové podmínky v testu.
  Jde o přípravu morphu v Node, nikoli o celkové FPS nebo fyzický výstup.

## Navazující balík — 2026-11-30

- Scene Morph UI má samostatný čas poslední obnovy (120 ms), nezávislý na
  ukládání snapshotu (500 ms). Dokončení přechodu se zobrazí ihned.
- Obnova panelu z render smyčky nepřestavuje seznam cílových scén; ten se
  aktualizuje při ostatních obnovách panelu.
- `benchmark:generator-render` nyní porovnává sestavení plánu při každém
  snímku, cachovaný plán se stabilním patchem, cachovaný plán s novým
  dynamickým patchem a přípravu Scene Morph včetně renderu. Pořadí scénářů
  rotuje; osm celých RGB snímků ověřuje shodu cachovaného a nového plánu.
- První lokální běh 300×8, 60 vzorků: mediány 1,434 / 1,437 / 1,397 / 3,314 ms;
  p95 1,838 / 1,768 / 1,780 / 4,036 ms ve výše uvedeném pořadí. Scénáře
  mají různý obsah, nejde o srovnání před/po optimalizaci ani důkaz zrychlení.
- Benchmark nezahrnuje skutečnou audio analýzu, celý `draw()`, canvas, DOM,
  publikaci, síť ani fyzický výstup. Dynamické řízení nahrazuje deterministická
  modulace; arming morphu a storage jsou mimo měřenou smyčku.
- Další krok: profilovat normalizaci a blend grafu při morphu a teprve podle
  výsledků měnit cache. Poté oddělit audio výpočet od kreslení UI.

## Výchozí stav (2026-11-08)

- Audit: 533 textových/kódových souborů, 3,74 MiB.
- `check:full`: 519 JavaScript souborů bez chyb.
- `qa:core`: prošel.
- Step38V test generátoru: prošel.
- Největší aktivní hotspoty: `public/performance.css`, `public/generator.js`, `public/animations.js`, `src/output/artnet_sync_live_sender_22dq.js`, `public/runtime/quick_step_automator.js`, `public/app.js`.
- Existující změna uživatele v `data/artnet-live-config.json` zůstává mimo rozsah commitů.

## Prioritní úkoly

### P0 — bezpečnost a regresní ochrana

- [x] Změřit výchozí stav auditem, full JS checkem a core QA.
- [x] Přidat pracovní backlog s měřitelnými akceptačními podmínkami.
- [ ] U každého hotpath refaktoru doplnit nebo rozšířit kontraktní test.
- [x] Ověřit a zpevnit teardown output scheduleru proti duplicitnímu timeru a pozdnímu sendu.
- [ ] Zkontrolovat hranice live outputu: single-writer, backpressure, shutdown a recovery.

### P1 — render a output hotpath

- [x] Zabránit opakované normalizaci neměnné výchozí konfigurace beat intelligence.
- [ ] Změřit alokace a dobu `renderGeneratorFrame` před/po změnách.
- [ ] Oddělit výpočet neměnných frame závislostí od per-layer práce v `render_pipeline.js`.
- [x] Cachovat normalizované RGB ruční palety a invalidovat cache při změně barvy nebo aktivního slotu.
- [ ] Prověřit serializaci diagnostiky a snapshotů mimo kritickou render/output cestu.
- [ ] Sjednotit scheduler wake-up a cancellation logiku v output pipeline.

### P1 — runtime architektura

- [ ] Zmapovat veřejné API aktivního runtime a historické/staged moduly.
- [ ] Sloučit duplicitní helpery pro timeout, deep clone, storage a JSON snapshoty.
- [ ] Rozdělit největší orchestration soubory podle odpovědnosti bez změny import kontraktů.
- [ ] Odstranit pouze prokazatelně nedosažitelné větve po potvrzení import auditem.

### P2 — UI a diagnostika

- [ ] Omezit DOM rebuildy diagnostických panelů na změnu signatury stavu.
- [ ] Prověřit `innerHTML` v aktivních smyčkách a přesunout statické části do šablon.
- [ ] Sjednotit telemetry budget a obnovovací periody podle aktivní obrazovky.
- [x] Přidat jednoduchý benchmark pro generátorový render (`npm run benchmark:generator-render`).
- [ ] Doplnit preview FPS, output FPS a queue pressure benchmark do stejného měřicího workflow.

## Analýza a pořadí provádění — 2026-11-20

Výchozí ověření v aktuální pracovní kopii:

- `check:full`: 559 JavaScript souborů bez syntaktických chyb.
- `qa:core`: prošel, včetně import auditu a output boundary kontraktů.
- `test:generator-step38v`: prošel.
- `test:output-pipeline-scheduler`: prošel před i po první změně.
- Aktivní runtime audit nyní eviduje 316 live public modulů, 184 staged/server modulů a 0 nedosažitelných public modulů.

Největší potvrzené oblasti pro další práci:

1. `public/runtime/render_pipeline.js` (1600 řádků): oddělit neměnné frame závislosti od per-layer práce a změřit CPU render bez změny frame kontraktu.
2. `public/generator.js` + `public/runtime/generator_engine.js`: přidat opakovatelný benchmark a sledovat alokace při dvojím renderu/live publish cestě.
3. `public/runtime/output_pipeline.js` + Art-Net/Serial adaptéry: sjednotit cancellation a shutdown napříč transporty; zachovat single-writer a backpressure kontrakty.
4. Diagnostika/UI: teprve po hotpath měření omezovat DOM rebuildy a snapshot serializaci podle signatury změny.

První provedený zásah je explicitní `dispose()` output scheduleru s regresním testem. Druhý zásah přesunul neměnné frame výpočty mimo pixelovou smyčku generátoru a přidal měření 300×8 renderu. Další změny budou izolované po jednom tématu a před každou optimalizací vznikne měřitelný baseline.

## Pravidla postupného provádění

### Ověření CPU kompozice (2026-11-20)

`npm run benchmark:cpu-compose` srovnává původní alokující API a scratch
varianty skutečného composeru, FX a korekční tabulky. Používá syntetické
vrstvy 300×8 a čtyři aktivní FX, střídá pořadí variant po zahřátí.
Kontrola 112 celých RGB snímků zahrnuje sedm blend režimů a přechody.
První běh: medián 0,483 → 0,466 ms; p95 0,634 → 0,610 ms.
Jde o lokální Node měření, nikoli měření shaderů, DOM, live FPS nebo sítě.
Malý rozdíl vyžaduje potvrzení na reálné scéně; test neklade časový limit.

1. Jeden tematicky izolovaný zásah na commit.
2. Před změnou uložit výchozí test; po změně spustit cílený test, `check:full` a core QA podle rizika.
3. Necommitovat uživatelské runtime konfigurace ani `.env` soubory.
4. Commit message ve tvaru `optimize: ...`, `refactor: ...` nebo `test: ...`.
5. Při zhoršení metrik nebo regresi změnu vrátit dříve, než se začne další hotspot.

## Metriky úspěchu

- žádná regrese existujících kontraktů a core QA;
- méně alokací v per-frame cestě;
- stabilní preview/output FPS při stejném nastavení;
- žádné duplicitní timer/listener instance po opakovaném start/stop;
- menší počet odpovědností v největších aktivních modulech bez změny veřejných kontraktů.

## Pixel Big a globální FPS audit — 2026-11-30

- Reálný Edge test skutečné render pipeline, 2D pixel rendereru a odděleného
  `captureStream` videa na syntetické scéně 300×16 nejprve naměřil pouze
  15,87 FPS nových RGB snímků a 33,87 FPS canvasu/videa. Příčinou byl starý
  20Hz limit shell monitoru a dvojí časová brána, která na 60Hz RAF pravidelně
  zahazovala každý druhý snímek.
- Pixel režim nyní používá nastavenou preview periodu, scheduler toleruje
  běžné zaokrouhlení RAF a po zpoždění zachovává fázi hodin. 2D pixel renderer
  převádí RGB do jedné malé bitmapy a škáluje ji jediným nearest-neighbour
  `drawImage`; původních 4800 změn `fillStyle` a `fillRect` na snímek odpadlo.
- Explicitní `test:preview-fps-browser` má výkonové hranice 57 FPS pro nový
  frame, canvas i video a p95 mezery nejvýše 25 ms. Poslední běh: 59,87 FPS
  render, 59,99 FPS canvas, 58,99 FPS prezentované video, p95 16,8 ms a
  viditelný ukazatel 60,0 FPS. `test:pixel-preview-browser` ověřil nulové mezery
  v 2D i WebGL při 300×16 a nestejném škálování 1007×427.
- DUAL preview již před úspěšným GPU shaderem neposílá do stejného canvasu
  CPU fallback, který byl ve stejném snímku ihned přepsán. Opraveno je také
  předání orientace `flipY` do vynucené 2D cesty.
- Offline měření neodhalilo CPU bottleneck: kompozice 300×8 se čtyřmi FX má
  p95 0,743 ms, generátor p95 1,766 ms a Scene Morph včetně renderu p95
  3,352 ms. Optimalizovaná příprava morphu má p95 0,960 ms proti 1,853 ms
  původní reference. Scheduler výstupu, příprava Art-Net packetů a stabilita
  Art-Net FPS prošly kontraktními testy.
- Browser test nepoužívá fyzický Art-Net/Serial výstup ani mikrofon. Potvrzuje
  FPS zobrazovací cesty na tomto PC, ne 60 FPS na fyzických LED nebo jiném GPU.
- Následné měření skutečného popup okna odhalilo 13–24 FPS, zatímco headless
  test držel 60. Edge omezoval RAF překrytého zdrojového okna. Projekce proto
  nyní dodává takt přímo ze svého viditelného vsync a zdrojové RAF/timery po
  dobu projekce ustoupí. `captureStream(0)` navíc dostává explicitní
  `requestFrame()` po každém dokončeném zdrojovém snímku, takže Chromium nemůže
  změny canvasu libovolně slučovat.
- Popup zobrazuje odděleně `Source FPS` a `Video FPS`. Poslední automatický
  Edge běh po této změně: source/render 59,99 FPS, video 59,74 FPS, oba
  ukazatele přibližně 60 FPS a p95 16,8 ms. Pro načtení změny do dříve
  otevřeného iframe je nutné aplikaci obnovit nebo restartovat.
- GPU hotpath používá jednorázové tabulky ID palet, blendů a FX místo nových
  objektových literálů v každém `setUniforms`. Stabilní normalizované parametry,
  ID palet a vypnutá ruční paleta se znovu používají. Dynamické názvy FX
  uniformů byly nahrazeny přímými WebGL locations. Regresní kontrola je v
  `test:gpu-hotpath-contract` a QA skupině `performance`.
