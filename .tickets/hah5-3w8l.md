---
id: hah5-3w8l
status: closed
deps: []
links: []
created: 2026-08-20T10:15:09Z
type: bug
priority: 3
assignee: Félix Laguna Teno
tags: [bug, robustness]
---
# exercise results overlay: double-click on retry/restart buttons can orphan a sessions row

src/routes/exercises/[type]/+page.svelte ~242-266: two rapid clicks on 'Reintentar errores' (or Reintentar pending + Reiniciar) both pass incorrectWords.length > 0 because the clear happens only after the getAllSettings/startSession awaits; the second startSession overwrites sessionId, leaving one open sessions row forever (onMount cleanup deletes only the current id). Fix: busy flag disabling the results-action buttons while a handler is in flight. Found by ha-5w97 adversarial review.


## Notes

**2026-09-04T12:04:53Z**

Branch classifica-fixes: resultsBusy flag in exercises/[type]/+page.svelte — set synchronously at handler entry with early-return guards in handleRepeatExercise/handleRetryMistakes, disabled attribute on all three results-overlay action buttons. e2e verified: two synchronous clicks on Reintentar errores create exactly one sessions row.

**2026-09-04T12:35:07Z**

Simplify pass extracted runResultsAction(fn) (one busy-guard) + dismissResults(); startSession and getDifficultyLevel now run in parallel. Adversarial review rounds 1+2: busy-guard interleavings verified safe, no findings.
