---
title: "Docker 29 \"docker images\" Is Empty: containerd-snapshotter vs overlay2, and What Is Only Hidden"
description: "Docker 29 defaults new installs to the containerd image store. An empty docker images list is the other backend hiding your overlay2 images, not a deletion."
pubDate: 2026-12-15
updatedDate: 2026-12-15
category: "Docker"
tags:
  - docker
  - containerd
  - overlay2
  - storage
  - migration
testedVersion: "Docker Engine 29.0.0 – 29.10.2; containerd 2.2.0 – 2.4.3; docker/cli 29.0.0 – 29.10.2"
heroImage: "/images/docker-29-containerd-image-store-docker-images-empty.jpg"
heroImageAlt: "Isometric illustration of a glass rack of blue image layers and a steel vault of amber plates side by side, separated by a glass pane, with a cart carrying one cube between them"
faq:
  - q: "Did Docker Engine 29 delete my images when I installed it?"
    a: >-
      No. Docker's own documentation says switching storage backends "temporarily hides images and containers created with the other backend. Your data remains on disk", and the containerd image store keeps image content under /var/lib/containerd while the overlay2 graph driver keeps it under /var/lib/docker/overlay2. Setting "containerd-snapshotter": false in /etc/docker/daemon.json and restarting brings the overlay2 images and containers back, because the daemon simply points at the other tree. What does delete them is cleaning up while you are unsure which tree is live: docker system prune acts on the active store only.
  - q: "How do I move existing images to the containerd image store without a registry?"
    a: >-
      Two supported-ish paths. docker save from the old store and docker load into the new one works image by image, and since Docker 29.0.0 both commands accept --platform for multi-platform images. The other is the experimental daemon feature "containerd-migration": true, which actually copies images instead of hiding them: it only fires when no containers exist on the current graph driver and the total layer size of the images is at or below DOCKER_MIGRATE_SNAPSHOTTER_THRESHOLD, a size value such as 200M parsed with units.FromHumanSize. Docker's documentation calls the feature experimental and recommends starting fresh or doing a registry round trip.
  - q: "Can I turn the containerd image store off on Docker 29?"
    a: >-
      Yes, by setting "containerd-snapshotter": false in /etc/docker/daemon.json and restarting the daemon; the explicit false picks the graph driver regardless of what state exists on disk. Two caveats. Docker now calls the legacy graph drivers deprecated and says the graph driver backend will be removed in a future release, so this buys time rather than a destination. And hosts configured with userns-remap have no choice at all: Docker 29 keeps them on the graph driver, and refuses to start if containerd-snapshotter or containerd-migration is explicitly enabled.
sources:
  - title: "Docker Docs — containerd image store with Docker Engine"
    url: "https://docs.docker.com/engine/storage/containerd/"
  - title: "Docker Docs — Docker daemon configuration overview (daemon data directory)"
    url: "https://docs.docker.com/engine/daemon/#configure-the-data-directory-location"
  - title: "Docker Docs — Docker Engine version 29 release notes (29.0.0 – 29.10.2)"
    url: "https://docs.docker.com/engine/release-notes/29/"
  - title: "moby/moby#47377 — buildx fails with containerd snapshotter when userns-remap is enabled"
    url: "https://github.com/moby/moby/issues/47377"
  - title: "moby/moby — daemon/image_store_choice.go (image store priority, HasPriorDriver)"
    url: "https://github.com/moby/moby/blob/master/daemon/image_store_choice.go"
draft: false
---

**Short answer:** Docker Engine 29.0 made the containerd image store the default for fresh installations, and the two backends cannot see each other: switching from `overlay2` to the containerd store, or back, hides images and containers instead of deleting them. An empty `docker images` on a host that used to have images therefore means one of three things — the daemon is on the other backend, the images are untagged and 29's new list view hides them, or the graph-driver directory was actually removed from under the daemon. It takes two commands to tell which one you have, and only the third case is a restore.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if 29.x arrived on a new disk or VM, a host was rebuilt from configuration management, <code>data-root</code> was pointed at a new empty directory, or <code>"features": {"containerd-snapshotter": true}</code> was added to an existing host — the list goes empty while the old layers sit in <code>/var/lib/docker/overlay2</code>. <strong>Also exposed, silently:</strong> anyone who leaves both stores populated, because each layer now exists twice on disk (compressed and uncompressed) and only the active store shows up in <code>docker system df</code>. <strong>Not this problem:</strong> an image that is listed but will not run (<code>permission denied</code> in an unprivileged LXC, see the <a href="/blog/proxmox-lxc-docker-permission-denied/">AppArmor post</a>, or <code>status=237/KEYRING</code>, see the <a href="/blog/proxmox-lxc-keyctl-237-keyring-session-keyring/">keyctl post</a>), a database that refuses to start after an image swap (that is a data-format problem, see the <a href="/blog/immich-postgres-major-upgrade-tag/">Postgres major-upgrade post</a>), and any host with <code>userns-remap</code> set, which 29 keeps on <code>overlay2</code> by design.</p>
</div>

