---
title: "Immich External Library Permission Denied: Photos Not Showing (EACCES Fix)"
description: "Fix Immich external library scans that abort with EACCES permission denied: verify Docker UID, repair Synology ACLs, map NFS squash, and know the v4 fix."
pubDate: 2026-12-09
updatedDate: 2026-12-11
category: "Immich"
tags:
  - immich
  - external-library
  - permissions
  - docker
  - nfs
testedVersion: "Immich v3.4.2 / v4.0.0-rc.1"
heroImage: "/images/immich-external-library-permission-denied.jpg"
heroImageAlt: "Isometric illustration of a NAS drive array linked through a locked folder to a Docker container, showing the Immich external library permission denied (EACCES) error"
faq:
  - q: "Do I need to restart Immich after fixing the permissions?"
    a: "No. chown, chmod, Synology ACL and NFS squash changes apply to the next read, so fix the storage layer and run Administration → External Libraries → Scan All Libraries. Restart the stack only when you changed the container's user: directive or its mounts, because those are read at container start."
  - q: "Why do only some folders import while others are silently skipped?"
    a: "On the stable v3.x line the scan uses fast-glob, which aborts the whole library job when a single directory raises EACCES. Photos in folders that sort after the unreadable one are never queued, so the library looks partially imported. Immich v4.0.0-rc.0 and later log Unable to walk <path> and keep scanning the rest."
  - q: "Does upgrading to Immich v4.0.0 get rid of permission errors?"
    a: "No. The walkrs scan change lets a scan survive an unreadable folder, but it cannot read files the kernel denies. The container's UID still needs read and traverse permission. Upgrade on purpose, with database and library backups, not as a permissions workaround."
sources:
  - title: "Immich Docs — External Libraries"
    url: "https://docs.immich.app/features/libraries"
  - title: "Immich Docs — External Library guide (mount an existing folder)"
    url: "https://docs.immich.app/guides/external-library"
  - title: "immich-app/immich Issue #12713 — External library scanning aborts upon Access Denied"
    url: "https://github.com/immich-app/immich/issues/12713"
  - title: "immich-app/immich Issue #13253 — External library scanning fails if subfolder is not readable"
    url: "https://github.com/immich-app/immich/issues/13253"
  - title: "immich-app/immich PR #33527 — perf(server): scan libraries with walkrs"
    url: "https://github.com/immich-app/immich/pull/33527"
  - title: "immich-app/immich Release v4.0.0-rc.0"
    url: "https://github.com/immich-app/immich/releases/tag/v4.0.0-rc.0"
  - title: "immich-app/immich Issue #2750 — Containers should run as non-root"
    url: "https://github.com/immich-app/immich/issues/2750"
  - title: "immich-app/immich Discussion #6141 — Synology ACL access for external libraries"
    url: "https://github.com/immich-app/immich/discussions/6141"
  - title: "Synology KB — Access mounted shared folders via NFS and set up permissions"
    url: "https://kb.synology.com/en-global/DSM/tutorial/What_can_I_do_to_access_mounted_folders_NFS"
  - title: "Linux man-pages — exports(5), NFS user ID mapping (root_squash / anonuid)"
    url: "https://man7.org/linux/man-pages/man5/exports.5.html"
draft: false
---

**Short answer:** Immich throws `EACCES: permission denied, scandir` when the server container's effective UID cannot read or traverse the mounted library — or when a Synology DSM ACL or an NFS `root_squash` policy overrides the bits you see on the host. Fix the layer that actually denies the read (`chown` to the container UID plus `chmod -R a+rX`, a DSM ACL entry with inheritance, or an NFS `anonuid` mapping), then run a full library scan. On Immich v3.x, also hunt down a single unreadable subfolder: one `EACCES` aborts the entire job and hides every photo that sorts after it.

Your Immich external library imports nothing, or only *some* of the folders you mounted, and the server log is full of `EACCES: permission denied, scandir ...`. The mount is there, the path is correct, but the photos never appear in the timeline.

There are two separate failures hiding behind that symptom, and they need different fixes:

