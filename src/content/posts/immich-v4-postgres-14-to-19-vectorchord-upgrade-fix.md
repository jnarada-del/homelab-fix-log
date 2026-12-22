---
title: 'Immich v4.0.0 PostgreSQL 14 to 19 Upgrade Fixes: vectors Missing, VectorChord 0.3, 19.tmp Permissions'
description: 'Fix Immich v4.0 Postgres 14 to 19 upgrade errors: missing "vectors" in pg_upgrade, VectorChord 0.3 residual_quantization crash, 19.tmp permissions, sha pin.'
pubDate: 2026-12-22
updatedDate: 2026-12-22
category: "Immich"
tags:
  - immich
  - postgresql
  - vectorchord
  - docker
  - troubleshooting
testedVersion: "Immich v4.0.0 – v4.0.1 (2026-12-18 – 2026-12-21); ghcr.io/immich-app/postgres 14-vectorchord0.3.0-pgvectors0.2.0, 14-vectorchord0.4.3-pgvectors0.2.0, 19-vectorchord1.5.0-upgrade; PostgreSQL 14 → 19"
heroImage: "/images/immich-v4-postgres-14-to-19-vectorchord-upgrade-fix.jpg"
heroImageAlt: "Isometric illustration of a brushed silver server tower, a tall silver database cylinder and a translucent mint glass cube grid on a white slab, with a conveyor of mint glass cubes passing through a glowing amber ring gate"
faq:
  - q: "Why does the Immich v4 Postgres 19 upgrade fail with could not load library \"vectors\"?"
    a: >-
      The 19-vectorchord1.5.0-upgrade image carries VectorChord and pgvector but not pgvecto.rs, so any database in the old cluster that still has the legacy vectors extension makes pg_upgrade stop at Checking for presence of required libraries. The pre-fix upgrade script only dropped vchord, and the old cluster could still start with shared_preload_libraries naming vectors.so. Issue #34216 shows vectors left in the postgres database even though the immich database had already migrated. base-images PR #430 (merged 2026-12-18) now starts the old cluster with shared_preload_libraries=vchord.so, drops vectors and vchord from every connectable database, and strips vectors from the copied postgresql.conf in the new cluster. Pull the image again after removing any @sha256 pin, or on the old image run ALTER SYSTEM SET shared_preload_libraries = 'vchord.so', drop vectors only in databases that no longer use it, and retry.
  - q: "Why does Immich v4.0.0 crash with residual_quantization can be enabled only if distance type is L2?"
    a: >-
      Immich v4.0 rebuilds clip_index with halfvec_cosine_ops and residual_quantization = true (PR #33836), and VectorChord 0.3.0 only allows residual quantization for L2 distance; the restriction was lifted in 0.4.0. The v4.0.0 server still checked VECTORCHORD_VERSION_RANGE = '>=0.3 <2', so the version gate passed and index creation failed with PostgresError: error while validating options: residual_quantization can be enabled only if distance type is L2, leaving immich-server in a crash loop. PR #34271 raised the minimum to >=0.4 <2 and shipped in v4.0.1 (2026-12-21). Move the database image to ghcr.io/immich-app/postgres:14-vectorchord0.4.3-pgvectors0.2.0 on v3.4.3 so the extension updates and reindexes, then upgrade to v4; since the reindex runs before migrations, pinning the server back to v3.4.3 recovers without a restore.
  - q: "How do I fix 19.tmp has invalid permissions during the Immich Postgres upgrade?"
    a: >-
      The install-new-cluster step runs initdb, which accepts only data directory permissions of u=rwx (0700) or u=rwx,g=rx (0750) and refuses /var/lib/postgresql/data/19.tmp with FATAL: data directory "/var/lib/postgresql/data/19.tmp" has invalid permissions otherwise. In issue #34252 an Immich maintainer traced the same failure on his own TrueNAS host to the ZFS dataset's ACL type being set to SMB/NFSv4 and fixed it by changing the dataset's ACL type to POSIX; this is a host filesystem setting, not an Immich bug, and the issue was closed on that basis. Reporters also fixed it by running chmod 750 on the postgres dataset directory. One TrueNAS 25.10.9 report still failed after switching to POSIX and setting 0700, so verify the directory's owner and mode from inside the container as well.
sources:
  - title: "immich-app/immich Issue #34216 — Upgrading database image failing (could not load library \"vectors\")"
    url: "https://github.com/immich-app/immich/issues/34216"
  - title: "immich-app/immich Issue #34313 — v4.0.0 fails to start on VectorChord 0.3.0: residual_quantization can be enabled only if distance type is L2"
    url: "https://github.com/immich-app/immich/issues/34313"
  - title: "immich-app/immich Issue #34252 — Postgres 14 to 19 Upgrade - data directory has invalid permissions"
    url: "https://github.com/immich-app/immich/issues/34252"
  - title: "immich-app/immich PR #34271 — chore(server)!: raise vchord minimum (merged 2026-12-21)"
    url: "https://github.com/immich-app/immich/pull/34271"
  - title: "immich-app/immich PR #33836 — feat(server): memory-efficient vector indexing (merged 2026-12-04)"
    url: "https://github.com/immich-app/immich/pull/33836"
  - title: "immich-app/base-images PR #430 — fix: drop pgvecto.rs from old cluster (merged 2026-12-18)"
    url: "https://github.com/immich-app/base-images/pull/430"
  - title: "immich-app/base-images — postgres/major-upgrade.sh (current main)"
    url: "https://github.com/immich-app/base-images/blob/main/postgres/major-upgrade.sh"
  - title: "immich-app/base-images — postgres/immich-docker-entrypoint.sh (filesystem guard)"
    url: "https://github.com/immich-app/base-images/blob/main/postgres/immich-docker-entrypoint.sh"
  - title: "Immich blog — Migrating to v4 (December 17, 2026)"
    url: "https://immich.app/blog/v4-migration"
  - title: "Immich v4.0.0 release (published 2026-12-18)"
    url: "https://github.com/immich-app/immich/releases/tag/v4.0.0"
  - title: "Immich v4.0.1 release (published 2026-12-21)"
    url: "https://github.com/immich-app/immich/releases/tag/v4.0.1"
  - title: "immich-app/immich — server/src/utils/database.ts at v4.0.0 (vectorIndexQuery, clip_index DDL)"
    url: "https://github.com/immich-app/immich/blob/v4.0.0/server/src/utils/database.ts"
  - title: "immich-app/immich — server/src/constants.ts at v4.0.0 (VECTORCHORD_VERSION_RANGE = '>=0.3 <2')"
    url: "https://github.com/immich-app/immich/blob/v4.0.0/server/src/constants.ts"
  - title: "Immich documentation — Pre-existing Postgres (current accepted VectorChord range >= 0.4, < 2)"
    url: "https://docs.immich.app/administration/postgres-standalone/"
draft: false
---

**Short answer:** Immich **v4.0.0** (published 2026-12-18) makes PostgreSQL 19 the default and the `-upgrade` database image the recommended migration, and three separate faults hit that upgrade in the days after: `pg_upgrade` fails with `could not load library "vectors"` when a pgvecto.rs leftover remains in another database (#34216, fixed in the upgrade image by base-images PR #430), servers on VectorChord 0.3.0 crash-loop with `residual_quantization can be enabled only if distance type is L2` (#34313, fixed by PR #34271 in **v4.0.1**), and `19.tmp has invalid permissions` is a host ZFS ACL issue (#34252). Before retrying, remove the old `@sha256:0ea64a51…` pin from `19-vectorchord1.5.0-upgrade` so `docker compose pull` actually fetches the fixed image, and never run `DROP EXTENSION ... vectors ... CASCADE` blind. The migration guide also adds a `./cache:/cache` mount for `immich-server`, and a clean 0.4.3-or-newer database image reaches PostgreSQL 19 without hitting any of these branches.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if you are upgrading to Immich v4.0.0 with a database image older than VectorChord 0.4 — for example <code>ghcr.io/immich-app/postgres:14-vectorchord0.3.0-pgvectors0.2.0</code> — or if your PostgreSQL 14 cluster has any pgvecto.rs history: the legacy <code>vectors</code> extension in any database (often <code>postgres</code>), <code>probin</code> entries that still point at <code>vectors</code>, or <code>shared_preload_libraries</code> naming <code>vectors.so</code>. You are also exposed if your database volume lives on a TrueNAS/ZFS dataset whose ACL type is SMB/NFSv4, or if you copied the <code>19-vectorchord1.5.0-upgrade@sha256:0ea64a51…</code> line from the original v4.0.0 release notes. <strong>Also exposed, silently:</strong> anyone who ran <code>docker compose pull</code> with that digest still in <code>docker-compose.yml</code> — the pull "succeeds" against the pre-fix digest; anyone whose <code>immich</code> database migrated to VectorChord long ago but whose other databases did not; and anyone whose v3-to-v4 update merged the server bump and the Postgres 19 swap into one restart without checking the database image first. <strong>Not this problem:</strong> the v3 server crash loop <code>could not access file "$libdir/vectors"</code>, which is the library missing while the server loads old pgvecto.rs indexes (<a href="/blog/immich-libdir-vectors-pgvecto-rs-vectorchord-wedge-fix/">the pgvecto.rs to VectorChord wedge post</a>); <code>FATAL: database files are incompatible with server</code> from swapping to a plain tag without <code>-upgrade</code> (<a href="/blog/immich-postgres-major-upgrade-tag/">the -upgrade tag post</a>); smart search model download failures after the v4 ML revision change (<a href="/blog/immich-smart-search-model-download-failed/">the Failed to load model post</a>); and external-library permission errors (<a href="/blog/immich-external-library-permission-denied-photos-not-showing/">the external library permission post</a>).</p>
</div>

**Verified against Immich v4.0.1 (2026-12-22):** Immich **v4.0.0** was published 2026-12-18T14:12:14Z and **v4.0.1** on 2026-12-21T18:21:58Z. Issues: #34216 opened 2026-12-18, closed the same day (2026-12-18T21:45:50Z); #34252 opened 2026-12-19, closed 2026-12-21T13:09:12Z as not an Immich issue; #34313 opened 2026-12-20, closed 2026-12-21T12:54:20Z. PRs: base-images #430 merged 2026-12-18T21:45:49Z; immich #34271 merged 2026-12-21T12:07:44Z (`a2301204…`); immich #33836 merged 2026-12-04T11:17:01Z. `server/src/utils/database.ts` and `server/src/constants.ts` were read at tag `v4.0.0` and `main`. GHCR digests were queried on 2026-12-22: `19-vectorchord1.5.0-upgrade` is now `sha256:2f889bba4bae8f4dea738d6211339cd062a9ff59793d8eeafc820e2874c4d5ed`, while the digest pinned in the original v4.0.0 release note was `sha256:0ea64a51f0357fe92ddcc1883c5a84787de27624000d0557c781bff3fad46e1e`. The migration guide is dated December 17, 2026.

## Which branch is your upgrade stuck in?

Four layers, four different fixes. Match the exact log line first; the branch sections below each give the cause, the recovery commands and the rollback limit.

| Symptom / exact log | Layer | Why it happens | Primary fix |
| :--- | :--- | :--- | :--- |
| `[major-upgrade] LOG: Transferring 14 -> 19`, then `Checking for presence of required libraries fatal`, `loadable_libraries.txt`: `could not load library "vectors": ERROR: could not access file "vectors": No such file or directory` / `In database: immich` | `pg_upgrade` library check on the old cluster | The 19 image ships VectorChord and pgvector but no pgvecto.rs. The pre-fix script only dropped `vchord`, left the old cluster's `shared_preload_libraries` pointing at `vectors.so`, and did not remove `vectors` from other databases such as `postgres` (#34216) | Remove any `@sha256:…` pin so `docker compose pull` fetches the fixed `19-vectorchord1.5.0-upgrade` image (base-images PR #430). On the old image: `ALTER SYSTEM SET shared_preload_libraries = 'vchord.so';`, `DROP EXTENSION IF EXISTS vectors RESTRICT;` in the database that still has it, then retry |
| `immich-server` crash-loops right after the v4.0.0 update: `PostgresError: error while validating options: residual_quantization can be enabled only if distance type is L2` | Server startup vector index rebuild (`clip_index`) vs VectorChord version | v4 recreates `clip_index` with `halfvec_cosine_ops` and `residual_quantization = true`; VectorChord 0.3.0 allows residual quantization only with L2 distance (0.4.0+ removes that limit). The v4.0.0 gate was `VECTORCHORD_VERSION_RANGE = '>=0.3 <2'`, so 0.3.0 passed the check and failed at index creation (#34313) | On **v3.4.3**, change the database image to `14-vectorchord0.4.3-pgvectors0.2.0`; it updates the extension to 0.4.3 and reindexes, then upgrade the server to v4. Or follow v4.0.1's note and move the database image straight to `19-vectorchord1.5.0-upgrade` (v4.0.1 raises the gate to `>=0.4 <2`) |
| `FATAL: data directory "/var/lib/postgresql/data/19.tmp" has invalid permissions` / `DETAIL: Permissions should be u=rwx (0700) or u=rwx,g=rx (0750).` / `initdb: removing data directory "/var/lib/postgresql/data/19.tmp"` | Host filesystem and ACL on `DB_DATA_LOCATION` (TrueNAS ZFS etc.) | `initdb` for the staged cluster enforces 0700/0750 on `$NEW_CLUSTER.tmp`. On a ZFS dataset whose ACL type is SMB/NFSv4 the directory fails that check even when the host path looks 700; the Immich maintainer hit it himself and switched the dataset ACL type to POSIX (#34252) | Set the dataset's ACL type to POSIX (TrueNAS); reporters also fixed it with `chmod 750` on the postgres dataset directory. If it still fails after POSIX + 0700, check the directory's owner and mode from inside the container |
| `docker compose pull` says it succeeded, yet the `vectors` failure repeats — the image line still reads `19-vectorchord1.5.0-upgrade@sha256:0ea64a51…`; after upgrading, `immich-server` has no `/cache` mount | Compose image reference and container volumes | The original v4.0.0 release note pinned the upgrade image by digest; the fix (#430) is published under the rolling tag, so a pinned compose file keeps the old script. The v4 migration guide also recommends mounting `/cache` inside `immich_server` now | Delete the `@sha256:…` suffix from the `-upgrade` line before pulling. Add `- ./cache:/cache` to `immich-server` on fast local storage (ideally a local SSD) |

Read the table as a branch, not a menu: a `loadable_libraries.txt` line is row 1; a server crash loop with `residual_quantization` is row 2; a `19.tmp` permission fatal before any transfer is row 3; and a fix that "did not land" after a pull, or a missing cache mount, is row 4.

![Isometric illustration of four white dioramas: a silver database cylinder moving to a taller plinth while a glass capsule stays in an amber tray, a mint glass cube grid cracked by an amber spark inside a silver ring, a silver folder cube wrapped in an amber chain lock, and a silver padlock with an arm pulling its amber pin free beside a mint glass cache cube on a fast rail](/images/immich-v4-postgres-14-to-19-vectorchord-upgrade-fix-1.jpg)

## What v4.0.0 changed in the database path

Immich v4.0.0 "officially migrat[es] to PostgreSQL 19; while this is not required just yet, we do recommend that you upgrade for the improvements it brings", and the project plans to deprecate support for Postgres versions below 18 in v5. The migration guide's entire compose change is a one-line database image swap and it states the upgrade was tested with PostgreSQL 14, 15, 16, 17 and 18:

```diff
  database:
    container_name: immich_postgres
-   image: ghcr.io/immich-app/postgres:14-vectorchord0.4.3-pgvectors0.2.0@sha256:bcf63357191b76a916ae5eb93464d65c07511da41e3bf7a8416db519b40b1c23
+   image: ghcr.io/immich-app/postgres:19-vectorchord1.5.0-upgrade
    environment:
      POSTGRES_PASSWORD: ${DB_PASSWORD}
      POSTGRES_USER: ${DB_USERNAME}
      POSTGRES_DB: ${DB_DATABASE_NAME}
      POSTGRES_INITDB_ARGS: '--data-checksums'
```

The guide says to bring down Immich and Postgres first, and warns that while upgrading the database restarts, which "can result in your Immich server showing intermittent connection issues". After the upgrade you may switch to the same tag without `-upgrade` (`19-vectorchord1.5.0`) to save space, but the guide calls running the `-upgrade` image "perfectly fine". Fresh v4.0.0 installs already ship `ghcr.io/immich-app/postgres:19-vectorchord1.5.0@sha256:863f1c5e…` in the stock compose file, so only upgrade hosts see the migrator. The server bump is separate: set `IMMICH_VERSION=v4` in `.env`, then `docker compose pull && docker compose up -d`.

The mechanics of the `-upgrade` image itself — `pg_upgrade --copy-file-range`, `PGDATAOLD`, the `.bak` archive, free-space needs and the log line that carries the rollback command — are covered in [Immich Postgres 14 → 16/18/19: the -upgrade Tag](/blog/immich-postgres-major-upgrade-tag/). This post is what went wrong *around* that image in the first five days of v4.0.0.

## Branch 1 — `pg_upgrade` stops at `could not load library "vectors"` (#34216)

Issue #34216 (`Upgrading database image failing`, opened 2026-12-18) shows the upgrade aborting in the consistency-check phase, before the new cluster is committed:

```text
immich_postgres  | [major-upgrade] LOG:  Upgrading PostgreSQL 14 -> 19
immich_postgres  | [major-upgrade] LOG:  Initializing the new cluster
immich_postgres  | [major-upgrade] LOG:  Dropping the vchord extension
immich_postgres  | NOTICE:  extension "vchord" does not exist, skipping
immich_postgres  | [major-upgrade] LOG:  Transferring 14 -> 19
immich_postgres  | Performing Consistency Checks
immich_postgres  | -----------------------------
...
immich_postgres  | Checking for presence of required libraries                   fatal
immich_postgres  |
immich_postgres  | Your installation references loadable libraries that are missing from the
immich_postgres  | new installation.  You can add these libraries to the new installation,
immich_postgres  | or remove the functions using them from the old installation.  A list of
immich_postgres  | problem libraries is in the file:
immich_postgres  |     /var/lib/postgresql/data/19.tmp/pg_upgrade_output.d/20261218T144037.552/loadable_libraries.txt
immich_postgres  | Failure, exiting
immich_postgres  | ==> /var/lib/postgresql/data/19.tmp/pg_upgrade_output.d/20261218T144037.552/loadable_libraries.txt <==
immich_postgres  | could not load library "vectors": ERROR:  could not access file "vectors": No such file or directory
immich_postgres  | In database: immich
```

Reporters in the same thread came from the stock `14-vectorchord0.4.3-pgvectors0.2.0` image (and from Immich 3.4.2 and 3.4.3) to `19-vectorchord1.5.0-upgrade` and hit the identical line. The cause is not the `immich` database alone. One commenter listed both leftovers on his host:

1. `shared_preload_libraries` still referenced `vectors.so` in `postgresql.conf`.
2. The legacy `vectors` extension was still installed in the `postgres` database, "even though it was no longer installed in the immich database".

The 19 image carries VectorChord and pgvector only — it has no `vectors.so` — so `pg_upgrade`'s library check finds any function still pointing at the pgvecto.rs library and stops. That is why the failure text names the library rather than the database you think you migrated.

**The official fix: pull the rebuilt image (base-images PR #430).** Mertalev opened base-images PR #430 (`fix: drop pgvecto.rs from old cluster`) on 2026-12-18 at 20:21 UTC and merged it at 21:45 UTC; his comment in #34216 two minutes later reads: "This should be fixed with the latest image, which you can get with `docker compose pull`". The current `major-upgrade.sh` does four things the pre-fix script did not:

- starts the old cluster with `-c shared_preload_libraries=vchord.so`, so the old cluster no longer loads `vectors.so` for the drop step;
- reads `SELECT datname FROM pg_database WHERE datallowconn` and, for **every** connectable database, runs `DROP EXTENSION IF EXISTS vectors` first and `DROP EXTENSION IF EXISTS vchord CASCADE` second (with `ON_ERROR_STOP=1`), logging `Dropping the vchord and pgvecto.rs extensions`;
- adds `--old-options "-c shared_preload_libraries=vchord.so"` to the `pg_upgrade` invocation;
- after copying the config files, runs `sed -i '/^\s*shared_preload_libraries.*vectors/d' "$STAGED_CLUSTER"/postgresql*.conf` so no `vectors` preload line reaches the new cluster (`# ensure no vectors preload`).

If a database genuinely still needs pgvecto.rs, the script now aborts with an explanation and tells you the only remaining option, at your risk: start the previous image and run `DROP EXTENSION IF EXISTS vectors CASCADE;` on that database — "This deletes the embeddings in '<database>' associated with pgvecto.rs." That is the line not to run without reading the next paragraph.

**The trap on top: the original release note pinned the old image.** The first version of the v4.0.0 release notes pointed at `ghcr.io/immich-app/postgres:19-vectorchord1.5.0-upgrade@sha256:0ea64a51f0357fe92ddcc1883c5a84787de27624000d0557c781bff3fad46e1e`. Because `@sha256:` in compose pins the digest, `docker compose pull` cannot fetch the rebuilt image while that suffix is present. A commenter on #34216 spelled it out the next day: "For those that have already followed the original release notes, which specified the `postgres:19-vectorchord1.5.0-upgrade` image with a sha256 hash: note that you need to remove this hash before running `docker compose pull`, as shown in the updated release notes." The updated release notes and the migration guide show the plain tag. The rolling tag's digest on 2026-12-22 is `sha256:2f889bba4bae8f4dea738d6211339cd062a9ff59793d8eeafc820e2874c4d5ed`, different from the pinned `0ea64a51…`.

**Manual recovery on the pre-fix image (or if `pull` is not an option).** The workaround that several reporters verified, starting from the failed state:

```bash
# 1. Put the database service back on its previous image (for example 14-vectorchord0.4.3-pgvectors0.2.0)
#    and start only that service. The failed pg_upgrade never moved the old cluster; 19.tmp is
#    deleted by the script on the next start, so this is a safe retry state.
docker compose stop immich-server
# edit docker-compose.yml: database image back to the previous tag (keep its @sha256 if you had one)
docker compose up -d database

# 2. Back up the old cluster before editing any setting or extension
docker exec -t immich_postgres pg_dumpall -U postgres | gzip > immich-pre-v4-fix.sql.gz
ls -lh immich-pre-v4-fix.sql.gz

# 3. List extensions and pgvecto.rs functions in every connectable database
for DB in $(docker exec immich_postgres psql -U postgres -d postgres -Atc \
  "SELECT datname FROM pg_database WHERE datallowconn;"); do
  echo "===== $DB ====="
  docker exec immich_postgres psql -U postgres -d "$DB" \
    -c "SELECT extname, extversion FROM pg_extension;" \
    -c "SELECT DISTINCT probin FROM pg_proc WHERE probin LIKE '%vectors%';"
done

# 4. Make the old cluster preload only vchord (keep any other libraries you rely on after vchord.so)
docker exec immich_postgres psql -U postgres -d immich \
  -c "ALTER SYSTEM SET shared_preload_libraries = 'vchord.so';"

# 5. Drop vectors ONLY in a database where it is unused or the VectorChord migration is already done
docker exec immich_postgres psql -U postgres -d postgres \
  -c "DROP EXTENSION IF EXISTS vectors RESTRICT;"

# 6. Switch the database image back to 19-vectorchord1.5.0-upgrade (no @sha256 suffix) and start it
docker compose up -d database
docker compose logs -f database
```

A successful retry ends with:

```text
[major-upgrade] LOG:  Committing the new cluster
[major-upgrade] LOG:  Major upgrade 14 -> 19 complete
LOG:  starting PostgreSQL 19.0
LOG:  database system is ready to accept connections
```

Two cautions from the thread: **do not blindly use `CASCADE`** — if `vectors` is still installed in the `immich` database, verify the VectorChord migration has completed before removing it, because `CASCADE` deletes everything that depends on `vectors`, including the embeddings. And `ALTER SYSTEM SET shared_preload_libraries = 'vchord.so';` replaces the whole list; if your host also uses `pg_stat_statements`, `auto_explain` or similar, include them: `'vchord.so, pg_stat_statements'`. Reporters RealOrangeOne and zsaat14 dropped `vectors` from the `immich` database itself and re-ran the migration to completion, so check both `immich` and `postgres` before deciding your case is the `postgres`-only one.

Another migration error appeared after a successful upgrade in that thread and is unrelated to pgvecto.rs: `ERROR: duplicate key value violates unique constraint "plugin_name_uq"` with `DETAIL: Key (name)=(immich-plugin-core) already exists.` The v4.0.1 release includes `fix(server): plugin version upgrade` by @jrasm91 (PR #34218), so update the server to v4.0.1 if you see it.

![Isometric illustration of an older silver database cylinder and a taller new silver cylinder on one white slab, with a robotic arm lifting an amber glass capsule out of a side compartment while mint glass cubes cross a transparent bridge](/images/immich-v4-postgres-14-to-19-vectorchord-upgrade-fix-2.jpg)

## Branch 2 — VectorChord 0.3.0 and `residual_quantization` (#34313)

Issue #34313 (`v4.0.0 fails to start on VectorChord 0.3.0: residual_quantization can be enabled only if distance type is L2`, opened 2026-12-20) is a single server log line repeated in a crash loop:

```text
PostgresError: error while validating options: residual_quantization can be enabled only if distance type is L2
```

The reporter's database image was `ghcr.io/immich-app/postgres:14-vectorchord0.3.0-pgvectors0.2.0`, moving from Immich v3.4.3 to v4.0.0 on Debian 13 (PostgreSQL 14.19, pgvector 0.8.1). The chain is in the v4.0.0 source. In `server/src/utils/database.ts`, `vectorIndexQuery` builds the VectorChord index DDL with a `residual_quantization` flag that is true only for the CLIP index:

```sql
CREATE INDEX IF NOT EXISTS ${indexName} ON ${table} USING vchordrq (embedding halfvec_cosine_ops) WITH (options = $$
rerank_in_table = true
residual_quantization = ${indexName === VectorIndex.Clip}
[build.internal]
lists = [${lists}]
spherical_centroids = true
build_threads = 4
sampling_factor = 1024
$$)
```

That combination came from PR #33836 (`feat(server): memory-efficient vector indexing`, merged 2026-12-04): "Using f16 vectors halves memory usage at no measurable loss. Enabling residual quantisation improves results for CLIP, though it did not benefit face embeddings." VectorChord **0.3.0** only allows `residual_quantization` when the distance type is L2; 0.4.0 and later accept it with the cosine operator class. So the moment the v4 server tries to rebuild `clip_index` on a 0.3.0 extension, the index build fails. The version gate did not stop it: at tag `v4.0.0`, `server/src/constants.ts` still had `export const VECTORCHORD_VERSION_RANGE = '>=0.3 <2';`, so 0.3.0 passed the startup check and died later.

**The fix is in v4.0.1 (PR #34271).** Mertalev's PR `chore(server)!: raise vchord minimum` (created 2026-12-19, merged 2026-12-21T12:07:44Z, merge commit `a2301204…`) changes exactly one constant and one doc sentence: `'>=0.3 <2'` → `'>=0.4 <2'` in `constants.ts`, and "The current accepted range for VectorChord is `>= 0.3, < 2`" → `>= 0.4, < 2` in `postgres-standalone.md`. The PR description: "The minimum is now 0.4.0. This is the de facto reality for v4 Immich as it will not be able to start up with <0.4, but this wasn't enforced in the version check." The v4.0.1 release notes (published 2026-12-21T18:21:58Z) add: "we forgot to mention a breaking change in the v4 release notes: We no longer support VectorChord v0.3, the minimum version is now v0.4. You can simply upgrade by changing the Postgres database image to a newer one. This can also be combined with upgrading to a later Postgres version. I.e., just changing the database image to `ghcr.io/immich-app/postgres:19-vectorchord1.5.0-upgrade` should be everything that's needed."

**Recovery without a restore.** The reporter noted an important detail: the reindex runs *before* the migrations, so when the v4.0.0 server died on `clip_index`, the database was still on the v3 schema — "Pinning back to v3.4.3 brought everything up again without a restore." His verified two-step fix:

1. On **v3.4.3**, switch the database image to `ghcr.io/immich-app/postgres:14-vectorchord0.4.3-pgvectors0.2.0`. v3.4.3 then updates the extension to 0.4.3 and reindexes.
2. Upgrade the server to v4 (v4.0.1 is the current patch). The reindex and all migrations then run successfully.

If you have not started v4 yet and your database image is still `14-vectorchord0.3.0-pgvectors0.2.0`, simply move the database image first: either to `14-vectorchord0.4.3-pgvectors0.2.0` on v3.4.3 as above, or straight to `19-vectorchord1.5.0-upgrade` for a combined extension and PostgreSQL 14 → 19 move, which is what the v4.0.1 note describes. After either route, confirm the extension version before moving on:

```bash
docker exec immich_postgres psql -U postgres -d immich -Atc \
  "select extname || ' ' || extversion from pg_extension where extname in ('vchord','vector','vectors');"
```

`vchord 0.4.3` (still on PG 14) or `vchord 1.5.0` (on the 19 image) is the usable state; a `0.3.0` row means the next v4 start repeats the crash loop.

![Isometric illustration of a mint glass cube grid being rebuilt on a white slab, with half-height glass prisms, one silver three-notch gate blocking an amber cube, one four-notch gate passing a mint prism, and an amber ring magnifier above](/images/immich-v4-postgres-14-to-19-vectorchord-upgrade-fix-3.jpg)

## Branch 3 — `19.tmp has invalid permissions` (#34252)

Issue #34252 (`Postgres 14 to 19 Upgrade - data directory has invalid permissions`, opened 2026-12-19 on TrueNAS 25.10.9) fails earlier than #34216: while `initdb` is creating the staged cluster `$NEW_CLUSTER.tmp` (`/var/lib/postgresql/data/19.tmp`), before any data transfer:

```text
[major-upgrade] LOG:  Upgrading PostgreSQL 14 in /var/lib/postgresql/data to 19 in /var/lib/postgresql/data/19
[major-upgrade] LOG:  Initializing the new cluster
2026-12-19 00:32:34.562 UTC [111] FATAL:  data directory "/var/lib/postgresql/data/19.tmp" has invalid permissions
2026-12-19 00:32:34.562 UTC [111] DETAIL:  Permissions should be u=rwx (0700) or u=rwx,g=rx (0750).
child process exited with exit code 1
initdb: removing data directory "/var/lib/postgresql/data/19.tmp"
```

The reporter had checked the folder and "found everything in the folder to be 700 permission and owned by user 999". Commenters on Unraid 7.4.1 and on 14 → 19 and 16 → 19 upgrades reported the same fatal. Two fixes appear in the thread:

- **Host-side fix confirmed by the Immich team:** maintainer danieldietzler closed the issue on 2026-12-21 saying "I ran into this myself actually. I had the dataset's ACL type set to SMB/NFSv4. Changing it to POSIX (as it actually should be) fixed all the things. This is not an Immich issue." In TrueNAS terms the dataset's ACL type setting needs to be POSIX rather than SMB (the equivalent ZFS setting is `acltype=nfsv4`). Check it with `zfs get acltype <pool>/<dataset>`.
- **Workaround confirmed by reporters:** run `chmod 750` (or `700`) on the postgres dataset directory from the host (`sudo chmod 750 postgres`); one reporter posted the resulting `drwxr-x--- 4 999 root … postgres` as proof that this is the state `initdb` accepts. Another confirmed it worked and then saw `NOTICE: extension "vectors" does not exist, skipping` lines from the next step.

One TrueNAS 25.10.9 report in the same thread (`noahingwersen`, 2026-12-21) said the failure persisted after both setting 0700 and changing the ACL type to POSIX, with the host path showing `drwx------ 22 netdata root … postgres`; even pre-creating `19.tmp` with 0700 did not help. Since the issue was closed as a host-side setting, check two extra things if POSIX + 0700 still fails on your box: that the directory's numeric owner maps to the postgres UID the container runs as (default images use 999; a `user:` override or TrueNAS app user changes it), and that the data volume is local storage, not an NFS/SMB share — the v4 entrypoint refuses non-local filesystems before the upgrade with `PGDATA is on '<fstype>', which is not safe for a PostgreSQL database.` The upgrade itself does not touch your old cluster until after `initdb` succeeds, so once the permission layer is right a simple restart of the `database` service re-runs the whole step.

![Isometric illustration of a brushed silver storage tower with a pulled-out glass dataset tray, a small mint glass cube at an amber ring gate that denies entry, and a silver wrench adjusting a translucent mask panel from an amber shape to a mint outline](/images/immich-v4-postgres-14-to-19-vectorchord-upgrade-fix-4.jpg)

## Branch 4 — the `@sha256:` pin and the `/cache` mount

**The digest pin.** The original v4.0.0 release notes gave the database line as `ghcr.io/immich-app/postgres:19-vectorchord1.5.0-upgrade@sha256:0ea64a51f0357fe92ddcc1883c5a84787de27624000d0557c781bff3fad46e1e`. That digest is the pre-fix build (the same digest the earlier `-upgrade` tag article listed when the tag was built on 2026-12-03). The updated release notes and the migration guide both show the tag without a digest. If your compose file kept the suffix, every `docker compose pull` is a no-op for that service and the `vectors` fix from base-images #430 never reaches your host. Strip the suffix before pulling:

```bash
# 1. Show the current database image line and any digest pins in the compose file
grep -n 'image: ghcr.io/immich-app/postgres' docker-compose.yml

# 2. Remove the @sha256:... suffix from the 19-vectorchord1.5.0-upgrade line only
sed -i -E 's|(postgres:19-vectorchord1\.5\.0-upgrade)@sha256:[0-9a-f]+|\1|' docker-compose.yml

# 3. Pull the rolling tag again and verify the image reference after recreating
docker compose pull database
docker compose up -d database
docker inspect immich_postgres --format '{{.Config.Image}}'
```

As of 2026-12-22 the rolling tag resolves to `sha256:2f889bba4bae8f4dea738d6211339cd062a9ff59793d8eeafc820e2874c4d5ed`; if you leave the image unpinned, future rebuilds of the tag come down on the next pull, which is the point of the fix. If your policy is to re-pin, pin to the `2f889bba…` digest after confirming the pull.

**The `/cache` mount.** The v4.0.0 migration guide adds a second compose change that is easy to skip when the database is already fighting you: mount `./cache:/cache` inside `immich_server`. The guide says: "We are soon going to use the `/cache` directory inside the immich_server container. We recommend that all users and third parties start mounting this now. It should be mounted on fast storage, ideally a local SSD. It will contain ephemeral data that can be re-downloaded, but keeping it mounted will prevent unnecessary downloads. The first usage of this is likely going to be reverse geocoding data."

```diff
  immich-server:
    container_name: immich_server
    image: ghcr.io/immich-app/immich-server:${IMMICH_VERSION:-release}
    volumes:
      - ${UPLOAD_LOCATION}:/data
+     # change the left side to wherever the cache data should be stored
+     - ./cache:/cache
      - /etc/localtime:/etc/localtime:ro
```

Not having the mount yet does not break the PostgreSQL upgrade and is not the cause of the three errors above; it is a forward-looking recommendation that v4.0.0's release notes repeat with the same diff. Put the host side on fast local storage (for example `./server-cache:/cache`, as several users in #34216 already did).

![Isometric illustration of a white slab with a brushed silver crate on a conveyor, a small silver padlock with an amber pin through a blank tag being pulled free by a robotic arm, and a mint glass container cube with a translucent cache cube sliding along a fast glass rail toward a silver server](/images/immich-v4-postgres-14-to-19-vectorchord-upgrade-fix-5.jpg)

## Diagnostic CLI: five annotated commands to place your host

Run these before changing image tags. They assume the stock compose service names (`database`, `immich-server`) and the stock container name `immich_postgres`; replace `immich` with your `DB_DATABASE_NAME` if you changed it.

```bash
# 1. Back up first. A dump of a few kilobytes is an empty database or a broken pipe, not a backup
docker exec -t immich_postgres pg_dumpall -U postgres | gzip > immich-pre-v4-$(date +%F).sql.gz
ls -lh immich-pre-v4-*.sql.gz
```

```bash
# 2. What image, PostgreSQL major and vector extension versions are you on right now?
docker inspect immich_postgres --format '{{.Config.Image}}'
docker exec immich_postgres psql -U postgres -d immich -Atc \
  "select 'postgres=' || current_setting('server_version'); select 'extension=' || extname || ' ' || extversion from pg_extension where extname in ('vchord','vector','vectors');"
```

Read the first line: `14-vectorchord0.3.0-pgvectors0.2.0` puts you in Branch 2 risk; `19-vectorchord1.5.0-upgrade@sha256:0ea64a51…` puts you in Branch 4 (remove the pin before pulling). The extension rows show whether `vchord` is 0.3.x (needs 0.4+ before v4) or 0.4.3/1.5.0, and whether a `vectors` row exists in `immich`.

```bash
# 3. Look for pgvecto.rs in every connectable database and in the preload setting
docker exec immich_postgres psql -U postgres -Atc "show shared_preload_libraries;"
for DB in $(docker exec immich_postgres psql -U postgres -d postgres -Atc \
  "SELECT datname FROM pg_database WHERE datallowconn;"); do
  echo "===== $DB ====="
  docker exec immich_postgres psql -U postgres -d "$DB" \
    -c "SELECT extname, extversion FROM pg_extension;" \
    -c "SELECT DISTINCT probin FROM pg_proc WHERE probin LIKE '%vectors%';"
done
```

Any `vectors` extension row, or any `probin` output containing `vectors`, in `postgres` or another database is Branch 1. A `shared_preload_libraries` value naming `vectors.so` also has to go — use `ALTER SYSTEM SET shared_preload_libraries = 'vchord.so';` (plus any other libraries you keep) before the retry on the old image.

```bash
# 4. Host-side check for the 19.tmp permission branch (ZFS/TrueNAS datasets)
DB_DIR="$(grep -E '^DB_DATA_LOCATION' .env | cut -d= -f2-)"
ls -ldn "$DB_DIR"
zfs get -H acltype <pool>/<dataset>   # the dataset holding DB_DATA_LOCATION on TrueNAS
```

On TrueNAS the dataset's ACL type reads `nfsv4` here when the UI says SMB — that is the state the maintainer fixed by changing it to POSIX. The numeric owner UID should match the postgres user in the container (999 by default). `ls` showing `700` is not enough by itself when the ACL type is SMB/NFSv4.

```bash
# 5. Before docker compose pull: is the -upgrade image still pinned to the old digest?
grep -n 'image: ghcr.io/immich-app/postgres' docker-compose.yml
grep -n 'sha256' docker-compose.yml
```

A line reading `19-vectorchord1.5.0-upgrade@sha256:0ea64a51…` means the pull cannot bring the #430 fix; remove the `@sha256:…` suffix from that line only (step 2 of Branch 4), then pull.

## Recovery map and rollback limits

| Your state | Recover forward | Rollback path | What cannot be undone |
| :--- | :--- | :--- | :--- |
| `pg_upgrade` stopped at `Checking for presence of required libraries fatal` | Pull the fixed `19-vectorchord1.5.0-upgrade` (no pin), or on the old image drop `vectors` from the database that has it and set `shared_preload_libraries = 'vchord.so'`, then start `database` again | Nothing was moved yet: the script deletes the staged `19.tmp` (`rm -rf "$STAGED_CLUSTER"`) at the start of every run and the old cluster is still in place, so a retry is the rollback | None — do not delete your logical dump until the upgrade completes |
| `immich-server` crash loop on v4.0.0 with VectorChord 0.3.0 | Update the database image to `14-vectorchord0.4.3-pgvectors0.2.0` on v3.4.3, let it update and reindex, then upgrade the server — or move the database image to `19-vectorchord1.5.0-upgrade` per the v4.0.1 note | Put `IMMICH_VERSION=v3.4.3` back and start the same v3 database. The reporter confirmed v3.4.3 came up "without a restore" because the reindex runs before the migrations, so the schema was never migrated | No v4 migration ran in this state — but any v4 index-rebuild attempt you interrupted is simply redone on the next start |
| `19.tmp has invalid permissions` | Fix the dataset ACL type to POSIX, or `chmod 750`/`700` the postgres directory, then start `database` again | `initdb` failed before the transfer — the old cluster is untouched. Fixing the host and retrying is the whole recovery | None |
| Upgrade finished: `Major upgrade 14 -> 19 complete`, cluster at `data/19`, old cluster in `data/14.bak` | Optional cleanup: switch to `19-vectorchord1.5.0`, then remove `14.bak` after normal use. Add `./cache:/cache` | The container log carries the exact sentence for your layout: delete `/var/lib/postgresql/data/19`, move the contents of `14.bak` back to `/var/lib/postgresql/data`, switch to the previous image and volume mount | Deleting `14.bak` removes the local rollback copy; the logical `pg_dumpall` is then your only way back |
| `ERROR: duplicate key value violates unique constraint "plugin_name_uq"` after a successful upgrade | Upgrade the server to v4.0.1 (PR #34218, plugin version upgrade) | — | — |

## Ten pitfalls that waste an evening

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Leaving `@sha256:0ea64a51…` on the `-upgrade` image line | `docker compose pull` reports success, the same `vectors` failure returns | The digest pins the pre-fix image; the #430 script only arrives via the rolling tag (currently `sha256:2f889bba…`). Remove the suffix before pulling |
| Assuming `vectors` exists only in the `immich` database | The `immich` DB is clean, yet `In database: immich` or the loadable-libraries check fails | #34216 shows `vectors` left in `postgres` while `immich` had migrated; the fixed script loops every database with `datallowconn`. Check all of them |
| Running `DROP EXTENSION IF EXISTS vectors CASCADE` blind | It drops more than the extension | The #34216 workaround uses `RESTRICT` first, and warns to verify the VectorChord migration is done if `vectors` is still in `immich`; the fixed script's own message says `CASCADE` "deletes the embeddings in '<database>' associated with pgvecto.rs" |
| `shared_preload_libraries` still names `vectors.so` | Old cluster start or `pg_upgrade` cannot load the library | Set it to `'vchord.so'` (keep other libraries such as `pg_stat_statements` in the same string). The fixed script also strips any `shared_preload_libraries … vectors` line from the copied `postgresql*.conf` |
| Chasing the `residual_quantization` error with SQL | Rebuilding the index by hand still fails on 0.3.0 | It is a VectorChord version mismatch, not an index defect: v4 builds `clip_index` with `halfvec_cosine_ops` and `residual_quantization = true`; 0.3.0 only allows residual quantization for L2. Move the database image, not the data |
| Expecting v4.0.0 to reject VectorChord 0.3.0 at the version check | You see an index error instead of a version error | v4.0.0's `VECTORCHORD_VERSION_RANGE` is `'>=0.3 <2'`; PR #34271 raised it to `'>=0.4 <2'` in v4.0.1. Both the server and the database image must be on versions that agree |
| Trusting `ls` reporting `700` on a TrueNAS dataset | `19.tmp has invalid permissions` against a directory that looks 0700 | With the dataset ACL type set to SMB/NFSv4, `initdb`'s 0700/0750 check fails anyway; the maintainer fixed it by changing the ACL type to POSIX, and reporters used `chmod 750`. One report still needed 0700 + POSIX and owner checks |
| Swapping the database image while Immich is still running | Server loses the database mid-upgrade and crash-loops | The migration guide says "first bring down Immich and Postgres", then replace the database image; while upgrading the database restarts and Immich can show intermittent connection issues. Do `docker compose down` first |
| Putting `DB_DATA_LOCATION` on an NFS/SMB share, Windows drive or VM shared folder | v4 entrypoint exits before starting: `PGDATA is on 'v9fs', which is not safe for a PostgreSQL database.` | The entrypoint allows only `ext2/ext3`, `ext4`, `xfs`, `btrfs`, `zfs`, `f2fs`, `tmpfs`; network shares and Windows drives "will corrupt your data". Move PGDATA to local Linux storage or a named volume; `IGNORE_DATABASE_FSTYPE=true` bypasses at your own risk |
| Forgetting the `./cache:/cache` mount after the database is up | No error, but the new v4 cache is not persisted | The migration guide recommends mounting `/cache` now on fast local storage, ideally a local SSD; keeping it mounted "will prevent unnecessary downloads". It is independent of the PostgreSQL errors |

## Verified clean state after the upgrade

After the restart, all five checks should pass before you delete the old cluster backup:

```bash
# 1. The database image is the fixed upgrade tag (no old digest pin)
docker inspect immich_postgres --format '{{.Config.Image}}'

# 2. PostgreSQL is 19, VectorChord is 1.5.0, and no vectors extension remains in immich
docker compose exec database psql -U postgres -d immich -Atc \
  "show server_version; select extname || ' ' || extversion from pg_extension where extname in ('vchord','vector','vectors');"

# 3. No pgvecto.rs functions remain in any connectable database
for DB in $(docker compose exec -T database psql -U postgres -d postgres -Atc \
  "SELECT datname FROM pg_database WHERE datallowconn;"); do
  echo -n "$DB: "
  docker compose exec -T database psql -U postgres -d "$DB" -Atc \
    "SELECT count(*) FROM pg_proc WHERE probin LIKE '%vectors%';"
done

# 4. The database upgrade completed and the server rebuilt clip_index with no residual_quantization error
docker compose logs database | grep -E "Major upgrade 14 -> 19 complete|starting PostgreSQL 19"
docker compose logs immich-server | grep -E "Reindexing clip_index|Server started|residual_quantization"

# 5. The /cache mount is present in the running server container
docker inspect immich_server --format '{{range .Mounts}}{{.Destination}} {{end}}' | tr ' ' '\n' | grep -x /cache
```

`19.0` and `vchord 1.5.0` with zero `vectors` functions, a `Major upgrade 14 -> 19 complete` line, a `Reindexing clip_index` followed by `Server started`, and `/cache` listed in the mounts is the clean v4 state. Until search and faces are healthy, leave `14.bak` in the data folder.

![Isometric illustration of a brushed silver server tower beside a tall silver database cylinder on a raised white plinth, a smooth stream of mint glass cubes in clear channels, a glowing mint cache cube on a small fast tray, and three small mint corner blocks](/images/immich-v4-postgres-14-to-19-vectorchord-upgrade-fix-6.jpg)

## FAQ

**Why does the Immich v4 Postgres 19 upgrade fail with could not load library "vectors"?**
The 19-vectorchord1.5.0-upgrade image carries VectorChord and pgvector but not pgvecto.rs, so any database in the old cluster that still has the legacy vectors extension makes pg_upgrade stop at Checking for presence of required libraries. The pre-fix upgrade script only dropped vchord, and the old cluster could still start with shared_preload_libraries naming vectors.so. Issue #34216 shows vectors left in the postgres database even though the immich database had already migrated. base-images PR #430 (merged 2026-12-18) now starts the old cluster with shared_preload_libraries=vchord.so, drops vectors and vchord from every connectable database, and strips vectors from the copied postgresql.conf in the new cluster. Pull the image again after removing any @sha256 pin, or on the old image run ALTER SYSTEM SET shared_preload_libraries = 'vchord.so', drop vectors only in databases that no longer use it, and retry.

**Why does Immich v4.0.0 crash with residual_quantization can be enabled only if distance type is L2?**
Immich v4.0 rebuilds clip_index with halfvec_cosine_ops and residual_quantization = true (PR #33836), and VectorChord 0.3.0 only allows residual quantization for L2 distance; the restriction was lifted in 0.4.0. The v4.0.0 server still checked VECTORCHORD_VERSION_RANGE = '>=0.3 <2', so the version gate passed and index creation failed with PostgresError: error while validating options: residual_quantization can be enabled only if distance type is L2, leaving immich-server in a crash loop. PR #34271 raised the minimum to >=0.4 <2 and shipped in v4.0.1 (2026-12-21). Move the database image to ghcr.io/immich-app/postgres:14-vectorchord0.4.3-pgvectors0.2.0 on v3.4.3 so the extension updates and reindexes, then upgrade to v4; since the reindex runs before migrations, pinning the server back to v3.4.3 recovers without a restore.

**How do I fix 19.tmp has invalid permissions during the Immich Postgres upgrade?**
The install-new-cluster step runs initdb, which accepts only data directory permissions of u=rwx (0700) or u=rwx,g=rx (0750) and refuses /var/lib/postgresql/data/19.tmp with FATAL: data directory "/var/lib/postgresql/data/19.tmp" has invalid permissions otherwise. In issue #34252 an Immich maintainer traced the same failure on his own TrueNAS host to the ZFS dataset's ACL type being set to SMB/NFSv4 and fixed it by changing the dataset's ACL type to POSIX; this is a host filesystem setting, not an Immich bug, and the issue was closed on that basis. Reporters also fixed it by running chmod 750 on the postgres dataset directory. One TrueNAS 25.10.9 report still failed after switching to POSIX and setting 0700, so verify the directory's owner and mode from inside the container as well.

## Sources

- immich-app/immich Issue #34216 — Upgrading database image failing (`could not load library "vectors"`): https://github.com/immich-app/immich/issues/34216
- immich-app/immich Issue #34313 — v4.0.0 fails to start on VectorChord 0.3.0: residual_quantization can be enabled only if distance type is L2: https://github.com/immich-app/immich/issues/34313
- immich-app/immich Issue #34252 — Postgres 14 to 19 Upgrade - data directory has invalid permissions: https://github.com/immich-app/immich/issues/34252
- immich-app/immich PR #34271 — chore(server)!: raise vchord minimum: https://github.com/immich-app/immich/pull/34271
- immich-app/immich PR #33836 — feat(server): memory-efficient vector indexing: https://github.com/immich-app/immich/pull/33836
- immich-app/base-images PR #430 — fix: drop pgvecto.rs from old cluster: https://github.com/immich-app/base-images/pull/430
- immich-app/base-images — postgres/major-upgrade.sh: https://github.com/immich-app/base-images/blob/main/postgres/major-upgrade.sh
- immich-app/base-images — postgres/immich-docker-entrypoint.sh: https://github.com/immich-app/base-images/blob/main/postgres/immich-docker-entrypoint.sh
- Immich blog — Migrating to v4 (December 17, 2026): https://immich.app/blog/v4-migration
- Immich v4.0.0 release: https://github.com/immich-app/immich/releases/tag/v4.0.0
- Immich v4.0.1 release: https://github.com/immich-app/immich/releases/tag/v4.0.1
- immich-app/immich — server/src/utils/database.ts at v4.0.0: https://github.com/immich-app/immich/blob/v4.0.0/server/src/utils/database.ts
- immich-app/immich — server/src/constants.ts at v4.0.0: https://github.com/immich-app/immich/blob/v4.0.0/server/src/constants.ts
- Immich documentation — Pre-existing Postgres: https://docs.immich.app/administration/postgres-standalone/

## Related fixes

- [Immich category](/categories/immich/) — upgrade, search and library problems across Immich releases.
- [Immich Postgres 14 → 16/18/19: the -upgrade Tag Beats "database files are incompatible with server"](/blog/immich-postgres-major-upgrade-tag/) — how the `-upgrade` image, `PGDATAOLD`, the `.bak` rollback and free-space rules work.
- [Immich v3 "could not access file $libdir/vectors": Fix the pgvecto.rs to VectorChord Wedge](/blog/immich-libdir-vectors-pgvecto-rs-vectorchord-wedge-fix/) — the earlier pgvecto.rs leftovers problem on the v3 server side; read it before this one if `vectors` is still your active extension.
- [Fix Immich PostgreSQL Crash Loop During Docker Compose Upgrade](/blog/immich-upgrade-pgvecto-rs-migration-fix/) — the pre-VectorChord image-swap crash loop, for older Immich versions where `PG_VERSION` and the image tag disagree.
- [Immich v4 "Failed to load model": Smart Search Download Failures](/blog/immich-smart-search-model-download-failed/) — the v4 machine-learning model revision change (`MACHINE_LEARNING_MODEL_REVISION` now defaults to `v2`), if search is quiet after the upgrade for a non-database reason.
