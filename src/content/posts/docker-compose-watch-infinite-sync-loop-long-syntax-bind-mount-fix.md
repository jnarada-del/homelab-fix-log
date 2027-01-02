---
title: 'Docker Compose Watch Infinite Sync Loop With Long-Syntax Bind Mounts (#14654): Fix & Workaround'
description: 'docker compose watch loops forever on a long-syntax bind mount: compose-go leaves volume.Bind nil so the sync trigger is never skipped. How to stop the loop.'
pubDate: 2027-01-02
updatedDate: 2027-01-02
category: "Docker"
tags:
  - docker
  - docker-compose
  - watch
  - bind-mount
  - troubleshooting
testedVersion: "Docker Compose v5.7.0 – v5.8.1 / Engine 29.9.3 – 29.10.2"
heroImage: "/images/docker-compose-watch-infinite-sync-loop-long-syntax-bind-mount-fix.jpg"
heroImageAlt: "Isometric illustration of a brushed silver server tower linked to a clear glass cube container by a transparent glass tube bent into a closed loop of circulating mint-green cubes, with a frosted amber clamp gripping the tube"
faq:
  - q: "Why does docker compose watch loop forever when the bind mount uses long syntax?"
    a: >-
      Because the overlap check never sees the bind mount. Before a sync trigger is registered, watchTriggerPaths() calls checkIfPathAlreadyBindMounted(trigger.Path, service.Volumes), which in Compose v5.8.1 loops over the service volumes and only looks at entries where volume.Bind != nil. compose-go fills that Bind field in its short-syntax parser only: format.ParseVolume ends in populateType(), which sets Type = bind and allocates ServiceVolumeBind for a string like ./src:/app/src. A long-syntax mount (type: bind, source: ./src, target: /app/src) is a YAML map that transformVolumeMount returns unchanged, so Bind stays nil unless the mount carries a bind: block. The check therefore returns false, the path './src' is added to the watcher, and every sync writes into /app/src — which is the host's ./src. The host file is replaced, the watcher sees a new change under the watched path, and syncs again. In issue docker/compose#14654 one save produced 36 syncs in 20 seconds on Compose v5.8.1 (Windows 11, WSL2), and 34–38 syncs in 20 seconds with a new host inode per sync on Compose v5.7.0 (macOS, arm64).
  - q: "How do I stop the compose watch sync loop without waiting for an upstream fix?"
    a: >-
      Make the existing check match, or remove the overlap. The workaround tested in #14654 is to write the same mount in short syntax — - ./src:/app/src — and to keep the watch trigger as it is: watch then prints path '...' also declared by a bind mount volume, this path won't be monitored! and skips the sync trigger, so nothing is synced and nothing loops. If you need long-syntax bind options, the parser code implies that giving the mount a bind: block (for example bind: { create_host_path: true }) fills the Bind field and should make the same check match; #14654 did not test that path, so confirm it with docker compose config --format json (the entry shows a "bind" key) and the warning line. The third option is the one the Compose maintainer describes as the supported setup: drop the bind mount and let watch sync the files, or keep the bind mount and drop the sync trigger that overlaps it. As of 2027-01-02 no Compose release contains a fix: the latest is v5.8.1 (2026-11-27), #14654 is open and labelled status/0-triage, and PR #14657 was closed unmerged on 2026-12-26.
  - q: "Is there an upstream fix for docker/compose#14654 in a Compose release yet?"
    a: >-
      No, as of 2027-01-02. Issue #14654, opened by oleksiisavenkov on 2026-12-25T02:02:54Z, is still open with two comments and the labels kind/bug and status/0-triage; the author wrote that they will add the test and send a PR once the issue is triaged. PR #14657 by mohitrajdeo (opened 2026-12-26T11:08:10Z) did exactly the suggested change — volume.Bind != nil becomes volume.Type == types.VolumeTypeBind && volume.Source != "" — and added short- and long-syntax cases to TestWatchTriggerPaths_BindMountedPath and TestCheckIfPathAlreadyBindMounted plus TestInitialSyncFiles_SkipsLongSyntaxBindMount, but another contributor pointed out the issue was not approved and the author had planned to submit the PR themselves, so mohitrajdeo closed it unmerged on 2026-12-26T19:07:44Z. The newest Compose release is v5.8.1 (published 2026-11-27T13:24:04Z), and the v5.8.1 source still tests volume.Bind != nil. A second loop — a watch path that is a parent of the bind mount — is not fixed by that one-line change at all.
