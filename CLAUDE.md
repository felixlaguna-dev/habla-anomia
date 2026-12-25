# Habla Anomia

Free, open-source PWA for anomia (aphasia) rehabilitation.

## Commands
- `make dev` — local dev server on :5173
- `make up` — Docker build + serve on :3020
- `make build` — Docker build only
- `npm run build` — Vite production build (output to `build/`)
- `npm run generate:action-photos` — redownload, crop (512 square webp) and write the credits of the 29 action photos from `scripts/action-photos.json` (Wikimedia Commons; `-- --force` to redo even existing files)
- `npm run check` — svelte-check type checking
- `npm test` — vitest unit tests (DB code runs on real Dexie over fake-indexeddb; seed it with `resetDb` from `tests/test-db.ts`)

## Architecture
- SvelteKit static SPA (`ssr: false`, `adapter-static` with `200.html` fallback)
- All data in IndexedDB via Dexie.js v4 (schema v5) — no backend
- PWA with Service Worker (VitePWA + Workbox)
- i18n with Svelte stores (es primary, ca/eu/en available)
- Web Speech API for TTS only (text-to-speak, no speech recognition)
- Spaced repetition (SM-2 intervals): only naming trials move a card, graded full / partial / lapse, and only on a day it is due. Daily streaks and adaptive difficulty.

