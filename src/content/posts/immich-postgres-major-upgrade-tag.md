---
title: 'Immich Postgres 14 → 16/18/19: the -upgrade Tag Beats "database files are incompatible with server"'
description: "Immich's -upgrade Postgres images run pg_upgrade from 14 to 18 or 19. There is no 16-upgrade tag, and a plain tag swap fails: database files are incompatible."
pubDate: 2026-12-12
updatedDate: 2026-12-12
category: "Immich"
tags:
  - postgres
  - vectorchord
  - docker
  - upgrade
  - database
testedVersion: "Immich v2.5.0 – v3.4.2 (stable), v4.0.0-rc.1; ghcr.io/immich-app/postgres:18-vectorchord1.1.1-pgvector0.8.7-upgrade and :19-vectorchord1.5.0-upgrade (built 2026-12-03); PostgreSQL 14 → 19"
heroImage: "/images/immich-postgres-major-upgrade-tag.jpg"
heroImageAlt: "Isometric illustration of a database cylinder being lifted from an old platform onto a taller new one while a sealed crate of the old copy sits beside it"
faq:
  - q: "Can I upgrade Immich's Postgres from 14 to 16 by changing the image tag?"
    a: "Not by changing the tag alone, and not to 16 with an official upgrade image. The upgrade variant only exists for PostgreSQL 18 and 19 — five tags in the registry today — so there is no 16-vectorchord-...-upgrade to pull. A plain tag swap from 14- to 16- or 19- is refused by PostgreSQL itself with FATAL: database files are incompatible with server, because the data directory format belongs to the major version that created it. Landing on 16 specifically needs the dump-and-restore path or a manual pg_upgrade with both sets of binaries; the maintained one-start path lands on 18 or 19."
  - q: "Does the Immich Postgres upgrade keep smart search and face data?"
    a: "Yes, the vectors stay. Before pg_upgrade runs, major-upgrade.sh drops the vchord extension from the old cluster, which removes vchord and its two indexes (clip_index and face_index); the embeddings themselves live in pgvector's vector columns and are carried over. Immich then recreates the indexes at startup and logs Reindexing clip_index (This may take a while, do not restart). Nothing is re-uploaded and nothing is re-detected, but search and duplicate detection are slower until the index build finishes."
  - q: "How much free disk space does the Immich Postgres major upgrade need?"
    a: "Room for a second copy of the database. major-upgrade.sh builds the new cluster next to the old one with pg_upgrade --copy-file-range, so unless the filesystem can clone files (btrfs or XFS with reflink) you need roughly the size of the cluster free before you start, and the old cluster stays on disk as $PGDATA/<old major>.bak until you delete it. Compare pg_database_size() with the free space on the volume, not with the size of the dump."
sources:
  - title: "immich-app/base-images — postgres/README.md (Major upgrade: steps, PGDATA and PGDATAOLD, free space, rollback)"
    url: "https://github.com/immich-app/base-images/blob/main/postgres/README.md"
  - title: "immich-app/base-images pull request #409 — feat(postgres): automatic major upgrade (merged 2026-11-16)"
    url: "https://github.com/immich-app/base-images/pull/409"
  - title: "immich-app/base-images pull request #420 — feat: pg19, vchord 1.5.0; drops PG14 from the image matrix (merged 2026-12-03)"
    url: "https://github.com/immich-app/base-images/pull/420"
  - title: "immich-app/base-images — postgres/versions.yaml (pg 15–19 regular, one upgrade variant for 19 with upgradable_majors 14 15 16 17 18)"
    url: "https://github.com/immich-app/base-images/blob/main/postgres/versions.yaml"
  - title: "Immich documentation — FAQ, Database: “Should I upgrade the database to a newer major version?”"
    url: "https://docs.immich.app/FAQ/"
  - title: "Immich documentation — Pre-existing Postgres: supported versions (Postgres >= 14, < 20; VectorChord >= 0.3, < 2.0)"
    url: "https://docs.immich.app/administration/postgres-standalone/"
  - title: "PostgreSQL — Versioning Policy (release and final-release dates per major; 14 final release 2026-11-12)"
    url: "https://www.postgresql.org/support/versioning/"
  - title: "PostgreSQL documentation — Upgrading a cluster (pg_upgrade, dump/reload, library checks)"
    url: "https://www.postgresql.org/docs/current/upgrading.html"
  - title: "immich-app/immich discussion #24831 — Database version/database upgrade (real log of a 14 → 16 tag swap)"
    url: "https://github.com/immich-app/immich/discussions/24831"
  - title: "immich-app/immich issue #33427 — postgres: entrypoint picks the lowest-versioned leftover cluster (fixed in base-images #414)"
    url: "https://github.com/immich-app/immich/issues/33427"
