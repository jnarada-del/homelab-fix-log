---
title: 'Rootless Docker 29.10.2 "docker cp" Fails with "lchownat: invalid argument" (#54536)'
description: 'Fix rootless Docker 29.10.2 "docker cp" failing with "lchownat: invalid argument": the uid_map gap, why -a does not help, and two working workarounds.'
pubDate: 2026-12-30
updatedDate: 2026-12-30
category: "Docker"
tags:
  - docker
  - rootless
  - docker-cp
  - uid-gid
  - troubleshooting
testedVersion: "Docker Engine 29.10.2 (RootlessKit 3.4.0+dev) / docker/cli 29.5.3–29.10.2"
heroImage: "/images/docker-29-rootless-docker-cp-lchown-invalid-argument-fix.jpg"
heroImageAlt: "Isometric illustration of a brushed silver server tower on a white plinth linked by a transparent glass tube to a brushed silver cubic container block, with a frosted amber ring blocking an amber cube at the junction and glowing mint cubes arriving through a clear bypass tube over the top"
faq:
  - q: "Does docker cp -a preserve source UID/GID or change ownership to the container user?"
    a: >-
      The docs still describe -a (--archive) as "Archive mode (copy all uid/gid information)" and say it sets ownership to the source, but docker/cli#6870 reports the reverse behavior. On a rootful Docker 29.5.3 / Docker Desktop 4.79.0 daemon, copying a host file owned by 1234:5678 into an alpine container started with --user nobody produced 1234:5678 without -a and 65534:65534 with -a (cspotcode, 2026-06-30). PR docker/cli#7173 (2026-08-11, OPEN, unmerged) clarifies the daemon path copyUIDGID to applyTarCopyUserOptions: -a remaps ownership to the container user, while without -a the source uid/gid from the tar are kept. In rootless #54536, roopeshvs added that -a does not bypass the error when the container has no User set, because it falls back to the archive's IDs.
  - q: "Why does lchown fail with invalid argument only in rootless mode?"
    a: >-
      A rootless container runs inside a user namespace with a limited /proc/self/uid_map. In #54536 the map is 0 100999 1 (host UID 100999 becomes container root) plus 1 362144 65537 (container IDs 1–65537), so the host file's numeric owner 100999 is carried in the tar as a container-side ID that has no mapping. The extractor calls Lchown with that ID and the kernel returns EINVAL, which the daemon prints as "lchownat binary: invalid argument". A rootful daemon is not restricted to a subordinate range, which is why the same docker cp keeps 1234:5678 on rootful in docker/cli#6870.
  - q: "Is there a fix for #54536 in Docker 29.10.2 or a later release?"
    a: >-
      No fix was published as of 2026-12-30. moby/moby#54536 was opened on 2026-12-28 and is still OPEN with the kind/bug label; its only comment (roopeshvs, 2026-12-29) calls it the same limitation as #39894 (2019, CLOSED), and the docs wording PR docker/cli#7173 (2026-08-11) is open and unmerged. Two workarounds are given: stream a tar archive with --numeric-owner --owner=0 --group=0 into docker cp -, or extend /etc/subuid and /etc/subgid to cover 100999.
