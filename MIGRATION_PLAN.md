# Legacy migration plan

The workspace and attachment contain the build brief. The legacy application archive, datastore, and export were unavailable, so the build starts with an empty production database and synthetic demo data.

Once an export or archive is available, inventory its tables and date formats in a private working copy. Record source row counts, missing dates, duplicate names, and ambiguous user references before preparing a migration.

| Source data | Destination and mapping |
| --- | --- |
| People and account status | Match by the old stable person ID. Preserve display names, useful notes, and paused state in `users`. Keep the old-to-new ID map for record import. |
| Credentials | Leave password hashes, tokens, and login sessions in the old system. Generate fresh single-use invites from People. Record verified Telegram account IDs only if the source proves the mapping and the owner approves keeping it. |
| Food labels and emojis | Preserve the original name and emoji on each `food_orders` row. Add frequently used items to `foods` when useful. |
| Record dates and status | Convert timestamped events to Asia/Kolkata before extracting the day. Preserve already verified Kolkata calendar dates. Map received and skipped explicitly. Review any source status with no clear mapping. |
| Notes, duplicates, and removals | Preserve notes and confirmed duplicates. Preserve old soft deletions when the source records them. Review ambiguous duplicates before importing. |

Import people before records and keep an external mapping of source row IDs to imported rows for any batch restore. Review a dry run against a test bot or disposable SQLite database first. Compare row counts, distinct dates per person and month, and a sample of notes and historical foods. Use the row mapping to make retries safe. Retain the source export until the owner verifies the totals.

A backup made by this app intentionally identifies people by name and omits Telegram linkage. See [README.md](README.md) for a manual restore.
