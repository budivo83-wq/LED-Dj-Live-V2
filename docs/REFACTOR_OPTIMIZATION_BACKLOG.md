# Refactor a optimalizace — pracovní backlog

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