sources:
  - title: "moby/moby issue #54536 — Rootless docker cp without -a fails on Alpine with lchown: invalid argument (alexvas, opened 2026-12-28, OPEN, kind/bug; reproduction on Docker Engine 29.10.2 and comment by roopeshvs, 2026-12-29)"
    url: "https://github.com/moby/moby/issues/54536"
  - title: "moby/moby issue #39894 — docker cp fails in rootless mode (mike2307, 2019-09-10, CLOSED; cited in #54536 as the same limitation)"
    url: "https://github.com/moby/moby/issues/39894"
  - title: "docker/cli issue #6870 — docker cp -a docs incorrect (cspotcode, 2026-03-19, OPEN; rootful Docker 29.5.3 / Docker Desktop 4.79.0 reproduction, 2026-06-30)"
    url: "https://github.com/docker/cli/issues/6870"
  - title: "docker/cli pull request #7173 — docs(cp): clarify -a sets ownership to the container user (locker95, 2026-08-11, OPEN, unmerged)"
    url: "https://github.com/docker/cli/pull/7173"
  - title: "Docker Docs — docker container cp reference (description of ownership and the -a, --archive option)"
    url: "https://docs.docker.com/reference/cli/docker/container/cp/"
  - title: "docker/cli at 57d3ebd — cli/command/container/cp.go (lines 421–468: local-path copy packages with TarResource and sends CopyUIDGID=false without -a)"
    url: "https://github.com/docker/cli/blob/57d3ebd/cli/command/container/cp.go#L421-L468"
  - title: "moby/moby at d47b472 — daemon/archive_unix.go (lines 101–158: no explicit ownership override in the CopyUIDGID=false branch)"
    url: "https://github.com/moby/moby/blob/d47b472/daemon/archive_unix.go#L101-L158"
  - title: "moby/moby at d47b472 — vendor/github.com/moby/go-archive/archive.go (lines 649–662: uses tar header UID/GID when no override is set and calls Lchown)"
    url: "https://github.com/moby/moby/blob/d47b472/vendor/github.com/moby/go-archive/archive.go#L649-L662"
draft: false
---

