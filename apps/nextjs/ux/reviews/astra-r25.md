**SCORE: 9.0/10** · Astra, round 25 · `bc58e4f` · Weighted **9.51/10**. Pricing honesty still caps the score at 9.0.

The round-24 reproduction is fixed. After six minutes, the held history re-read leaves both the caption and marker saying “Previously recorded low $17.99.” Both return to “Lowest ever” when the read succeeds. The $4.99 offer test checks the caption only, but the marker uses the same cents comparison. [Regressions](/home/brian/projects/backlog/apps/nextjs/e2e/smoke.spec.ts:6538) · [Shared wording decision](/home/brian/projects/backlog/apps/nextjs/src/components/price-chart.tsx:995)

### Blocking fixes

1. **Expire the claim from CheapShark’s check time.** The API can reuse a three-minute-old CheapShark response, then drops its `checkedAt` when returning the low. The chart starts a new five-minute window when that response lands. In a focused check with the installed query library, a six-minute-old $17.99 low, a three-minute-old history query and a fresh $24.99 offer still selected “Lowest ever.” Carry the upstream timestamp through the history response and qualify both labels when it expires. Add this staggered-clock case to the regression. [Server cache reuse](/home/brian/projects/backlog/packages/api/src/steam-discovery.ts:980) · [Timestamp dropped](/home/brian/projects/backlog/packages/api/src/steam-discovery.ts:1063) · [Chart freshness check](/home/brian/projects/backlog/apps/nextjs/src/components/price-chart.tsx:199)
2. **Attempt one automatic history re-read per newer offer check.** A failed re-read clears `isFetching` while leaving `dataUpdatedAt` unchanged. That re-enables the effect immediately. A focused query-observer check produced three consecutive failures for one offer timestamp and remained eligible for a fourth. Record the attempted game and offer timestamp before refetching. Test that a persistent failure makes one automatic request and leaves **Retry history** available. [Refresh effect](/home/brian/projects/backlog/apps/nextjs/src/components/price-chart.tsx:202)

### Category scores

| Category | Score | Category | Score |
|---|---:|---|---:|
| Value clarity & audience fit | 9.5 | Responsive & mobile | 9.5 |
| Visual craft & identity | 9.6 | Accessibility | 9.6 |
| Information hierarchy & scannability | 9.5 | Trust & data honesty | 9.3 |
| Interaction & motion | 9.4 | States & resilience | 9.6 |

### Hard gates

**Pricing honesty fails** on the upstream-age case above. **Accessibility, layout integrity, stability, states and touch pass** on the unchanged audit and round-24 evidence. The audit recorded zero serious or critical axe findings, zero overflows, peak CLS of 0.091, and zero undersized phone targets. I verified the new cases with source inspection and focused query checks. The **197/197** full-suite result is user-reported. [Audit](/home/brian/projects/backlog/apps/nextjs/ux/report/report.md:7) · [Round-24 state checks](/home/brian/projects/backlog/apps/nextjs/ux/reviews/astra-r24.md)

### KEEP

Keep the selected game’s offer, plotted history and source attribution visible while the low is qualified. Keep the held-read regression checking the caption and accessible marker together through recovery.