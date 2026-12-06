# UX audit upstream recordings

The UX audit (`pnpm --filter @acme/nextjs ux:audit`) runs its own production
server on port 3101 with `transport.mjs` preloaded. The transport replays
recorded CheapShark, Steam and Riot API responses, so repeated audits make no
upstream requests (three live audits in a row got us rate-limited by
CheapShark on 2026-12-06). Image CDNs and localhost pass through.

| Command         | Upstream                                                                |
| --------------- | ----------------------------------------------------------------------- |
| `ux:audit`      | **replay** recordings; a missing recording fails the audit              |
| `ux:record`     | replay what's recorded, fetch each missing address **once** and save it |
| `ux:audit:live` | live, no transport (a deliberate one-off smoke)                         |

- Record only when CheapShark is healthy (a 429 or 5xx is never saved), and
  only when the audit starts visiting new pages or the data is too old to
  review. Delete `fixtures/upstream.json` to start over.
- `UX_UPSTREAM_SCENARIO=cheapshark-429` or `both-down` replays the same data
  with CheapShark rate-limited, or with Steam down as well (one scenario per
  run).
- `UX_POSTGRES_URL` points the audit server's price snapshots at a scratch
  database.
- The report's header says whether prices were replayed or live, the
  scenario and when the recording was made; reviewers must read prices in
  replayed captures as of that date.
- Fixtures are third-party API data: they are gitignored and stay local.
- Transport tests: `node --test apps/nextjs/ux/upstream/transport.test.mjs`.
