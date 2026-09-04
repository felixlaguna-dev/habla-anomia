---
id: hah5-ukat
status: closed
deps: []
links: []
created: 2026-08-20T10:15:09Z
type: bug
priority: 3
assignee: Félix Laguna Teno
tags: [bug, engine]
---
# session-generator: category-sorting can include the same multi-category word twice

src/lib/engine/session-generator.ts ~93-101: the category-sorting branch samples each chosen category's pool independently with no cross-category dedup (selectedIds unused in this branch). A multi-category word (CLAUDE.md documents categories: ['food','nature']) belonging to two chosen categories is pushed into both buckets -> same word twice in plan.words -> sorted twice, two attempts/SM-2 updates, duplicated in incorrectWords. Fix: dedupe by w.id across buckets before the final slice. Found by ha-5w97 adversarial review.


## Notes

**2026-09-04T12:04:53Z**

Branch classifica-fixes: extracted mergeCategoryBuckets(buckets, wordCount) in session-generator.ts — dedupes by id across per-category buckets before the final shuffle+cap; category pools now fetched with Promise.all (mirrors the weak-category step). Unit tests added; e2e verified 15 generated sessions with unique ids.

**2026-09-04T12:35:07Z**

generateSession category-sorting wiring now pinned by a vi.mock test (deterministic duplicate in both buckets pre-fix); e2e re-verified.
