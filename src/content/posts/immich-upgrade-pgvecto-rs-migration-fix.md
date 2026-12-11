---
title: "Fix Immich PostgreSQL pgvector Crash Loop During Docker Compose Upgrade"
description: "Step-by-step recovery for Immich server crash loops caused by PostgreSQL pgvecto.rs extension mismatches and Docker Compose volume permissions."
pubDate: 2026-12-07
category: "Immich"
tags:
  - immich
  - docker
  - postgresql
  - pgvector
updatedDate: 2026-12-11
testedVersion: "Immich v1.123.0"
heroImage: "/images/immich-upgrade-pgvecto-rs-migration-fix.jpg"
heroImageAlt: "Isometric illustration of a blue PostgreSQL cylinder on a white platform with a restart arrow looping around it and a mint anchor pin"
sources:
  - title: "Immich Official Upgrade & Release Notes"
    url: "https://immich.app/docs/install/upgrading"
  - title: "Immich Docker Compose Reference"
    url: "https://immich.app/docs/install/docker-compose"
  - title: "immich-app/immich GitHub Discussions"
    url: "https://github.com/immich-app/immich/discussions"
draft: false
---

Running `docker compose pull && docker compose up -d` on **Immich** without pinning or migrating the accompanying PostgreSQL image is one of the most common causes of post-upgrade downtime. When `immich_server` restarts every few seconds while `immich_postgres` logs extension or vector errors, your media library is fine—the issue is almost always a mismatch between the database container image and the on-disk PostgreSQL data directory.

<div class="callout callout-info">
  <div class="callout-title">Note — Check Your Compose File Before Pulling</div>
  <p>Immich frequently updates its recommended <code>docker-compose.yml</code> alongside server releases. Always compare your local Compose file against the release notes for your target version.</p>
</div>

## Identifying the Crash Loop

Run `docker compose ps` and inspect the `immich_server` and `immich_postgres` logs:

```bash
docker compose ps
docker compose logs --tail=50 immich_server immich_postgres
```

Typical failure signatures look like this:

<div class="terminal-output"><span class="term-err">immich_postgres | FATAL: database files are incompatible with server</span>
<span class="term-err">immich_postgres | DETAIL: The data directory was initialized by PostgreSQL version 14, which is not compatible with this version 16.</span>
<span class="term-err">immich_server   | Error: Vector extension mismatch or relation "vectors" does not exist</span></div>

![Isometric illustration of a container cube caught in a restart loop with an amber warning triangle beside it](/images/immich-upgrade-pgvecto-rs-migration-fix-1.jpg)

## Common Causes & Recovery Paths

| Symptom in Logs | Root Cause | Safe Fix |
| :--- | :--- | :--- |
| `initialized by PostgreSQL version 14` | Postgres major tag bumped (e.g. `pg14` &rarr; `pg16`) without dump/restore | Pin previous Postgres image tag or run `pg_dumpall` migration |
| `could not access file "$libdir/vectors"` | Switched between `tensorchord/pgvecto-rs` and standard `pgvector` image | Restore matching `ghcr.io/immich-app/postgres` image tag |
| `Permission denied` on `/var/lib/postgresql/data` | Host bind mount UID changed after backup restore | Fix ownership with `chown -R 999:999` on DB data directory |

![Isometric illustration of two database cylinders with mismatched mating lugs and a gap between them](/images/immich-upgrade-pgvecto-rs-migration-fix-2.jpg)

## Step 1: Stop the Stack & Snapshot the Database Directory

Never run ad-hoc SQL migrations before taking a cold copy of your PostgreSQL data folder.

```bash
docker compose down
sudo cp -a ./postgres ./postgres.bak-$(date +%F)
```

![Isometric illustration of data folder blocks copied from one platform into a sealed transparent case on another](/images/immich-upgrade-pgvecto-rs-migration-fix-3.jpg)

## Step 2: Pin the Official Immich Postgres Image

Ensure your `docker-compose.yml` uses the official Immich-maintained PostgreSQL image with the exact major version matching your existing `PG_VERSION` file:

```bash
cat ./postgres/PG_VERSION
```

Then update the `database` service in `docker-compose.yml` to match that major version (for example, `14-vectorchord0.3.0-pgvectors0.2.0` or the tag documented for your release):

![Isometric illustration of a container block pinned in place on a rail while an identical block slides freely beside it](/images/immich-upgrade-pgvecto-rs-migration-fix-4.jpg)

```yaml
services:
  database:
    container_name: immich_postgres
    image: ghcr.io/immich-app/postgres:14-vectorchord0.3.0-pgvectors0.2.0
    environment:
      POSTGRES_PASSWORD: ${DB_PASSWORD}
      POSTGRES_USER: ${DB_USERNAME}
      POSTGRES_DB: ${DB_DATABASE_NAME}
      POSTGRES_INITDB_ARGS: '--data-checksums'
    volumes:
      - ${DB_DATA_LOCATION}:/var/lib/postgresql/data
    restart: always
```

<div class="callout callout-warning">
  <div class="callout-title">Warning — Do Not Delete the <code>postgres</code> Volume</div>
  <p>Removing the PostgreSQL volume wipes all user accounts, albums, face clusters, and asset metadata, even though your raw photo files in <code>UPLOAD_LOCATION</code> remain on disk.</p>
</div>

## Step 3: Bring the Database Up First and Verify Health

Start only the database container first and confirm it reaches a `healthy` state:

```bash
docker compose up -d database
docker compose logs -f --tail=30 database
```

Once `database system is ready to accept connections` appears, bring up the rest of the Immich stack:

```bash
docker compose up -d
```

<div class="terminal-output"><span class="term-ok">immich_postgres | LOG: database system is ready to accept connections</span>
<span class="term-ok">immich_server   | [Nest] LOG [Bootstrap] Immich Server is listening on http://[::]:2283</span></div>

![Isometric illustration of a database block and an application block coupled on a track, the database block lit first](/images/immich-upgrade-pgvecto-rs-migration-fix-5.jpg)