**Verified against 2026-12-15:** `docs.docker.com/engine/storage/containerd` and the daemon data-directory page; the Engine 29 release notes through 29.10.2 (2026-12-10, containerd 2.4.3); moby `master` sources `daemon/image_store_choice.go`, `daemon/daemon.go`, `daemon/graphdriver/driver.go`, `daemon/command/daemon_linux.go`, `daemon/containerd/service.go` and `daemon/info.go`; issues moby#47377, #51042, #47674, #53878; CLI pull requests docker/cli#6566, #6574, #6657.

## Match what you see, then change one thing

Every row below is a different cause with a different fix. The third column is what the documentation actually promises about disk, and the second column is the string you can check in one command.

| What you see | `docker info -f '{{.Driver}} {{.DriverStatus}}'` | Where the bytes are | What to do |
| :--- | :--- | :--- | :--- |
| Empty after a reinstall, a rebuilt host or a new disk | `overlayfs [[driver-type io.containerd.snapshotter.v1]]` | Old layers still under `/var/lib/docker/overlay2`; new pulls under `/var/lib/containerd` | Decide the backend first, measure second. A restore is not needed |
| Empty after moving `data-root` to a new disk, or after deleting `/var/lib/docker/overlay2` | `overlayfs …` | One tree per partition — or nothing, if the directory was deleted | Revert the change, restart, and check. Deletion is the one case a switch cannot undo |
| List populated after an in-place upgrade, though you expected a migration | `overlay2 [[Backing Filesystem …] …]` | Everything in `/var/lib/docker`; nothing moved | Nothing failed. Pick a migration route, or stay |
| List shorter than you remember; a few images are gone | either backend | The missing ones carry no tag | `docker image ls --all`, then `--tree` for the folded view |
| `docker ps -a` shows containers, but the list shows no images | usually `overlayfs …` | Container metadata in `/var/lib/docker/containers`, layers no longer on disk | The graph-driver directory was removed. This is deletion, not hiding — restore or recreate |
| Daemon will not start: `configured driver "overlay2" not available: unavailable` | daemon down | Both keys are set in `daemon.json` | Delete `storage-driver`; the snapshotter's name is `overlayfs`, not `overlay2` |
| Daemon will not start: `containerd-snapshotter is explicitly enabled, but is not compatible with userns remapping` | daemon down | `userns-remap` is configured | Remove the feature key; 29 already keeps that host on `overlay2` |
| Disk full on `/var/lib/docker`, images clearly elsewhere | `overlayfs [[driver-type io.containerd.snapshotter.v1]]` | `/var/lib/containerd` | Move containerd's `root`, not `data-root` |
| `docker info` says `Storage Driver: overlay2`, but you wanted containerd | `overlay2 [[Backing Filesystem …] …]` | `/var/lib/docker` only | Opt in explicitly; nothing is broken and nothing moved |

![Isometric illustration of a bright empty front room with bare shelves and a sealed back room stacked with blue layers and amber plates behind a glass partition, a magnifying glass above it](/images/docker-29-containerd-image-store-docker-images-empty-1.jpg)

## The store, in one line

The daemon already publishes the answer. It is not the `Storage Driver:` line people read — that line carries different values on the two backends (`overlayfs` and `overlay2`), which is one character of difference away from a misdiagnosis.

```bash
# 1. Driver name plus the layer-store status block: two tokens, one answer
docker info -f '{{.Driver}} {{.DriverStatus}}'

# 2. Just the driver name, for a script or a shell prompt
docker info -f '{{.Driver}}'

# 3. The root the daemon reports (this is data-root, not the image store)
docker info -f '{{.DockerRootDir}}'

# 4. Both trees, when you want the filesystem to answer instead
sudo du -sh /var/lib/docker/overlay2 /var/lib/containerd
```

