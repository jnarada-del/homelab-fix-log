---
title: 'Home Assistant 2026.12 Recorder Database Too Large: Find the Entity, Then Make the File Shrink'
description: 'Home Assistant recorder database too large? Find which entities and statistics fill home-assistant_v2.db in 2026.12, then purge and repack so the file shrinks.'
pubDate: 2026-12-12
updatedDate: 2026-12-12
category: "Home Assistant"
tags:
  - recorder
  - database
  - sqlite
  - mariadb
  - home-assistant
testedVersion: "Home Assistant 2026.12.0 – 2026.12.2 (recorder schema 53, SQLAlchemy 2.1.9); SQLite ≥ 3.40.1, MariaDB ≥ 10.3"
heroImage: "/images/home-assistant-recorder-database-too-large-sqlite-mariadb.jpg"
heroImageAlt: "Isometric illustration of a database cylinder filled to the rim with stacked amber slabs next to a small mint gauge, on a clean studio platform"
faq:
  - q: "Why doesn't the Home Assistant database shrink after a purge?"
    a: "Because a purge deletes rows; it does not rewrite the file. On SQLite the freed pages stay on the free list and the file keeps its size until a repack runs VACUUM, which needs up to twice the database size in free space. The recorder repacks automatically on the second Sunday of each month after the nightly purge, and you can force it with the recorder.purge action and repack: true. On MariaDB the same step is OPTIMIZE TABLE, and on PostgreSQL the repack runs a plain VACUUM, which frees space for reuse but does not hand it back to the filesystem."
  - q: "Which entities make the Home Assistant recorder database grow the most?"
    a: "The ones that change state most often, not the ones with the most attributes. Every state change is one row in states plus one row in state_attributes for the JSON payload, and states carries five secondary indexes, so a sensor that reports every 5 seconds writes about 17,280 rows a day while a daily total writes one. Power and energy sensors, uptime and link-quality sensors, media players, weather entities and anything a template or an integration polls on a short interval are the usual leaders; the Database card under Settings > System > Storage ranks them for your own database."
  - q: "Does upgrading to Home Assistant 2026.12 delete my recorder history?"
    a: "No. The recorder kept its schema, and 2026.12.1 and 2026.12.2 were patch releases. What 2026.12 did change is URL parsing: SQLAlchemy 2.1 decodes the database name or SQLite file path in db_url, so a URL containing a percent sign followed by two hex digits now opens a different database, or creates a new empty SQLite file. The release notes say usernames, passwords and the default recorder database are not affected. If history vanished after the upgrade and you use a custom db_url, look for a second file in /config."
sources:
  - title: "Home Assistant 2026.12 release notes — Backward-incompatible changes: Recorder and SQL (db_url percent decoding, #188514)"
    url: "https://www.home-assistant.io/blog/2026/12/02/release-202612"
  - title: "Recorder integration documentation — supported databases, purge_keep_days, auto_purge, auto_repack, commit_interval, disk space requirements"
    url: "https://www.home-assistant.io/integrations/recorder/"
  - title: "Clear up storage — Cleaning the database (Database card on Settings > System > Storage)"
    url: "https://www.home-assistant.io/more-info/free-space/"
  - title: "home-assistant/core pull request #190600 — Add recorder database usage report (recorder/database_usage)"
    url: "https://github.com/home-assistant/core/pull/190600"
  - title: "home-assistant/core pull request #188672 — Parse the recorder database URL with SQLAlchemy and pin the PostgreSQL driver"
    url: "https://github.com/home-assistant/core/pull/188672"
  - title: "home-assistant/core pull request #190992 — Fix recorder purge failing with many unused entity ids (too many SQL variables)"
    url: "https://github.com/home-assistant/core/pull/190992"
  - title: "Purge Recorder database action — keep_days, repack, apply_filter"
    url: "https://www.home-assistant.io/actions/recorder.purge/"
  - title: "SQLite documentation — VACUUM (free pages, and the twice-the-file-size free space requirement)"
    url: "https://www.sqlite.org/lang_vacuum.html"
draft: false
---