## Key Paths
- Exercises: `src/lib/components/exercises/` (14 types, all multiple-choice / tap-to-select)
- Shared exercise components: `src/lib/components/exercises/shared/` (ExerciseShell, NamingExercise, OptionCard, OptionGrid, FeedbackBanner, SpeakButton, exercise-common.css)
- Naming flow: `shared/NamingExercise.svelte` is the one view for "name it" exercises (picture naming, sentence completion, semantic features, sound work, the map games, the bones game, faces "Mi gente" and famous faces): see the item, say its name, "La tengo" / "No me sale", options with escalating cues, the whole word; missed items return as "Repaso": in a figure game first the other way round ("Encuentra: Francia", choose one of the drawings), except capitals, which have no place of their own. It is driven by an item source and holds no logic: the trial is `src/lib/engine/trial.ts`, the order `src/lib/engine/session-queue.ts`, and what to show, say and do next `src/lib/exercises/naming.ts`. Its texts are under `exercises.naming`. A photo that fails to load is not asked: the trial is dropped without an attempt or a return (`skipCurrent` in session-queue.ts), its card stays due. An item source may carry `questions(item)` — multiple-choice questions asked over the item's stimulus before a first presentation (semantic features' three feature questions; sound work's first sound, syllable count and rhyme, computed from the spelling by `utils/syllables.ts`; `exercises/questions.ts`), then the naming trial opens; returns are plain naming trials.
- Choice exercises: the six that ask to pick the answer (word matching, opposites and synonyms, category sorting, odd one out, listen and choose, true or false) each have their own view on the shared choice trial: `src/lib/exercises/choice.ts` (pure: starts a choice trial with no self-report and no hints; card states crossed / answer / correct; the outcome as choice evidence; whether the first tap was clean) and `src/lib/exercises/choice-run.svelte.ts` (`createChoiceSession`: the round in play, its speech, timers, record and keyboard). A wrong tap crosses that option out and shows the answer, which the patient still taps; the reveal shows the whole written word and speaks it, and only a clean first tap moves on by itself (once the word has been said) — otherwise "Siguiente". `exercises/opposites.ts` (the opposite when the word has one, a synonym otherwise; foils of the same class, never a synonym, accepted name or the opposite, graded by level), `odd-one-out.ts` (three of one category and an intruder that cannot belong to it, `couldBelongTo` both ways; the round names the shared category), `yes-no.ts` (statements about a word's category, place or function, half true; the statement is the stimulus, written and read aloud), `category-sorting.ts` (the session's bins; every bin the word could belong to is right, several may be), `associations.ts` (up to three of a word's `features.associations` as the cue; foils are words of the same class whose own associations share none of the cue items — `text-foils.ts` holds the level-graded word foils of opposites and associations), `actions.ts` (a verb's `action.who` and `action.what` as the cue; foils are other verbs, never one the verb's `avoid` list names; the photo of the action is shown once the answer is out). Choice trials never move a card.
- Exercise registry: `src/lib/exercises/registry.ts` (single source of truth for exercise identity — type, trialKind, i18nKey, icon SVG path, color token, requiresTts, categoriesPerSession; rendered via `ExerciseIcon` from `src/lib/components/ui/`)
- Word bank: `src/lib/data/words-es.ts` (522 words across 20 categories, multi-category `categories: Category[]`). All words have images. Action words carry `action: { who, what, avoid? }` (who does what for "Acciones"; `avoid` lists other verbs that would fit the cue too). The 29 action images are Wikimedia Commons photos (curated in `scripts/action-photos.json`, generated by `npm run generate:action-photos`, credits in `src/lib/data/actions/credits.ts` on /credits, owner checklist on /admin/actions). `accepted_names` marks other bank words that would also be right for its picture, so they are never offered as wrong options.
- Item sources: `src/lib/exercises/sources/` — every exercise works on `Item`s (`src/lib/types`; a `Word` is one as it is) from an `ItemSource`: `words.ts`, `figures.ts` (world, Spain, skeleton) or `people.ts` (faces decks: "Mi gente" — added by a helper on /people, name, relation or occupation, sex, a photo blob kept on the device — and the famous deck: 68 Wikimedia Commons portraits in `src/lib/data/people/famous.ts` + `static/faces/famous/`, regenerated with `npm run generate:famous-faces` from `scripts/famous-faces.json`; a one-time triage on /triage marks who is known by face but not by name, and only those are practised in the famous-faces exercise; the trial asks "¿Quién es?" then the name; `exercises/famous-triage.ts` holds the triage state; /credits lists every author and licence; /admin/faces is the owner's identity checklist). `place.ts` decides on which drawing a place is asked for and which places can be told apart on it. `index.ts` says which source and which items each exercise uses; `src/lib/exercises/session.ts` prepares what the runner and the failure review show.
- Geo data (map exercises): `src/lib/data/geo/` — static entity banks (`geo-data.ts`, no DB) and generated SVG path modules (`geo-paths-world.ts` / `geo-paths-spain.ts`, ~135 KB, dynamically imported only from the map exercises). Regenerate paths with `npm run generate:geo-maps` (Natural Earth, public domain, cached in `scripts/.geo-cache/`).
- Figures (maps, and the skeleton in `src/lib/data/anatomy/`; the bone bank holds each bone's `description`, the help shown before its first syllable): types in `src/lib/types/figure-types.ts` (`FigureEntity`, `FigureData` — a stack of layers, back to front), drawn by `src/lib/components/exercises/shared/Figure.svelte`; close-up views, rings around tiny highlights and other pure geometry in `src/lib/utils/figure.ts`. Review every highlight at `/admin/figures`.
- Database: `src/lib/db/` (Dexie v4, schema v5 — multi-category, no `category` index. Tables: words, attempts, sessions, settings, spacedRepetition, people (Mi gente: photos as blobs; export/import carry them as data URLs, delete-all clears them). Streaks stored as settings key-values. Old rows are brought to the current shape in `normalize.ts`, used by the v4 upgrade and by `backup.ts`, whose restore replaces the progress on the device and applies the file's settings over the current ones.)
- Engine: `src/lib/engine/` (`trial.ts`: the trial state machine shared by naming, choice and place trials — a trial may have several right options (`setup.answers`); `selection.ts` `planSession`: the only place that chooses a session's items; `foils.ts` `buildFoils`: the wrong options; `category-relations.ts`: the only definition of which categories are related or distant; spaced-repetition, adaptive-difficulty, statistics)
- UI components: `src/lib/components/ui/` (shared accessibility-first components; see `index.ts` for the full list)
- Speech: `src/lib/speech/speech-synthesis.ts` (TTS only — text-to-speak, no speech recognition)
- Utils: `src/lib/utils/sounds.ts` (Web Audio API sound effects)
- Keyboard nav: `src/lib/utils/keyboard-nav.ts` (useKeyboardNav Svelte action, all exercises)
- Exercise helpers: `src/lib/utils/exercise-helpers.ts` (shared restart/completion/feedback logic)
- Recording: `src/lib/utils/record-trial.ts` — the only way to record a trial and the only place a scheduler card moves; the exercise's `trialKind` in the registry decides whether it can
- Generative naming: `src/lib/exercises/category-board.ts` builds, scores and records its boards (at most four targets each and as many foils; every tap is an attempt with the category asked, `asked_category`; the score takes a found word away for each wrong tap). It is given the words to judge and a category: words of another category are foils, which is how "retry mistakes" brings back both kinds. Verbs and feelings are left out: they have no foils of their own class.
- Path helpers: `src/lib/utils/paths.ts` (centralized route paths)

## Conventions
- Svelte 5 runes only: `$state`, `$props`, `$derived`, `$effect`
- CSS variables from `src/lib/styles/theme.css` — no Tailwind
- Min 56px touch targets on all interactive elements
- All user-facing strings via `$t('key')` from i18n (NO hardcoded strings)
- Language: code/comments in English, UI in Spanish
- All exercises use multiple choice / tap-to-select (aphasia patients can't type — never require typing or speech input)
- Sound effects for correct/incorrect/completion via Web Audio API
- Timer component: use `seconds={durationSeconds}` (NOT bare `{seconds}`)
- Tablet: all exercises have `@media (min-width: 768px)` responsive CSS (side-by-side, multi-column)
- Speak buttons: `speakButtonsEnabled` prop on all exercises (default `true`), controlled by `speak_buttons_enabled` setting. In the naming flow it also decides whether the app speaks by itself; the listen buttons of the question, the help and the word are always there

## Wiki
- Entity page: `~/wiki/entities/habla-anomia.md`
- Concepts: `~/wiki/concepts/svelte-5-pitfalls.md`

## Adding exercises
1. Create component in `src/lib/components/exercises/`
2. Add to barrel export `index.ts` in the same directory
3. Add to `EXERCISE_REGISTRY` in `src/lib/exercises/registry.ts` (type, trialKind, i18nKey, icon SVG path, color token, requiresTts) and add the matching `--exercise-<type>` token to `src/lib/styles/theme.css`
4. Say where its items come from in `src/lib/exercises/sources/index.ts`
5. Add translations to all locale files (`src/lib/i18n/*.json` — es, ca, eu, en)
6. Use multiple choice / tap-to-select (never require typing)
7. Run `npm run check` and `npm run build` before committing — both must pass

## Adding words
Edit `src/lib/data/words-es.ts`. Each word needs: id, word, **categories** (array of Category enum), language, image_url, definition, features, phonetic, difficulty, tags, sentence, opposite, synonyms; add accepted_names when another word of the bank also fits its picture; action words add `action: { who, what, avoid? }` (who does what, e.g. `{ who: 'El niño', what: 'una manzana' }`). Words can belong to multiple categories (e.g., `categories: ['food', 'nature']`). Tag every category most people would name it in; mark the arguable ones, and those of another meaning of the name (muñeca, the toy), as `borderline`, so that it is not shown as a wrong example of them. `couldBelongTo` in `src/lib/engine/category-relations.ts` is that rule: generative naming, semantic features, yes/no, odd-one-out and category sorting use it.

**Image quality standard** — stimulus images for picture-naming must be: ONE clear subject centered, plain/neutral background, NO text anywhere in the image, photo-realistic (not illustrations/diagrams/abstract art), unambiguous for elderly viewers. For verbs: one person mid-action with minimal props. For objects: single item, product-photography style. Run `npm run optimize:images` after adding new images; use `scripts/validate-images.py` to batch-check quality via vision API.

**Adding, editing, or removing any word requires bumping `WORDS_ES_VERSION`** at the top of the file (increment by 1). `seedWords()` syncs the DB to the source on load when the version changes — existing installs won't pick up edits/removals otherwise. Removing words also prunes their `spacedRepetition` entries; `attempts` are kept as history.