draft: false
---

**Short answer:** Immich's Postgres images now come in an `-upgrade` variant, and that is the whole upgrade procedure: stop Immich, change the database image tag to `ghcr.io/immich-app/postgres:19-vectorchord1.5.0-upgrade`, start it, and on first boot `major-upgrade.sh` runs `pg_upgrade` from your existing cluster into `$PGDATA/19` while archiving the old one as `$PGDATA/14.bak`. Changing the tag **without** `-upgrade` cannot work at any major, because PostgreSQL refuses a data directory from another major with `FATAL: database files are incompatible with server` — that message is not an Immich bug and not a permission problem. And there is no `16-…-upgrade` tag: the variant exists only for **18** and **19**, so "14 → 16" is not a destination the official image offers.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if your <code>docker-compose.yml</code> still has the database line Immich ships — <code>ghcr.io/immich-app/postgres:14-vectorchord0.4.3-pgvectors0.2.0@sha256:bcf63357…</code> — because PostgreSQL 14 received its final release on <strong>2026-11-12</strong> and gets no more fixes. <strong>Also exposed:</strong> anyone who already tried the obvious tag bump and has the <code>FATAL: database files are incompatible with server</code> loop, community charts and TrueNAS-style layouts where the cluster sits in a subfolder instead of the volume root, and installs older than Immich <strong>v2.5.0</strong>, whose VectorChord version range rejects both upgrade images. <strong>Not this problem:</strong> a fresh volume with no cluster (nothing to upgrade), a <code>tensorchord/pgvecto-rs</code> era database (migrate to VectorChord first), and a standalone or managed Postgres you run yourself — the <code>-upgrade</code> tag only helps when Immich's own database container owns the cluster.</p>
</div>

**Verified against 2026-12-12:** Immich stable is **v3.4.2** (2026-11-18) and the current pre-release is **v4.0.0-rc.1** (2026-12-07); both ship the same PG14 database pin. The registry lists **194** `immich-app/postgres` tags, of which exactly **five** carry `-upgrade`: `18-vectorchord1.1.1-upgrade`, `18-vectorchord1.1.1-pgvector0.8.5-upgrade` and `18-vectorchord1.1.1-pgvector0.8.7-upgrade`, plus `19-vectorchord1.5.0-upgrade` and `19-vectorchord1.5.0-pgvector0.8.7-upgrade` (the last two are the same digest, `sha256:0ea64a51…`). The 19 image was built **2026-12-03** with `UPGRADABLE_MAJORS="14 15 16 17 18"`; the automatic-upgrade feature itself merged on **2026-11-16** in base-images PR #409. The script text, log strings, `PGDATAOLD` behaviour and the rollback sentence below were read from `postgres/major-upgrade.sh` and `postgres/immich-docker-entrypoint.sh` on `main`.

## Which image to pull, in one table

