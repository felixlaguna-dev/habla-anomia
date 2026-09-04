---
id: hah5-l62p
status: closed
deps: []
links: []
created: 2026-08-20T10:08:10Z
type: chore
priority: 3
assignee: Félix Laguna Teno
tags: [tech-debt, exercises]
---
# Consolidate category-sorting '>= 2 categories' rule into one shared predicate

The category-sorting feasibility rule (distinct categories across a word list >= 2) is now inline in three places that must stay in sync: CategorySortingExercise.svelte hasEnoughCategories (~line 45, authoritative), review-failures/+page.svelte buildGroups (~line 123), exercises/[type]/+page.svelte retryMistakesViable (~line 51, added by ha-5w97). Extract e.g. hasCategorySpread(words) in src/lib/types/index.ts next to getWordCategories, or a registry capability (retry.requiresCategorySpread) per the imageDependent/requiresTts pattern, and consume from all call sites. Flagged by ha-5w97 altitude review; deferred there to respect its two-file scope.


## Notes

**2026-09-04T12:04:53Z**

Branch classifica-fixes: added hasCategorySpread(words) in src/lib/types/index.ts next to getWordCategories; consumed by CategorySortingExercise (hasEnoughCategories), review-failures buildGroups, and exercises/[type] retryMistakesViable. Unit tests in src/lib/types/index.test.ts.

**2026-09-04T12:35:07Z**

Simplify/altitude pass: added requiresCategorySpread registry capability (per imageDependent/requiresTts pattern; pinned by registry.test.ts) so call sites consult meta instead of string special-casing; review-failures routes both buildGroups and the retry filter through one local isRunnable(meta, words).
