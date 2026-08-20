---
id: ha-00ji
status: closed
deps: []
links: []
created: 2026-08-20T00:00:00Z
type: feature
priority: 2
assignee: Félix Laguna Teno
tags: [feature, exercises, geography, data, i18n]
---
# Map geography exercises: world (continents/countries/capitals) + Spain (provinces/capitals)

CONTEXT: A user with anomic aphasia struggles to recall the names of continents and countries. Add two map-based naming exercises following the app's established tap-to-select pattern (never typing, never speech input):

1. **world-map** — world map with one region highlighted, choose its name from 4 options.
2. **spain-map** — same, with the map of Spain.

Difficulty tiers (this is the core design idea): tiers ARE difficulty 1-5, so the existing per-exercise-type adaptive EMA (adaptive-difficulty.ts) automatically serves continents early and ramps toward capitals as accuracy holds. No new difficulty machinery.

- Tier 1 — continents: exactly the 7 (Europa, Asia, Oceanía, Antártida, África, Sudamérica, Norteamérica). No country/capital questions from Antarctica.
- Tier 2 — memorable countries (for a Spanish audience: neighbours, Hispanic world, major powers — Francia, Portugal, Italia, Alemania, Reino Unido, EE. UU., México, Argentina, China, Japón, Rusia, Brasil, Marruecos, ...).
- Tier 3 — remaining sovereign states present in the chosen basemap (the "unmemorable" ones).
- Tier 4 — capitals of tier-2 countries (DEFAULT; see DECISIONS).
- Tier 5 — capitals of tier-3 countries, including multi-capital edge cases.

Spain tiers mirror the world game:
- Tier 1 — autonomous communities (17) (DEFAULT; see DECISIONS).
- Tier 2 — memorable provinces, INCLUDING Ceuta and Melilla treated as provinces; Tier 3 — remaining provinces. Pool = the 50 provinces + Ceuta + Melilla (52 entities).
- Tier 4/5 — provincial capitals (split memorable/unmemorable), with the interesting cases front and centre: capitals whose name differs from the province (Vitoria-Gasteiz, Bilbao, Donostia, Santiago de Compostela, ...).

TASK:

1. DATA MODEL — dedicated geo types, NOT word-bank entries. New static file `src/lib/data/geo/geo-data.ts` (no IndexedDB, no seeding, never touches db.words):
   ```ts
   interface GeoEntity {
     id: string;                    // stable, language-independent ('country-es', 'province-alava')
     kind: 'continent'|'country'|'capital'|'community'|'province'|'province-capital';
     names: { es: string; ca: string; eu: string; en: string };  // fallback es if a locale is missing
     difficulty: 1|2|3|4|5;         // the tier; exactly one per entity
     parentId?: string;             // country -> continent, capital -> country, province -> community
     capitals?: string[];           // names of ALL accepted capitals (Sudáfrica: Pretoria/Ciudad del Cabo/Bloemfontein; Bolivia: Sucre/La Paz). Test one at a time; NEVER offer sibling capitals as distractors in the same round.
     mapRegionId: string;           // links to the path data (task 2)
   }
   ```
   Include: 7 continents; all sovereign states in the basemap split tier 2 (~35-45 curated) / tier 3 (rest); one capital per country (array form throughout); 17 communities; 52 province-level entities (50 provinces + Ceuta + Melilla) split tier 2/3; provincial capitals (Ceuta/Melilla have no separate capital — province-name questions only, never capital questions). Every entity exactly one tier; every parentId resolves; every mapRegionId exists in the path data. Names in all 4 locales (official ca/eu forms where they exist — Araba/Bizkaia/Gipuzkoa, Lleida/Girona).