**Short answer:** On Docker Engine **29.10.2** in rootless mode, copying a local file with plain `docker cp` into a container whose `/proc/self/uid_map` does not map the file's numeric owner fails with `Error response from daemon: failed to Lchown "binary" for UID 100999, GID 100999: lchownat binary: invalid argument` (moby/moby#54536, opened 2026-12-28). Without `-a` the CLI sends `CopyUIDGID=false` and the extractor applies the tar header's UID/GID as container-side IDs; the reported map only covers container IDs **0–65537** (host `100999` is container `0`), so the host UID `100999` carried in the archive is unmapped and `Lchown` returns `EINVAL`. No fix is published as of **2026-12-30**; work around it by streaming a tar archive built with `--numeric-owner --owner=0 --group=0`, or by extending `/etc/subuid` and `/etc/subgid` so the container-side ID is mapped. Adding `-a` is not a fix: the one comment on the issue notes that with no `User` set on the container, `-a` falls back to the archive's IDs too.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are on this page</strong> if you run a <strong>rootless Docker daemon</strong> and one of these is true: a plain <code>docker cp file container:/dest/</code> returns <code>failed to Lchown "&lt;name&gt;" for UID &lt;n&gt;, GID &lt;n&gt;: lchownat &lt;name&gt;: invalid argument</code>; you copied a file owned by the user that runs the rootless daemon (host UID/GID <code>100999:100999</code> in the report); or you are about to try <code>-a</code> because the docs say it copies all UID/GID information. <strong>Unaffected:</strong> copies of files whose numeric owner falls inside the container's mapped range (in the reported map, container IDs 0–65537); rootful daemons, which are not limited by a subordinate ID range (docker/cli#6870 shows a rootful <code>docker cp</code> keeping 1234:5678); and pulling images or starting containers. <strong>Not this bug:</strong> the old 2019 rootless wording <code>Error processing tar file(exit status 1): lchown /tmp/my_file: invalid argument</code> from #39894 is the same limitation with an older daemon message; and the docs mismatch for <code>docker cp -a</code> (docker/cli#6870, PR #7173) is a separate, still-open documentation issue that affects rootful daemons too. <strong>Related:</strong> if <code>docker images</code> looks empty on Docker 29, that is the storage driver switch, not this error — see <a href="/blog/docker-29-containerd-image-store-docker-images-empty/">containerd image store</a>; the report's <code>docker info</code> shows the same <code>io.containerd.snapshotter.v1</code> driver.</p>
</div>

**Verified against 2026-12-30:** moby/moby#54536 (reporter alexvas, 2026-12-28T11:24:08Z, OPEN, label `kind/bug`, last updated 2026-12-29T08:37:20Z after the comment from roopeshvs); moby/moby#39894 (2019-09-10, CLOSED); docker/cli#6870 (2026-03-19, OPEN, rootful repro posted 2026-06-30); docker/cli#7173 (2026-08-11, OPEN, unmerged); the Docker `docker container cp` reference page; and the source locations quoted in the issue (docker/cli `57d3ebd` `cli/command/container/cp.go#L421-L468`, moby/moby `d47b472` `daemon/archive_unix.go#L101-L158` and `vendor/github.com/moby/go-archive/archive.go#L649-L662`).

## Which rootless docker cp failure is yours?

Match the exact error string and whether `-a` was used before changing anything. In the reported reproduction, the image is `docker.io/library/alpine:3.22` pinned to `sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f`, the container runs without network and without `--user`, and the source file is a regular file owned by the rootless daemon user, host `100999:100999`.

| Situation | Exact symptom | `-a` used? | Recommended workaround |
| :--- | :--- | :--- | :--- |
| Rootless daemon on 29.10.2, plain `docker cp` of a file owned by host `100999:100999` into a default container | `Error response from daemon: failed to Lchown "binary" for UID 100999, GID 100999: lchownat binary: invalid argument` (`path_exit=1`) | No | Stream a tar archive with `--numeric-owner --owner=0 --group=0` (Path B, command 5), or widen the subordinate ID range so the container-side ID is mapped (Path C, command 7) |
| Same copy with `-a` added, container has no `User` set | Same `Lchown` error — per the roopeshvs comment, `-a` falls back to the archive's IDs when no `User` is set | Yes | `-a` is not a workaround here; use Path B or Path C |
| Rootless daemon, `docker cp -` fed a tar archive whose header says `100999/100999` | Same error (control run: `host_archive_exit=1`) | N/A (stdin archive) | Repack the archive with `--numeric-owner --owner=0 --group=0`; the reporter's zero-owner archive succeeded (`zero_archive_exit=0`, destination `uid=0 gid=0`) |
| Rootless daemon, archive owner ID falls inside the mapped range (0–65537 in the reported map) | Copy proceeds | Either | Check `/proc/self/uid_map` first; only container-side IDs outside the map fail |
| Rootful daemon, container runs `--user nobody` (65534:65534), host file owned by `1234:5678` | No error, but ownership differs from the docs | No: stays `1234:5678`. Yes: becomes `65534:65534` | Decide which ownership you want; the docs wording is tracked in docker/cli#6870 and PR #7173 (both OPEN) |
| Rootful daemon copying the same `100999:100999` file | Succeeds — rootful daemons are not limited by a subordinate uid_map (#6870 rootful run kept an arbitrary `1234:5678`) | Either | Not the rootless `Lchown` path; do not apply the rootless workaround |

![Isometric illustration of a tall transparent glass cylinder on a white circular plinth divided by a frosted amber ring, holding one brushed silver cube in the lower chamber and many glowing mint cubes above, with a single amber cube floating outside the glass wall](/images/docker-29-rootless-docker-cp-lchown-invalid-argument-fix-1.jpg)

## Why the host UID 100999 cannot be mapped inside the container

The rootless daemon runs inside a user namespace, and each container process gets a `uid_map` and `gid_map` that translate container-side IDs to host IDs. In the reported reproduction, both `/proc/self/uid_map` and `/proc/self/gid_map` inside the container read:

```text
           0     100999          1
           1     362144      65537
```

Read each line as **inside ID, outside ID, length**:

- **`0  100999  1`** — container ID `0` (root inside the container) maps to host ID `100999`, for exactly one ID. That is the host user running the rootless daemon (`StateDir: /run/user/100999/dockerd-rootless` in the issue's `docker version` output).
- **`1  362144  65537`** — container IDs `1` through `65537` map to host IDs `362144` through `427680`.

So the namespace maps only **65,538 container IDs (0–65537)**. A file created by the rootless user on the host is owned by host UID/GID `100999:100999`; inside the container that same host user is root (`0:0`), but the archive carries the numeric value **`100999`**, and in the container namespace ID `100999` is not mapped at all. When the extractor calls `Lchown` with container-side `100999:100999`, the kernel rejects the unmapped ID with `EINVAL`, which surfaces as `lchownat binary: invalid argument` on the reported Ubuntu 26.04.1 system (kernel `7.0.0-56-generic`, API 1.57, Go `go1.27.5`).

This is the same class of issue as moby/moby#39894 ("docker cp fails in rootless mode", 2019-09-10, CLOSED), where the older daemon printed `Error processing tar file(exit status 1): lchown /tmp/my_file: invalid argument`; the roopeshvs comment on #54536 calls it the same limitation.

## What the CLI and daemon actually send: source trace

The reporter traced the failure through three code locations on the exact builds:

```text
docker/cli 57d3ebd   cli/command/container/cp.go#L421-L468
                     local-path copy packages with TarResource; no -a => CopyUIDGID=false
moby/moby  d47b472   daemon/archive_unix.go#L101-L158
                     that branch applies no explicit ownership override
moby/moby  d47b472   vendor/github.com/moby/go-archive/archive.go#L649-L662
                     no override => tar header UID/GID is used and Lchown is called
```

That is consistent with the observed error: the host IDs carried in the archive are applied as container-side IDs. It also explains why plain `docker cp` does **not** create the file as container root (`0:0`), even though the Docker reference page says "files copied to a container are created with `UID:GID` of the root user". On rootful Docker 29.5.3, docker/cli#6870 measured the same mechanism: without `-a`, the source `1234:5678` was kept, not replaced by root.

## CLI vs `-a` vs `tar --owner=0 --group=0`

The three ways to get bytes into a container behave differently once numeric ownership enters the picture. The rootless column is the #54536 reproduction on Docker 29.10.2; the rootful column is the docker/cli#6870 reproduction on Docker 29.5.3 / Docker Desktop 4.79.0.

| Method | What the archive carries / override | Rootless 29.10.2, default container (no `User`) | Rootful 29.5.3, container `--user nobody` |
| :--- | :--- | :--- | :--- |
| `docker cp file cid:/dest/` (no `-a`) | Tar header keeps the source numeric UID/GID; CLI sends `CopyUIDGID=false`; daemon applies no override | `Lchown 100999:100999: lchownat ... invalid argument` — container-side `100999` is outside the map | Ownership stays `1234:5678` (source kept) |
| `docker cp -a file cid:/dest/` | Docs: "Archive mode (copy all uid/gid information)". Daemon path `copyUIDGID` → `applyTarCopyUserOptions` | Same error when the container has no `User` set — falls back to the archive's IDs | Ownership becomes `65534:65534` (the container's `--user`), **not** the source `1234:5678` |
| `tar --numeric-owner --owner=0 --group=0 -cf - file \| docker cp - cid:/dest/` | Archive header constructed with UID/GID `0:0` | Succeeds (`zero_archive_exit=0`); destination `uid=0 gid=0` | Not measured in #6870; header `0:0` is applied as the container-side ID |
| `tar --numeric-owner -cf - file \| docker cp - cid:/dest/` | Archive header carries host `100999:100999` | Same error (`host_archive_exit=1`) — proves the header IDs, not the transport, decide | Not measured in #6870 |

Two documentation facts sit behind the middle row. The `docker container cp` reference page lists `-a, --archive` as "Archive mode (copy all uid/gid information)" and states that "if you specify the `-a` option, `docker cp` sets the ownership to the user and primary group at the source". docker/cli#6870 (cspotcode, opened 2026-03-19, OPEN) reports the opposite on a rootful daemon, and docker/cli#7173 (locker95 / Dean Chen, opened 2026-08-11, OPEN, unmerged) proposes corrected wording: "`-a` actually remaps ownership to the container user; without it, source uid/gid from the tar are kept." The reporter of #7173 cites the daemon path `copyUIDGID` → `applyTarCopyUserOptions` for that behavior.

![Isometric illustration of three parallel transparent glass tubes on white plinths ending in brushed silver container blocks — the first carrying a plain silver cube, the second passing through a frosted amber ring that tints cubes amber, the third starting with a clear glass funnel that washes cubes into glowing mint cubes](/images/docker-29-rootless-docker-cp-lchown-invalid-argument-fix-3.jpg)

## Path A — Confirm the failure before changing anything

These read-only checks mirror the reporter's reproduction. They assume a rootless Docker context named `rootless` (the context name used throughout #54536; adjust to yours from `docker context ls`) and a test file in `$d`.

```bash
# 1. Pin the versions that the report covers: Engine 29.10.2 (d47b472), CLI 29.10.2 (57d3ebd), rootless mode.
docker --context rootless version --format 'client={{.Client.Version}} server={{.Server.Version}}'
# Expect client and server 29.10.2 for a direct match with #54536; other 29.x builds share the same code path.

# 2. Check the source file's numeric ownership on the host.
stat -c 'source uid=%u gid=%g' "$d/binary"
# The report's file is owned by the rootless daemon user: source uid=100999 gid=100999.

# 3. Read the container's user-namespace maps.
docker --context rootless exec "$cid" sh -ec 'cat /proc/self/uid_map /proc/self/gid_map'
# Match the two lines 0 100999 1 and 1 362144 65537; containers mapped to 0-65537 cannot accept container-side ID 100999.

# 4. Reproduce the failing copy without -a.
docker --context rootless cp "$d/binary" "$cid:/tmp/copy-path/"
# Expect: Error response from daemon: failed to Lchown "binary" for UID 100999, GID 100999: lchownat binary: invalid argument
```

The reproduction script in #54536 creates the container from the pinned `alpine:3.22` digest with `--pull=never --network=none --entrypoint /bin/sh` and `exec sleep 120`, then compares a path copy with two stdin-archive controls. If your host UID differs from `100999`, substitute yours: the error text prints the exact unmapped numbers (`for UID <n>, GID <n>`), and the fix is the same when that number is outside the range shown by `uid_map`.

![Isometric illustration of a brushed silver diagnostic console on a white plinth holding two tall glass test tubes — one full of glowing mint cubes, one holding an amber cube behind a frosted amber stopper — with a silver magnifying glass and glass pipette beside it](/images/docker-29-rootless-docker-cp-lchown-invalid-argument-fix-2.jpg)

## Path B — Stream a tar archive built with `--owner=0 --group=0`

This is the workaround the reporter validated with the diagnostic control runs: choose the numeric ownership written into the archive, instead of letting the host file's UID/GID go into the header. Because `docker cp -` reads a tar stream from stdin, the archive header — not the host file's ownership — decides the `Lchown` argument.

```bash
# 5. Build an archive whose headers claim UID/GID 0:0 and stream it into docker cp -.
tar -C "$d" --numeric-owner --owner=0 --group=0 -cf - binary \
  | docker --context rootless cp - "$cid:/tmp/copy-zero/"
# Reporter's control result: zero_archive_exit=0. With --numeric-owner the header stores the numeric 0:0 rather than resolving names.

# 6. Verify the destination ownership inside the container.
docker --context rootless exec "$cid" stat -c 'destination uid=%u gid=%g' /tmp/copy-zero/binary
# Expect destination uid=0 gid=0 (container root; in this map container 0 is host 100999, so Lchown 0 resolves cleanly).
```

Why this works: `Lchown` is called with container-side `0:0`, which line 1 of the map translates to host `100999`. Why the plain stream fails: `tar --numeric-owner -cf - binary` without `--owner=0 --group=0` writes `100999/100999` into the header and reproduces `host_archive_exit=1` with the identical `failed to Lchown "binary" for UID 100999, GID 100999` message. The trade-off is explicit: the file lands owned by **root inside the container** (which is the documented default anyway), not by the original host user.

![Isometric illustration of a brushed silver server block pouring small cubes into a wide clear glass funnel that turns them into glowing mint cubes, which flow through a transparent glass pipe into a brushed silver cubic container block with an open round socket](/images/docker-29-rootless-docker-cp-lchown-invalid-argument-fix-4.jpg)

## Path C — Extend `/etc/subuid` and `/etc/subgid` so the ID is mapped

The other workaround named in the issue comment (roopeshvs, 2026-12-29) is to extend the subordinate ID ranges in `/etc/subuid` and `/etc/subgid` to cover `100999`. The container-side IDs available to a rootless container come from those two files: with today's map only 0–65537 exist, so container-side `100999` has no translation.

```bash
# 7. Inspect the subordinate ranges allocated to the rootless user.
grep "$(id -un):" /etc/subuid /etc/subgid
# Note the current start/count ranges before editing; the container's map is derived from these files plus the user's own UID.

# 8. Back up both files before widening the range, then restart the rootless daemon.
cp -a /etc/subuid /root/subuid.bak-$(date +%F)
cp -a /etc/subgid /root/gid.bak-$(date +%F)
# Edit the rootless user's line in both files so the allocation covers an ID of 100999 (keep ranges non-overlapping),
# then reload the user systemd instance that runs rootlesskit/dockerd:
systemctl --user restart docker
# Subordinate-range edits are read when newuidmap/newgidmap maps a new container; restart the daemon so new containers use them.

# 9. Start a NEW container and verify its map includes the ID carried in the archive.
docker --context rootless run --rm --network=none alpine:3.22 \
  sh -ec 'cat /proc/self/uid_map /proc/self/gid_map'
# Expect a range covering container-side 100999 (for example an added line). An existing container keeps its original map.
```

Two limits to keep in mind: `uid_map`/`gid_map` are fixed when a container starts, so test with a newly created container; and the edit only helps copies whose archive carries an ID that the widened map covers. It does not change the fact that a host file owned by `100999:100999` arrives as container-side `100999` — that is the ID the range must include.

![Isometric illustration of a long transparent glass cylinder on a white plinth being extended at its open end by clear glass ring segments, with a glowing amber cube resting inside the widened chamber beside plain brushed silver cubes and glowing mint cubes](/images/docker-29-rootless-docker-cp-lchown-invalid-argument-fix-5.jpg)

## Rollback and cleanup

Neither workaround changes Docker itself, and there is no downgrade to perform — #54536 is the same rootless limitation as #39894 from 2019, not a regression introduced by 29.10.2. Undo only what you touched:

| Change | How to undo | What to watch |
| :--- | :--- | :--- |
| `/etc/subuid` and `/etc/subgid` edit (Path C) | `cp -a /root/subuid.bak-YYYY-MM-DD /etc/subuid` and `cp -a /root/gid.bak-YYYY-MM-DD /etc/subgid`, then `systemctl --user restart docker` | Existing containers keep their old map until recreated; overlapping ranges make `newuidmap` refuse new containers, so restore the backups if container starts fail |
| File copied by tar stream (Path B) | Remove it inside the container (for example `docker exec "$cid" rm /tmp/copy-zero/binary`) or remove the test container | The copy leaves no host-side state; the archive was built from a stream and not written to disk when `-cf -` is used |
| Any Docker CLI/daemon downgrade you were considering | Not needed for this error; if you already downgraded, restore the 29.10.2 packages and report via `docker --context rootless version` | `#39894` shows the same rootless `lchown` failure was reported in 2019, so an older Engine does not remove it |
| Test container and temp directory from the reproduction | `docker --context rootless rm -f "$cid"` and `rm -r -- "$d"` | The issue's script cleans both up on exit with its `trap cleanup EXIT` handler |

## Ten pitfalls that waste an evening

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Expecting `-a` to preserve the source UID/GID because the docs say so | Reading the option table: `-a, --archive` = "Archive mode (copy all uid/gid information)" | The measured behavior in docker/cli#6870 is the reverse: with `--user nobody`, `-a` produced `65534:65534`, not the source `1234:5678`; PR #7173 (OPEN, unmerged) is the wording fix |
| Using `-a` as the rootless workaround | Same `lchownat ... invalid argument` error with `-a` added | Per roopeshvs on #54536, when the container has no `User` set, `-a` falls back to the archive's IDs — the same unmapped `100999` |
| Treating `invalid argument` as filesystem or overlay corruption | Suspecting the overlayfs / `io.containerd.snapshotter.v1` storage driver, fsck, or disk | The error is `EINVAL` from `Lchown` on an unmapped user-namespace ID; the same daemon and container accept an archive whose header says `0:0` |
| Conflating host UID `100999` with container UID `100999` | "100999 is in the container — it runs as 100999" | Line `0 100999 1` maps container `0` to host `100999`; container-side `100999` itself is unmapped |
| Counting the map as "up to 362144" | Seeing `362144` in the second line and assuming IDs below it are valid | The second line maps container IDs `1`–`65537`; container-side IDs above 65537 do not exist in this namespace even though host IDs into the 300,000s appear |
| Feeding `docker cp -` any archive and expecting it to succeed | `tar --numeric-owner -cf - file \| docker cp - ...` fails with the same error | Stdin transport changes nothing; the header's numeric UID/GID is what `Lchown` receives (`host_archive_exit=1`) |
| Omitting `--numeric-owner` while testing tar ownership changes | Tar may store user names instead of the intended numeric IDs | Add `--numeric-owner` with `--owner=0 --group=0` to pin numeric `0:0` in the header; the reporter's `tar --numeric-owner -tvf` output shows `0/0` for the zero archive |
| Editing `/etc/subuid` and expecting a running container to change | The edit is made, the old container still fails | `uid_map`/`gid_map` are written when the container starts; restart the rootless daemon and test in a new container |
| Overlapping or unreadable `/etc/subuid` edits | New containers fail to start with `newuidmap`/`newgidmap` errors | Keep ranges non-overlapping and permissions intact; restore the backups from Path C if container creation breaks |
| Waiting for a 29.10.2 fix that is not there | Assuming a point release already addressed the 2026-12-28 report | As of 2026-12-30, #54536 is OPEN with one comment, #39894 (same limitation) is from 2019, and PR #7173 is still unmerged |

## Verification checklist

| Check | Command / where | Pass condition |
| :--- | :--- | :--- |
| Versions match the report scope | `docker --context rootless version --format 'client={{.Client.Version}} server={{.Server.Version}}'` (command 1) | You know whether you are on 29.10.2 (`57d3ebd` / `d47b472`) or another 29.x build with the same code path |
| Source ownership known | `stat -c 'source uid=%u gid=%g' "$d/binary"` (command 2) | You have the host numeric UID/GID that will go into the tar header |
| Map read inside the container | `cat /proc/self/uid_map /proc/self/gid_map` (command 3/9) | You can state the mapped container-ID range (the report: 0–65537) and see that the archive's ID is outside it |
| Failure reproduced | `docker --context rootless cp "$d/binary" "$cid:/tmp/copy-path/"` (command 4) | Error names the unmapped UID/GID and `lchownat ... invalid argument` |
| Path B archive succeeds | `tar ... --owner=0 --group=0 -cf - binary \| docker cp - ...` (command 5) and `stat` (command 6) | Copy exits 0 and destination reads `uid=0 gid=0` |
| Path C map widened (if chosen) | New container's `uid_map` (command 9) | The map now covers the container-side ID carried in the archive; old containers are recreated |
| Docs expectation flagged correctly | Check docker/cli#6870 and PR #7173 state | You treat the `-a` description as disputed/not yet updated rather than as tested behavior |
| Issue state on your date | Re-read moby/moby#54536 | If a fix or comment landed after 2026-12-30, re-check before applying workarounds |

![Isometric illustration of a brushed silver cubic container block with a transparent front window holding a glowing mint cube, a small frosted amber ring resting on a silver tray beside it, and a clear glass tube feeding mint cubes into the block](/images/docker-29-rootless-docker-cp-lchown-invalid-argument-fix-6.jpg)

## FAQ

**Does `docker cp -a` preserve source UID/GID or change ownership to the container user?**
The docs still describe `-a` (`--archive`) as "Archive mode (copy all uid/gid information)" and say it sets ownership to the source, but docker/cli#6870 reports the reverse behavior. On a rootful Docker 29.5.3 / Docker Desktop 4.79.0 daemon, copying a host file owned by `1234:5678` into an `alpine` container started with `--user nobody` produced `1234:5678` without `-a` and `65534:65534` with `-a` (cspotcode, 2026-06-30). PR docker/cli#7173 (2026-08-11, OPEN, unmerged) clarifies the daemon path `copyUIDGID` → `applyTarCopyUserOptions`: `-a` remaps ownership to the container user, while without `-a` the source uid/gid from the tar are kept. In rootless #54536, roopeshvs added that `-a` does not bypass the error when the container has no `User` set, because it falls back to the archive's IDs.

**Why does `lchown` fail with invalid argument only in rootless mode?**
A rootless container runs inside a user namespace with a limited `/proc/self/uid_map`. In #54536 the map is `0 100999 1` (host UID `100999` becomes container root) plus `1 362144 65537` (container IDs 1–65537), so the host file's numeric owner `100999` is carried in the tar as a container-side ID that has no mapping. The extractor calls `Lchown` with that ID and the kernel returns `EINVAL`, which the daemon prints as `lchownat binary: invalid argument`. A rootful daemon is not restricted to a subordinate range, which is why the same `docker cp` keeps `1234:5678` on rootful in docker/cli#6870.

**Is there a fix for #54536 in Docker 29.10.2 or a later release?**
No fix was published as of 2026-12-30. moby/moby#54536 was opened on 2026-12-28 and is still OPEN with the `kind/bug` label; its only comment (roopeshvs, 2026-12-29) calls it the same limitation as #39894 (2019, CLOSED), and the docs wording PR docker/cli#7173 (2026-08-11) is open and unmerged. Two workarounds are given: stream a tar archive with `--numeric-owner --owner=0 --group=0` into `docker cp -`, or extend `/etc/subuid` and `/etc/subgid` to cover `100999`.

## Sources

- moby/moby issue #54536 — Rootless docker cp without -a fails on Alpine with lchown: invalid argument (alexvas, 2026-12-28; comment by roopeshvs, 2026-12-29): https://github.com/moby/moby/issues/54536
- moby/moby issue #39894 — docker cp fails in rootless mode (2019-09-10, CLOSED): https://github.com/moby/moby/issues/39894
- docker/cli issue #6870 — docker cp -a docs incorrect (cspotcode, 2026-03-19; rootful repro 2026-06-30): https://github.com/docker/cli/issues/6870
- docker/cli pull request #7173 — docs(cp): clarify -a sets ownership to the container user (locker95, 2026-08-11, OPEN): https://github.com/docker/cli/pull/7173
- Docker Docs — docker container cp: https://docs.docker.com/reference/cli/docker/container/cp/
- docker/cli `57d3ebd` — `cli/command/container/cp.go#L421-L468`: https://github.com/docker/cli/blob/57d3ebd/cli/command/container/cp.go#L421-L468
- moby/moby `d47b472` — `daemon/archive_unix.go#L101-L158`: https://github.com/moby/moby/blob/d47b472/daemon/archive_unix.go#L101-L158
- moby/moby `d47b472` — `vendor/github.com/moby/go-archive/archive.go#L649-L662`: https://github.com/moby/moby/blob/d47b472/vendor/github.com/moby/go-archive/archive.go#L649-L662

## Related fixes

- [Docker category](/categories/docker/) — every Docker troubleshooting post on this site.
- [Docker 29 "docker images" Is Empty: containerd-snapshotter vs overlay2, and What Is Only Hidden](/blog/docker-29-containerd-image-store-docker-images-empty/) — the storage driver shown in the #54536 `docker info` output (`io.containerd.snapshotter.v1`).
- [Docker 28–29 "docker-proxy" Drops UDP Broadcast Replies With EINVAL (#54502)](/blog/docker-28-29-proxy-udp-broadcast-einval-ipi-spec-dst-fix/) — another 29.10.2 bug in the same release window, also with an EINVAL token.
- [Docker 29.7–29.10 Swarm Task Stuck in "Preparing" Forever After Image Pull Timeout (#54463)](/blog/docker-29-7-swarm-task-stuck-preparing-pull-timeout-fix/) — the other open 29.x issue from the same period.
- [Docker 29 "client version 1.24 is too old": Minimum API 1.44 vs 1.40, Traefik, Watchtower, and daemon.json](/blog/docker-29-client-version-too-old-minimum-api-1-44-1-40/) — the API 1.57 / minimum 1.40 numbers that appear in the #54536 `docker version` block.