sources:
  - title: "docker/compose issue #14654 — [BUG] watch loops forever, rewriting host files, when a bind mount uses long syntax (oleksiisavenkov, opened 2026-12-25T02:02:54Z; open; labels kind/bug, status/0-triage; 2 comments; updated 2026-12-25T16:04:26Z; v5.8.1 / Docker Desktop 4.103.0 / Engine 29.10.2 / WSL2 kernel 6.18.58.1 / Windows 11; also main 051fa5e; fetched 2027-01-02)"
    url: "https://github.com/docker/compose/issues/14654"
  - title: "docker/compose PR #14657 — fix(watch): skip long-syntax bind mounts in checkIfPathAlreadyBindMounted (#14654) (mohitrajdeo, opened 2026-12-26T11:08:10Z; closed unmerged 2026-12-26T19:07:44Z; +108/−38 in 2 files; commit 9eb6dde; fetched 2027-01-02)"
    url: "https://github.com/docker/compose/pull/14657"
  - title: "docker/compose PR #14328 — fix(watch): skip sync+exec triggers on bind-mounted paths (glours, opened 2026-10-12T12:59:43Z; merged 2026-10-12T15:02:24Z; first released in v5.7.0, 2026-11-02; fetched 2027-01-02)"
    url: "https://github.com/docker/compose/pull/14328"
  - title: "docker/compose issue #14326 — Watch: exec mode (StephenBeirlaen, opened 2026-10-12T12:14:46Z; open; 1 comment from glours; sync+exec on a bind-mounted path 'loops every second'; throwaway-target workaround; fetched 2027-01-02)"
    url: "https://github.com/docker/compose/issues/14326"
  - title: "docker/compose PR #14425 — fix(watch): recognize bind-mounted paths starting with two dots (ahbaqdadi, opened 2026-10-29T13:19:51Z; merged 2026-10-30T09:06:48Z; +24/−1 in 2 files; merge commit 57751f39; first released in v5.7.0; fetched 2027-01-02)"
    url: "https://github.com/docker/compose/pull/14425"
  - title: "docker/compose issue #13743 — [BUG] docker compose watch fails to sync file changes for Node.js app when using bind mounts on Linux (Vansh1811, opened 2026-04-16T13:48:46Z; closed 2026-12-07T10:34:46Z by glours as expected behaviour; warning text and exit message quoted; fetched 2027-01-02)"
    url: "https://github.com/docker/compose/issues/13743"
  - title: "docker/compose PR #10741 — add warning when a watch source is already used by a bind mount volume (glours, created 2023-06-26T13:56:31Z; merged 2023-06-26T22:56:04Z; +13/−0 in 1 file; merge commit 035276e0; the check has used volume.Bind != nil since this PR; fetched 2027-01-02)"
    url: "https://github.com/docker/compose/pull/10741"
  - title: "docker/compose issue #12082 — Allow bind mount and watch at the same time (remcokranenburg, opened 2024-08-26T10:21:42Z; closed 2024-09-04T05:41:38Z; 1 comment; warning log line quoted; fetched 2027-01-02)"
    url: "https://github.com/docker/compose/issues/12082"
  - title: "docker/compose at v5.8.1 — internal/devwatch/watch.go (checkIfPathAlreadyBindMounted line 447; watchTriggerPaths line 317; writeWatchSyncMessage line 749; isSync; fetched 2027-01-02)"
    url: "https://github.com/docker/compose/blob/v5.8.1/internal/devwatch/watch.go"
  - title: "docker/compose at v5.8.1 — internal/devwatch/watch_test.go (TestWatchTriggerPaths_BindMountedPath, TestCheckIfPathAlreadyBindMounted: every fixture sets Bind: &types.ServiceVolumeBind{}; TestWatchTriggerPaths_BindMountedPath expects restart and rebuild to stay monitored; fetched 2027-01-02)"
    url: "https://github.com/docker/compose/blob/v5.8.1/internal/devwatch/watch_test.go"
  - title: "docker/compose at v5.8.1 — go.mod (github.com/compose-spec/compose-go/v2 v2.17.0; main uses v2.18.0; fetched 2027-01-02)"
    url: "https://github.com/docker/compose/blob/v5.8.1/go.mod"
  - title: "compose-spec/compose-go v2.17.0 — format/volume.go (populateType sets Type = bind and ServiceVolumeBind) and transform/volume.go (map volumes returned unchanged; string volumes sent to ParseVolume; fetched 2027-01-02)"
    url: "https://github.com/compose-spec/compose-go/blob/v2.17.0/format/volume.go"
  - title: "Docker Docs — Use Compose Watch (path rules, watch versus bind mounts, initial_sync, ignore; fetched 2027-01-02)"
    url: "https://docs.docker.com/compose/how-tos/file-watch/"
  - title: "Docker Docs — Compose Develop Specification (watch actions sync, rebuild, restart, sync+restart, sync+exec; initial_sync; fetched 2027-01-02)"
    url: "https://docs.docker.com/reference/compose-file/develop/"
  - title: "Docker Docs — docker compose watch CLI reference (--no-up, --prune, --quiet; fetched 2027-01-02)"
    url: "https://docs.docker.com/reference/cli/docker/compose/watch/"
  - title: "docker/compose releases — v5.8.1 (published 2026-11-27T13:24:04Z, newest as of 2027-01-02) and v5.7.0 (2026-11-02, includes #14328 and #14425); fetched 2027-01-02"
    url: "https://github.com/docker/compose/releases"
draft: false
---

**Short answer:** On **Docker Compose v5.8.1** (and v5.7.0, and a build of `main` at `051fa5e`), `docker compose watch` never skips a `sync`, `sync+restart` or `sync+exec` trigger that shares its host path with a **long-syntax bind mount** (`type: bind`, `source:`, `target:` and no `bind:` block), so every file written into the container lands on the host, is seen as a new change, and is synced again — one save produced 36 syncs in 20 seconds. `checkIfPathAlreadyBindMounted` in `internal/devwatch/watch.go` tests `volume.Bind != nil`, but compose-go fills `Bind` only in the short-syntax parser, so the equivalent `- ./src:/app/src` mount is skipped with the warning `path '...' also declared by a bind mount volume, this path won't be monitored!` while the long form loops. Until a fix lands — **issue #14654 is open and still `status/0-triage` as of 2027-01-02, and PR #14657 was closed unmerged** — switch to the short syntax, give the mount a `bind:` block, or drop the overlapping trigger.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are on this page</strong> if you run <code>docker compose watch</code> (or <code>docker compose up --watch</code>) on <strong>Compose v5.8.1</strong> — reported on Windows 11 with Docker Desktop 4.103.0, Engine 29.10.2, linux/x86_64 containers and WSL2 kernel 6.18.58.1 — or <strong>v5.7.0</strong> on macOS with Engine 29.9.3 / linux/arm64, and a service declares a <strong>long-syntax bind mount</strong> (<code>type: bind</code>, <code>source: ./src</code>, <code>target: /app/src</code>, no <code>bind:</code> block) plus a <code>develop.watch</code> trigger with <code>action: sync</code>, <code>sync+restart</code> or <code>sync+exec</code> whose <code>path</code> is that same <code>./src</code>. The tell: after <strong>one save of one file</strong>, the log repeats <code>Syncing service &quot;web&quot; after 1 changes were detected</code> without end (36 syncs in 20 s on Windows 11; 34–38 in 20 s on macOS), and the host file is replaced each time — a new inode on every sync on macOS. <strong>Not this problem:</strong> short-syntax volumes (the trigger is already skipped with the warning), <code>restart</code>/<code>rebuild</code>-only triggers (they do not write into the container and stay monitored by design), and the separate parent-path loop where <code>path: .</code> covers a bind-mounted subdirectory — that one loops with <em>both</em> syntaxes and is not fixed by the suggested one-line change.</p>
</div>