**Short answer:** In 2026.12 the recorder can tell you what is filling the database: the Database card under **Settings > System > Storage** breaks `home-assistant_v2.db` into tables, entities and statistics, and it is backed by a new admin websocket command, `recorder/database_usage`. Finding the offender is only half the job, though, because a purge deletes rows without rewriting the file — the file only shrinks when a repack runs `VACUUM` (SQLite), `OPTIMIZE TABLE` (MariaDB/MySQL) or `VACUUM` (PostgreSQL), and that happens automatically on the second Sunday of each month. Two 2026.12 changes matter before you touch anything: SQLAlchemy 2.1 now URL-decodes the database name or SQLite path in `db_url`, and a purge bug that silently skipped the repack on databases with many unused entity ids was fixed.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if the SQLite file is past a few gigabytes, if the size did not move after a purge, or if you have years of long-term statistics for entities that no longer exist. <strong>Also exposed:</strong> MariaDB and MySQL users whose <code>ibdata1</code> or per-table files kept growing after deletes, and anyone on a release before 2026.12 whose database holds more than 32,766 unused <code>states_meta</code> ids on SQLite — that combination could never repack. <strong>Not this problem:</strong> slow history graphs with a small database (that is queries, not size), a container that is out of disk because of backups, and a database that looks <em>smaller</em> than expected after the 2026.12 upgrade — that is the <code>db_url</code> decoding change, covered at the end.</p>
</div>

**Verified against 2026-12-12:** the current release is **2026.12.2** (2026-12-10, a security patch), after 2026.12.0 (2026-12-02) and 2026.12.1 (2026-12-07). The recorder schema version is **53** and the recorder pins **SQLAlchemy 2.1.9** at tag `2026.12.2`. The table and column names, the 16 KiB attribute cap, the 4000-variable purge batch size and the repack statements below were read from `homeassistant/components/recorder/` at that tag, and the UI steps from the current Recorder and Clear-up-storage documentation.

## What you see, what it means

| What you observe | Backend | What it actually is | What to do |
| :--- | :--- | :--- | :--- |
| Size identical after a purge | SQLite | Rows deleted, pages left on the free list | Repack (`VACUUM`); automatic on the 2nd Sunday, or `recorder.purge` with `repack: true` |
| `states` dominates, `state_attributes` is small | Any | Too many state changes | Exclude the chatty entities, or lower `purge_keep_days` |
| `state_attributes` rivals `states` | Any | Heavy JSON per change (media players, weather, cameras) | Exclude those entities; each attribute blob is capped at 16 KiB |
| `statistics` and `statistics_short_term` dominate | Any | Long-term rows are permanent; 5-minute rows follow `purge_keep_days` | Delete the statistics you do not need — a purge never removes long-term statistics |
| File much larger than the sum of its tables | SQLite | Free pages left by deletes | Repack; compare `freelist_count` with `page_count` |
| Every table small, disk still full | MariaDB | Free space inside InnoDB tablespaces, or `ibdata1` | `OPTIMIZE TABLE`, and check `innodb_file_per_table` |
| Purge ran, nothing shrank, logs show `too many SQL variables` | SQLite, pre-2026.12 | The last purge cycle rolled back and the repack was skipped | Update to 2026.12 or later |
| History gone right after upgrading to 2026.12 | Any, custom `db_url` | `%` + two hex digits is now decoded as an escape | Fix the URL or rename the database/file |

![Isometric illustration of a database cylinder whose bottom layers are oversized slabs while a thin mint layer sits on top](/images/home-assistant-recorder-database-too-large-sqlite-mariadb-1.jpg)

## What is actually inside the file

Five tables decide the size, and they behave very differently.

- **`states`** — one row per state change, with `metadata_id` pointing at `states_meta` and `attributes_id` pointing at `state_attributes`. It carries five secondary indexes (`last_updated_ts`; `metadata_id` + `last_updated_ts`; `context_id_bin`; `old_state_id`; `attributes_id`), so every recorded change is paid for several times over.
- **`state_attributes`** — the JSON payload, stored once per unique payload: the recorder hashes the JSON (FNV-1a 32-bit) and reuses the row when a sensor reports the same attributes again. Payloads above **16,384 bytes** are dropped with the log line `State attributes for <entity> exceed maximum size of 16384 bytes. This can cause database performance issues; Attributes will not be stored`.
- **`events`** and **`event_data`** — service calls, automation triggers and integration events. `event_data` is deduplicated the same way, with a 32,768-byte cap.
- **`statistics`** — one **hourly** row per statistic, kept forever. Nothing in the purge path touches it.
- **`statistics_short_term`** — one **5-minute** row per statistic, purged with the same `purge_keep_days` cutoff as states.

