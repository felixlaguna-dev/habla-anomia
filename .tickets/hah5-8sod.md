---
id: hah5-8sod
status: closed
deps: []
links: []
created: 2026-08-20T10:15:09Z
type: bug
priority: 2
assignee: Félix Laguna Teno
tags: [bug, exercises]
---
# review-failures: 'Reintentar restantes' dead-ends category-sorting when remaining words collapse to 1 category

Same dead-end class as ha-5w97 Bug B but on the review-failures surface. buildGroups (review-failures/+page.svelte ~124-128) correctly checks cats.size >= 2 on first build, but handleRetryRemaining (~154-162) rebuilds groups from remainingWords without re-applying the check. Scenario: today's category-sorting failures span >=2 categories -> group builds -> review round clears some words -> still-wrong words collapse to a single category -> rebuilt group has 1 category -> CategorySortingExercise renders need_more_categories error with no restart affordance (page back-button still works, so not a hard trap). Fix: in handleRetryRemaining, drop category-sorting groups whose rebuilt words span <2 categories (mirror buildGroups) and skip to summary if none remain. Found by ha-5w97 adversarial review; out of its pinned two-file scope.


## Notes

**2026-09-04T12:04:53Z**

Branch classifica-fixes: handleRetryRemaining now drops category-sorting groups whose remainingWords lost the 2-category spread (mirrors buildGroups via hasCategorySpread) and skips to the all-cleared summary when no group survives. e2e verified: no dead-end screen, straight to celebration.

**2026-09-04T12:35:06Z**

Adversarial review (round 1) tightened the accounting: dropped words now accumulate in unretriableCount and keep counting as 'Palabras pendientes'; the celebration only fires when truly nothing is pending; the retry button label shows the post-filter retriable count and hides when 0. Round 2 review: no findings.