1. **Immich cannot read the files** — the container's effective UID, a Synology DSM ACL, or an NFS squash policy denies the read.
2. **One unreadable directory poisons the whole scan** — in the stable v3.x line, the file walker throws on the first `EACCES`, the library job fails, and every path that had not been queued yet is silently skipped.

The second one is why the symptom looks random: a single locked folder can hide hundreds of readable photos that sit after it in directory order.

<div class="callout callout-info">
  <div class="callout-title">TL;DR</div>
  <p>Confirm the failure from inside the container (<code>docker exec immich_server id</code>, then <code>ls -ln</code> on the import path). Fix readability by UID on the host, by <code>synoacltool</code> on Synology, or by NFS squash mapping. On v3.x, add an exclusion pattern for the unreadable folder so the scan can finish. Immich v4.0.0-rc.0 and later log <code>Unable to walk</code> and keep scanning instead of aborting.</p>
</div>

## Version behavior at a glance

| Immich version line | Scan engine | What happens on an unreadable folder | What you should do |
| :--- | :--- | :--- | :--- |
| **v3.4.2** (latest stable, released 2026-11-18) | `fast-glob` `^3.3.2` | Library job fails with `EACCES`; paths not yet queued are never scanned | Fix permissions, or exclude the folder |
| **v4.0.0-rc.0 / rc.1** (pre-release, 2026-12-04 / 2026-12-07) | `@immich/walkrs` `0.0.17` | Logs `Unable to walk <path>: <message>` as a warning and continues | Folder still needs permissions, but other photos import normally |

