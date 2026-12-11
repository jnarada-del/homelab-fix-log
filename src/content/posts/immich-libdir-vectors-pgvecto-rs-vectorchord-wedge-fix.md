---
title: 'Immich v3 "could not access file $libdir/vectors": Fix the pgvecto.rs to VectorChord Wedge'
description: 'Fix Immich v3 "could not access file $libdir/vectors": why no official image ships both VectorChord 0.5.3 and pgvecto.rs, and the bridge that ends the wedge.'
pubDate: 2026-12-10
updatedDate: 2026-12-11
category: "Immich"
tags:
  - immich
  - postgresql
  - vectorchord
  - pgvecto-rs
  - docker
testedVersion: "Immich v3.4.2 (stable), v4.0.0-rc.1; ghcr.io/immich-app/postgres 14/16-vectorchord0.4.3 – 1.5.0"
heroImage: "/images/immich-libdir-vectors-pgvecto-rs-vectorchord-wedge-fix.jpg"
heroImageAlt: "Isometric illustration of a PostgreSQL database cylinder between a plugged-in mint-green extension module and an empty module slot, linked by a dashed line to a server rack"
faq:
  - q: "Do I still need pgvecto.rs installed after migrating to VectorChord?"
    a: "Only while the conversion is running. Immich 3.x rewrites both embedding columns from vectors.vector(N) to vector(N) inside its startup transaction, and that rewrite calls pgvecto.rs functions, so the library must be loadable until the reindex finishes. After the columns are converted and the new indexes exist, you can and should drop it: DROP EXTENSION IF EXISTS vectors CASCADE; DROP SCHEMA IF EXISTS vectors CASCADE; then move to a tag without pgvectors in its name. Immich 3.x only manages the vchord and vector extensions, so it will not do this last step for you."
  - q: "Can I just switch to the 16-vectorchord1.1.1-pgvector0.8.5 image?"
    a: "Not while your columns are still vectors.vector(512). That image has no vectors.so, so the first statement that has to read the old index definition or convert the column fails with could not access file \"$libdir/vectors\" (SQLSTATE 58P01) and the Immich api and microservices containers exit. And if your database is already on VectorChord 1.1.1, the pgvecto.rs-bearing tags refuse it in the other direction, because VectorChord cannot be downgraded: The database currently has VectorChord 1.1.1 activated, but the Postgres instance only has 0.4.3 available."
  - q: "Will reindexing delete my photos or my face clusters?"
    a: "No. The reindex only replaces the smart_search and face_search embedding columns and their indexes; files in UPLOAD_LOCATION and the asset, person and asset_face rows are untouched. What you lose is the work: every embedding is recomputed, which is minutes on a large library and the reason the log line says do not restart. Dropping the columns by hand instead of letting Immich convert them is what costs you the face clusters, because the faces then have to be detected and grouped again."
sources:
  - title: "Immich Docs — Upgrading (Migrating to VectorChord)"
    url: "https://docs.immich.app/install/upgrading/"
  - title: "Immich Docs — Pre-existing Postgres (Migrating from pgvecto.rs, standalone)"
    url: "https://docs.immich.app/administration/postgres-standalone/"
  - title: "Immich Docs — Environment Variables (DB_VECTOR_EXTENSION)"
    url: "https://docs.immich.app/install/environment-variables/"
  - title: "immich-app/base-images — postgres image config templates and Dockerfile"
    url: "https://github.com/immich-app/base-images/blob/main/postgres/Dockerfile"
  - title: "immich-app/immich Discussion #29984 — Immich v3 fails after pgvecto-rs to VectorChord migration, database still contains vectors.vector(512)"
    url: "https://github.com/immich-app/immich/discussions/29984"
  - title: "immich-app/immich Discussion #27809 — Issues with upgrading postgres"
    url: "https://github.com/immich-app/immich/discussions/27809"
  - title: "immich-app/immich — server/src/services/database.service.ts (v3.4.2)"
    url: "https://github.com/immich-app/immich/blob/v3.4.2/server/src/services/database.service.ts"
draft: false
---