`overlayfs` followed by `driver-type io.containerd.snapshotter.v1` is the containerd store; `overlay2` followed by `[Backing Filesystem …]` pairs, with no `driver-type` key at all, is the graph driver.

The reason this is reliable is structural rather than cosmetic. When the containerd image store is active, the image service returns a single status pair — `{"driver-type", "io.containerd.snapshotter.v1"}` — from `daemon/containerd/service.go`, and its `StorageDriver()` is the snapshotter's name, `overlayfs`. When a graph driver is active, `LayerStoreStatus()` returns the layer store's own `DriverStatus()`, which is the backing-filesystem list. So `driver-type` exists on exactly one of the two backends.

Line 3 is the one that misleads. `daemon/info.go` fills `Docker Root Dir` from the daemon's `data-root`, which is still `/var/lib/docker` on a containerd-store host, even though every image layer lives in `/var/lib/containerd`. A `docker info` screenshot with `Docker Root Dir: /var/lib/docker` proves nothing about where the images are.

![Isometric illustration of a control console with three glowing indicator pods splitting one thick cable into three cables that run to identical cube terminals, with a caliper clipped to the middle cable](/images/docker-29-containerd-image-store-docker-images-empty-3.jpg)

## What decides the backend: "fresh" is a filesystem question

The documentation's sentence is exact — the containerd image store is the default for fresh installations, and "if you upgraded from an earlier version, your daemon continues using the legacy graph drivers (overlay2)" — but it does not say what "fresh" means. The code does. `determineImageStoreChoice()` in `daemon/image_store_choice.go` walks these steps in order:

1. `features["containerd-snapshotter"]` set to `true` or `false` — explicit choice, wins over everything.
2. Otherwise, a graph driver named in `storage-driver` or `$DOCKER_DRIVER` that is registered — graph driver.
3. Otherwise, `graphdriver.HasPriorDriver(data-root)` — the host keeps the graph driver.
4. Otherwise — the containerd store.

Step 3 is where the surprises live. `HasPriorDriver()` stats `<data-root>/<driver>` for each registered driver and calls it prior state when the directory exists and is not empty (the `vfs` driver is skipped). Package history, release notes, and whether you called it an upgrade play no part. Three consequences follow, and they explain most reports that the documentation does not:

- An in-place package upgrade keeps `overlay2` because `/var/lib/docker/overlay2` is not empty. That is the whole mechanism behind "upgrades don't switch".
- Pointing `data-root` at a different, empty disk during the upgrade makes the same host read as fresh. It switches to the containerd store, and because `data-root` does not govern containerd's tree, the images land in `/var/lib/containerd` on the partition you were trying to get away from.
- Deleting `/var/lib/docker/overlay2` to free space does the same on the next restart, with the rest of `/var/lib/docker` still in place. That case is not hiding: those layers are gone, and containers that referenced them will list but not start.

One more string worth knowing: setting the feature on a stock 29 daemon logs a warning that it is no longer needed — `"containerd-snapshotter" is now the default and no longer needed to be set`. If you are unsure what a host's `daemon.json` really contains, that line in `journalctl -u docker` is a shortcut.

![Isometric illustration of two storage buildings connected by an insulated pipe, a forklift carrying a translucent slab into the pipe and a measuring tape stretched along the base of both](/images/docker-29-containerd-image-store-docker-images-empty-2.jpg)

## Two trees, two rules for disk

The split is documented and it is asymmetric:

- With the containerd image store, image content and container snapshots are stored in `/var/lib/containerd`; other daemon data (volumes, configs) stays in `/var/lib/docker`.
- With `overlay2`, all of it is in `/var/lib/docker`.
- `data-root` only moves the second. To move containerd's tree you change `root` in containerd's configuration file, `/etc/containerd/config.toml`.
- containerd keeps the compressed layers as received from the registry *and* extracts them, so the same images occupy more space than they did on `overlay2`.

That last point matters during the decision window: while both trees exist, both are paid for. And the accounting tools follow the active store only — `docker system df` and `docker system prune` go through the image service that is running, so the tree you are not using is invisible to them. That is the mechanism behind the most expensive mistake in this whole area: pruning to reclaim space while the data you care about is in the other tree.