| Your database today | Image to pull | Extra variable | What actually happens |
| :--- | :--- | :--- | :--- |
| Default compose, cluster at the root of `/var/lib/postgresql/data`, Immich ≥ v2.5.0 | `19-vectorchord1.5.0-upgrade` | none | 14 → 19 in one start; new cluster at `data/19`, old archived to `data/14.bak` |
| Same, but you want the shorter jump and stay on v3.4.2 | `18-vectorchord1.1.1-pgvector0.8.7-upgrade` | none | 14 → 18; same layout, `data/18` and `data/14.bak` |
| Cluster in a subfolder, e.g. `/var/lib/postgresql/18/docker` (stock-image or chart layout) | `19-…-upgrade` | `PGDATAOLD=/var/lib/postgresql/18/docker` | 18 → 19 into `$PGDATA/19` |
| Already upgraded once by this image, cluster now at `/var/lib/postgresql/data/18` | `19-…-upgrade` | `PGDATAOLD=/var/lib/postgresql/data/18` | 18 → 19; without it the container refuses to start |
| Immich v1.133 – v2.4.x (VectorChord range below 0.6) | upgrade Immich to v2.5.0+ first | — | otherwise the server rejects the image's vchord with an out-of-range error |
| Cluster that still has the pgvecto.rs extension (`vectors`) | `14-vectorchord0.4.3-pgvectors0.2.0` first | — | the upgrade image has no `vectors.so`; migrate, then upgrade |
| Plain `postgres:16` / managed Postgres / NAS package | no `-upgrade` tag applies | — | `pg_upgrade` or dump-and-restore on your own terms |
| Empty volume, nothing installed yet | none of this | — | just set the image you want and start |

The version you land on matters less than it looks. Every major is supported for five years from its first release, and the ones still in support are 15 through 19:

| Major | First release | Final release | Still supported | Notes for Immich |
| :--- | :--- | :--- | :--- | :--- |
| 14 | 2021-09-30 | 2026-11-12 | no | what the default compose file still pins |
| 15 | 2022-10-13 | 2027-11-11 | yes | no `-upgrade` image targets it |
| 16 | 2023-09-14 | 2028-11-09 | yes | no `-upgrade` image targets it either |
| 17 | 2024-09-26 | 2029-11-08 | yes | no `-upgrade` image targets it |
| 18 | 2025-09-25 | 2030-11-14 | yes | `18-vectorchord1.1.1-pgvector0.8.7-upgrade` |
| 19 | 2026-11-19 | 2031-11-19 | yes | `19-vectorchord1.5.0-upgrade` |

Immich's own documentation states that the server is known to work with Postgres `>= 14, < 20` and VectorChord `>= 0.3, < 2.0`, so 19 is inside the supported window; the code enforces only `>=14.0.0` as a floor. If you are on v3.4.2 and want the fewest moving parts, 18 is the conservative landing spot, because the v4.0.0-rc.1 release notes describe that candidate as fixing "multiple issues around Postgres 19".

![Isometric illustration of a database cylinder stopped at a low gate while a taller gate stands closed beside it](/images/immich-postgres-major-upgrade-tag-1.jpg)

## Why the tag swap dies, in the log

Changing `14-vectorchord0.4.3-pgvectors0.2.0` to `16-vectorchord0.4.3-pgvectors0.2.0` or `19-vectorchord1.5.0` and running `docker compose up -d` produces this, and only this:

```
FATAL:  database files are incompatible with server
DETAIL:  The data directory was initialized by PostgreSQL version 14, which is not
         compatible with this version 16.10 (Debian 16.10-1.pgdg12+1).
```

That is a real report from Immich discussion #24831, where a user swapped the 14 tag for the 16 tag in January and rolled straight back. PostgreSQL writes the creating major into `PG_VERSION` and keeps catalog and page layouts per major; the check lives in `miscinit.c` and compares the file's major with the running server's. The project's own versioning policy says the same thing in one sentence: "the contents of the data directory cannot be maintained in a backward compatible way", so a major move is a dump/reload or `pg_upgrade`, never a restart.

There is a second refusal that looks unrelated until you know the entrypoint. If the volume holds a cluster for a *different* major than the image and not in a place the entrypoint expects, the container stops with:

```
FATAL:  /var/lib/postgresql/data holds no PostgreSQL 19 cluster, but it is not empty: 18 14.bak
FATAL:  A new cluster is only created in an empty location. If this is the wrong location, fix the volume mapping.
FATAL:  If one of these is an older cluster to upgrade, set PGDATAOLD to its path.
```

That message is the entrypoint telling you it found data it will not touch — the fix is `PGDATAOLD`, covered below.