2. MAP ASSETS — `scripts/generate-geo-maps.mjs`: convert public-domain basemaps to simplified SVG path strings with one shared viewBox per map, output `src/lib/data/geo/geo-paths-world.ts` + `geo-paths-spain.ts` (generated files, committed). Source: Natural Earth 110m (public domain, no attribution needed) — admin-0 for countries, admin-1 for Spanish provinces. The known fiddly bit: Europe and Asia must be separate highlightable shapes — dissolve member countries per continent and clip Eurasia at the Urals (or use a dataset that already splits them); document the choice in the script header. Simplify aggressively (mapshaper, visvalingam ~2-5%) targeting < ~150KB per map module. Dynamic-import these modules ONLY from the map exercises so the main bundle doesn't grow.

3. RENDERING — new shared `MapFigure.svelte` (in exercises/shared/ or ui/): SVG with muted base regions and the target region highlighted using fill + contrasting thick stroke + subtle pulse animation — highlight must survive dark mode and high-contrast mode and never rely on colour alone. Region `<path>`s are aria-hidden (an aria-label would leak the answer); the figure gets a neutral label like "mapa con una zona resaltada". Prompt text i18n'd: "¿Qué continente está resaltado?" / "¿Cuál es la capital de ...?" etc.

4. ENGINE ADAPTER — the trick that avoids duplicating the engine: in session-generator.ts add a branch (like category-sorting/opposites-synonyms) for the two map types. Pool = static geo entities for that exercise, Gaussian-weighted by difficulty exactly like pickWeighted. Map each entity to a pseudo-Word (`id: geoId, word: names[lang], difficulty: tier, categories: [], has_image: false, definition: '', ...`) so the runner page, results screen, attempts, SM-2, retry-mistakes and updateDifficultyAfterSession ALL work unchanged. Give SM-2-due geo ids priority like due words (geo ids recorded into spacedRepetition via attempts are filterable by membership in the geo bank). Geo sessions must come purely from static data — they must work on a fresh DB with zero seeded words. Verify geo pseudo-words never leak into non-map pools (they are never seeded, so generative-naming's category picker and the normal paths are unaffected — assert with a test).

5. EXERCISES — `WorldMapExercise.svelte` + `SpainMapExercise.svelte` following the full conventions: registry entries (`world-map`, `spain-map`; globe / map-pin icons; imageDependent: false, requiresTts: false), `--exercise-world-map`/`--exercise-spain-map` tokens in theme.css, barrel export, route mapping in `/exercises/[type]`, i18n keys x4 locales. 4 options via OptionGrid/OptionCard: distractors are same-kind entities, preferring same parent (same continent / same community) and nearby tier; never a sibling accepted capital; prefer names that don't start with the same letters as the answer when a same-parent pool exists (España/Eslovaquia/Eslovenia). Wrong answer -> reveal the correct name while the highlight stays visible. Speak buttons on option names + prompt (proper nouns TTS fine). Sounds, keyboard nav 1-4, ExerciseShell progress, @media (min-width:768px) tablet layout (bigger map, options beside/below).

VERIFY:
- Unit tests (vitest): continent count == 7; province pool == 52 (50 provinces + Ceuta + Melilla); every entity has exactly one tier; parentId/mapRegionId integrity; capitals arrays non-empty for kind capital; distractor builder respects multi-capital exclusion and same-parent preference; generator returns mostly tier-1 at level 1.0 and reaches tiers 4-5 at level 5.0; geo pseudo-words absent from normal generateSession output.
- Manual: fresh level-1 session shows continents; forced-high level shows capitals; wrong answer reveals name; retry-mistakes and results chips work and speak; exercise cards appear on home with icons/colours; offline (SW) after first load; dark + high-contrast themes; phone 375px + tablet 768px+.
- `npm run check` no worse than baseline, `npm test` green, `npm run build` succeeds (note bundle growth vs baseline).

CONVENTIONS (apply to all work): Svelte 5 runes only (state/props/derived/effect). All user-facing strings via the t() i18n helper with keys added to ALL 4 locale files (src/lib/i18n/es.json, ca.json, eu.json, en.json). Use CSS variables from src/lib/styles/theme.css, never hardcoded hex. Min 56px touch targets. Exercises are tap-only multiple choice (aphasia patients cannot type). node/npm are via nvm (`nvm use 20`). Before closing: npm run build must succeed and npm run check must not get WORSE than before your change.

DECISIONS (defaults chosen so this card is implementable as-is; confirm with Félix at review):
- Tier 4/5 split = capitals of memorable (t2) vs unmemorable (t3) countries. Alternative rejected by default: direction split (country->capital vs capital->country).
- Spain tier 1 = autonomous communities (gentler mirror of continents). Alternative rejected by default: provinces only across tiers 1-3.
- Ceuta/Melilla: DECIDED (Félix, 2026-08-20) — treated as provinces and asked as question targets (tier 2). They join name questions only, never capital questions.
- Countries scope = sovereign states present in the 110m basemap (~177); micro-states absent from 110m are out.
- Question direction = highlight->name only (name->tap-region-on-map is a possible follow-up, out of scope here).


## Notes

**2026-08-20T11:46:31Z**

Implementation complete on branch ha-00ji (worktree /home/felix/habla-anomia-ha-00ji): geo-data.ts (168 countries / 164 capitals / 7 continents / 17 communities / 52 provinces+Ceuta+Melilla / 10 non-trivial provincial capitals, 4 locales), generate-geo-maps.mjs (Natural Earth, Urals-split Russia, Canarias/Ceuta/Melilla insets, Visvalingam), MapFigure + shared GeoMapExercise + 2 thin wrappers, session-generator geo branch with tier-aware Gaussian sampling, getDueGeoIds. 100 vitest tests green, svelte-check 0/0, build ok (paths lazy: 105KB world + 32.5KB spain chunks; eager growth ~35KB names bank). Full puppeteer flow verified: level-1 continents/communities, level-5 capitals, reveal-on-wrong with persistent highlight, neutral aria labels, 3 insets, attempts+SM-2 rows, results overlay + retry-mistakes, 4 themes. Review loop in progress.

**2026-08-20T12:55:47Z**

Review loop complete. /simplify (4 parallel agents: reuse/simplification/efficiency/altitude) — 17 fixes applied (shared skip-button class, weightedPickIndex primitive shared by both samplers, decorate-sort distractors, row helpers derive id/parent/region from one key, MapExerciseType derived from banks, pseudo-word seam extended to persisted ids: getTodaysFailures resolves geo ids / getDueWords skips geo ids, wrappers forward exported props type + identity from registry meta, options as derived state, MapFigure snippet, generator Promise.all+emit collapse). Adversarial review found 3 real bugs (all verified against rendered output): correct capitals rejected in ca/eu/en (84 entities in en; acceptedAnswers() now includes localized display name, tested entity×locale), Spain insets painted outside canvas (transform Y-anchor; Canarias/Ceuta/Melilla invisible), antimeridian band across the Arctic from Russia's wrap ring (splitAtDateline). All fixed with regression tests; 104 tests green, check 0/0, build ok; insets pixel-verified in-frame, ocean probes clean.

**2026-08-20T13:13:21Z**

Merged to master (db8068d) after simplify + adversarial review loop converged: all fixes verified, 104 tests green, svelte-check 0/0, build ok, paths lazy-loaded, insets/arctic/acceptance regressions covered by tests. Known accepted notes: geo bank rides the runner chunk (~25KB gzip, architecture-forced); getSRStats/getDistinctWordsPracticed count geo entries (intended); splitAtDateline has a LOW latent weakness for hypothetical future datasets (documented).

**2026-08-20T14:18:03Z**

Follow-up (Félix request): stretched the tier ladder — continents/communities stay 1, countries/provinces 4-5, capitals 6-7; the 2-3 gap makes early levels pure continent drilling (verified: level 1.0 → 10/10 continents incl. repeats, 2.5 → 5+5, 3.5 → all countries, 5.0 → +capitals). Dry tiers repeat entities instead of leaking harder questions. Word.difficulty widened to number. Reviewed: engine consumers numeric-only, persistence/EMA verified, repeat bookkeeping fix applied.