```bash
# 1. What the running daemon accounts for (active store only)
docker system df

# 2. What the filesystem holds, both trees
sudo du -sh /var/lib/docker /var/lib/containerd

# 3. Volumes sit outside both stores and survive the switch
sudo du -sh /var/lib/docker/volumes
```

If line 1 reports far less than line 2, the difference is the store you are not looking at — and line 3 is the part that neither switch touches, which is why named volumes keep appearing in `docker volume ls` after a backend change.

![Isometric illustration of a balance scale whose two pans hold identical towers of stacked plates, one of translucent blue slabs and one of amber and steel plates, under a plumb line](/images/docker-29-containerd-image-store-docker-images-empty-4.jpg)

## Two configurations that stop the daemon instead of emptying the list

Not every symptom is a list. Two combinations produce a daemon that will not start, and both messages name the setting rather than the store.

**`storage-driver` together with the snapshotter.** Once the containerd store is selected, the string in `storage-driver` is read as a *snapshotter* name, and `daemon.go` fails if that snapshotter is not registered:

```
failed to start daemon: configured driver "overlay2" not available: unavailable
```

There is no snapshotter called `overlay2` — the containerd one is `overlayfs` — so keeping an old `"storage-driver": "overlay2"` line "for safety" while adding the feature is the one change that guarantees a dead daemon. Remove the line; do not add the new key beside it.

**`userns-remap`.** Docker's note that the containerd image store is unavailable with user namespace remapping is enforced in three ways in `daemon/command/daemon_linux.go`, and only one of them is silent:

- `containerd-snapshotter` explicitly `true` → refuses to start: `containerd-snapshotter is explicitly enabled, but is not compatible with userns remapping. Please disable userns remapping or containerd-snapshotter`.
- `containerd-migration` enabled → refuses to start for the same reason, because the migration would move the store and leave the current images and containers invisible.
- Neither key, but `userns-remap` set → logs `userns remapping enabled, disabling containerd snapshotter` and forces the feature off. This is why a brand-new 29 install with remapping still prints `Storage Driver: overlay2`.

Check it without guessing: `docker info --format '{{json .SecurityOptions}}'` lists `userns` when remapping is active, because `daemon/info.go` adds that name whenever the ID mapping's root pair is not `0:0`.

## Moving the images on purpose

Hiding is reversible; moving is a copy. There are three routes, and they fail differently.

**Registry round trip.** Docker's own recommendation: push the images from the old store, switch the backend, pull them back. Digests survive, multi-platform images work, and both stores end up consistent. The cost is bandwidth and a registry that accepts the repositories.

