# Pallet Town Cafe Leaderboard

A full-stack Hall of Fame and battle-records website. Lifetime points and category win/loss standings are deliberately stored and ranked separately.

## Replit artifact

This folder is the runnable web artifact for the leaderboard. Its managed workflow runs Next.js on the Replit-provided `PORT` and serves both the UI and `/api/*` routes.

## Environment

Required:

- `DATABASE_URL` — PostgreSQL connection string.
- `AUTH_SECRET` — at least 32 characters in production.
- Either `ADMIN_PASSWORD_HASH` (bcrypt) or `ADMIN_PASSWORD` for the admin sign-in.

Do not commit `.env` or expose the password hash.

## Run locally

From this folder:

```bash
pnpm install
pnpm run db:push
pnpm run dev
```

The development database schema is synchronized with `prisma db push`. The current Replit development database includes the nullable `Player.image` column.

## Security and data behavior

The admin password is verified server-side and an httpOnly, signed, expiring cookie authorizes every mutation and Excel export/import. All admin actions are protected on the server. Deleting a player is a soft delete, preserving their point history.

Battle matches are the source of truth for category standings: creating, editing, moving, or deleting a match rebuilds the affected category records from the remaining match history. Player images are optional URLs with initials/IGN fallbacks when absent or unavailable.


## Oracle production migration

See [deploy/oracle/README.md](deploy/oracle/README.md) for VM, secure environment,
Nginx/HTTPS, systemd, deployment, rollback and verification steps. Production uses
the existing Supabase database; do **not** run the development `db:push` instructions
above against it. Use the committed lockfile with `npm ci`.

Run `npm run test:media` for route regressions and an Excel export/import round-trip
with isolated in-memory database delegates. These do not access production and do
not replace real PostgreSQL/browser acceptance tests.



## Excel data backups and reviewed imports (1.1)

Excel export excludes all image bytes at the database query level, including nested player/category relations and PokéCompare artwork. It includes stable Player ID and Category ID columns to preserve identity when names change. Keep those IDs intact when editing an export. This is a data-only backup; images need a separate full database/media backup for recovery into an empty database.

Import is a two-step admin workflow under Backup & Restore: choose a file and import mode, generate a preview, optionally select sheets and refresh, then review per-field current/after values before applying. The preview supports additions/changes/removals filters and search.

- Merge (default) upserts history rows by their IDs and preserves rows absent from the workbook. History rows without IDs are new entries, so importing them repeatedly adds entries.
- Replace selected histories removes match/point history rows missing from the selected sheets. Empty selected history sheets clear those histories; omitted/unselected sheets are untouched.
- Players/categories are updated in place and never deleted by import, including those absent from the file. Stable IDs take priority, with IGN/name fallback for older backups. Non-image fields on listed rows may be cleared by blank cells.
- Category standings are recomputed from match history for affected boards. Pokémon sets and supported non-image settings are included in the preview. Selected high-score sheets replace that score list.
- Every image field and all unrelated settings are excluded by a shared read/write allowlist. Legacy image columns are ignored. Image editing remains available through normal site controls.
- Preview is read-only. Confirmation uses a signed 15-minute token bound to the exact file, options and non-image database snapshot. Stale previews require a refresh; application runs atomically in a serializable transaction.

Validation: `npm run test:media`, `npm run test:import`, `npm run test:backup`, `npm run typecheck`, and `npm run build`. Tests use isolated synthetic database delegates and never connect to Supabase. To check a real backup locally, pass its path to `npm run test:import -- /path/to/backup.xlsx`.

Backup round-trip checks cover unedited exports (zero changes) and a one-point lifetime edit (exactly one change), including native Excel date cells, milliseconds, high-score timestamps and null/empty Pokémon lineups. New exports use exact ISO UTC date text. Legacy native date cells are decoded as UTC numeric serials; only floating point drift within 2 ms retains the existing instant. Explicit ISO timestamp edits are compared exactly. Equivalent empty lineups retain their original stored representation.


## Loading screen and searchable history