**Short answer:** Immich 3.x dropped pgvecto.rs, but a database that once ran it still has `smart_search.embedding` and `face_search.embedding` declared as `vectors.vector(512)`, and PostgreSQL cannot even read those index definitions without the old `vectors.so`, so the server dies with `could not access file "$libdir/vectors"` (SQLSTATE **58P01**). The documented way out is a transition tag that ships **both** extensions — `ghcr.io/immich-app/postgres:14-vectorchord0.4.3-pgvectors0.2.0` — on which Immich rewrites the columns to `vector(N)` and rebuilds the indexes itself. That tag stops at VectorChord **0.4.3**, so if your database has already been activated on VectorChord **0.5.3 or newer**, no official image can boot it and you need a one-off bridge image that carries both libraries.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are in the hard case</strong> if <code>SELECT extname, extversion FROM pg_extension</code> shows <code>vchord 0.5.3</code> or newer <em>and</em> <code>vectors</code>, and <code>smart_search.embedding</code> is still <code>vectors.vector(512)</code>. <strong>You are in the easy case</strong> if <code>vectors</code> is installed but <code>vchord</code> is 0.4.3 or absent: the official transition tag boots, reindexes and finishes on its own. <strong>Not affected:</strong> databases created on any Immich 2.x release with the official compose file, because those were created after the switch and have used VectorChord from the start; <code>tensorchord/pgvecto-rs</code> belongs to Immich releases before 1.133. <strong>Different failures:</strong> a Postgres major mismatch, a volume that moved folders, or GPU containers have nothing to do with this error.</p>
</div>