The scan engine change is [PR #33527, "perf(server): scan libraries with walkrs"](https://github.com/immich-app/immich/pull/33527), merged on 2026-11-26 and listed in the v4.0.0-rc.0 release notes. Its description states that it replaces `fast-glob` and "fixes the backslash and unreadable-folder scan bugs". The dependency swap is visible in `server/package.json`: `fast-glob` in v3.4.2, `@immich/walkrs` in v4.0.0-rc.1.

<div class="callout callout-warning">
  <div class="callout-title">Warning — RC is not a maintenance fix</div>
  <p>v4.0.0-rc.x is a release candidate with breaking changes and database migrations. Do not jump to it just to silence a scan error. Fix permissions first; upgrade only on purpose, with a backup of both the database and the library.</p>
</div>

## The exact error signatures

From [issue #12713](https://github.com/immich-app/immich/issues/12713), filed in September 2024 and still open at the time of writing:

```text
[Nest] 7  - 09/15/2024, 10:27:38 PM   ERROR [Microservices:JobService] Unable to run job handler (library/library-refresh): Error: EACCES: permission denied, scandir '/mnt/media/Fotografie/102SSCAM'
[Nest] 7  - 09/15/2024, 10:27:38 PM   ERROR [Microservices:JobService] Error: EACCES: permission denied, scandir '/mnt/media/Fotografie/102SSCAM'
```

A later report on the same issue shows the other job name, depending on how the scan was triggered:

```text
immich_server | [Nest] 7  - 09/30/2025, 7:22:22 PM   ERROR [Microservices:{...}] Unable to run job handler (LibrarySyncFilesQueueAll): Error: EACCES: permission denied, scandir '/mnt/photos/20020815_old'
```

`ENOTDIR` shows up in the same thread when the walker hits a path that is not a directory. The Immich documentation is explicit that symlinks in import libraries are not supported and must not link across Docker mounts.

## Why only part of the library is missing

[Issue #13253](https://github.com/immich-app/immich/issues/13253) documents the collateral damage precisely: a subfolder owned by a different user made Immich abort its scan, and photos in folders that sorted **lexicographically after** that subfolder never appeared — while videos were unaffected.

A maintainer explained the mechanism in #12713: the scan relied on `fast-glob`, and "any error that occurs during scan will cause the scan to fail". There is no per-directory skip. So the practical rule is:

> One chmod-000 folder near the top of your tree can hide every photo after it, and Immich will report only that one path.

That is also why deleting the offending subfolder and rescanning made the missing photos appear in #13253: once the walker could get past that point, everything after it was queued normally.

![Isometric illustration of a conveyor of photo tiles stopped by one dark locked folder block, with the tiles behind it left unqueued](/images/immich-external-library-permission-denied-1.jpg)

## Step 1 — Confirm what the container can actually see

Do not guess at ownership from the host. Check from inside the server container, which is what performs the scan:

```bash
docker exec -it immich_server id
docker exec -it immich_server ls -ln /mnt/photos
```

`id` tells you the UID/GID the process runs as. `ls -ln` shows the numeric owner and permission bits of the import path — numeric, because a UID that has no matching user inside the container is exactly the case you are hunting.

Find every unreadable directory with bash builtins (no extra tooling required in the image):

```bash
docker exec -it immich_server bash -lc \
  'for d in /mnt/photos/*/; do [ -r "$d" ] || echo "UNREADABLE: $d"; done'
```

![Isometric illustration of a white server container floating above a mounted stack of photo folders, inspected with a magnifier over a storage array](/images/immich-external-library-permission-denied-2.jpg)

The documentation recommends the same container-first check when validating an import path: `docker exec -it immich_server bash`, then `ls` the mounted path. If you run separate worker containers, the mount and the permissions must exist there too.

<div class="callout callout-info">
  <div class="callout-title">Adding the path in the UI is a read test</div>
  <p>When you save an import path, Immich checks it with <code>R_OK</code> and rejects it with <code>Lacking read permission for folder</code>. If the path saves fine but the job later fails, the unreadable item is a <em>subfolder</em>, not the import root.</p>
</div>

## Step 2 — Fix POSIX permissions on the host

Match the owner to the UID the container runs as, and make sure directories are traversable and files are readable by it:

```bash
# replace 1000:1000 with the UID:GID from `docker exec immich_server id`
sudo chown -R 1000:1000 /srv/photos

# r for files, r+x for directories only (capital X)
sudo chmod -R a+rX /srv/photos
```

Two rules that prevent most repeat incidents:

- Use `a+rX`, not `a+r`. Lowercase `x` on regular files marks photos as executable, which is wrong and confuses later audits.
- Give the *directory chain* the execute bit. A readable file inside a directory without `x` is still unreadable, and that is the most common "but the file is 644" dead end.

<div class="callout callout-warning">
  <div class="callout-title">Do not "fix" this with <code>chmod -R 777</code></div>
  <p>World-writable photo directories let any local user or container rewrite your originals. Immich keeps originals untouched by design; a 777 tree hands that guarantee to everyone else on the box.</p>
</div>

## Step 3 — Docker user mapping (`user:` and rootless)

The official `docker-compose.yml` does not set a `user:`. The separate `docker-compose.rootless.yml` does:

```yaml
services:
  immich-server:
    user: '1000:1000'
    security_opt:
      - no-new-privileges:true
    cap_drop:
      - NET_RAW
```

If your stack sets `user:` (a common habit from other self-hosted images), or you added `PUID`/`PGID` environment variables, those variables are **not** an Immich feature — `PUID`/`PGID` is a linuxserver.io convention, as the Immich maintainers have [pointed out](https://github.com/immich-app/immich/issues/2750). Only the `user:` directive changes the effective UID, and changing it changes which host files are readable.

So pick one identity and apply it everywhere:

```bash
# which user is the container really using?
docker inspect immich_server --format '{{.Config.User}}'
```

If that prints a UID, your `chown` target is that UID, not `1000` and not your login user.

![Isometric illustration of a key-shaped token passing along a dashed line between a host machine and a container, with a folder latch opening](/images/immich-external-library-permission-denied-3.jpg)

## Step 4 — Synology DSM: ACLs beat `chmod`

On DSM 5.0 and later, shared folder permissions are Windows ACL by default. That means `chmod` and `chown` can report success and change nothing about access. A folder with an ACL shows a trailing `+`:

```bash
ls -ld /volume1/photo
# drwxrwxrwx+ 22 root root 4096 ... /volume1/photo
```

Read the real entries with `synoacltool`:

```bash
sudo /usr/syno/bin/synoacltool -get /volume1/photo
```

In [discussion #6141](https://github.com/immich-app/immich/discussions/6141), the reporter traced a stubborn "permission denied" to exactly this: the link between DSM's permission panel and the on-disk ACL had broken, so a user who looked authorised in the GUI was still denied at the filesystem level. The diagnostic sequence they used — `ls -l` for the `+`, then `synoacltool -get` for the actual entries — is the reliable route.

That ACL is also the reliable place to grant access when the container does not run as root. The working setup in the same discussion is: a dedicated DSM user, the Immich server started as that user's UID/GID, and an entry on the shared folder that allows it to read and traverse. Grant it through **Control Panel → Shared Folder → Edit → Permissions** (Custom, applied to this folder, sub-folders and files), then confirm the entry exists:

```bash
sudo /usr/syno/bin/synoacltool -get /volume1/photo
# [1] user:immich:allow:r-x---a-R-c--:fd-- (level:0)
```

![Isometric illustration of a folder wrapped in three translucent access-control plates clamped on, linked by a cord to a user badge](/images/immich-external-library-permission-denied-4.jpg)

The `fd` flags in that entry are what make it inherit to files and subfolders. Without inheritance you have fixed one directory and left every nested folder behind.

Notes that save an afternoon:

- If the container runs as a plain numeric UID with no matching DSM account, create a DSM user for it, grant that account read-only on the share, and start the server with `user: '<uid>:<gid>'` for that account.
- If you also browse these files as your own DSM user, make sure your account still has an entry, otherwise a freshly added ACL that lists only the Immich user can lock *you* out.
- Synology shares contain `@eaDir` metadata folders, which Immich will try to scan. The official docs show the escaped exclusion pattern `**/\@eaDir/**` for exactly this.

## Step 5 — NFS: the UID must exist on the far side

NFS authorises by numeric UID/GID, not by name. Two things break an Immich scan over NFS:

**1. Root squashing.** On Linux NFS servers, `root_squash` is the default: "uid 0 is normally mapped to a different id: the so-called anonymous or nobody uid", 65534 by default, overridable with `anonuid`/`anongid`, and `all_squash` maps every request the same way. If your container is reading as root and the export squashes root, the read arrives as `nobody` and dies with `EACCES`.

**2. The identity simply does not exist on the server.** Synology's own guidance for AUTH_SYS exports is that the client must use the same numeric UID and GID as the NAS, otherwise the client falls back to "others" permissions. Its Squash options are the lever: *No mapping*, *Map root to admin/guest*, *Map all users to admin/guest*.

![Isometric illustration of two server racks linked across a gap, with an identity badge changing into a shield midway and a faded badge falling away](/images/immich-external-library-permission-denied-5.jpg)

Check the mount options Immich actually sees, on the Docker host:

```bash
mount | grep ' type nfs'
```

Then align on one of these, in order of least privilege:

| Situation | Setting |
| :--- | :--- |
| You can create a real NAS account for the container UID | Create it, grant read on the share, keep *No mapping* |
| You cannot add accounts, and only Immich reads the export | Export with `all_squash,anonuid=<container-uid>,anongid=<container-gid>`, or DSM *Map all users to admin* |
| Container runs as root and the export squashes root | Export with `no_root_squash` **only** on a trusted, isolated network, or stop running the container as root |

<div class="callout callout-warning">
  <div class="callout-title">Read-only mounts still need execute permission</div>
  <p>A <code>:ro</code> bind mount only removes write access. It does not make an unreadable folder readable, and it does not bypass <code>root_squash</code> or an ACL <code>deny</code>.</p>
</div>

## Step 6 — Exclude the folder when you cannot grant access (v3.x workaround)

If the unreadable folder is deliberately private — another department's share, a locked archive — granting Immich access is not an option. Exclusion patterns let the scan skip it:

1. Open the library in **Administration → External Libraries**, go to **Scan Settings**.
2. Add a glob that matches the folder, for example `**/Private/**` or `**/20020815_old/**`.
3. Run **Scan New Library Files**.

This is the workaround reported as working in #12713 ("solved it by adding excludes for the affected folder(s)"), and it is the practical lever on the stable v3.x line once permissions are off the table.

<div class="callout callout-warning">
  <div class="callout-title">Exclusion is not free</div>
  <p>Per the official docs, a file that matches an exclusion pattern and was <em>already</em> imported "will be offlined on the next library scan". Excluding a folder you want in Immich will make its existing assets disappear — fix permissions instead.</p>
</div>

## Step 7 — Rescan and verify

After the change, trigger a full pass rather than waiting for the nightly job:

1. **Administration → External Libraries → Scan All Libraries** (this also cleans up libraries stuck in deletion).
2. **Administration → Jobs** — the Library queue should show active jobs, followed by Thumbnails and Metadata Extraction.
3. Watch the log while it runs:

```bash
docker compose logs -f --tail=100 immich_server
```

![Isometric illustration of photo tiles flowing in order from a tray into a rising timeline stack of image cards](/images/immich-external-library-permission-denied-6.jpg)

On v3.x, a clean run has no `Unable to run job handler` lines. On v4.0.0-rc.x, expect warnings for genuinely unreadable paths — that is the new, non-fatal behavior, logged with the template `Unable to walk ${path}: ${message}`:

```text
WARN [Microservices:...] Unable to walk /mnt/photos/20020815_old: <filesystem error message>
```

Verification checklist:

| Check | Command | Good result |
| :--- | :--- | :--- |
| Container identity | `docker exec immich_server id` | UID you granted access to |
| Import path readable | `docker exec immich_server ls /mnt/photos` | Directory listing, not `Permission denied` |
| Owner and bits | `docker exec immich_server ls -ln /mnt/photos` | Your UID, `drwxr-xr-x` or wider |
| No unreadable subfolder | the `for d in ...` loop above | No `UNREADABLE:` lines |
| Assets imported | Jobs page → Library | Non-zero processed assets, no error entries |

## What not to do

- **Do not delete and recreate the external library to "refresh" it.** Deleting a library deletes all assets inside it immediately, and any metadata you added inside Immich goes with it.
- **Do not move files between folders inside the library to reorganise.** The docs state the asset is treated as a new asset after a move, and album membership and descriptions are lost on rescan.
- **Do not trust the browser view immediately.** The docs warn that aggressive caching can hide refreshed assets; hard-reload before concluding the scan failed.
- **Do not upgrade to an RC as a permissions workaround.** The walkrs change makes scans resilient, but it cannot read a file the kernel denies.

## Summary

`EACCES` in an Immich external library is a two-part problem: the permission itself, and — on v3.x — a walker that turns one bad directory into a failed job and missing photos. Prove the identity and readability from inside the container, fix the layer that actually denies access (POSIX bits, Docker `user:`, DSM ACL, or NFS squash), and use exclusion patterns only for folders that must stay closed. On v4.0.0-rc.0 and later the scan survives the bad folder, which makes the remaining permission problem visible instead of silent.

## Frequently asked questions

### Do I need to restart Immich after fixing the permissions?

No. `chown`, `chmod`, Synology ACL and NFS squash changes apply to the next read, so fix the storage layer and run **Administration → External Libraries → Scan All Libraries**. Restart the stack only when you changed the container's `user:` directive or its mounts, because those are read at container start.

### Why do only some folders import while others are silently skipped?

On the stable v3.x line the scan uses `fast-glob`, which aborts the whole library job when a single directory raises `EACCES`. Photos in folders that sort after the unreadable one are never queued, so the library looks partially imported. Immich v4.0.0-rc.0 and later log `Unable to walk <path>` and keep scanning the rest.

### Does upgrading to Immich v4.0.0 get rid of permission errors?

No. The walkrs scan change lets a scan survive an unreadable folder, but it cannot read files the kernel denies. The container's UID still needs read and traverse permission. Upgrade on purpose, with database and library backups — not as a permissions workaround.