**Verified against 2027-01-02:** docker/compose issue `#14654` (opened 2026-12-25T02:02:54Z by oleksiisavenkov, **open**, labels `kind/bug` and `status/0-triage`, 2 comments, updated 2026-12-25T16:04:26Z) and both comments (htoyoda18 at 2026-12-25T05:51:30Z; oleksiisavenkov at 16:04:26Z); PR `#14657` (mohitrajdeo, opened 2026-12-26T11:08:10Z, **closed unmerged** 2026-12-26T19:07:44Z, +108/−38 in 2 files, commit `9eb6dde`) and its diff; PRs `#14328`, `#14425`, `#10741`; issues `#14326`, `#13743`, `#12082`; `internal/devwatch/watch.go` and `watch_test.go` at tag `v5.8.1`; compose-go `v2.17.0` `format/volume.go` and `transform/volume.go` (the go.mod of Compose v5.8.1 pins compose-go v2.17.0; `main` pins v2.18.0); the Docker Docs pages for Compose Watch, the Develop specification and `docker compose watch --no-up`; and the release list, where **v5.8.1** (published 2026-11-27T13:24:04Z) is still the newest release and v5.7.0 (2026-11-02) is the first with `#14328` and `#14425`.

## Which Compose watch loop is yours?

The volume syntax, the watch action and the Compose version decide it — not the Engine version.