**Verified against 2026-12-10:** the image contents below were read from the published OCI layers of `ghcr.io/immich-app/postgres` (194 tags listed today), the config templates in [immich-app/base-images](https://github.com/immich-app/base-images/blob/main/postgres/Dockerfile), and the v3.4.2 server source. Latest stable Immich at that date is **v3.4.2** (2026-11-18); **v4.0.0-rc.0** (2026-12-04) and **v4.0.0-rc.1** (2026-12-07) are pre-releases, and both still pin the same database image. No 0.5.3-or-newer tag ships pgvecto.rs.

## Pick the image from the state of your database

The error is not about the Immich version, it is about which of the two libraries the Postgres catalog still needs. Read your state, then take the row that matches.

| What `pg_extension` says | Column type of `embedding` | Image that boots it | What Immich does on start |
| :--- | :--- | :--- | :--- |
| `vectors` installed, `vchord` absent or ≤ 0.4.3 | `vectors.vector(512)` | `14-vectorchord0.4.3-pgvectors0.2.0` (compose default) | Version check passes, columns converted, `Reindexing`/`Reindexed clip_index`, then `face_index` |
| `vectors` installed, `vchord` **0.5.3 – 1.5.0** | `vectors.vector(512)` | **none** — bridge image (Path 2) | Nothing. 0.4.3 tags throw `invalidDowngrade`, newer tags throw `$libdir/vectors` |
| `vectors` installed, `vchord` ≥ 0.5.3 | already `vector(512)` | any matching `vchord` tag | Normal start; drop the leftover `vectors` extension yourself |
| no `vectors` at all | `vector(512)` or new install | `16-vectorchord0.5.3`, `16-vectorchord1.1.1`, `16-vectorchord1.5.0` | Normal start |

Two of those rows are the whole article. The rest of it is how each one fails and how to get out.

![Isometric illustration of a database cylinder and a module block jammed into one slot with an amber wedge forced between them](/images/immich-libdir-vectors-pgvecto-rs-vectorchord-wedge-fix-1.jpg)

## Every official tag, and the gap at 0.5.3

A tag name is the only trustworthy inventory: the image either contains `vectors.so` or it does not, and that decides whether your catalog can be read at all.

| Tag pattern | pgvecto.rs inside | VectorChord | Notes |
| :--- | :--- | :--- | :--- |
| `14-vectorchord0.4.3-pgvectors0.2.0` | yes (0.2.0) | 0.4.3 | The compose default of v3.4.2 and v4.0.0-rc.1, digest `sha256:bcf63357…` |
| `14-vectorchord0.4.3` | no | 0.4.3 | The lean tag the docs suggest after a successful migration |
| `16-vectorchord0.4.3-pgvector0.8.0-pgvectors0.3.0` | yes (0.3.0) | 0.4.3 | Highest pgvecto.rs version ever shipped; good bridge donor on PG16 |
| `16-vectorchord0.5.3-pgvector0.8.1` | no | 0.5.3 | First tag where a pgvecto.rs database is a dead end |
| `16-vectorchord1.1.1-pgvector0.8.5` | no | 1.1.1 | VectorChord 1.1.1 with pgvector 0.8.5 |
| `16`/`17`/`18`/`19-vectorchord1.5.0-pgvector0.8.7` | no | 1.5.0 | Newest line; PG 19 tags appeared 2026-12-03 |

Every tag whose name contains `pgvectors` stops at VectorChord **0.4.3**. There is no `0.5.3-pgvectors`, no `1.1.1-pgvectors`, and there never was — the pgvecto.rs packages simply stopped being added when VectorChord moved to 0.5.0. Immich's own docs make the same assumption when they say pgvecto.rs is only needed "during the migration", and the compose file reflects it: the migration image is the default, the lean image is the destination.

Check your own inventory instead of trusting a blog, including this one:

```bash
# 1. list every published tag, anonymously (no docker login needed)
TOKEN=$(curl -s "https://ghcr.io/token?scope=repository:immich-app/postgres:pull&service=ghcr.io" | sed -E 's/.*"token":"([^"]+)".*/\1/')
curl -s -H "Authorization: Bearer $TOKEN" "https://ghcr.io/v2/immich-app/postgres/tags/list?n=1000" \
  | tr ',' '\n' | grep pgvectors | sort
```

If the output ends at 0.4.3, the gap is real for you too.

![Isometric illustration of a shelf of identical database cylinders with one empty gap left in the middle of the row](/images/immich-libdir-vectors-pgvecto-rs-vectorchord-wedge-fix-2.jpg)

## The 30-second diagnosis that works while the library is missing

Run this before touching anything. It avoids every function that would need the old library, which is the point: `pg_indexes`, `format_type()` and `\d smart_search` all deparse an index or a column that references pgvecto.rs, and deparsing loads `vectors.so` — so on a wedged database **the diagnostic query itself can fail** with the very error you are chasing.

```sql
-- 1. which extensions exist, and at what version
SELECT extname, extversion FROM pg_extension ORDER BY extname;

-- 2. the two columns, without asking PostgreSQL to render the type
SELECT c.relname, a.attname, n.nspname AS type_schema, t.typname, a.atttypmod AS dim
FROM pg_attribute a
JOIN pg_class c     ON c.oid = a.attrelid
JOIN pg_type t      ON t.oid = a.atttypid
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE c.relname IN ('smart_search', 'face_search')
  AND a.attname = 'embedding' AND a.attnum > 0;

-- 3. the index access method, from the catalog (no deparse)
SELECT c.relname AS index_name, am.amname
FROM pg_index i
JOIN pg_class c ON c.oid = i.indexrelid
JOIN pg_am am   ON am.oid = c.relam
WHERE c.relname IN ('clip_index', 'face_index');
```

Read it like this: `type_schema = vectors` or `amname = vectors` means your catalog is still pinned to pgvecto.rs. `typname = vector` with `amname = vchordrq` means the migration is done and you are on a different problem.

![Isometric illustration of a database cylinder probed with a slim mint tool that reads a small network of nodes beside it](/images/immich-libdir-vectors-pgvecto-rs-vectorchord-wedge-fix-3.jpg)

<div class="callout callout-warning">
  <div class="callout-title">If step 2 works but <code>SELECT indexdef FROM pg_indexes</code> does not</div>
  <p>That combination is the fingerprint of this article. The catalog rows are readable, the deparser is not, because the index’s operator class lives in <code>vchord.so</code>’s predecessor. Drop the idea of repairing it from a container without pgvecto.rs — the repair needs the library you are missing.</p>
</div>

## Why the message names `$libdir/vectors`

`$libdir` is not a path you can set; it is how the extension’s control file spells its own library. Inside the pgvecto.rs image, `vectors.control` contains:

```text
default_version = '0.3.0'
module_pathname = '$libdir/vectors'
schema = vectors
```

Every function that pgvecto.rs created — the type input/output pair, the cast, the `vector_cos_ops` operator class — was stored with that literal string as its library. So the error is precise: **some catalog object still points at pgvecto.rs**, and the file it names no longer exists. An error that says `vectors.so` instead of `$libdir/vectors` means something different — a `shared_preload_libraries` entry — and mixing the two up sends people to the wrong fix.

Three catalog objects matter here:

- the column type `vectors.vector`, whose input/output functions live in that library;
- `clip_index` and `face_index`, whose operator class is `vectors.vector_cos_ops`;
- the implicit cast `CREATE CAST (vector AS real[])` that the migration depends on.

That cast is why a database cannot be repaired without the library. Converting the column means reading every stored vector through pgvecto.rs’s output routine, and the routine is in the missing file.

### What Immich actually runs on startup

Reading the v3.4.2 source makes the failure order predictable, and the order is what tells you which image will get further:

1. `getVectorExtension()` prefers `vchord`, then `vector`, from `pg_available_extensions` — i.e. from what the image ships.
2. It compares `default_version` (available) with `installed_version` (catalog). Newer available → `ALTER EXTENSION … UPDATE`; **older available → a hard stop**.
3. Then `reindexVectorsIfNeeded(['clip_index', 'face_index'])` runs `SELECT indexdef, indexname FROM pg_indexes WHERE indexname = ANY(...)`.
4. Any index whose definition does not contain `using vchordrq` goes to `reindexVectors()`, which in one transaction drops the index, runs `ALTER TABLE … ALTER COLUMN embedding SET DATA TYPE real[]`, then `SET DATA TYPE vector(<dim>)`, then creates the `vchordrq` index.

Step 2 and step 3 are the two jaws of the wedge. On `16-vectorchord0.4.3-pgvectors0.2.0` against a 0.5.3 database, step 2 stops with the server’s own message:

```text
The database currently has VectorChord 0.5.3 activated, but the Postgres instance only has 0.4.3 available.
This most likely means the extension was downgraded.
If VectorChord 0.5.3 is compatible with Immich, please ensure the Postgres instance has this available.
```

On `16-vectorchord0.5.3-pgvector0.8.1`, step 2 passes and step 3 fails:

```text
WARN [Microservices:DatabaseService] Could not run vector reindexing checks. If the extension was updated, please restart the Postgres instance. If you are upgrading directly from a version below 1.107.2, please upgrade to 1.107.2 first.
ERROR [Microservices:Worker] PostgresError: could not access file "$libdir/vectors": No such file or directory
```

The warn line is easy to misread as a permissions problem; it is emitted by a `catch` that immediately rethrows, which is why `microservices` and then `api` exit and the stack crash-loops.

## Path 1 — not wedged yet: the documented transition image

If `vchord` is absent or ≤ 0.4.3, you do not need a bridge, a config file, or SQL. The official image already preloads both libraries: its build patches the config template with `sed -i "s/vchord.so/vchord.so, vectors.so/"`, so `shared_preload_libraries` inside the container is `'vchord.so, vectors.so'` and `search_path` includes the `vectors` schema. That is also why the docs tell you to delete your old `command:` and `healthcheck:` blocks — they are inside the image now, with `max_wal_size = 5GB`, `shared_buffers = 512MB` and the SSD/HDD tuning selected by `DB_STORAGE_TYPE`.

1. **Back up the database** — `docker compose exec -T database pg_dumpall -U postgres > immich-$(date +%F).sql`, and copy `${DB_DATA_LOCATION}` while the stack is stopped.
2. **Change only the image line** in `docker-compose.yml` to `ghcr.io/immich-app/postgres:14-vectorchord0.4.3-pgvectors0.2.0`, matching your Postgres major and your old pgvecto.rs version if you deviated from pg14/pgvectors0.2.0 (for example `16-vectorchord0.4.3-pgvectors0.3.0`).
3. **Remove** the `command:`, `healthcheck:` and `shm_size` lines the old compose file carried, and add `shm_size: 128mb` as the docs show.
4. **Unset `DB_VECTOR_EXTENSION`.** It accepts only `vectorchord` or `pgvector`; leaving `pgvector` behind keeps Immich on pgvector and skips the migration you are trying to do.
5. **Start and wait.** `docker compose up -d`, then `docker compose logs -f immich_server`. `Reindexing clip_index (This may take a while, do not restart)` is normal and can sit there for a long time on a large library; the docs warn about exactly this.
6. **Move to the lean tag afterwards** — `14-vectorchord0.4.3` — once `Reindexed face_index` appears and search works.

## Path 2 — already wedged: a disposable bridge image

You need one image that has VectorChord 0.5.3 (so the version check passes) **and** `vectors.so` (so the catalog can be read and the columns converted). Build it from two official tags, copying only the library and its extension files. The paths below are the ones inside the published images on PostgreSQL 16.

```dockerfile
# Donor: the last tag family that still carries pgvecto.rs
FROM ghcr.io/immich-app/postgres:16-vectorchord0.4.3-pgvector0.8.0-pgvectors0.3.0 AS pgvectors

# Base: has the VectorChord version your database is already on
FROM ghcr.io/immich-app/postgres:16-vectorchord0.5.3-pgvector0.8.1

COPY --from=pgvectors /usr/lib/postgresql/16/lib/vectors.so /usr/lib/postgresql/16/lib/vectors.so
COPY --from=pgvectors /usr/share/postgresql/16/extension/vectors.control /usr/share/postgresql/16/extension/
COPY --from=pgvectors /usr/share/postgresql/16/extension/vectors--*.sql /usr/share/postgresql/16/extension/

# Fail the build loudly if a path ever moves
RUN set -eux; \
    test -f /usr/lib/postgresql/16/lib/vectors.so; \
    test -f /usr/lib/postgresql/16/lib/vchord.so; \
    ls /usr/share/postgresql/16/extension/vectors*

# The base image preloads only vchord.so; add the second library to the template it copies at start
RUN sed -i "s/vchord.so/vchord.so, vectors.so/" /var/postgresql-conf-tpl/postgresql.*.conf && \
    sed -i "s/, public/, public, vectors/" /var/postgresql-conf-tpl/postgresql.*.conf
```

Build it with `docker compose build database` after pointing `database.image` at `immich-bridge:16-vchord0.5.3-pgvectors`, or with plain `docker build -t immich-bridge:16-vchord0.5.3-pgvectors .`.

<div class="callout callout-info">
  <div class="callout-title">Why the <code>sed</code> line is there at all</div>
  <p>The image builds <code>/etc/postgresql/postgresql.conf</code> at container start by copying a template, and the non-pgvectors template hardcodes <code>shared_preload_libraries = 'vchord.so'</code>. Loading both is mandatory: without <code>vectors.so</code> the columns cannot be read, and without <code>vchord.so</code> the server refuses with <code>vchord must be loaded via shared_preload_libraries.</code> If you prefer not to rebuild, the same template ends with <code>include_if_exists '&lt;PGDATA&gt;/postgresql.override.conf'</code>, so a file at <code>/var/lib/postgresql/data/postgresql.override.conf</code> containing <code>shared_preload_libraries = 'vchord.so, vectors.so'</code> wins over the line above it.</p>
</div>

![Isometric illustration of two database cylinders on separate platforms joined by a white bridge block carrying a mint module](/images/immich-libdir-vectors-pgvecto-rs-vectorchord-wedge-fix-4.jpg)

### The sequence

1. **Cold backup first.** Stop the stack, copy `${DB_DATA_LOCATION}` somewhere else, and keep a `pg_dumpall` too. Everything below is recoverable from that copy in minutes; nothing below is recoverable without it.
2. **Swap only the database image.** Immich stays on the same version, the same data directory, the same `DB_` variables.
3. **Boot the database alone** and confirm the end result before Immich touches it:

```bash
# 1. both libraries must be listed, in this order
docker compose exec -T database psql -U postgres -d immich -c "SHOW shared_preload_libraries;"
# expect: vchord.so, vectors.so

# 2. the old type must be readable again (this failed before)
docker compose exec -T database psql -U postgres -d immich \
  -c "SELECT extname, extversion FROM pg_extension WHERE extname IN ('vchord','vector','vectors');"
```

4. **Start Immich** with `docker compose up -d` and watch `immich_server`. You want `Reindexing clip_index (This may take a while, do not restart)`, then `Reindexed clip_index`, then the same pair for `face_index`. The conversion is one transaction per index; interrupt it and it rolls back, which is safe but returns you to the start.
5. **Verify before you drop anything:**

```sql
SELECT n.nspname AS type_schema, t.typname, a.atttypmod AS dim
FROM pg_attribute a
JOIN pg_class c ON c.oid = a.attrelid
JOIN pg_type t ON t.oid = a.atttypid
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE c.relname IN ('smart_search','face_search') AND a.attname = 'embedding' AND a.attnum > 0;
-- expect: public | vector | 512  (twice)
```

6. **Drop pgvecto.rs** while the bridge is still running, so the library is present for anything that turns out to depend on it:

```sql
DROP EXTENSION IF EXISTS vectors CASCADE;
DROP SCHEMA    IF EXISTS vectors CASCADE;
```

7. **Cut over and throw the bridge away.** Change `database.image` back to an official tag — `16-vectorchord0.5.3-pgvector0.8.1`, or `16-vectorchord1.5.0-pgvector0.8.7` for the newest line — `docker compose up -d`, and delete the bridge image. Nothing about it should survive in your compose file.

With ~35,000 assets and ~51,000 faces, one report in [discussion #29984](https://github.com/immich-app/immich/discussions/29984) describes this as the only route that got out, and it matches the source: both jaws close on every official tag.

## Separate Postgres server? The same two paths, in SQL

If Postgres is not the compose container, the [standalone docs](https://docs.immich.app/administration/postgres-standalone/) give the equivalent procedure, and it is worth knowing that Immich’s own startup code performs exactly this SQL when it can:

- **Both libraries installable:** `shared_preload_libraries = 'vchord.so, vectors.so'` in `postgresql.conf`, restart, `CREATE EXTENSION vchord CASCADE` as superuser if needed, start Immich, wait for both `Reindexed` lines, then `DROP EXTENSION vectors; DROP SCHEMA vectors;`, remove `vectors.so` from the preload list, restart, and uninstall the pgvecto.rs package — **keeping pgvector**, because `vchord.control` declares `requires = 'vector'`.
- **Only one at a time:** record `atttypmod` from `smart_search.embedding`, `DROP INDEX IF EXISTS clip_index; DROP INDEX IF EXISTS face_index;`, `ALTER TABLE … SET DATA TYPE real[]` on both tables, then `CREATE EXTENSION IF NOT EXISTS vchord CASCADE;` and set the columns back to `vector(<dim>)` and `vector(512)`. This route is only available while pgvecto.rs is still installed — that is the whole point of the order.

Both routes rely on the implicit `CREATE CAST (vector AS real[])` that pgvecto.rs installs, which is also why they cannot be run from an image without it.

## Traps that cost people hours

| Attempt | Result |
| :--- | :--- |
| **Dropping the columns by hand** (`ALTER TABLE … DROP COLUMN embedding`) | Works only with the library present, and it destroys the embeddings: Smart Search must be regenerated and faces re-detected/re-clustered. Immich’s reindex does the same conversion without losing the rows it can keep. |
| **`ALTER SYSTEM SET shared_preload_libraries = 'vchord.so, vectors.so'`** | Reported by more than one user in #29984 to end as a single filename, failing with `could not access file "vchord.so, vectors.so"`. Whatever the cause on your build, check the result with `SHOW shared_preload_libraries;` and fall back to writing the line in a config file or the override file above. |
| **Swapping to plain `postgres:16`** | No `vchord`, no `vectors`: Immich exits with `Error: No vector extension found. Available extensions: vchord, vector`. |
| **`DB_VECTOR_EXTENSION=pgvector` left in `.env`** | Only `vectorchord` and `pgvector` are accepted, and the override wins over auto-detection, so the migration silently never happens. |
| **Pinning `IMMICH_VERSION` below v3 on the new image** | Harmless for the database but useless for the fix; and once VectorChord is in use, Immich must not be downgraded below 1.133.0 at all. |
| **Killing the stack during `Reindexing face_index`** | The transaction rolls back and the next start begins again. Safe, but on a large library the minutes are gone. |
| **Using a third-party prebuilt bridge and forgetting it** | There is one published (`nicotbsolutions/immich-postgres:16-vchord0.5.3-with-pgvectors`, amd64 only). It is a maintenance image, not a destination: repoint to an official tag as soon as the drop succeeds. |

## What a successful run looks like

```text
[Migration] Creating vchord extension
[DatabaseService] Reindexing clip_index (This may take a while, do not restart)
[DatabaseService] Reindexed clip_index
[DatabaseService] Reindexing face_index (This may take a while, do not restart)
[DatabaseService] Reindexed face_index
[Nest] LOG [Bootstrap] Immich Server is listening on http://[::]:2283
```

If you see `Reindexed` twice and no `58P01` after it, the database no longer needs pgvecto.rs. If the log stops at `Reindexing clip_index` for a long time on a large library, that is the documented behaviour, not a hang — the docs specifically say to give it time.

![Isometric illustration of mint index tiles being re-sorted from a loose pile into neat columns above a database cylinder](/images/immich-libdir-vectors-pgvecto-rs-vectorchord-wedge-fix-5.jpg)

## Rollback

- **The copy of `${DB_DATA_LOCATION}`** is the rollback. Stop the stack, put the folder back, and point `database.image` at whatever tag was running before. Photos in `UPLOAD_LOCATION` were never part of this.
- **`pg_dumpall` is the second copy**, and it needs superuser — the docs note that automated backups already require it, so if it worked before, it works now.
- **Downgrading Immich is not supported**, and after VectorChord it is forbidden below 1.133.0. Restore the database, do not try to install an older server over a migrated schema.
- **Do not restore a newer Postgres major into an older one.** If you moved from PG14 to PG16 for the newer VectorChord tags, an old data directory is the only way back.
- **After the cutover**, keep the bridge image out of the compose file. If it stays pinned by accident, you will be running an unsupported image with an obsolete extension forever.

![Isometric illustration of a clear snapshot cube lifted off a database cylinder stack and a curved mint return arrow looping back to it](/images/immich-libdir-vectors-pgvecto-rs-vectorchord-wedge-fix-6.jpg)

## Frequently asked questions

### Do I still need pgvecto.rs installed after migrating to VectorChord?

Only while the conversion is running. Immich 3.x rewrites both embedding columns from `vectors.vector(N)` to `vector(N)` inside its startup transaction, and that rewrite calls pgvecto.rs functions, so the library must be loadable until the reindex finishes. After the columns are converted and the new indexes exist, drop it — `DROP EXTENSION IF EXISTS vectors CASCADE; DROP SCHEMA IF EXISTS vectors CASCADE;` — and move to a tag without `pgvectors` in its name. Immich 3.x only manages `vchord` and `vector`, so it will not do that last step for you.

### Can I just switch to the `16-vectorchord1.1.1-pgvector0.8.5` image?

Not while your columns are still `vectors.vector(512)`. That image has no `vectors.so`, so the first statement that has to read the old index definition or convert the column fails with `could not access file "$libdir/vectors"` (SQLSTATE 58P01), and the `api` and `microservices` containers exit. And if your database is *already* on VectorChord 1.1.1, the pgvecto.rs-bearing tags refuse it in the other direction, because VectorChord cannot be downgraded: "The database currently has VectorChord 1.1.1 activated, but the Postgres instance only has 0.4.3 available", because VectorChord cannot be downgraded.

### Will reindexing delete my photos or my face clusters?

No. The reindex replaces only the `smart_search` and `face_search` embedding columns and their indexes; files in `UPLOAD_LOCATION` and the `asset`, `person` and `asset_face` rows are untouched. What you spend is compute: every embedding is recomputed, which is why the log line says *do not restart*. Dropping the columns by hand instead of letting Immich convert them is what costs you the face clusters, because the faces then have to be detected and grouped again.

## Related fixes

- [Immich external library permission denied: photos not showing](/blog/immich-external-library-permission-denied-photos-not-showing/) — the other failure that looks like "Immich lost my library", but has nothing to do with Postgres.
- [Fix Immich PostgreSQL crash loop during a Docker Compose upgrade](/blog/immich-upgrade-pgvecto-rs-migration-fix/) — the older image-swap failure, written for the pre-VectorChord era; read it if your `PG_VERSION` and image tag disagree.
- More Immich and Postgres fixes are collected under [the Immich category](/categories/immich/).
