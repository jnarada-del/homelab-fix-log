---
title: 'Docker 29 containerd Image Store Builds: Fix Unchanged Compose Rebuilds, Provenance Digest Churn, and Snapshot GC Races'
description: 'Docker 29 enables the containerd image store. Fix Compose rebuilding unchanged containers, provenance digest churn, snapshot GC races, and load ID shifts.'
pubDate: 2026-12-21
updatedDate: 2026-12-21
category: "Docker"
tags:
  - docker
  - docker-compose
  - containerd
  - buildkit
  - provenance
testedVersion: "Docker Engine 29.0.0 – 29.10.2 (containerd image store); Docker Compose v5.0.2 – v5.8.1; Buildx v0.31.1; BuildKit v0.26.3+"
heroImage: "/images/docker-29-compose-build-new-image-id-provenance-snapshot-not-found.jpg"
heroImageAlt: "Isometric illustration of a silver server tower behind a glowing mint-green conveyor loop that cycles a translucent image cube back into the same slot, beside an amber gate holding a rotating tag and a snapshot cube with one amber piece missing"
faq:
  - q: "Why does docker compose up --build recreate containers when every build step is CACHED?"
    a: >-
      On the containerd image store, a locally built image keeps its OCI index and the minimal provenance attestation that Buildx adds by default (enabled by default since Buildx v0.10.0). Provenance carries per-build values such as an invocation ID and timestamps, so the top-level attested index digest — which is the local Image ID on the containerd store — changes on every build even when all filesystem layers are cached. Docker Compose compared that digest (docker/compose#13636) and recreated the container although nothing runnable changed; the older overlay2 store did not keep the attestation index in the same shape, so the problem stayed hidden there. Compose PR #13949 (merged 2026-07-20, first released in Docker Compose v5.4.0 on 2026-08-03) compares the platform image-manifest digest instead, and PR #14112 (merged 2026-08-25, first released in v5.5.1 on 2026-09-03) makes build.provenance: false reach BuildKit through the Bake path. Until you can upgrade, run BUILDX_NO_DEFAULT_ATTESTATIONS=1 docker compose up -d --build or docker compose build --provenance=false.
  - q: "What is failed to prepare extraction snapshot parent snapshot does not exist not found during docker compose build?"
    a: >-
      It is a timing race inside BuildKit while it unpacks image layers into the containerd image store (moby/buildkit#6521), not a parallel-build contention problem: replacing parallel builds with sequential ones still hit the same error (ddev/ddev#8143). During unpack, the Stat shortcut path does not add the snapshot to the lease, so containerd's garbage collector can remove the parent snapshot between the Stat and Prepare calls. BuildKit commit 7cb764d (exporter: fix snapshot GC race during image unpack, 2026-03-06) fixed it by using ApplyLayers and pre-leasing the top chain ID snapshot before that path runs; the issue was closed on 2026-03-09. Upgrade to a Docker Engine, Buildx and BuildKit built from that commit or later (BuildKit v0.35.2, 2026-12-10, is current). If you are pinned to an older build, retry the build (a wrapper with up to 3 attempts mitigated it in ddev/ddev#8142) or temporarily set "features": {"containerd-snapshotter": false} in /etc/docker/daemon.json.
  - q: "Why does docker load give a different image ID on Docker 29 than on Docker 28?"
    a: >-
      It is intended behavior on fresh Docker 29 installs (docker/cli#6670, closed by maintainer vvoland on 2025-12-01 as won't change). The legacy image store used the hash of the OCI image configuration as the image ID, while the containerd image store targets the manifest or index/manifest-list digest instead. Only fresh Docker 29 installs use the containerd image store by default; a Docker 29 installed by upgrading from 28 or below keeps overlay2 and keeps the old image ID, and the new ID assigned on fresh hosts is deterministic (the same tarball gets the same new ID on every fresh Docker 29 host). Compare image tags or OCI configuration digests instead of local Image IDs in CI and deploy scripts, pass --platform when the tarball carries a multi-platform index, or set "containerd-snapshotter": false on the hosts that still need legacy ID compatibility.
sources:
  - title: "Docker Docs — containerd image store with Docker Engine"
    url: "https://docs.docker.com/engine/storage/containerd/"
  - title: "docker/compose#13636 — docker compose build produces different image IDs on each rebuild with containerd image store, but works correctly with overlay2"
    url: "https://github.com/docker/compose/issues/13636"
  - title: "docker/compose#14111 — build.provenance: false is ignored with the containerd image store; up --build recreates unchanged containers"
    url: "https://github.com/docker/compose/issues/14111"
  - title: "moby/buildkit#6521 — Intermittent \"failed to prepare extraction snapshot, parent snapshot does not exist\""
    url: "https://github.com/moby/buildkit/issues/6521"
  - title: "docker/cli#6670 — Image ID changes when loading image from previous versions into a fresh Docker Engine v29 installation on Linux"
    url: "https://github.com/docker/cli/issues/6670"
  - title: "moby/buildkit commit 7cb764d — exporter: fix snapshot GC race during image unpack"
    url: "https://github.com/moby/buildkit/commit/7cb764d22f88abdb8209c28b1017882d6f355400"
  - title: "docker/compose PR #13949 — fix(build): use platform image-manifest digest, not attested index"
    url: "https://github.com/docker/compose/pull/13949"
draft: false
---

**Short answer:** Docker Engine 29.0 makes the containerd image store the default on fresh installations, and that store keeps the OCI index plus Buildx's default provenance attestation, so the local Image ID can change on every build even when every layer is `CACHED` — Compose then recreates unchanged containers on `docker compose up --build` until you reach **Docker Compose v5.4.0+** (PR #13949) and **v5.5.1+** (PR #14112, which makes `build.provenance: false` reach Bake). Two more failures live in the same store: an intermittent `failed to prepare extraction snapshot ... parent snapshot ... does not exist: not found` that BuildKit fixed in commit **7cb764d** (merged via latest BuildKit releases), and a deterministic `docker load` Image ID change on fresh Docker 29 hosts that is intended behavior (docker/cli#6670), not a bug to fix. Until you can upgrade, `BUILDX_NO_DEFAULT_ATTESTATIONS=1`, `--provenance=false`, a 3-attempt build retry, or `"containerd-snapshotter": false` in `daemon.json` each turn off one row.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if Docker 29 was installed fresh on the host (new VM, new disk, rebuilt machine) so the daemon reports <code>driver-type io.containerd.snapshotter.v1</code>; if <code>docker compose up -d --build</code> shows every step as <code>CACHED</code> yet still prints <code>Recreated</code> for containers such as an nginx reverse proxy; if <code>docker compose build</code> intermittently fails with <code>failed to prepare extraction snapshot "...": parent snapshot sha256:... does not exist: not found</code>; or if a <code>docker save</code> tarball built on Docker 28 or earlier arrives with a different Image ID after <code>docker load</code> on the new host. <strong>Also exposed, silently:</strong> anyone who added <code>build.provenance: false</code> to <code>compose.yml</code> and trusted it — on Compose v5.1.1 and the Bake path it is ignored and the attestation is attached anyway; and anyone whose CI compares local Image IDs between a Docker 28 builder and a fresh Docker 29 runner, because the two stores hash different objects and the mismatch will read as a failed deploy. <strong>Not this problem:</strong> a suddenly empty <code>docker images</code> list after 29 (that is the <a href="/blog/docker-29-containerd-image-store-docker-images-empty/">containerd image store hiding the overlay2 images</a>), <code>client version 1.24 is too old. Minimum supported API version is 1.44</code> from an old client (<a href="/blog/docker-29-client-version-too-old-minimum-api-1-44-1-40/">API floor post</a>), published ports that time out because of <code>iptables chain FORWARD has policy DROP</code> or a <code>dockerd SIGABRT</code> under nftables (<a href="/blog/docker-29-nftables-ip-forward-drop-sigabrt/">nftables post</a>), and a host upgraded from 28.x that simply kept <code>overlay2</code> — the graph driver never had the attestation-index churn.</p>
</div>

**Verified against 2026-12-21:** Docker Docs "containerd image store with Docker Engine"; docker/compose issues #13636 (created 2026-03-14, closed 2026-07-20) and #14111 (created 2026-08-20, closed 2026-08-25) with PRs #13949 (merged 2026-07-20) and #14112 (merged 2026-08-25); Docker Compose releases v5.4.0 (2026-08-03), v5.5.0 (2026-08-17), v5.5.1 (2026-09-03) through v5.8.1 (2026-11-27); moby/buildkit#6521 (closed 2026-03-09) and commit `7cb764d` (2026-03-06), BuildKit v0.35.2 (2026-12-10); docker/cli#6670 (2025-11-20, closed 2025-12-01); docker/for-mac#7297; ddev/ddev#8143 and PR #8142.

## Which row is you?

Four different layers fail in the same way — an image identity that changes when the build content did not. Find the exact string you see and jump to its fix.

| Symptom / exact log | Layer | Why it happens | Primary fix |
| :--- | :--- | :--- | :--- |
| All build steps `CACHED`, yet each `docker compose build` prints a new Image ID (`exporting layers` / `writing image` / `naming` take 0.1–0.2 s); `docker compose up -d --build` prints `Recreated` for unchanged services such as nginx reverse-proxy | Compose stale-image check vs containerd index | The containerd store keeps the OCI index with Buildx's default provenance attestation (on by default since Buildx v0.10.0); provenance carries per-build values (invocation ID, timestamps), so the top-level attested index digest — the local Image ID — changes although layers are cached (docker/compose#13636, docker/for-mac#7297) | Upgrade to **Docker Compose v5.4.0+** (PR #13949 compares the platform image-manifest digest); until then `BUILDX_NO_DEFAULT_ATTESTATIONS=1` or `docker compose build --provenance=false` |
| `build.provenance: false` in `compose.yml` has no effect; containers are still recreated on every `up --build`, while `BUILDX_NO_DEFAULT_ATTESTATIONS=1` does stop it (Compose v5.1.1 + Docker 29.3.1) | Compose → Bake attestation mapping | In the per-service Bake path the `provenance`/`sbom` field was silently omitted when `false` (struct `omitempty`), so BuildKit applied its default and attached the attestation anyway (docker/compose#14111) | Upgrade to **Docker Compose v5.5.1+** (PR #14112 emits `type=...,disabled=true`); before that use the env var or CLI flag |
| Intermittent build failure: `failed to prepare extraction snapshot "extract-... sha256:...": parent snapshot sha256:... does not exist: not found` (`docker compose build` on Docker 29 + Compose v5.0.2+ / Buildx v0.31.1 / BuildKit v0.26.3) | BuildKit exporter ↔ containerd GC | Timing race during image unpack: the `Stat` shortcut path does not add the snapshot to the lease, so containerd garbage collection can collect the parent snapshot between `Stat` and `Prepare` (moby/buildkit#6521); sequential builds still hit it (ddev/ddev#8143) | Upgrade to a release built from BuildKit commit `7cb764d` (2026-03-06, uses `ApplyLayers` and pre-leases the top chain ID snapshot); meanwhile retry (up to 3 attempts) or temporarily `"containerd-snapshotter": false` |
| Image built and `docker save`d on Docker 28 or earlier gets a **different Image ID** after `docker load` on a fresh Docker 29 host; the same tarball gets the same new ID on every fresh host; an upgraded 29 host (overlay2) keeps the old ID | Image store identity | Old store hashes the OCI image **configuration** as the Image ID; the containerd store targets the **manifest or index/manifest-list** digest — intended, won't change (maintainer vvoland, docker/cli#6670) | Don't compare local Image IDs across stores: compare tags or OCI config digests (and pass `--platform` for multi-platform tarballs); only hosts that need legacy IDs set `"containerd-snapshotter": false` |

![Isometric illustration of four white plinth dioramas: a mint conveyor loop cycling one container cube back to the same slot under a rotating amber tag, an amber gate blocking a mint cube beside an unused lever, a silver cube whose parent block dissolves into amber particles, and a silver crate moved to a new tray with a differently shaped tag](/images/docker-29-compose-build-new-image-id-provenance-snapshot-not-found-1.jpg)

## Docker 28 vs Docker 29 fresh vs Docker 29 upgrade: which hosts can hit these rows

The first question is not the Compose version — it is which image store the daemon is actually using. The documentation is explicit that the containerd image store is the default for **Docker Engine 29.0 and later on fresh installations**, and that a host upgraded from an earlier version keeps the legacy graph drivers (`overlay2`) until you enable the containerd store yourself.

| Host | `docker info -f '{{ .DriverStatus }}'` | What the Image ID is | Rows that apply |
| :--- | :--- | :--- | :--- |
| Docker 28.x or older (overlay2 graph driver) | Graph-driver block, for example `[[Backing Filesystem extfs ...]]` | Hash of the OCI image configuration | None of the four. Rebuild IDs stay stable, and `docker save`/`docker load` keeps the same ID |
| Upgraded 28 → 29, legacy store kept | Same overlay2-style graph-driver block (`Storage Driver: overlay2`) | Hash of the OCI image configuration | None directly. `docker load` keeps the old ID (docker/cli#6670); attestation-index churn is not stored the same way here |
| Fresh Docker 29 install (containerd image store, default) | `[[driver-type io.containerd.snapshotter.v1]]` (`Storage Driver: overlayfs`) | Manifest or index/manifest-list digest; with Buildx default provenance, the top-level attested index | All four rows |

The docs also list two consequences you will meet right after switching stores, both worth knowing before you blame a build: the containerd store keeps images in **both compressed and uncompressed** form, so disk usage is higher than with the legacy drivers; and containerd uses a **separate storage path from the Docker data directory**, so a custom `data-root` partition is not automatically used by containerd — it has to be configured separately. Switching the backend (`"features": {"containerd-snapshotter": false}` in `/etc/docker/daemon.json`) temporarily hides the images and containers created with the other backend; they stay on disk and the volumes remain, and switching back brings them into view. That hiding behavior is covered in the <a href="/blog/docker-29-containerd-image-store-docker-images-empty/">empty `docker images` post</a>.

## Version timeline: which release carries each fix

The three fixes landed on three different schedules. If you are below one of these versions, that row is still live on your host.

| Change | Issue / PR | Merged | First release with the fix |
| :--- | :--- | :--- | :--- |
| Compose stops comparing the attested index digest and uses the platform image-manifest digest | docker/compose#13636 → PR #13949 | 2026-07-20 | Docker Compose **v5.4.0** (2026-08-03) |
| Image digest reconciliation overhaul — existing containers may be recreated once on the first `compose up` after upgrading, as digests are re-evaluated | docker/compose PRs #14011, #14041 | — | Docker Compose **v5.5.0** (2026-08-17) |
| `build.provenance: false` (and `sbom: false`) honored in the per-service Bake attestation | docker/compose#14111 → PR #14112 | 2026-08-25 | Docker Compose **v5.5.1** (2026-09-03); latest **v5.8.1** (2026-11-27) |
| BuildKit snapshot GC race during image unpack | moby/buildkit#6521 → commit `7cb764d` | 2026-03-06 (issue closed 2026-03-09) | Any BuildKit built at or after that commit — BuildKit **v0.35.2** (2026-12-10) contains it |
| `docker load` Image ID differs on fresh Docker 29 | docker/cli#6670 | Closed 2025-12-01 as "won't change" | No fix — intended image-store identity change |

A detail from the issue thread that explains the whole first row: the Compose maintainer `crazy-max` wrote that once attestations are attached, the published artifact is the top-level image or index descriptor, and its digest legitimately changes when provenance metadata changes even if the runnable image content does not — *"Compose should not compare that top-level attested image/index digest for this use case"* and instead compare the subject platform manifest digest, or possibly the image config digest. PR #13949 implements exactly that: *"Compare the digest of the 'image' kind manifest instead, selected for the target platform and restricted to locally available manifests, so it is deterministic and reflects only config + layers."* In the older `overlay2` store the attestation index is not preserved in the same local shape, which is why the same Compose file behaved on Docker 28 and churned on fresh Docker 29.

![Isometric illustration of three ascending white stair steps, each holding a small silver server block with a glowing mint cube marker, an amber gear on the middle step and a bright mint glow on the top step, connected by thin mint pipes](/images/docker-29-compose-build-new-image-id-provenance-snapshot-not-found-2.jpg)

## Four commands that say which row you are

Run these on the host that misbehaves, before changing anything. Every command maps to one row in the table above.

```bash
# 1. Which image store is the daemon actually using?
docker info -f '{{ .DriverStatus }}'
# [[driver-type io.containerd.snapshotter.v1]] -> containerd image store: all four rows can apply
# [[Backing Filesystem extfs ...]] (Storage Driver overlay2) -> legacy store: none of these four rows

# 2. Compose and Buildx versions — the two fixes are version-gated (Compose >= v5.4.0 for #13949, >= v5.5.1 for #14112)
docker compose version && docker buildx version

# 3. Prove the churn: build twice with nothing changed and compare the Image ID
docker compose build && docker images --format '{{.ID}}' --filter reference='*<project>-*'
docker compose build && docker images --format '{{.ID}}' --filter reference='*<project>-*'
# same ID after two CACHED builds -> no churn
# different ID both times with every step CACHED -> attested index churn (row 1 or row 2)

# 4. Read the ID the daemon stores for the image and any registry digest attached
docker image inspect <image:tag> --format '{{.Id}}'
docker image inspect <image:tag> --format '{{json .RepoDigests}}'
# On the containerd store .Id is a manifest/index digest; a new .Id with the same layers is the attestation, not your code
```

Read step 1 first: if `DriverStatus` shows a graph-driver block rather than `io.containerd.snapshotter.v1`, the containerd image store is not active and these four rows are the wrong tree. If step 1 shows the snapshotter and step 3 prints a different ID after two builds whose every step was `CACHED`, you are on row 1 (or row 2 if `compose.yml` already sets `build.provenance: false` on Compose below v5.5.1). Step 4 is the sanity check: two different `.Id` values with identical layer content mean only the attestation index moved. The snapshot race (row 3) leaves no state behind — it shows up only as a failed build in Compose output or in the daemon log with the exact string `failed to prepare extraction snapshot`.

![Isometric illustration of a floating silver magnifying glass over a white control panel slab with four rounded silver buttons and glowing mint and amber indicator cubes, beside a translucent mint image cube](/images/docker-29-compose-build-new-image-id-provenance-snapshot-not-found-3.jpg)

## Fix 1 — stop unchanged `docker compose up --build` from recreating containers

This is the rebuild churn in docker/compose#13636 and docker/for-mac#7297. All build steps show `CACHED`, but the final image is written under a new ID: the exporting steps (`exporting layers`, `writing image`, `naming`) take 0.1–0.2 seconds instead of 0.0, as the reporter measured, because BuildKit attaches a fresh provenance attestation to the OCI index. A commenter on the issue reproduced it with Compose v5.1.1 and Docker 29.3.1, and reported that the only-stop-change was the daemon-level workaround: *"In our case nginx reverse-proxy along with all other containers would constantly recreate on `docker compose up -d --build`. Once applied the workaround to `daemon.json` this stopped and only containers which actually had changes would be recreated."*

**Immediate workaround (keeps the image and its attestation format compatible).** The environment variable suppresses default attestations for the build; the CLI flag does the same per build:

```bash
# 1. Confirm the version window before choosing a workaround
docker compose version
docker buildx version
# Compose >= v5.4.0 (PR #13949) and >= v5.5.1 (PR #14112): upgrade path is available

# 2. Workaround A — suppress the default provenance attestation for this command
BUILDX_NO_DEFAULT_ATTESTATIONS=1 docker compose up -d --build

# 3. Workaround B — same effect through the image-mode build flag
docker compose build --provenance=false
docker compose up -d --no-build

# 4. Verify: run the build/up twice with nothing changed; the second run must say Running, not Recreated
BUILDX_NO_DEFAULT_ATTESTATIONS=1 docker compose up -d --build
docker ps --format '{{.Names}} {{.ID}} {{.Status}}'
BUILDX_NO_DEFAULT_ATTESTATIONS=1 docker compose up -d --build
# second run: containers keep the same ID (no "Recreated")
```

**Root fix — upgrade Docker Compose.** PR #13949 (merged 2026-07-20) changed the staleness check on both the build and up sides to compare the platform image-manifest digest rather than the attested index digest; it first shipped in v5.4.0 (2026-08-03). v5.5.0 (2026-08-17) then overhauled digest reconciliation (PRs #14011, #14041) and its release note warns that existing containers may be recreated the first time you run `compose up` after upgrading, as the digests are re-evaluated with the new logic — expect one extra recreation, then stability.

```bash
# 5. Upgrade the Compose plugin (Docker's apt repository package name shown; adjust to how Compose was installed)
sudo apt update && sudo apt install docker-compose-plugin
docker compose version
# Docker Compose version v5.5.1 or later (v5.8.1, 2026-11-27, is current)

# 6. Prove the churn is gone: two plain builds with nothing changed must keep one Image ID
docker compose build && docker images --format '{{.ID}}' --filter reference='*<project>-*'
docker compose build && docker images --format '{{.ID}}' --filter reference='*<project>-*'
# same ID both times

# 7. And one plain up --build must keep the container
docker compose up -d --build
docker compose up -d --build
# second run prints "Running", not "Recreated"
```

**Last resort — return to the legacy store.** Only do this if you are pinned below the fixed Compose versions and cannot upgrade: add `"features": {"containerd-snapshotter": false}` to `/etc/docker/daemon.json` and restart the daemon. Images built with the containerd store become hidden (not deleted) and you will need to re-pull or rebuild them under `overlay2`; volumes stay. Docker now calls the legacy graph drivers deprecated, so this buys time rather than a destination. Back up the file first — the rollback table has the exact commands.

![Isometric illustration of a matte white slab with a silver server tower, a mint-green pipe carrying translucent mint image cubes around a closed amber rotating gate, and a mint lever switching off a stamping press that left amber tag ribbons](/images/docker-29-compose-build-new-image-id-provenance-snapshot-not-found-4.jpg)

## Fix 2 — make `build.provenance: false` actually reach BuildKit

If you already added `build.provenance: false` to `compose.yml` and still saw `Recreated`, you are on row 2. On Compose v5.1.1 with Docker 29.3.1 (Docker Desktop, macOS), issue docker/compose#14111 shows the field had no effect: in the per-service Bake path the `provenance`/`sbom` entry was omitted when set to `false` (the struct field is `omitempty`), so BuildKit fell back to its default and attached an attestation anyway. Setting `BUILDX_NO_DEFAULT_ATTESTATIONS=1` did stop it, which is how the reporter knew the compose file value was never reaching BuildKit.

PR #14112 fixed it by emitting an explicit disable signal, `"type=<t>,disabled=true"`, which BuildKit's `Attest.UnmarshalText` parses as `Disabled: true`. It was merged 2026-08-25 and first shipped in **Docker Compose v5.5.1** (2026-09-03).

```bash
# 1. Check which Compose version you have — v5.5.1 or later carries PR #14112
docker compose version

# 2. Keep the setting in compose.yml; the fix makes it effective without changing the file
#    services:
#      app:
#        build:
#          context: .
#          provenance: false

# 3. Until you upgrade, the env var overrides the ignored field
BUILDX_NO_DEFAULT_ATTESTATIONS=1 docker compose up -d --build

# 4. After upgrading to v5.5.1+, confirm the setting alone is enough
docker compose up -d --build
docker compose up -d --build
# second run: "Running" (same container ID), no "Recreated"
```

## Fix 3 — survive the intermittent `parent snapshot does not exist` race

The error string from moby/buildkit#6521, reported on Docker 29.0.0+ with Compose v5.0.2+ (Buildx Bake backend), Buildx v0.31.1 and BuildKit v0.26.3, looks like this:

```text
target db: failed to solve: failed to prepare extraction snapshot "extract-858612528-gZrz sha256:e0886c7aa88e7c79e4aa5d82b65912b2655a9b2ea2d786015d45c5c520bac9cd": parent snapshot sha256:229f09ed1eea9863d1888344c1f0b69321aa8af1f4bfb1a107b408b1d3697bba does not exist: not found
```

The issue's key finding was negative: replacing parallel builds with sequential ones did **not** fix it (ddev/ddev#8143 implemented sequential service builds for #8136 and the error still occurred), so the cause is not parallel contention. The fix commit describes the actual mechanism — *"Use ApplyLayers instead of per-layer ApplyLayer loop to allow recursive parent rebuild when GC collects a parent snapshot between Stat and Prepare calls. Pre-lease the top chain ID snapshot before calling ApplyLayers so that GC cannot collect it during the Stat shortcut path which does not add snapshots to the lease."* It was committed 2026-03-06 (`7cb764d`) and the issue was closed 2026-03-09.

```bash
# 1. See the failure in the build output or the daemon log
docker compose build 2>&1 | grep -E 'failed to prepare extraction snapshot|parent snapshot'
journalctl -u docker --since today --no-pager | grep -c 'failed to prepare extraction snapshot'
# a hit confirms the race; the next retry often succeeds because the window is timing-based

# 2. Root fix: move the whole build chain to a release built from BuildKit 7cb764d or later
docker version --format '{{.Server.Version}}'
docker buildx version
# check your Engine's bundled BuildKit / Buildx release notes for this 2026-03-06 exporter fix;
# BuildKit v0.35.2 (2026-12-10) contains it
sudo apt update && sudo apt install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
docker version --format '{{.Server.Version}}' && docker buildx version

# 3. Workaround while pinned: retry the build up to three times (the retry wrapper from ddev/ddev#8142 mitigated it)
for i in 1 2 3; do
  docker compose build && break
  echo "build attempt $i failed, retrying"
done

# 4. Last resort: temporarily hide the containerd store on hosts that cannot be upgraded
sudo cp /etc/docker/daemon.json /etc/docker/daemon.json.bak 2>/dev/null || true
# set "features": {"containerd-snapshotter": false} in /etc/docker/daemon.json, then:
python3 -m json.tool /etc/docker/daemon.json > /dev/null && echo "JSON OK"
sudo systemctl restart docker
docker info -f '{{ .DriverStatus }}'
# graph-driver block (overlay2) — existing containerd images are hidden, not deleted; re-pull or rebuild
```

The retry wrapper fixes nothing — it only steps around a timing window. On a fresh Docker 29 host that builds many services in one `docker compose up`, treat the upgrade as the fix and the loop as a bridge.

![Isometric illustration of a glowing mint-green ribbon tying a translucent mint snapshot cube to its parent silver block on a white slab, a grey broom sweeping past in the background, and a repaired silver chain link glowing softly](/images/docker-29-compose-build-new-image-id-provenance-snapshot-not-found-5.jpg)

## Fix 4 — compare the right identity after `docker load`

Reported in docker/cli#6670 on Docker 29.0.2 (linux/amd64): an image built and exported with `docker save` on Docker 28 or earlier, then loaded into a fresh Docker 29 installation, comes back under a different image ID. The same report records three confirmations that narrow it: an upgraded Docker 29 host (which keeps overlay2) retains the old ID; the new ID is deterministic, so loading the same tarball into several fresh Docker 29 hosts gives the same new ID on all of them; and the issue could not be reproduced on Windows with the same versions. Maintainer `vvoland` closed it on 2025-12-01: *"Old image store uses the hash of a OCI image configuration as an image ID and containerd targets the manifest or index/manifest-list instead. I understand this might be a breaking change, but it's required to persist the actual identity of the image and properly support multi-platform content. […] this won't change."*

```bash
# 1. Load the tarball and read the local ID the new store assigned
docker load -i test-image.tar
docker image inspect test-image:latest --format '{{.Id}}'
# a fresh Docker 29 host prints a different ID than the Docker 28 builder showed

# 2. Record what the two stores agree on: the tag, plus any registry digest attached to the image
docker image inspect test-image:latest --format '{{json .RepoTags}} {{json .RepoDigests}}'
# and compare content, not the store-specific ID: on the Docker 28 builder the local ID was the OCI
# image configuration hash, which is the config digest inside the saved tarball's manifest — carry that
# digest (or the immutable tag) through the pipeline instead of the local Image ID

# 3. Make multi-platform tarballs explicit: since Docker 29.0.0 docker save and docker load accept --platform
docker save --platform linux/amd64 -o test-image-amd64.tar test-image:latest
docker load --platform linux/amd64 -i test-image-amd64.tar

# 4. Only on hosts that must keep legacy IDs (for example a tool that hardcodes the config hash as the Image ID):
sudo cp /etc/docker/daemon.json /etc/docker/daemon.json.bak 2>/dev/null || true
# set "features": {"containerd-snapshotter": false} in /etc/docker/daemon.json
python3 -m json.tool /etc/docker/daemon.json > /dev/null && echo "JSON OK"
sudo systemctl restart docker
docker info -f '{{ .DriverStatus }}'
# graph-driver block (overlay2): loaded IDs match Docker 28 again; containerd-store images are hidden until you switch back
```

The practical rule for CI and deploy scripts: never carry a local Image ID across an image-store boundary. Compare the image **tag** (if you use immutable tags or digests from a registry), the **OCI configuration digest** (same on both stores, because both stores derive from the same config), or the platform manifest digest your pipeline built. That is the same identity boundary PR #13949 chose for Compose.

![Isometric illustration of two silver storage trays side by side on a white slab, a translucent mint image cube lifted by a small silver crane from the left tray to the right tray where its round silver tag becomes a glowing mint cube tag, with a small mint check-mark block beside the right tray](/images/docker-29-compose-build-new-image-id-provenance-snapshot-not-found-6.jpg)

## Verification

Run this after any of the fixes — on the Docker 29 fresh-install host, not on the builder.

```bash
# 1. Image store is still the containerd snapshotter (and the daemon is healthy)
docker info -f '{{ .DriverStatus }}'
systemctl is-active docker
# [[driver-type io.containerd.snapshotter.v1]] / active

# 2. Compose and Buildx are on a release that carries PR #13949 and #14112
docker compose version && docker buildx version
# Compose v5.5.1+ (or at least v5.4.0 if you only need #13949)

# 3. Rebuild churn is gone: two builds, one Image ID
docker compose build && docker images --format '{{.ID}}' --filter reference='*<project>-*'
docker compose build && docker images --format '{{.ID}}' --filter reference='*<project>-*'
# identical IDs

# 4. up --build leaves unchanged containers alone
docker compose up -d --build
docker compose up -d --build
docker ps --format '{{.Names}} {{.ID}}'
# second run: "Running", container ID unchanged

# 5. No snapshot race in the latest build
docker compose build 2>&1 | grep -c 'parent snapshot'
journalctl -u docker --since "1 hour ago" --no-pager | grep -c 'failed to prepare extraction snapshot'
# 0 and 0

# 6. Image identity checked the way the pipeline does it (tag or config digest, not local ID)
docker image inspect <image:tag> --format '{{.Id}}'
```

Step 3 and 4 together are the verdict for the first two rows: the first proves the build output is stable, the second proves Compose's staleness check agrees. If step 3 returns the same ID but step 4 still prints `Recreated`, look at the compose file for a `build.provenance: false` that is not yet honored (Fix 2) or a Compose older than v5.5.0 whose digest reconciliation re-evaluates once after the upgrade.

## Rollback, backups, and what each change costs

| Change | How to undo (with backup) | What it costs while applied |
| :--- | :--- | :--- |
| `BUILDX_NO_DEFAULT_ATTESTATIONS=1` / `--provenance=false` (workaround) | Nothing to undo — remove the prefix or the flag; no file changes | Built images carry no provenance/SBOM attestation, so supply-chain tools that inspect attestations lose that metadata until you use the upgraded Compose path |
| Upgrade Docker Compose to v5.4.0–v5.5.1+ | `docker compose version` first; pin and reinstall the previous plugin package version if you must return; there is no in-place downgrade command | One-time container recreation on the first `compose up` after v5.5.0 as digests are re-evaluated; a pipeline that pinned Compose v5.1.x behavior may see changed recreate decisions |
| Upgrade Docker Engine / Buildx / BuildKit (snapshot race fix) | Pin the previous package versions and reinstall, then `sudo systemctl restart docker`; containers restart unless they have a restart policy | The daemon restart interrupts running containers; a major Engine jump brings other 29.x changes (API floor 1.44, nftables, containerd store defaults) — read the Engine 29 release notes before a blind upgrade |
| `"features": {"containerd-snapshotter": false}` in `/etc/docker/daemon.json` | `sudo cp /etc/docker/daemon.json /etc/docker/daemon.json.bak` **before** editing; restore the `.bak`, `python3 -m json.tool /etc/docker/daemon.json`, `sudo systemctl restart docker`, then `docker info -f '{{ .DriverStatus }}'` | Images and containers built with the containerd store are hidden (not deleted) and must be re-pulled or rebuilt; multi-platform local builds and attestation-bearing images stop working; Docker now calls the graph drivers deprecated, so this is a temporary retreat |
| Changing CI to compare tags / OCI config digests / platform manifest instead of local Image IDs | Keep the old comparison output in the job log for one run; revert the script commit if needed | A script that legitimately depended on the old config-hash ID must be updated at the same time; until every runner is on the new rule, mixed comparisons will false-fail |
| `build.provenance: false` in `compose.yml` | Remove the line and redeploy; no daemon change | With the fix in v5.5.1+ this genuinely disables provenance for that service, so you lose attestation metadata on purpose; leave it out if your registry policy requires attestations |

The containerd store is not an upgrade you can half-apply: switching back to `overlay2` hides every image built since the switch. Write down the `DriverStatus` line and the Compose version of each host before changing anything; the three failures above are all identity comparisons in different layers, and a rollback is just another store switch.

## Ten things that waste a week

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Treating the rebuild churn as a BuildKit cache problem | Every step says `CACHED`, yet the ID changes each time and `exporting layers` takes 0.1–0.2 s | The layers are cached; the provenance attestation attached to the OCI index is new. Cache flags do not touch it — the fix is Compose v5.4.0+ or suppressing default attestations |
| Assuming Docker 28 and Docker 29 behave the same on `docker compose build` | It worked on the old host, the new fresh 29 host recreates every container on each deploy | Fresh 29 installs default to the containerd image store, which stores the attested index locally; an upgraded 29 host keeps overlay2 and hides the issue |
| Trusting `build.provenance: false` on Compose v5.1.x | The line is in `compose.yml`, containers still recreate, `BUILDX_NO_DEFAULT_ATTESTATIONS=1` fixes it | On the Bake path the `false` value was omitted (docker/compose#14111). Fixed in PR #14112 / v5.5.1 (2026-09-03) |
| "Fixing" the snapshot race by serializing service builds | You build one service at a time and still hit `parent snapshot ... does not exist: not found` | The race is BuildKit unpack vs containerd GC, not parallel builds (ddev/ddev#8143 experiment in moby/buildkit#6521); only commit `7cb764d` removes it |
| Retrying forever instead of upgrading | The retry loop usually passes, so the upgrade slides | Retry only steps around a timing window; the daemon journal still records `failed to prepare extraction snapshot` and a full disk or slow I/O makes it fail twice in a row |
| Checking `Storage Driver` only | It prints `overlayfs` on containerd, which looks close to `overlay2` | Use `docker info -f '{{ .DriverStatus }}'`; the snapshotter line `[[driver-type io.containerd.snapshotter.v1]]` is the unambiguous marker (Docker Docs) |
| Comparing local Image IDs in CI across a builder and a fresh Docker 29 runner | The deploy step fails because the ID from `docker save` does not match `docker load` | The two stores hash different objects (config vs manifest/index), by design (docker/cli#6670). Compare tags or OCI config digests |
| Forgetting `--platform` on multi-platform tarballs | `docker load` picks an unexpected manifest or the digest comparison still mismatches | Docker 29's `docker save`/`docker load` accept `--platform`; make the platform explicit when the tarball carries an index |
| Switching back to overlay2 to "get the old IDs back" and losing sight of images | `docker images` looks empty after the switch | Both backends hide, never delete, the other's images (Docker Docs); volumes stay. You must rebuild or re-pull the containerd-built images |
| Expecting a disk-space windfall from the containerd store | Disk fills faster on a small root partition after moving to 29 | The store keeps compressed and uncompressed layers, and containerd uses its own storage path separate from Docker's `data-root` — configure it separately on custom-partition hosts |

## FAQ

**Why does docker compose up --build recreate containers when every build step is CACHED?**
On the containerd image store, a locally built image keeps its OCI index and the minimal provenance attestation that Buildx adds by default (enabled by default since Buildx v0.10.0). Provenance carries per-build values such as an invocation ID and timestamps, so the top-level attested index digest — which is the local Image ID on the containerd store — changes on every build even when all filesystem layers are cached. Docker Compose compared that digest (docker/compose#13636) and recreated the container although nothing runnable changed; the older overlay2 store did not keep the attestation index in the same shape, so the problem stayed hidden there. Compose PR #13949 (merged 2026-07-20, first released in Docker Compose v5.4.0 on 2026-08-03) compares the platform image-manifest digest instead, and PR #14112 (merged 2026-08-25, first released in v5.5.1 on 2026-09-03) makes build.provenance: false reach BuildKit through the Bake path. Until you can upgrade, run BUILDX_NO_DEFAULT_ATTESTATIONS=1 docker compose up -d --build or docker compose build --provenance=false.

**What is failed to prepare extraction snapshot parent snapshot does not exist not found during docker compose build?**
It is a timing race inside BuildKit while it unpacks image layers into the containerd image store (moby/buildkit#6521), not a parallel-build contention problem: replacing parallel builds with sequential ones still hit the same error (ddev/ddev#8143). During unpack, the Stat shortcut path does not add the snapshot to the lease, so containerd's garbage collector can remove the parent snapshot between the Stat and Prepare calls. BuildKit commit 7cb764d (exporter: fix snapshot GC race during image unpack, 2026-03-06) fixed it by using ApplyLayers and pre-leasing the top chain ID snapshot before that path runs; the issue was closed on 2026-03-09. Upgrade to a Docker Engine, Buildx and BuildKit built from that commit or later (BuildKit v0.35.2, 2026-12-10, is current). If you are pinned to an older build, retry the build (a wrapper with up to 3 attempts mitigated it in ddev/ddev#8142) or temporarily set "features": {"containerd-snapshotter": false} in /etc/docker/daemon.json.

**Why does docker load give a different image ID on Docker 29 than on Docker 28?**
It is intended behavior on fresh Docker 29 installs (docker/cli#6670, closed by maintainer vvoland on 2025-12-01 as won't change). The legacy image store used the hash of the OCI image configuration as the image ID, while the containerd image store targets the manifest or index/manifest-list digest instead. Only fresh Docker 29 installs use the containerd image store by default; a Docker 29 installed by upgrading from 28 or below keeps overlay2 and keeps the old image ID, and the new ID assigned on fresh hosts is deterministic (the same tarball gets the same new ID on every fresh Docker 29 host). Compare image tags or OCI configuration digests instead of local Image IDs in CI and deploy scripts, pass --platform when the tarball carries a multi-platform index, or set "containerd-snapshotter": false on the hosts that still need legacy ID compatibility.

## Sources

- Docker Docs — containerd image store with Docker Engine (default on fresh Docker Engine 29.0+ installs, upgraded hosts keep overlay2; `docker info -f '{{ .DriverStatus }}'` → `[[driver-type io.containerd.snapshotter.v1]]`; `overlayfs` default snapshotter; compressed + uncompressed layers; separate storage path from the Docker data directory; switching backends hides images and containers, data remains on disk): https://docs.docker.com/engine/storage/containerd/
- docker/compose#13636 — `docker compose build` produces different image IDs on each rebuild with containerd image store, but works correctly with overlay2 (created 2026-03-14, closed 2026-07-20; CACHED steps with new ID, `exporting layers` 0.1–0.2 s, Compose v5.1.0 + Engine 29.3.0; maintainer analysis of the attested index digest): https://github.com/docker/compose/issues/13636
- docker/compose PR #13949 — fix(build): use platform image-manifest digest, not attested index (merged 2026-07-20; first released in v5.4.0, 2026-08-03): https://github.com/docker/compose/pull/13949
- docker/compose#14111 — build.provenance: false is ignored with the containerd image store; up --build recreates unchanged containers (Compose v5.1.1 + Docker 29.3.1; `BUILDX_NO_DEFAULT_ATTESTATIONS=1` works): https://github.com/docker/compose/issues/14111
- docker/compose PR #14112 — fix(build): honor provenance/sbom false in per-service bake attest (merged 2026-08-25; `type=<t>,disabled=true`; first released in v5.5.1, 2026-09-03): https://github.com/docker/compose/pull/14112
- docker/compose PR #14011 / #14041 — new image digest reconciliation process (release note in v5.5.0, 2026-08-17: existing containers may be recreated once after upgrading): https://github.com/docker/compose/releases/tag/v5.5.0
- Docker Compose releases — v5.4.0 (2026-08-03, contains #13949), v5.5.1 (2026-09-03, contains #14112), latest v5.8.1 (2026-11-27): https://github.com/docker/compose/releases
- moby/buildkit#6521 — Intermittent "failed to prepare extraction snapshot, parent snapshot does not exist" (Docker 29.0.0+ / Compose v5.0.2+ / Buildx v0.31.1 / BuildKit v0.26.3; full error string; sequential builds do not help, retry up to 3 attempts mitigates): https://github.com/moby/buildkit/issues/6521
- moby/buildkit commit `7cb764d` — exporter: fix snapshot GC race during image unpack (2026-03-06; ApplyLayers and pre-leasing the top chain ID snapshot; Fixes #6521): https://github.com/moby/buildkit/commit/7cb764d22f88abdb8209c28b1017882d6f355400
- ddev/ddev#8143 — fix(compose): Implement sequential service builds to avoid BuildKit race condition, for #8136 (sequential build experiment); ddev/ddev#8142 — retry approach referenced in #6521: https://github.com/ddev/ddev/issues/8143
- docker/cli#6670 — Image ID changes when loading image from previous versions into a fresh Docker Engine v29 installation on Linux (Docker 29.0.2; deterministic new ID; upgrade keeps ID; vvoland's 2025-12-01 explanation of config hash vs manifest/index digest): https://github.com/docker/cli/issues/6670
- docker/for-mac#7297 — New image id with every build (open; same rebuild Image ID symptom): https://github.com/docker/for-mac/issues/7297