## What the `-upgrade` image is

It is the same Postgres image with two additions: the servers for PostgreSQL 14, 15, 16, 17 and 18 are unpacked into `/usr/lib/postgresql/` alongside 19, and `/usr/local/bin/major-upgrade.sh` is installed. The entrypoint runs that script only when the container's command is `postgres`, which is the image's default command. The script keeps no state: it reads the volume, and every start converges on the same end state, so an interrupted run is simply retried.

On a first, successful run it does this in order:

1. Resolves `POSTGRES_USER`, `POSTGRES_DB` and the password, and re-executes itself as `postgres` through `gosu` (PostgreSQL's tools refuse to run as root; a rootless container gets a temporary passwd entry through `libnss_wrapper`).
2. Reads `PG_VERSION` from `PGDATAOLD` (default `$PGDATA`) and returns immediately if there is no cluster, or if it is already the new major.
3. Deletes any `.tmp` staging directory left by an interrupted attempt and any stale `postmaster.pid`.
4. Creates the new cluster with `initdb --no-sync`, matching the old cluster's data-checksum setting — `pg_upgrade` requires the two to agree, and the script reads `pg_controldata` to find out which one you had.
5. Starts the old cluster on a private socket and runs `DROP EXTENSION IF EXISTS vchord CASCADE`, then stops it again. `pg_upgrade` cannot carry a vchord upgrade across versions, so the extension goes first.
6. Runs `pg_upgrade --copy-file-range` with the old and new binaries and the two data directories.
7. Copies `postgresql.conf`, `postgresql.auto.conf`, `postgresql.override.conf`, `pg_hba.conf` and `pg_ident.conf` from the old cluster into the new one — after the transfer, because the old `pg_hba.conf` could lock `pg_upgrade` out of the new cluster.
8. Renames the staged cluster into `$PGDATA/19`, then archives the old cluster to `$PGDATA/14.bak`. When the old cluster *is* the volume root, the root cannot be renamed, so the script moves each known entry (`base`, `global`, `pg_wal`, the config files, the extension folders `pg_vectors` and `pgsql_tmp_vchord_sampling`) into the `.bak` folder and moves `PG_VERSION` last, which marks an unfinished move.
9. Prints the sentence that contains your rollback instructions, then hands over to the normal entrypoint, which finds `$PGDATA/19/PG_VERSION` and starts the new cluster.

**About your smart search data:** dropping vchord removes the extension and the two indexes `clip_index` and `face_index`, not the vectors. Immich stores embeddings in pgvector's `vector` columns (`smart_search.embedding`, `face_search.embedding`), and vchord's own SQL only adds the operator classes and access methods on top of pgvector. Immich recreates the indexes on its next start — the "Immich rebuilds its vector indexes on its next start" line in the base-images README — and logs `Reindexing clip_index (This may take a while, do not restart)`. Nothing is re-uploaded, but nothing is searchable at full speed until that build finishes.

![Isometric illustration of a server rack with several older engine modules stacked inside and one new module seated on top](/images/immich-postgres-major-upgrade-tag-2.jpg)

## The procedure

Everything below assumes the default compose file, the `immich_postgres` container name, and a cluster at the root of the mounted volume.

```bash
# 1. What is running, and which major is on disk? These two answers decide everything.
docker inspect immich_postgres --format '{{.Config.Image}}'
docker exec immich_postgres cat /var/lib/postgresql/data/PG_VERSION
```

If the first line ends in `14-vectorchord0.4.3-pgvectors0.2.0@sha256:bcf63357…` and the second prints `14`, you are on the stock pairing and the first row of the table applies.

```bash
# 2. How much data is there, and how much room does the volume have?
docker exec immich_postgres psql -U postgres -d immich -Atc \
  "select pg_size_pretty(pg_database_size(current_database()))"
df -h "$(grep -E '^DB_DATA_LOCATION' .env | cut -d= -f2-)"
```

Subtract the first number from the free space in the second; if the remainder is smaller than the database, make room first or the copy step fails. Replace `immich` with your `DB_DATABASE_NAME` if you changed it.

```bash
# 3. A logical backup that any major can restore — take it even though the upgrade copies
docker exec -t immich_postgres pg_dumpall -U postgres | gzip > immich-pg14-$(date +%F).sql.gz
ls -lh immich-pg14-*.sql.gz
```

A dump that is a few kilobytes is an empty database or a failed pipe; compare it with the size from step 2 before going on.

```bash
# 4. Stop everything. The upgrade rewrites the cluster, so nothing may be writing to it.
docker compose down
```

```bash
# 5. Point the database service at the upgrade image, keeping the digest pinned
sed -i 's|postgres:14-vectorchord0.4.3-pgvectors0.2.0@sha256:[0-9a-f]*|postgres:19-vectorchord1.5.0-upgrade@sha256:0ea64a51f0357fe92ddcc1883c5a84787de27624000d0557c781bff3fad46e1e|' docker-compose.yml
grep -n 'image: ghcr.io/immich-app/postgres' docker-compose.yml
```

Do not also bump `IMMICH_VERSION` in the same edit. One migration at a time.

```bash
# 6. Bring up only the database and read the upgrade as it happens
docker compose up -d database
docker compose logs -f database
```

Expected, in this order:

```
[immich-docker-entrypoint] LOG:  Using SSD storage
[major-upgrade] LOG:  Upgrading PostgreSQL 14 -> 19
[major-upgrade] LOG:  Initializing the new cluster
[major-upgrade] LOG:  Dropping the vchord extension
[major-upgrade] LOG:  Transferring 14 -> 19
[major-upgrade] LOG:  Committing the new cluster
[major-upgrade] LOG:  Archived old cluster to /var/lib/postgresql/data/14.bak; you may delete that folder once everything looks good. To roll back to it, delete /var/lib/postgresql/data/19, move the contents of /var/lib/postgresql/data/14.bak back into /var/lib/postgresql/data and switch to the previous image
[major-upgrade] LOG:  Major upgrade 14 -> 19 complete
[major-upgrade] WARNING:  This image is only for upgrading PostgreSQL: switch to the same tag without -upgrade
```

The `WARNING` is not an error: the upgrade finished, the container then started PostgreSQL on the new cluster, and the image is telling you it is a one-purpose tag.

```bash
# 7. Confirm the major, and that the old cluster is still there
docker compose exec database psql -U postgres -Atc "show server_version"
docker compose exec database ls -1 /var/lib/postgresql/data
```

`19.0` and a listing that contains both `19` and `14.bak` is the finished state.

```bash
# 8. Start Immich, and watch it rebuild the vector index
docker compose up -d
docker compose logs -f immich-server | grep -E "Migration|Reindexing|Server started"
```

The first Immich start after the upgrade runs its own schema work and then the index build. On a large library this looks stuck for a long time; the official migration guidance calls this normal past roughly 100k assets or on weak hardware.

```bash
# 9. Later, once a week of normal use has passed: drop the old servers, then the old cluster
sed -i 's|postgres:19-vectorchord1.5.0-upgrade@sha256:[0-9a-f]*|postgres:19-vectorchord1.5.0|' docker-compose.yml
docker compose up -d database
rm -rf "$(grep -E '^DB_DATA_LOCATION' .env | cut -d= -f2-)/14.bak"
```

The lean tag works on the upgraded volume because the entrypoint finds `$PGDATA/19/PG_VERSION`; the `.bak` folder is the only thing keeping the rollback alive, so delete it last.

![Isometric illustration of two identical database cylinders side by side on separate plinths with a mirrored copy being formed](/images/immich-postgres-major-upgrade-tag-3.jpg)

## The second hop, and clusters that are not at the volume root

The script upgrades whatever cluster sits at `$PGDATA` by default. After a successful run, the cluster is no longer there — it is in `$PGDATA/19`, with the previous one in `$PGDATA/14.bak` — so a *later* major move needs to be told where the source is:

```bash
# 1. the second hop: point PGDATAOLD at the cluster the first upgrade created
#    (add this to the database service's environment, next to POSTGRES_PASSWORD)
#      PGDATAOLD: /var/lib/postgresql/data/18
# 2. then start the newer -upgrade image as usual
docker compose up -d database
docker compose logs -f database
```

The same variable covers layouts where the cluster lives in a subfolder, which is the normal shape for the plain `postgres:18` image — PostgreSQL 18 changed the stock image's `PGDATA` to `/var/lib/postgresql/18/docker` and its volume to `/var/lib/postgresql`. Immich's own images override that back to `/var/lib/postgresql/data`, so the compose volume mapping keeps working; a chart or a hand-rolled compose file that followed the upstream change does not, and needs `PGDATAOLD`.

Two aborts are worth knowing before you meet them, both from the script:

- `This image cannot upgrade PostgreSQL 13` (or any major the image does not carry) — the 19 image ships 14 through 18. A cluster on 13, which would have come from a hand-built image rather than an Immich release, is outside this path.
- `/var/lib/postgresql/data/14.bak already holds the backup of an earlier upgrade: move it elsewhere or delete it, then start this image again` — the script will not overwrite a previous backup. Rename that folder out of the way; the decision about what to do with it is yours, not the script's.

If the upgrade is interrupted — a kill, a full disk, a reboot — start the same container again. The staged `.tmp` directory is deleted, the copy is redone from the untouched old cluster, and the same end state is reached.

![Isometric illustration of a small crate held by a robotic arm moving from one platform to a neighbouring higher platform](/images/immich-postgres-major-upgrade-tag-4.jpg)

## Rollback

The container log states the procedure for your specific layout, and it is the only one worth following because it depends on whether the old cluster was the volume root:

```bash
# 1. stop everything
docker compose down

# 2. put the previous image back
sed -i 's|postgres:19-vectorchord1.5.0-upgrade@sha256:[0-9a-f]*|postgres:14-vectorchord0.4.3-pgvectors0.2.0@sha256:bcf63357191b76a916ae5eb93464d65c07511da41e3bf7a8416db519b40b1c23|' docker-compose.yml

# 3. remove the new cluster, then move the archived one back to the volume root
DB_DIR="$(grep -E '^DB_DATA_LOCATION' .env | cut -d= -f2-)"
rm -rf "$DB_DIR/19"
shopt -s dotglob
mv "$DB_DIR/14.bak"/* "$DB_DIR"/
rmdir "$DB_DIR/14.bak"

# 4. start on the old major
docker compose up -d
```

`PG_VERSION` must come back to the root with the rest; if the move stops halfway, the cluster is in neither place and the container will refuse to start, which is why the script moves that file last in the forward direction. A dump from step 3 of the procedure is the slower fallback that works even if the `.bak` folder is gone: empty volume, old tag, restore the dump.

![Isometric illustration of a curved arrow returning a database cylinder from a new plinth to an open crate on the old one](/images/immich-postgres-major-upgrade-tag-5.jpg)

## Traps worth naming

| Attempt | Result |
| :--- | :--- |
| Swapping `14-…` for `16-…` or `19-…` without `-upgrade` | `FATAL: database files are incompatible with server`. No image without the script can convert a data directory. |
| Swapping to `-upgrade` while `immich-server` is still running | The server loses its database mid-copy and crash-loops; the README's first step is "stop Immich", and `docker compose down` is the cheap way to obey it. |
| `-upgrade` with less free space than the database | The copy step (`--copy-file-range`) needs a second copy unless the filesystem clones (btrfs, XFS). The script has no space pre-check. |
| Moving the image tag and `IMMICH_VERSION` together | Two migrations in one restart; you cannot tell a failed upgrade from a failed server migration. Do the database first. |
| Re-running `-upgrade` with a non-empty `<old>.bak` in the volume | Aborts by design: "already holds the backup of an earlier upgrade". |
| A second major hop without `PGDATAOLD` | `holds no PostgreSQL 19 cluster, but it is not empty: 18 14.bak`. The old cluster is in `data/18`, not at `data`. |
| Cluster in `/var/lib/postgresql/18/docker` (stock-image layout) without `PGDATAOLD` | Same refusal, or a start on the wrong directory after an image update rebuilt the entrypoint's cluster choice. |
| Immich older than v2.5.0 with either upgrade image | The server checks VectorChord against a range — `>=0.3 <0.4` at v1.133.0, `>=0.3 <0.5` at v2.0.0, `>=0.3 <0.6` through v2.4.0, `>=0.3 <2` from v2.5.0 — and refuses to start when 1.1.1 or 1.5.0 is outside it. Upgrade Immich first. |
| A `tensorchord/pgvecto-rs` cluster with the `-upgrade` image | The image carries vchord and pgvector only (`PGVECTORS_TAG` is empty in the 19 build), so the pgvecto.rs extension has nothing to load from. Migrate to VectorChord on 14 first. |
| A leftover `command:` on the database service from the pgvecto.rs days | The script only runs when the command is `postgres`, and a hand-written `-c shared_preload_libraries=…` also overrides the image's own tuning. Delete it. |
| `DB_DATA_LOCATION` on an NFS or SMB share | The entrypoint refuses before anything starts: "PGDATA is on 'nfs', which is not safe for a PostgreSQL database." |
| Deleting `14.bak` right after the upgrade | That folder is the rollback. Keep it until search, faces, albums and jobs are all healthy. |

![Isometric illustration of a console panel with a magnifier over a gauge and three status lamps, one glowing amber](/images/immich-postgres-major-upgrade-tag-6.jpg)

## Frequently asked questions

### Can I upgrade Immich's Postgres from 14 to 16 by changing the image tag?

Not by changing the tag alone, and not to 16 with an official upgrade image. The upgrade variant exists only for PostgreSQL 18 and 19, so there is no `16-…-upgrade` to pull; the only way to land on 16 is a dump-and-restore, or a manual `pg_upgrade` with both majors' binaries installed by hand. A plain tag swap is refused by PostgreSQL itself with `FATAL: database files are incompatible with server`, because the data directory format belongs to the major that created it; the server will not open it with a different major's binaries. If 16 specifically is a requirement, the route is the dump/restore path or a manual `pg_upgrade` with both sets of binaries installed; if the goal is simply to leave an end-of-life 14 behind, the maintained one-start path lands on 18 or 19.

### Does the Immich Postgres upgrade keep smart search and face data?

The embeddings stay. Before the transfer, `major-upgrade.sh` starts the old cluster and runs `DROP EXTENSION IF EXISTS vchord CASCADE`, which removes the extension and the two indexes `clip_index` and `face_index`; the vectors themselves are stored in pgvector's `vector` columns and are copied to the new cluster with everything else. Immich then recreates the indexes on startup and logs `Reindexing clip_index (This may take a while, do not restart)`. Expect degraded search speed — and slow duplicate detection — until that finishes, but no re-upload and no re-detection of faces.

### How much free disk space does the Immich Postgres major upgrade need?

Room for a second copy of the database, plus the dump if you keep it on the same filesystem. The script builds the new cluster beside the old one with `pg_upgrade --copy-file-range`, so on ext4 or LVM you need roughly the size of the cluster free before starting; on btrfs or XFS the copy can be a clone and costs far less. Peak usage is about twice the cluster size until you remove `<old major>.bak`, and the index rebuild that follows needs working room of its own. Measure with `pg_database_size()` and `df -h` on `DB_DATA_LOCATION`, not with the size of the compressed dump.

## Related fixes

- [Immich category](/categories/immich/) — upgrade, search and library problems across Immich releases.
- [Immich v3 "could not access file $libdir/vectors": the pgvecto.rs to VectorChord wedge](/blog/immich-libdir-vectors-pgvecto-rs-vectorchord-wedge-fix/) — the migration that has to happen before this one if your database still has the old extension.
- [Immich v3.4 "Failed to load model"](/blog/immich-smart-search-model-download-failed/) — the other reason smart search goes quiet after an upgrade, and why it is a machine-learning container problem, not this one.
- [Immich external library permission denied](/blog/immich-external-library-permission-denied-photos-not-showing/) — for the "photos are missing" panic after a database change that is really a library mount problem.