**`docker save` / `docker load`.** Since 29.0.0 both commands accept `--platform`, which is what makes this route workable for multi-platform images. Two caveats are worth knowing before you rely on it. An archive produced by a much older client can carry no `index.json`; loading it into the containerd content store leaves the content present — `ctr -n moby images ls` shows the images — while `docker image ls` stays empty. That report (moby#47674) ended when the images were saved again from a newer Docker, not with a daemon fix. And with a remote snapshotter plus lazy pulling, `docker save` can fail or write an incomplete archive without reporting an error (moby#53878); the documented workaround is `"features": {"lazy-pull": false}`, a reload, and re-pulling the image.

**The experimental migration.** `"features": {"containerd-migration": true}` is the only path that *moves* rather than hides, and its conditions are strict. From `daemon/daemon.go`, it fires only when the current backend is a graph driver, there are no containers on that driver, and the summed layer sizes of the images are at or below the threshold. `DOCKER_MIGRATE_SNAPSHOTTER_THRESHOLD` is a **size**, parsed with `units.FromHumanSize` (`200M`, `1G`), and a negative value is rejected at startup; without it the threshold is `0`, so the feature only fires on an empty image store. The driver has to be one with a defined migration — `overlay2`, `windowsfilter` or `vfs` — otherwise it logs `Not migrating to containerd snapshotter, no migration defined for graph driver "…"`. Successful runs log `(Experimental) Migration to containerd is enabled, driver will be switched to snapshotter after migration is complete`.

The documentation is explicit that this feature is experimental, may not be reliable in all scenarios, and that starting fresh is the recommended approach — so treat it as a lab tool, not a production migration plan.

```bash
# 1. Export from the store you are on (repeat per image or per tag set)
docker save -o /var/tmp/keep.tar app:1.4 app:1.5

# 2. Change one key, then restart: "features": {"containerd-snapshotter": true}
sudo systemctl restart docker

# 3. Import, then confirm the daemon — not the content store — sees them
docker load -i /var/tmp/keep.tar
docker image ls
docker info -f '{{.Driver}}'
```

If step 3 prints `Loaded image: …` and `docker image ls` still looks empty, you are in the untagged case, not the archive case: `docker image ls --all` before blaming the tar. This is also where 29.0.0 has a hole that has nothing to do with storage — 29.0.0 changed the list to a collapsed tree and began hiding untagged images unless `--all` is passed (docker/cli#6566, #6574), and 29.0.0's `--all` itself failed to show dangling images until docker/cli#6657 landed in 29.0.1. A `docker commit` without a repository, a `docker import` without a reference, or a tag you removed all leave images in exactly that state.

![Isometric illustration of a conveyor belt carrying blue cubes from a low crate rack through a glass cloud-shaped chamber, coming out as amber packages that a robot arm stacks into a steel vault rack](/images/docker-29-containerd-image-store-docker-images-empty-5.jpg)

## Rollback: switch back first, reclaim last

Nothing in the switch deletes data, so the rollback is a configuration line:

```bash
# 1. Put the daemon back on the graph driver — explicit false, not an absent key
#    /etc/docker/daemon.json: "features": { "containerd-snapshotter": false }

# 2. Restart and confirm the backend before touching any file
sudo systemctl restart docker
docker info -f '{{.Driver}}'

# 3. Check that the images are back rather than assuming it
docker image ls | head
```

`"containerd-snapshotter": false` is an explicit choice in the priority order above, so it wins even when prior state exists. What you should expect afterwards: images and containers created under `overlay2` reappear, containers that were created in the containerd store are no longer listed, and named volumes are still listed because they live in `/var/lib/docker/volumes` and belong to neither store.

The order of cleanup is the part that decides whether a rollback is possible at all. Switch back and confirm first, copy out what you need (tag and push, or `docker save`), switch forward again, and only then reclaim the old tree — after checking with `du` which tree holds what. `docker system prune` reaches the active store only, so it is not a way to tidy up the store you cannot see; and deleting the hidden directory is the single step in this whole procedure that a configuration change cannot undo, because `HasPriorDriver()` will also read the host as fresh and move it to the new default on the next restart.

Finally, staying on `overlay2` is a stay of execution rather than a destination. Docker's v29 announcement keeps the legacy graph drivers available but calls them deprecated, and says the graph driver backend will be removed in a future release.

![Isometric illustration of two steel racks joined by a curved bridge that loops back in a U-turn, a cart of blue cubes on the curve and a red-handled switch lever tilted toward one rack](/images/docker-29-containerd-image-store-docker-images-empty-6.jpg)

## Traps, and what each one costs

| Trap | What actually happens | What to do instead |
| :--- | :--- | :--- |
| Empty list, so `docker system prune -a --volumes` | Reclaims the active store; the store you wanted to inspect is not it | `du` both trees before any prune |
| `rm -rf /var/lib/docker/overlay2` to free space | Next start reads as fresh, switches to containerd, layers gone | Move the data directory, do not delete it |
| `storage-driver` kept next to the snapshotter key | Daemon dead: `configured driver "overlay2" not available` | One setting, not two |
| Snapshotter key set on a `userns-remap` host | Daemon dead with the compatibility message | Remove the key; the host is on `overlay2` on purpose |
| Trusting `Docker Root Dir` as the image location | It prints `data-root` on both backends | `{{.Driver}}` and `{{.DriverStatus}}` |
| Freeing `/var/lib/docker` on a containerd-store host | Images are in `/var/lib/containerd` | Move containerd's `root` in its own config |
| Reading the collapsed list as missing images | Tags fold under one line since 29.0.0 | `docker image ls --tree` |
| Looking for an untagged image | Hidden without `--all`; 29.0.0's `--all` was itself broken | 29.0.1 or later, then `--all` |
| `docker save` from a lazily pulled image | Incomplete archive, sometimes with no error | `"lazy-pull": false`, re-pull, save |
| Expecting `containerd-migration` to fire with containers running | It never starts; no migration defined for that state | Stop and remove containers on the graph driver first |
| Expecting the same feature on `zfs` or `devicemapper` | Only `overlay2`, `windowsfilter`, `vfs` are defined | Save/load or a registry round trip |
| Assuming both trees cost the same as one | Compressed and uncompressed copies of every layer | Budget for the overlap, or migrate in one window |