| What you see | Exact evidence | Compose version + config | What to do |
| :--- | :--- | :--- | :--- |
| One save of `src/app.js`, then `Syncing service "web" after 1 changes were detected` repeats forever; `compose.yaml` has `- type: bind` / `source: ./src` / `target: /app/src` with no `bind:` block and a `watch` trigger `action: sync`, `path: ./src` | 36 syncs in 20 s (Windows 11, v5.8.1); 34–38 syncs in 20 s with a **new host inode per sync** (macOS, v5.7.0); file content stays correct but the file is replaced over and over | **v5.8.1, v5.7.0, main `051fa5e` + long syntax** | **This bug.** Path A (short syntax), Path B (`bind:` block) or Path D (build the one-line fix) |
| Same service, but the volume is written `- ./src:/app/src` | `path '<...>/src' also declared by a bind mount volume, this path won't be monitored!` and no sync | v5.8.1 + short syntax | **Not this bug** — the trigger is already skipped. Edits reach the container through the mount itself |
| `action: sync+exec` on a bind-mounted path on Compose v5.6.x or older | Loop even with the short syntax; reporter of #14326: "it loops every second" | **≤ v5.6.1** | Fixed in **v5.7.0** by PR #14328 (`isSync()` now lists `sync+exec`). Upgrade |
| A bind-mounted child whose name starts with `..` (for example `..local`) syncs/loops on old Compose | The relative-path check treated a valid child as a parent path | **≤ v5.6.1** | Fixed in **v5.7.0** by PR #14425 (`filepath.IsLocal`) |
| Watch path is a **parent** of the bind mount: `path: .` → `/app` with `./src:/app/src` | Loops with **both** short and long syntax; debug log shows `src/app.js` synced over and over (38 syncs in 20 s, same with the one-line fix applied) | v5.7.0 / main `051fa5e`; loop continues with the suggested fix applied | **Separate, unfixed case** (htoyoda18's comment on #14654). See "The second loop" below |
| Warning printed, then `none of the selected services is configured for watch, consider setting a 'develop' section` | The skipped sync trigger was the only trigger | any version + short syntax | Expected (glours on #13743). Add a non-overlapping trigger such as `action: rebuild` on `package.json`, or drop the `develop.watch` section |
| `action: rebuild` or `restart` on a bind-mounted path | No warning; the trigger stays monitored | v5.7.0+ | By design: these actions do not write into the container, so the overlap is harmless (see `TestWatchTriggerPaths_BindMountedPath`) |
| `initial_sync: true` on the looping long-syntax trigger | Still loops | v5.8.1 + long syntax | Not the cause: the reporter's table says "`initial_sync: true` does not change the outcome" |

![Isometric illustration of two brushed silver pedestals: the left one has a straight glass tube sealed with a slim mint ring, the right one has a glass tube bent back into its own closed loop with circulating mint cubes and a frosted amber ring](/images/docker-compose-watch-infinite-sync-loop-long-syntax-bind-mount-fix-1.jpg)

## What the log actually says — one save, 36 syncs

This is the `compose.yaml` from #14654, with the numbering added:

```yaml
# compose.yaml — the long-syntax mount that loops (docker/compose#14654)
services:
  web:
    image: alpine
    command: sleep infinity
    init: true
    volumes:
      # 1. Long-syntax bind mount: type/source/target, no bind: block
      - type: bind
        source: ./src
        target: /app/src
    develop:
      watch:
        # 2. A sync trigger on exactly the same host path
        - action: sync
          path: ./src
          target: /app/src
```

```bash
# 1. Start the service with the long-syntax mount
docker compose up -d

# 2. Start watching without recreating the service
docker compose watch --no-up

# 3. Edit and save src/app.js once — then watch the output
```

The log repeats this single line until you stop watch:

```text
Syncing service "web" after 1 changes were detected
```

Read it as a loop with five steps:

1. **You save `src/app.js`.** The host change is a filesystem event under `./src`, which is in the watcher's path list.
2. **Watch debounces and syncs.** `BatchDebounceEvents` groups events for a 500 ms quiet period (`QuietPeriod = 500 * time.Millisecond`, `pkg/watch/debounce.go` in v5.8.1), then Compose prints `Syncing service "web" after 1 changes were detected` and copies the file into `/app/src`.
3. **The copy lands on the host.** `/app/src` is a bind mount of the host `./src`, so the write goes straight back to the host file. The reporter saw the host file "replaced over and over"; htoyoda18 saw the host file get a **new inode on each sync** on macOS.
4. **That write is a fresh event under `./src`.** Watch is watching `./src` — that is the whole bug — so the new write is detected, debounced for another 500 ms, and synced again.
5. **Nothing stops it.** 36 syncs in 20 seconds is roughly one cycle every 0.56 s, which lines up with the 500 ms quiet period plus the sync itself.

Two details from the report are worth keeping in mind: the file content stayed correct in the test (the loop rewrites the same bytes), and `initial_sync: true` does not change the outcome. With `- ./src:/app/src` in place of the long form, watch prints the "won't be monitored" warning and does not loop.

![Isometric illustration of a continuous brushed silver loop track on a white plinth with glowing mint-green cubes racing around it in one direction, a small silver arrow at the track start, and a frosted amber cube wedged in the groove at one corner](/images/docker-compose-watch-infinite-sync-loop-long-syntax-bind-mount-fix-2.jpg)

## Why short syntax is skipped and long syntax is not

The skip decision is one function in `internal/devwatch/watch.go` at tag `v5.8.1` (line 447):

```go
func checkIfPathAlreadyBindMounted(watchPath string, volumes []types.ServiceVolumeConfig) bool {
	for _, volume := range volumes {
		if volume.Bind != nil {
			relPath, err := filepath.Rel(volume.Source, watchPath)
			// A child name such as "..local" is local despite starting with two dots.
			if err == nil && filepath.IsLocal(relPath) {
				return true
			}
		}
	}
	return false
}
```

and its only gate for sync triggers in `watchTriggerPaths` (line 317):

```go
if isSync(trigger) && checkIfPathAlreadyBindMounted(trigger.Path, service.Volumes) {
	logrus.Warnf("path '%s' also declared by a bind mount volume, this path won't be monitored!\n", trigger.Path)
	continue
}
```

`isSync()` covers `sync`, `sync+restart` and `sync+exec` (v5.8.1). So the trigger is skipped only when `volume.Bind != nil` for a volume whose `Source` contains the watch path.

Now the other half — what compose-go puts in `volume.Bind`. In the short-syntax parser (`format/volume.go`, `populateType`) the field is always allocated:

```go
func populateType(volume *types.ServiceVolumeConfig) {
	if isFilePath(volume.Source) {
		volume.Type = types.VolumeTypeBind
		if volume.Bind == nil {
			volume.Bind = &types.ServiceVolumeBind{}
		}
		// For backward compatibility with docker-compose legacy, using short notation involves
		// bind will create missing host path
		volume.Bind.CreateHostPath = true
	} else {
```

`transform/volume.go` is what decides which parser a volume goes through: a **string** (`- ./src:/app/src`) is handed to `format.ParseVolume`, whose last step is `populateType`; a **map** (the long syntax) is returned unchanged, so nothing sets `Bind` unless the map contains a `bind:` key. This is the same in compose-go v2.17.0 (what v5.8.1 pins in its `go.mod`) and v2.18.0 (what `main` pins).

htoyoda18 confirmed the difference on the resolved model: `docker compose config --format json` shows `"bind": {}` for the short form and **no `bind` key** for the long form.

```bash
# 1. Ask Compose what compose-go actually produced for the service volumes
docker compose config --format json | jq '.services.web.volumes'
```

- Entry contains `"bind": {}` → `volume.Bind != nil`, the check matches, watch prints the warning and skips the trigger.
- Entry has **no `bind` key** → `volume.Bind` is nil; if the watch path sits inside `source`, this is #14654.

### Why the unit tests did not catch it

In `internal/devwatch/watch_test.go` at v5.8.1 both overlap tests build their fixture in the short-syntax shape:

```go
volumes := []types.ServiceVolumeConfig{
	{Type: types.VolumeTypeBind, Source: hostDir, Bind: &types.ServiceVolumeBind{}},
}
```

`TestWatchTriggerPaths_BindMountedPath` and `TestCheckIfPathAlreadyBindMounted` therefore never exercise a long-syntax mount, whose `Bind` is nil. htoyoda18's note on the issue: "the fixture in `TestCheckIfPathAlreadyBindMounted` always sets `Bind: &types.ServiceVolumeBind{}`, which is why the tests didn't catch this. A case with `Bind: nil` would cover it." PR #14657 added exactly that case.

### How the check got here

- **PR #10741** (glours, merged 2023-06-26, +13/−0 in one file) added the warning and the skip: "The path will be exclude from the watch list as it could trigger infinite loop of synchronisation." The check has tested `volume.Bind != nil` since that PR.
- **Issue #12082** (2024-08-26, closed 2024-09-04) asked to allow bind mount and watch at the same time. The reporter found #10741 himself and concluded that "overlapping watches and mounts can actually lead to an infinite loop of sync events".
- **PR #14328** (glours, merged 2026-10-12, first in v5.7.0) added `sync+exec` to `isSync()`. Issue #14326 described the same write-back loop with `sync+exec` — "it loops every second" — and a throwaway-target workaround. ndeloof's review note: `sync+exec` was the only syncing action missing from `isSync()`, and "the throwaway-target workaround is now skipped too".
- **PR #14425** (ahbaqdadi, merged 2026-10-30, first in v5.7.0) replaced the relative-path test with `filepath.IsLocal` so a bind-mounted child named `..local` is no longer taken for a parent path.
- **Issue #13743** (closed by glours on 2026-12-07) is the same warning seen from the other side: a Node.js user thought sync was broken. glours: "When the watched path of a `sync` trigger is already covered by a bind mount of the same service, Compose skips that trigger on purpose. Syncing into a bind-mounted path writes back to the host, which the watcher sees as a new change and would loop forever."

![Isometric illustration of a brushed silver control machine with a lever and a looping glass tube, and two silver blocks in front of it: one with a glowing mint glass key inserted, one with an empty keyhole](/images/docker-compose-watch-infinite-sync-loop-long-syntax-bind-mount-fix-3.jpg)

## Path A — switch the volume to short syntax (tested in #14654)

This is the workaround the issue reporter and htoyoda18 both ran: with the short form, watch prints the warning, skips the trigger and does not sync — so nothing loops.

```yaml
# 1. compose.yaml — replace the long-syntax bind mount with the short form
services:
  web:
    image: alpine
    command: sleep infinity
    init: true
    volumes:
      - ./src:/app/src
    develop:
      watch:
        - action: sync
          path: ./src
          target: /app/src
```

```bash
# 2. Re-apply the compose file so the service uses the new volume definition
docker compose up -d

# 3. Restart watch and read the first lines
docker compose watch --no-up

# 4. Save src/app.js once — expect no "Syncing service" lines for this path
```

Expected on start (the logrus line quoted in #12082):

```text
WARN[0004] path '<...>/src' also declared by a bind mount volume, this path won't be monitored!
```

What follows from the source and the thread:

- The trigger is **skipped**, not synced: the issue's table records "v5.8.1 | short | trigger skipped, no sync", and htoyoda18 saw the same on macOS with v5.7.0 and `main`.
- Only the syncing actions are skipped. `restart` and `rebuild` triggers on a bind-mounted path stay monitored (`TestWatchTriggerPaths_BindMountedPath` asserts both as `monitored = true`).
- If that sync trigger was your only watch rule, watch exits after the warning with `none of the selected services is configured for watch, consider setting a 'develop' section` (glours on #13743 described the same exit for a bind mount with only a sync trigger). That is expected; either accept that the bind mount is your sync mechanism and drop `develop.watch`, or add a trigger that does not overlap (for example `action: rebuild` on `package.json`).
- The trade-off: short syntax cannot carry the `bind:` options (propagation, selinux, create_host_path). If you need those, use Path B.

## Path B — keep long syntax and add a `bind:` block (code-derived; not exercised in #14654)

The check only asks whether `volume.Bind` is non-nil, and compose-go allocates that struct when the long-syntax map contains a `bind:` key (defaults for `volumes.*.bind` apply only when the key exists). So giving the mount an explicit `bind:` block should make the same skip fire:

```yaml
# 1. Give the long-syntax mount a bind: block so compose-go fills volume.Bind
    volumes:
      - type: bind
        source: ./src
        target: /app/src
        bind:
          create_host_path: true
```

```bash
# 2. Confirm the resolved volume now carries a bind key
docker compose config --format json | jq '.services.web.volumes'

# 3. Re-apply and restart watch — expect the "won't be monitored" warning, not a loop
docker compose up -d
docker compose watch --no-up
```

**Status of this option:** the issue thread does not test it. It follows from `transform/volume.go` / `format/volume.go` and the `volume.Bind != nil` test; treat the `"bind"` key in `docker compose config --format json` plus the warning line as the confirmation, and fall back to Path A or Path C if you do not see them. The practical effect is identical to Path A: the sync trigger is skipped because the bind mount already makes host edits visible in the container.

## Path C — remove the overlap (the supported setup)

This is what the Compose maintainer recommends when a bind mount and a sync trigger cover the same path.

- glours on #13743: "The bind mount already makes host changes visible in the container right away, with no sync involved." The two options given there: "keep the bind mount and drop the `develop.watch` section, or drop the bind mount and let `sync` copy the files (`ignore` entries such as `node_modules/` are then honored)."
- glours on #14326: "The supported setup is to drop the bind mount and let `watch` sync the files, using `sync+exec` to run the command once per batch of changes."

```yaml
# Option C1 — keep the bind mount, remove the sync trigger that overlaps it
services:
  web:
    volumes:
      - type: bind
        source: ./src
        target: /app/src
    # no develop.watch entry for ./src
```

```yaml
# Option C2 — drop the bind mount, let watch do the copying (ignore now applies)
services:
  web:
    build: .
    develop:
      watch:
        - action: sync
          path: ./src
          target: /app/src
          initial_sync: true
          ignore:
            - node_modules/
```

## Path D — build Compose with the one-line fix

The fix suggested in #14654 and implemented in PR #14657 is one condition in `checkIfPathAlreadyBindMounted`:

```diff
# 1. internal/devwatch/watch.go — replace the Bind nil-test with the volume type
-		if volume.Bind != nil {
+		if volume.Type == types.VolumeTypeBind && volume.Source != "" {
```

```bash
# 2. Run the devwatch tests named in PR #14657 (short + long syntax + initial sync)
go test -v -count=1 ./internal/devwatch -run "TestWatchTriggerPaths_BindMountedPath|TestCheckIfPathAlreadyBindMounted|TestInitialSyncFiles_SkipsLongSyntaxBindMount"

# 3. Build the CLI plugin from your checkout (output: ./bin/build/docker-compose)
make build
```

PR #14657 (mohitrajdeo, opened 2026-12-26T11:08:10Z) also added long-syntax coverage to `TestWatchTriggerPaths_BindMountedPath` and `TestCheckIfPathAlreadyBindMounted` and a new `TestInitialSyncFiles_SkipsLongSyntaxBindMount`; the PR reported all three passing with `volume.Type == types.VolumeTypeBind && volume.Source != ""`. It was **closed unmerged** at 2026-12-26T19:07:44Z after htoyoda18 noted that the issue author had said they would submit the PR once the issue was triaged, and that CONTRIBUTING.md asks AI-assisted PRs to link a `status/approved` issue. oleksiisavenkov replied "This issue was not approved yet", and mohitrajdeo closed it "in deference to #14654's triage status and the issue author's plan to submit their own PR once approved".

Upstream status on 2027-01-02: #14654 **open**, 2 comments, `status/0-triage`; latest release **v5.8.1** (2026-11-27) still contains `if volume.Bind != nil`.

![Isometric illustration of a brushed silver server tower connected to a clear glass cube container by a straight glass tube with one-way mint cube flow through a mint ring, and a second branch closed by a frosted amber valve wheel](/images/docker-compose-watch-infinite-sync-loop-long-syntax-bind-mount-fix-4.jpg)

## The second loop the one-line fix does not close: a parent watch path

In the same comment that confirmed the fix, htoyoda18 described a separate case that the one-line change does **not** fix:

> When the watch path is a parent of the bind mount, for example `path: .` → `/app` with `./src:/app/src`, the loop happens with both syntaxes. The check only skips a trigger whose path is inside a bind mount, and file events under the bind mount are not filtered afterwards. The debug log shows `src/app.js` synced over and over (38 syncs in 20 s, same with the fix applied); the same setup without the bind mount syncs once.

```yaml
# The parent-path case from htoyoda18's comment on #14654 — loops with both syntaxes
services:
  web:
    volumes:
      - ./src:/app/src        # the bind mount sits inside the watched tree
    develop:
      watch:
        - action: sync
          path: .             # watch path is the parent of the bind mount
          target: /app
```

Why it still loops: `checkIfPathAlreadyBindMounted` only answers "is this trigger's path inside a bind mount's source?". With `path: .`, `./src` is the bind-mounted child, not the trigger path, so the trigger is registered; later, `watchRule.Matches` accepts every event under the trigger path and nothing filters out events whose host path is inside the bind mount. The write-back then restarts the cycle exactly as in #14654.

What the thread establishes about this case:

- It reproduces with short **and** long syntax, on Compose v5.7.0 and on a build of `main` (`051fa5e`) with the suggested fix applied.
- htoyoda18 asked to work on a fix and said he would open a separate issue first; oleksiisavenkov agreed ("Sounds good to me if you take a separate issue"). No such separate issue appeared in docker/compose search results as of 2027-01-02.
- Until then, the way around it is to avoid the overlap: keep the sync trigger's path outside the bind-mounted subtree, or drop the trigger that covers the bind mount (Path C). Since `ignore` patterns are relative to the trigger's `path` (Docker Docs: Compose Develop Specification), listing the bind-mounted directory there is a candidate, but the issue thread does not test it. Also remember that `- ./src:/app/src` with `path: .` is the very setup this section is about — narrowing the watch path is the reliable difference.

![Isometric illustration of a large clear glass dome on a white plinth enclosing a small brushed silver block, with a glass tube leaving the dome and curving back into it in a closed loop of mint cubes, and a frosted amber ring around the dome's rim](/images/docker-compose-watch-infinite-sync-loop-long-syntax-bind-mount-fix-5.jpg)

## Rollback and recovery

| Situation | What to do | Evidence / note |
| :--- | :--- | :--- |
| You switched to short syntax (Path A) and want the long-syntax options back | Put the long syntax back with a `bind:` block (Path B), or keep long syntax and drop the overlapping trigger (Path C) | Short syntax cannot carry `bind:` options; compose-go fills `Bind` only when the long form has a `bind:` key |
| You edited `compose.yaml` but watch still loops | Stop watch (`Ctrl+C`), run `docker compose up -d` so the new volume definition is applied, then start `docker compose watch --no-up` again | The reporter's sequence is `up -d` then `watch --no-up`; watch loads the project when it starts |
| You want the exact `compose.yaml` from before the change | Back it up first with `cp compose.yaml compose.yaml.bak`; restore with `mv compose.yaml.bak compose.yaml` and `docker compose up -d` | There is no Compose-side state to roll back: the mount and the trigger live in the compose file |
| You added `ignore: [app.js]` to make the loop stop | Do not treat that as a fix — any other file under the watched path starts the same loop | The trigger itself is what should have been skipped; ignoring one file leaves the rest of `./src` looping |
| You only wanted the container to see edits | Keep the bind mount and remove the `develop.watch` section for that path — the mount already reflects host changes immediately | glours on #13743 |
| You only wanted watch's `ignore` filtering | Drop the bind mount and let `watch` copy the files, with `ignore` entries such as `node_modules/` | glours on #13743 and #14326: the supported setup |
| You are on Compose v5.6.x or older and use `sync+exec` or a `..local` child | Upgrade to v5.7.0 or later | #14328 and #14425, both first released in v5.7.0 (2026-11-02) |
| You applied the one-line fix and `path: .` still loops | This is the parent-path case, not fixed by that change — narrow the watch path or drop the trigger | htoyoda18 on #14654: 38 syncs in 20 s "same with the fix applied" |
| Watch exits with `none of the selected services is configured for watch, consider setting a 'develop' section` after the warning | Expected: the only trigger was skipped. Add a non-overlapping trigger or drop `develop.watch` | glours on #13743; v5.8.1 `Watch()` returns this error when no paths remain |

![Isometric illustration of a brushed silver server tower and a clear glass cube container on a white plinth linked by a single straight glass tube with glowing mint cubes flowing one way through a mint ring, and a small glass hourglass with mint sand](/images/docker-compose-watch-infinite-sync-loop-long-syntax-bind-mount-fix-6.jpg)

## Ten pitfalls that waste an evening

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Reading the repeated `Syncing service "web" after 1 changes were detected` as proof that sync is working | The file content in the container is correct, so "it works" | The bytes are correct because they are the same bytes written back through the mount. The loop only shows up as repeated log lines and a replaced host file (new inode each sync on macOS) |
| Assuming short and long volume syntax are equivalent for the watch check | "Same source, same target, same mount" | compose-go parses them through different paths: the string form goes through `format.ParseVolume` → `populateType` and gets `Bind`; the map form is returned unchanged and leaves `Bind` nil without a `bind:` block |
| Looking at the wrong output to predict the check | Reading a compose file or guessing from YAML | The tell is in the resolved model: `docker compose config --format json` shows `"bind": {}` for the short form and no `bind` key for the long form (htoyoda18) |
| Blaming Engine or Docker Desktop and upgrading | "Docker Desktop 4.103.0 / Engine 29.10.2 broke watch" | The same loop reproduced on Engine 29.9.3 / linux/arm64 (macOS, Compose v5.7.0) and with a build of `main` at `051fa5e`. v5.8.1 is still the newest release and still has `volume.Bind != nil` |
| Expecting the throwaway-target trick from #14326 to help on v5.7.0+ | `sync+exec` with `target: /tmp/src-watch` while `./src` stays bind-mounted | #14328 added `sync+exec` to `isSync()`, so that trigger is now skipped with the same warning too (ndeloof's review note) |
| Waiting for PR #14657 to be merged | "The fix PR exists, so the next Compose release has it" | PR #14657 was closed unmerged on 2026-12-26T19:07:44Z; #14654 is still open, 2 comments, `status/0-triage` on 2027-01-02 |
| Assuming the one-line fix closes every watch loop | Applying `volume.Type == types.VolumeTypeBind` and still seeing syncs | The parent-path case (`path: .` over `./src:/app/src`) reproduces with both syntaxes and with the fix applied (htoyoda18: 38 syncs in 20 s) |
| Turning off `initial_sync` as a cure | "The startup sync must be re-triggering it" | The reporter's table: "`initial_sync: true` does not change the outcome" |
| Expecting `restart` or `rebuild` triggers on a bind-mounted path to be skipped too | "My rebuild trigger stopped firing" | Only `sync`, `sync+restart` and `sync+exec` are skipped; `restart` and `rebuild` stay monitored because they do not write into the container (`TestWatchTriggerPaths_BindMountedPath`) |
| Treating the "won't be monitored" warning as an error, or as a sign that watch is broken | `path '<...>/src' also declared by a bind mount volume, this path won't be monitored!` | It is the intended behaviour added by #10741: the bind mount already exposes the files, so the overlapping sync trigger is skipped. If it was your only trigger, watch exits with the "none of the selected services is configured for watch" message |

## Verify the fix

| Check | Where / how | Pass condition |
| :--- | :--- | :--- |
| Resolved volume shape | `docker compose config --format json \| jq '.services.web.volumes'` | The bind-mounted entry carries a `"bind"` key (short syntax, or long syntax with a `bind:` block). Long syntax with no `bind` key and a watch path inside `source` is #14654 |
| Compose version | `docker compose version` | v5.7.0 or later for the `sync+exec` and `..local` fixes; a self-built binary must include the `volume.Type == types.VolumeTypeBind` change |
| Warning on watch start | `docker compose watch --no-up` | Prints `path '...' also declared by a bind mount volume, this path won't be monitored!` for the overlapping trigger |
| No sync after one save | Save `src/app.js` once, watch the output for 20+ seconds | No repeated `Syncing service "web" after 1 changes were detected` lines (broken state: 36 in 20 s on Windows 11, 34–38 in 20 s on macOS) |
| Host file is not rewritten | `stat src/app.js` (inode) before and after a save, with watch running | Inode stays the one your editor wrote (broken state on macOS: a new inode on every sync, 34–38 times in 20 s) |
| Only-trigger behaviour | Watch stdout when the skipped sync trigger was the only watch rule | Exits with `none of the selected services is configured for watch, consider setting a 'develop' section` — expected; add a non-overlapping trigger or drop `develop.watch` |
| `restart` / `rebuild` still fire | Edit a file matched by a non-overlapping `rebuild` trigger (e.g. `package.json`) | The rebuild/restart still runs; only the syncing actions on the bind-mounted path are skipped |
| `initial_sync` is not a factor | Toggle `initial_sync: true` on the long-syntax trigger | Same result either way, per the reporter's table |
| Parent-path regression | If any trigger's `path` is a parent of a bind mount (e.g. `path: .`), run `docker compose watch --debug` and edit a file under the bind mount | No repeated `src/app.js` sync lines. The one-line fix does not cover this; narrow the watch path or drop the trigger |
| Upstream status | docker/compose issue #14654 and the release list | #14654 open, 2 comments, `status/0-triage`; PR #14657 closed unmerged; newest release v5.8.1 — **still unfixed on 2027-01-02** |

## FAQ

**Why does docker compose watch loop forever when the bind mount uses long syntax?**
Because the overlap check never sees the bind mount. Before a sync trigger is registered, `watchTriggerPaths()` calls `checkIfPathAlreadyBindMounted(trigger.Path, service.Volumes)`, which in Compose v5.8.1 loops over the service volumes and only looks at entries where `volume.Bind != nil`. compose-go fills that `Bind` field in its short-syntax parser only: `format.ParseVolume` ends in `populateType()`, which sets `Type = bind` and allocates `ServiceVolumeBind` for a string like `./src:/app/src`. A long-syntax mount (`type: bind`, `source: ./src`, `target: /app/src`) is a YAML map that `transformVolumeMount` returns unchanged, so `Bind` stays nil unless the mount carries a `bind:` block. The check therefore returns false, the path `./src` is added to the watcher, and every sync writes into `/app/src` — which is the host's `./src`. The host file is replaced, the watcher sees a new change under the watched path, and syncs again. In issue docker/compose#14654 one save produced 36 syncs in 20 seconds on Compose v5.8.1 (Windows 11, WSL2), and 34–38 syncs in 20 seconds with a new host inode per sync on Compose v5.7.0 (macOS, arm64).

**How do I stop the compose watch sync loop without waiting for an upstream fix?**
Make the existing check match, or remove the overlap. The workaround tested in #14654 is to write the same mount in short syntax — `- ./src:/app/src` — and to keep the watch trigger as it is: watch then prints `path '...' also declared by a bind mount volume, this path won't be monitored!` and skips the sync trigger, so nothing is synced and nothing loops. If you need long-syntax bind options, the parser code implies that giving the mount a `bind:` block (for example `bind: { create_host_path: true }`) fills the `Bind` field and should make the same check match; #14654 did not test that path, so confirm it with `docker compose config --format json` (the entry shows a `"bind"` key) and the warning line. The third option is the one the Compose maintainer describes as the supported setup: drop the bind mount and let watch sync the files, or keep the bind mount and drop the sync trigger that overlaps it. As of 2027-01-02 no Compose release contains a fix: the latest is v5.8.1 (2026-11-27), #14654 is open and labelled `status/0-triage`, and PR #14657 was closed unmerged on 2026-12-26.

**Is there an upstream fix for docker/compose#14654 in a Compose release yet?**
No, as of 2027-01-02. Issue #14654, opened by oleksiisavenkov on 2026-12-25T02:02:54Z, is still open with two comments and the labels `kind/bug` and `status/0-triage`; the author wrote that they will add the test and send a PR once the issue is triaged. PR #14657 by mohitrajdeo (opened 2026-12-26T11:08:10Z) did exactly the suggested change — `volume.Bind != nil` becomes `volume.Type == types.VolumeTypeBind && volume.Source != ""` — and added short- and long-syntax cases to `TestWatchTriggerPaths_BindMountedPath` and `TestCheckIfPathAlreadyBindMounted` plus `TestInitialSyncFiles_SkipsLongSyntaxBindMount`, but another contributor pointed out the issue was not approved and the author had planned to submit the PR themselves, so mohitrajdeo closed it unmerged on 2026-12-26T19:07:44Z. The newest Compose release is v5.8.1 (published 2026-11-27T13:24:04Z), and the v5.8.1 source still tests `volume.Bind != nil`. A second loop — a watch path that is a parent of the bind mount — is not fixed by that one-line change at all.

## Sources

- docker/compose issue #14654 — [BUG] watch loops forever, rewriting host files, when a bind mount uses long syntax (oleksiisavenkov, opened 2026-12-25T02:02:54Z; open; labels kind/bug, status/0-triage; 2 comments; updated 2026-12-25T16:04:26Z; v5.8.1 / Docker Desktop 4.103.0 / Engine 29.10.2 / WSL2 kernel 6.18.58.1 / Windows 11; also main 051fa5e; fetched 2027-01-02): https://github.com/docker/compose/issues/14654
- docker/compose PR #14657 — fix(watch): skip long-syntax bind mounts in checkIfPathAlreadyBindMounted (#14654) (mohitrajdeo, opened 2026-12-26T11:08:10Z; closed unmerged 2026-12-26T19:07:44Z; +108/−38 in 2 files; commit 9eb6dde; fetched 2027-01-02): https://github.com/docker/compose/pull/14657
- docker/compose PR #14328 — fix(watch): skip sync+exec triggers on bind-mounted paths (glours, opened 2026-10-12T12:59:43Z; merged 2026-10-12T15:02:24Z; first released in v5.7.0, 2026-11-02; fetched 2027-01-02): https://github.com/docker/compose/pull/14328
- docker/compose issue #14326 — Watch: exec mode (StephenBeirlaen, opened 2026-10-12T12:14:46Z; open; 1 comment from glours; sync+exec on a bind-mounted path "loops every second"; throwaway-target workaround; fetched 2027-01-02): https://github.com/docker/compose/issues/14326
- docker/compose PR #14425 — fix(watch): recognize bind-mounted paths starting with two dots (ahbaqdadi, opened 2026-10-29T13:19:51Z; merged 2026-10-30T09:06:48Z; +24/−1 in 2 files; merge commit 57751f39; first released in v5.7.0; fetched 2027-01-02): https://github.com/docker/compose/pull/14425
- docker/compose issue #13743 — [BUG] docker compose watch fails to sync file changes for Node.js app when using bind mounts on Linux (Vansh1811, opened 2026-04-16T13:48:46Z; closed 2026-12-07T10:34:46Z by glours as expected behaviour; warning text and exit message quoted; fetched 2027-01-02): https://github.com/docker/compose/issues/13743
- docker/compose PR #10741 — add warning when a watch source is already used by a bind mount volume (glours, created 2023-06-26T13:56:31Z; merged 2023-06-26T22:56:04Z; +13/−0 in 1 file; merge commit 035276e0; the check has used volume.Bind != nil since this PR; fetched 2027-01-02): https://github.com/docker/compose/pull/10741
- docker/compose issue #12082 — Allow bind mount and watch at the same time (remcokranenburg, opened 2024-08-26T10:21:42Z; closed 2024-09-04T05:41:38Z; 1 comment; warning log line quoted; fetched 2027-01-02): https://github.com/docker/compose/issues/12082
- docker/compose at v5.8.1 — `internal/devwatch/watch.go` (checkIfPathAlreadyBindMounted line 447; watchTriggerPaths line 317; writeWatchSyncMessage line 749; isSync; fetched 2027-01-02): https://github.com/docker/compose/blob/v5.8.1/internal/devwatch/watch.go
- docker/compose at v5.8.1 — `internal/devwatch/watch_test.go` (TestWatchTriggerPaths_BindMountedPath, TestCheckIfPathAlreadyBindMounted: every fixture sets `Bind: &types.ServiceVolumeBind{}`; restart and rebuild expected to stay monitored; fetched 2027-01-02): https://github.com/docker/compose/blob/v5.8.1/internal/devwatch/watch_test.go
- docker/compose at v5.8.1 — `go.mod` (github.com/compose-spec/compose-go/v2 v2.17.0; main uses v2.18.0; fetched 2027-01-02): https://github.com/docker/compose/blob/v5.8.1/go.mod
- compose-spec/compose-go v2.17.0 — `format/volume.go` (`populateType` sets `Type = bind` and `ServiceVolumeBind`) and `transform/volume.go` (map volumes returned unchanged; string volumes sent to `ParseVolume`; fetched 2027-01-02): https://github.com/compose-spec/compose-go/blob/v2.17.0/format/volume.go
- Docker Docs — Use Compose Watch (path rules, watch versus bind mounts, initial_sync, ignore; fetched 2027-01-02): https://docs.docker.com/compose/how-tos/file-watch/
- Docker Docs — Compose Develop Specification (watch actions sync, rebuild, restart, sync+restart, sync+exec; initial_sync; fetched 2027-01-02): https://docs.docker.com/reference/compose-file/develop/
- Docker Docs — docker compose watch CLI reference (--no-up, --prune, --quiet; fetched 2027-01-02): https://docs.docker.com/reference/cli/docker/compose/watch/
- docker/compose releases — v5.8.1 (published 2026-11-27T13:24:04Z, newest as of 2027-01-02) and v5.7.0 (2026-11-02, includes #14328 and #14425); fetched 2027-01-02: https://github.com/docker/compose/releases

## Related fixes

- [Docker category](/categories/docker/) — every Docker troubleshooting post on this site.
- [Docker 29 containerd Image Store Builds: Fix Unchanged Compose Rebuilds, Provenance Digest Churn, and Snapshot GC Races](/blog/docker-29-compose-build-new-image-id-provenance-snapshot-not-found/) — another Compose v5 behaviour where what Compose resolves from your config is not what you assumed.
- [Docker 29.7–29.10 Swarm Task Stuck in "Preparing" Forever After Image Pull Timeout (#54463)](/blog/docker-29-7-swarm-task-stuck-preparing-pull-timeout-fix/) — the other self-sustaining retry loop in Docker 29: an error retried every second until a new task is forced.
- [Rootless Docker 29.10.2 "docker cp" Fails with "lchownat: invalid argument" (#54536)](/blog/docker-29-rootless-docker-cp-lchown-invalid-argument-fix/) — a version-specific Docker 29.10.2 failure where the fix is to change the path you take, not the host.
- [Docker 28–29 "docker-proxy" Drops UDP Broadcast Replies With EINVAL (#54502)](/blog/docker-28-29-proxy-udp-broadcast-einval-ipi-spec-dst-fix/) — another daemon-level bug where the exact error string decides whether it is yours.
- [Docker 29 "client version 1.24 is too old": Minimum API 1.44 vs 1.40, Traefik, Watchtower, and daemon.json](/blog/docker-29-client-version-too-old-minimum-api-1-44-1-40/) — how a version mismatch is diagnosed from the exact message before you change anything.
