# NOTAC delta preview

- No behavior change in production unless explicitly set to NOTAM_SYNC_MODE=delta.
- A Vercel Preview of this code opens /notam-map with a clearly labelled synthetic
  notice, and /api/notams/sync always stays disabled unless explicitly opted in.
  It does not use or debit the inherited NOTAC key and does not read or write a DB.
- The delta data and cursor commit together for both PT country and LPPC/LPPO
  filters. An incomplete feed, invalid cursor, exhausted budget or failed
  write never replaces the last successful snapshot. The map suppresses
  expired snapshots on each request and links the official NAV Portugal briefing.
- Browser reads do not trigger sync. No cron is added. Before a live preview,
  apply the migration to a separate Supabase project and set the branch-preview
  variables NOTAM_SYNC_MODE=delta, NOTAM_DELTA_ISOLATED_PREVIEW=1,
  NOTAM_DELTA_SUPABASE_URL, NOTAM_DELTA_SUPABASE_SERVICE_KEY,
  NOTAM_DELTA_NOTAC_TOKEN (a test account, not the production account), and
  NOTAM_DELTA_SYNC_SECRET (a strong independently generated secret).
- Trigger an authorized POST to /api/notams/sync with the secret in the
  Authorization Bearer header. If desired after validation, run twice daily
  through a scheduler that supports authenticated POST. No user action should
  trigger upstream NOTAC traffic. The SQL lease enforces a roughly 12h
  interval and an 850-credit per UTC calendar month local ceiling; NOTAC's
  actual plan resets on its own cycle and includes other API clients, so the
  worker also stops early based on returned balance headers. Cost reservations
  are conservative and normal polling costs at least 6 credits per run.
- Initial/weekly reconciliation uses both geographic filters plus status=any
  and a wider validity window than the visible map. This includes future
  notices omitted by NOTAC's advertised in-force-only delta bootstrap. Delta
  replays from before that search, including withdrawals, then locally applies
  the same rolling overlap window as the existing map.
- NOTAC cannot guarantee an event when a record stops matching a feed filter,
  according to the provider docs; weekly reconciliation repairs such drift.
  Before rollout compare isolated live snapshots with the legacy feed,
  specifically future notices, withdrawals, and geographically reassigned
  notices. Do not treat the unofficial map as an official flight briefing.

Local unit checks: Node 24+, node --test tests/notac-delta.test.mjs.