One legacy detail explains why half the queries on the internet return a single empty row. The `states` table still has columns named `entity_id` and `attributes`, but the recorder stopped writing them in schema 44 — they are declared `CHAR(0)` on SQLite, MariaDB and MySQL and `CHAR(1)` on PostgreSQL, and they stay empty while the entity name lives in `states_meta.entity_id`. `SELECT entity_id, COUNT(*) FROM states GROUP BY entity_id` therefore groups everything into one row with a blank name. Always join `states_meta`.

## Get the numbers: the 2026.12 Database card

Go to **Settings > System > Storage** and press **Calculate** on the **Database** card. The documentation notes it can take a while on a large database, that the card is available on every installation type, and that sizes are estimates — the per-entity figures are the table size spread across rows. When it finishes, the card shows the total size, the size per table, and the entities and statistics using the most space; **Search entities** filters the list, and the timestamp on the card tells you when the numbers were calculated (**Recalculate** refreshes them).

Behind the card is `recorder/database_usage`, which merged for 2026.12 in [PR #190600](https://github.com/home-assistant/core/pull/190600). The details are useful when numbers look odd:

- Table sizes come from the engine — SQLite's `dbstat`, `information_schema` on MariaDB and MySQL, `pg_total_relation_size()` on PostgreSQL — and are spread over the rows of each table. Per-entity figures are therefore estimates that add up to the table sizes.
- Rows with no entity and no statistic are collapsed into one **unattributed** entry. Large unattributed figures mean orphaned rows, usually `state_attributes` left behind by earlier purges.
- `free_bytes` is the reclaimable space, `null` on PostgreSQL. On SQLite it is `freelist_count × page_size`, the exact quantity a repack releases. The write-ahead log is reported separately as `wal_bytes`.
- The scan is explicit, runs one at a time, at most once a minute, never during a migration, and the report is cached for an hour. The author's benchmark on a synthetic 1.26 GB SQLite database with 4 million states was about 3 seconds warm and 6 seconds cold, with temp files roughly the size of the attribute JSON.

If the database is big enough that the card's numbers are what you need before deciding anything, that is the intended order: find the entity first, change the configuration second.

![Isometric illustration of a floating dashboard panel with a magnifier scanning rows of small entity cubes, one cube glowing amber](/images/home-assistant-recorder-database-too-large-sqlite-mariadb-2.jpg)

## Get the numbers without the card

The card needs a running, reachable frontend. For a headless box, a container that will not start, or a MariaDB server you also use for other things, the SQL is short. Everything below is read-only; run it against a copy if you are unsure, and never write to a live recorder database from a `sqlite3` prompt while Home Assistant is running.

### SQLite

```bash
# 1. open a copy read-only, or the live file with no writes at all
cp /config/home-assistant_v2.db /tmp/ha-snapshot.db
sqlite3 'file:/tmp/ha-snapshot.db?mode=ro'
```

```sql
-- 1. file size, and how much of it is free pages waiting for a repack
SELECT (SELECT page_count FROM pragma_page_count())
       * (SELECT page_size FROM pragma_page_size())      AS file_bytes,
       (SELECT freelist_count FROM pragma_freelist_count())
       * (SELECT page_size FROM pragma_page_size())      AS free_bytes;

-- 2. bytes per table, indexes included (needs SQLITE_ENABLE_DBSTAT_VTAB)
SELECT m.tbl_name, SUM(d.pgsize) AS bytes
FROM dbstat AS d
JOIN sqlite_master AS m ON m.name = d.name
WHERE d.aggregate = TRUE
GROUP BY m.tbl_name
ORDER BY bytes DESC;

-- 3. who writes the most rows, last 24 hours
SELECT sm.entity_id, COUNT(*) AS states
FROM states s
JOIN states_meta sm ON sm.metadata_id = s.metadata_id
WHERE s.last_updated_ts > (strftime('%s','now') - 86400)
GROUP BY sm.entity_id
ORDER BY states DESC
LIMIT 20;

-- 4. payload rather than rows: attribute bytes per entity, last 7 days
SELECT sm.entity_id,
       COUNT(*) AS states,
       SUM(LENGTH(CAST(sa.shared_attrs AS BLOB))) AS attr_bytes
FROM states s
JOIN states_meta sm ON sm.metadata_id = s.metadata_id
LEFT JOIN state_attributes sa ON sa.attributes_id = s.attributes_id
WHERE s.last_updated_ts > (strftime('%s','now') - 604800)
GROUP BY sm.entity_id
ORDER BY attr_bytes DESC
LIMIT 20;
```

Query 1 is the one to keep: if `free_bytes` is a large fraction of `file_bytes`, the data is already gone and only a repack will return the disk. Query 2 is the same statement the card runs, so it fails with `no such table: dbstat` exactly when the card shows row counts but no byte figures. Query 4 needs `CAST(... AS BLOB)` because SQLite's `length()` counts characters for text, and UTF-8 JSON is not one byte per character.

### MariaDB and MySQL

```sql
-- 1. table sizes and reclaimable space (the card reads the same columns)
SELECT table_name,
       data_length + index_length AS bytes,
       data_free
FROM information_schema.tables
WHERE table_schema = DATABASE()
  AND table_type = 'BASE TABLE'
ORDER BY bytes DESC;

-- 2. top entities by rows, last 24 hours (LENGTH() is bytes here, not characters)
SELECT sm.entity_id, COUNT(*) AS states
FROM states s
JOIN states_meta sm ON sm.metadata_id = s.metadata_id
WHERE s.last_updated_ts > UNIX_TIMESTAMP() - 86400
GROUP BY sm.entity_id
ORDER BY states DESC
LIMIT 20;

-- 3. attribute bytes per entity, last 7 days
SELECT sm.entity_id, COUNT(*) AS states,
       SUM(LENGTH(sa.shared_attrs)) AS attr_bytes
FROM states s
JOIN states_meta sm ON sm.metadata_id = s.metadata_id
LEFT JOIN state_attributes sa ON sa.attributes_id = s.attributes_id
WHERE s.last_updated_ts > UNIX_TIMESTAMP() - 604800
GROUP BY sm.entity_id
ORDER BY attr_bytes DESC
LIMIT 20;
```

A non-zero `data_free` across most tables means the same thing as SQLite's free pages: the rows are gone and the tablespace still holds them.

### Long-term statistics

```sql
-- hourly rows per statistic: about 24 per day, 8,760 per year, per statistic
SELECT sm.statistic_id, sm.source, COUNT(*) AS hourly_rows
FROM statistics_meta sm
LEFT JOIN statistics st ON st.metadata_id = sm.id
GROUP BY sm.statistic_id, sm.source
ORDER BY hourly_rows DESC
LIMIT 20;
```

If this list is where the space is, no purge will help. Statistic rows are permanent by design, and `recorder.purge_entities` removes state history only — the code path deletes `states` rows for the matched entities and then drops unused `states_meta` rows, nothing else.

![Isometric illustration of three pipes feeding a database cylinder, one pipe loaded with heavy slabs and two with small cubes](/images/home-assistant-recorder-database-too-large-sqlite-mariadb-3.jpg)

## Stop it growing: three levers, in order of cost

**1. Change what is recorded.** The Recorder documentation is explicit that `exclude` and `include` keep data out of the database entirely, which is the only way to stop paying for it. Excluded entities keep working in automations; they lose history and Logbook entries. A `recorder:` block needs a restart.

```yaml
# configuration.yaml — the usual first pass for a database that grew from polling
recorder:
  purge_keep_days: 10          # default: 10
  exclude:
    domains:
      - automation
      - update
    entity_globs:
      - sensor.*_linkquality
      - sensor.*_uptime
      - sensor.*_last_seen
    entities:
      - sun.sun
```

**2. Shorten the window.** `purge_keep_days` (default 10, maximum 365 in the action selector) decides how much history survives the nightly purge at 04:12 local time. Dropping from 30 to 7 days cuts the states table to roughly a quarter of its row count on the first purge that reaches the new cutoff.

**3. Purge a single offender now.** `recorder.purge_entities` takes `entity_id`, `domains`, `entity_globs` and `keep_days` (default 0, meaning everything for the match), so a sensor that logged every second for a week can be cleaned without touching anything else:

```yaml
# Developer tools > Actions, or an automation
action: recorder.purge_entities
data:
  keep_days: 0
  entity_globs:
    - sensor.zigbee_*_power
```

A purge cycle handles one hour of history per pass, deletes at most 4,000 rows per statement, and re-queues itself until it has caught up, so the first purge on a very large database takes a long time — that is the design, not a hang. If you just excluded an entity and want its already-recorded rows gone in one pass, `recorder.purge` with `apply_filter: true` applies the current `include`/`exclude` filters on top of the time-based cleanup.

For statistics, the lever is separate and in the UI: **Settings > Tools > Statistics** lists every statistic with its source, offers **Delete statistics in a time range** per row for a bad period, and **Delete selected statistics** for whole series you no longer want. Use it deliberately — the dialog states that deleted statistics cannot be restored, and an energy dashboard entity that loses its statistics loses its totals too.

## Make the file shrink

A purge deletes rows. Only a repack rewrites the file:

| Backend | What the repack runs | What it actually releases |
| :--- | :--- | :--- |
| SQLite | `VACUUM` | Rebuilds the file; free pages and fragmentation are returned to the filesystem |
| MariaDB / MySQL | `OPTIMIZE TABLE` on every recorder table | Rebuilds each table; space is returned when the table has its own `.ibd` file |
| PostgreSQL | `VACUUM` (not `VACUUM FULL`) | Marks space reusable for the table; does not return it to the operating system |

Automatically, the recorder repacks on the **second Sunday of each month**, after the nightly purge, and only if `auto_repack` is left at its default `true` — the documentation warns that without a repack the database may not decrease in size even after purging. To force one now, call the action with `repack: true`:

```yaml
action: recorder.purge
data:
  keep_days: 10     # omit to use purge_keep_days
  repack: true      # this is the step that frees disk
```

**Before any repack, check free space.** The Recorder documentation requires at least as much free temporary space as the database size at all times, because a repack or table rebuild can copy the data; the corruption recovery path needs 2.5× the database size. SQLite's own documentation is more specific: `VACUUM` copies the database into a temporary file and back, so it needs **as much as twice the original file size** in free space.

If you have the room and want the file rebuilt into a new one — the safer variant when the disk is tight, because you can inspect the result before replacing anything — stop Home Assistant and use `VACUUM INTO`:

```bash
# 1. stop Home Assistant first: nothing may write while you swap files
docker compose stop homeassistant

# 2. rebuild into a new file, then compare
sqlite3 /config/home-assistant_v2.db "VACUUM INTO '/config/home-assistant_v2.new.db'"
ls -lh /config/home-assistant_v2.db /config/home-assistant_v2.new.db

# 3. swap, then delete the WAL side files from the old database
mv /config/home-assistant_v2.db     /config/home-assistant_v2.old.db
mv /config/home-assistant_v2.new.db /config/home-assistant_v2.db
rm -f /config/home-assistant_v2.db-wal /config/home-assistant_v2.db-shm

# 4. start it and confirm history is served, then delete the .old file
docker compose start homeassistant
```

On MariaDB the repack is `OPTIMIZE TABLE` on `states`, `state_attributes`, `events`, `event_data`, `statistics`, `statistics_short_term` and the rest — an operation that rebuilds each table, so it needs free space and time proportional to the largest one. Two MariaDB specifics are worth knowing: `OPTIMIZE TABLE` is written to the binary log by default, which on a server with binlogging enabled can add another copy of the table size to disk while it runs, and a table that lives in the shared `ibdata1` tablespace is rebuilt inside a file that does not shrink. The 2026.12 usage report documents that assumption in its own source: it computes free space as the InnoDB free space summed over tables, which overcounts tables left behind in `ibdata1` when `innodb_file_per_table` is on, and undercounts when it is off.

![Isometric illustration of a press compressing a tall cylinder of slabs into a short dense disc with mint arrows pointing inward](/images/home-assistant-recorder-database-too-large-sqlite-mariadb-4.jpg)

## The 2026.12 changes that touch this work

**`db_url` now URL-decodes the database part.** SQLAlchemy 2.1 decodes the database name or SQLite file path in a URL, and the release notes state the consequence plainly: a URL containing `%` followed by two hex digits is now read as an escaped character, so `ha%20db` becomes `ha db`, and otherwise "Home Assistant connects to a different database, or creates a new, empty SQLite database". The recorder stopped doing its own string handling of the URL in [PR #188672](https://github.com/home-assistant/core/pull/188672): the file it checks and moves aside is the database the engine opens, `validate_db_url` rejects URLs SQLAlchemy cannot parse and SQLite URLs with a host or credentials, and the PostgreSQL driver is pinned to `psycopg2` because SQLAlchemy 2.1 would otherwise default to psycopg 3. Usernames, passwords and the default database are unaffected.

If you have a percent in a path, the release notes' fix is to write it as `%25` (`sqlite:////config/ha%2520db.db`). That edit ties the configuration to 2026.12 and later — an older version does not decode, so it would look for a literal `ha%2520db.db`. Renaming to a path without `%` is the version-independent choice, and it also fixes the file you already have:

```bash
# 1. stop, rename the file and its WAL side files together
docker compose stop homeassistant
cd config
for s in "" -wal -shm; do [ -e "ha%20db.db$s" ] && mv "ha%20db.db$s" "ha_db.db$s"; done

# 2. point db_url at the new name (or secrets.yaml), then start
sed -i 's|ha%20db.db|ha_db.db|' configuration.yaml
cd .. && docker compose up -d
```

The same PR fixed a related trap: before 2026.12, a `db_url` pointing at a directory (a forgotten file name) was treated as a corrupt database and renamed to `<name>.corrupt.<timestamp>`. Now only regular files are moved aside.

**The purge could silently skip the repack.** [PR #190992](https://github.com/home-assistant/core/pull/190992) describes the failure precisely: the recorder deleted all unused `states_meta` rows in a **single** statement, so on SQLite with more ids than the 32,766 bound variables it allows, the statement failed with `too many SQL variables`, the final purge cycle rolled back, and the recorder run cleanup and the repack were skipped — while the purge still counted as finished, so it was not retried until the next night, with the same ids still present. If your database has thousands of retired entities and never shrank on a pre-2026.12 release, this was the reason. The fix deletes the ids in chunks of `max_bind_vars` (4,000).

![Isometric illustration of a wide pipeline blocked by a cluster of small cubes while a second mint channel bypasses it into a database](/images/home-assistant-recorder-database-too-large-sqlite-mariadb-5.jpg)

## Backups and rollback

Nothing above is reversible without a copy, and the recorder is writing the whole time.

```bash
# 1. SQLite: a consistent copy while Home Assistant keeps running (backup API, WAL-safe)
sqlite3 /config/home-assistant_v2.db ".backup '/backup/ha-v2-$(date +%F).db'"

# 2. MariaDB: a logical snapshot without locking the tables
mysqldump --single-transaction --quick --default-character-set=utf8mb4 \
  -u ha -p homeassistant > /backup/homeassistant-$(date +%F).sql

# 3. confirm the SQLite copy opens and has your tables before you trust it
sqlite3 '/backup/ha-v2-2026-12-12.db' "SELECT COUNT(*) FROM states;"
```

A plain `cp` of `home-assistant_v2.db` while the recorder runs copies a file whose recent commits are still in `home-assistant_v2.db-wal`; that is why a copied database can open with the last hour missing, or not at all. `.backup` and `VACUUM INTO` both produce a complete file.

Rollback, in order of preference: restore the file you just saved (`docker compose stop`, replace the database including removing `-wal`/`-shm`, start), or restore Home Assistant from a full backup. There is no downgrade path for the schema — schema changes are forward-only — so a copy from before the change is the only way back. Keep the `.old` file until history graphs and statistics load after the swap.

![Isometric illustration of a sealed backup crate beside a database cylinder with a mint restore arrow curving back to it](/images/home-assistant-recorder-database-too-large-sqlite-mariadb-6.jpg)

## Traps worth naming

| Attempt | Result |
| :--- | :--- |
| `SELECT entity_id, COUNT(*) FROM states GROUP BY entity_id` | The legacy column is `NULL` since schema 44; you get one blank row. Join `states_meta`. |
| Deleting old rows by hand from `states` | Leaves `state_attributes` and index bloat, breaks the foreign keys the recorder enables, and the file still does not shrink. |
| Expecting `recorder.purge` alone to free disk | The action documentation says purging does not immediately reduce disk usage; only the repack does. |
| `auto_purge: false` "to save write cycles" | Nothing is ever cleaned; the file grows without limit. |
| Setting `auto_repack: false` | No monthly `VACUUM`; free pages accumulate forever. It also has no effect if `auto_purge` is disabled. |
| `repack: true` with less than ~2× the database free | `VACUUM` needs up to twice the file size; the repack fails and the free pages stay. |
| `apply_filter: true` without an `exclude`/`include` block | Nothing to filter, nothing removed. |
| Running `OPTIMIZE TABLE` on a binlogged MariaDB at peak | A second copy of each table in the binary log; check free space and schedule it. |
| `cp home-assistant_v2.db` while Home Assistant runs | The WAL is not included; the copy can be stale or unopenable. Use `.backup`. |
| `VACUUM` from `sqlite3` on the live file | A write against a database the recorder is using; do it stopped, or `VACUUM INTO` a new file. |
| Treating long-term statistics as purgeable history | `statistics` rows are permanent; use Settings > Tools > Statistics, and note the deletion cannot be undone. |
| Assuming a small `state_attributes` means small payloads | Identical attribute JSON is stored once and shared by hash; the size lives in the row count that references it. |

## Frequently asked questions

### Why doesn't the Home Assistant database shrink after a purge?

Because a purge deletes rows and a repack rewrites the file, and the two are separate steps. On SQLite the deleted rows become free pages that stay inside the file until `VACUUM` runs; the recorder schedules that automatically on the second Sunday of each month when `auto_repack` is on, and `recorder.purge` with `repack: true` forces it now. There is one versioned exception worth checking first: before 2026.12, a database with more unused `states_meta` ids than SQLite's 32,766 bound variables made the final purge cycle fail with `too many SQL variables`, which rolled back the cleanup **and skipped the repack**, while still counting the purge as finished — so on those releases the monthly `VACUUM` never happened at all.

### Which entities should I exclude from the recorder to shrink the database?

The ones that change state most, measured in your own database rather than guessed: press Calculate on the Database card, or run the 24-hour `states` count above. Every state change is one `states` row plus a `state_attributes` reference, and `states` carries five secondary indexes, so a sensor polled every 5 seconds writes about 17,280 rows a day while a daily energy total writes one. Power, energy, uptime, link-quality and last-seen sensors, media players and weather entities are the usual leaders. Excluding an entity stops the growth from that point on; to remove what is already stored, follow up with `recorder.purge_entities` or `recorder.purge` with `apply_filter: true`.

### Does upgrading to Home Assistant 2026.12 delete my recorder history?

No — the schema did not change in 2026.12, and both patch releases were ordinary fixes. What changed is how `db_url` is parsed: SQLAlchemy 2.1 URL-decodes the database name and the SQLite file path, so a URL with `%` followed by two hex digits now points somewhere else, and SQLite will happily create a new empty file there. The release notes state that a database named `ha%20db` is now read as `ha db`, and that usernames, passwords and the default recorder database are not affected. If a graph went blank after the upgrade, list `/config` for a second `.db` file, then either write the percent as `%25` or rename the file and the URL together — and check the new file is the one with rows in `states` before deleting anything.

## Related fixes

- [Home Assistant category](/categories/home-assistant/) — upgrades, ZHA and recorder problems across Home Assistant releases.
- [ConBee II Zigbee devices stop responding after Home Assistant 2026.10](/blog/home-assistant-conbee-ii-zigbee-devices-stop-responding-keepalive-fix/) — the other kind of 2026.10-to-2026.12 regression: an integration dependency, not the database.
- [Zigbee2MQTT Ember coordinator fix](/blog/home-assistant-zigbee2mqtt-ember-coordinator-fix/) — when a coordinator swap, not history retention, is what your logs are telling you.