Admin Controls → Loading Screen GIF accepts GIF uploads up to 2 MB. Admins can replace/remove the animation and toggle white-background blending, with a preview of the current GIF. The original bytes are stored in the existing Setting table; no schema migration is needed. A default animation is shown until a GIF is configured. The initial loading screen lasts at least 1.5 seconds and waits for leaderboard data. Data failures show a retry action, and broken GIFs fall back to the default animation.

The initial page fetches only GIF version metadata from `/api/loading`; GIF bytes use `/api/media`'s versioned cache. Browser storage contains only the small versioned URL/appearance to display the GIF promptly on repeat visits. Excel export/import never reads or writes the loading GIF or its appearance setting.

History provides Points & Matches, Points only, and Matches only search. Each section shows its latest 10 entries, with older entries behind an expandable section and a Load 10 More button. `/api/history` searches all records by player name/IGN, category, point reason/action/admin or match notes; integer searches also match point changes and totals. It fetches only ten entries plus a pagination lookahead per type, with no image columns or embedded image data. Existing admin edit/delete controls are retained.

Validation: `npm run test:loading-history` uses synthetic delegates to verify paging, searches beyond the previous 100-entry limit, upload authorization/validation, GIF preservation/removal, and cache headers.


## Manual point cycles and nested draft divisions

All existing boards and points belong to Cycle 1. The existing Draft League board is renamed Draft League · Season 1 without changing its ID, history, roster or images. Draft League · Season 2 groups four independent boards: Sinistcha, Appletun, Polteageist and Alcremie. Each cycle opens to its own Hall of Fame with its boards/seasons inside. The main Hall of Fame sums only unlocked cycles; Lifetime Points is a separate tab (last by default), and player cards show both lifetime and main Hall of Fame points.

Admin Controls → Cycles, Seasons & Tabs supports cycle renaming, manual lock/unlock, new-cycle rollover, creating future seasons/divisions and ordering main tabs, cycle sections and division boards. No cycle timer is used.

Cycle snapshots live in the existing Setting row `competition_structure`; Player.points remains the authoritative lifetime total. The open cycle's total is lifetime minus saved prior-cycle balances and standalone board points. Rollover saves balances for every player (including inactive players) and opens a zero-point cycle. Locking excludes the saved balance from the main Hall of Fame; unlocking an archived cycle includes it again without reopening its results for editing. A locked current cycle can be unlocked before further play, or followed by a manually created cycle. This preserves imported totals and general awards that do not have a board transaction.

Archived-cycle boards and histories are read-only. Admin actions, imports and rollovers share a transaction advisory lock so concurrent awards cannot straddle a snapshot. Excel backups include a chunked Competition Structure sheet. Import preserves existing cycle structure/locks, can restore it into an unconfigured database, and rejects edits to archived points/results. New imported boards are assigned to the current open cycle. All image protections remain in force.

Initial setup is the idempotent data-only `deploy/supabase/initialize-cycles.sql`, or the admin Set Up Cycle 1 & Season 2 action on an unconfigured database. Neither changes schema nor resets points. Test with `npm run test:competition` in addition to the existing media/import/backup suites.


## Expandable competition navigation and standalone boards

Cycle entries are expandable sections in both the header and Explore sidebar. Clicking a cycle opens its board dropdown and shows that cycle's Hall of Fame. Draft League · Season 2 is a nested expandable subsection containing the four division boards. Opening a season shows its division overview; selecting a division opens that board.

Create Board and Edit Board include Cycle and optional Season / subsection selectors. None places a board at the same level as cycles. Changing placement preserves the board ID, images, matches, rosters and lifetime totals. Populated boards can move between the current open cycle and None; populated archived/locked boards cannot move to another cycle because their saved historical totals must remain intact.

Standalone board points contribute to the main Hall of Fame and lifetime totals independently of cycle locks. They are excluded from cycle standings and rollover snapshots. Standalone awards remain available even if the current cycle is locked. General (non-board) points continue to belong to the current cycle. Imports and historical edit checks use the same distinction.

`npm run test:board-placement` covers grouping, standalone totals, locking, later awards and moving back into the current cycle.

Deployment note: the repository's 1.1 branch produces Preview deployments. A Preview succeeding does not update a separate Production deployment. When checking these features, use the deployment URL associated with the 1.1 commit.
