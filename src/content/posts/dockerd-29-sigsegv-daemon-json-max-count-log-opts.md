---
title: 'dockerd 29.1.3 SIGSEGV at Init When daemon.json Uses max-count: Use max-file, Avoid events.Close Crash'
description: 'Fix dockerd 29.1.3 SIGSEGV at daemon init when daemon.json log-opts sets max-count with json-file. Replace with max-file, check why events.Close crashes.'
pubDate: 2026-12-23
updatedDate: 2026-12-23
category: "Docker"
tags:
  - docker
  - dockerd
  - daemon-json
  - logging
  - troubleshooting
testedVersion: "Docker Engine 29.1.3 (Ubuntu docker.io 29.1.3-0ubuntu3~24.04.2, containerd 2.2.1, runc 1.3.4); moby/moby PR #54484 (open as of 2026-12-23)"
heroImage: "/images/dockerd-29-sigsegv-daemon-json-max-count-log-opts.jpg"
heroImageAlt: "Isometric illustration of a brushed silver Docker daemon server block on a white plinth with a mint-green glass container stack behind it, an amber cracked config card jamming the init gate, and a separate silver containerd cube glowing mint-green and healthy on its own pad"
faq:
  - q: "Why does dockerd 29.1.3 crash with SIGSEGV when daemon.json has max-count?"
    a: >-
      max-count is not a valid json-file log option, so daemon startup fails validation with unknown log opt 'max-count' for json-file log driver. On Docker Engine 29.1.3 that ordinary config error takes a buggy cleanup path: NewDaemon() installs a defer that calls Daemon.Shutdown() when initialization returns an error, but d.EventsService = events.New() is assigned later in NewDaemon() than the failing log config check. Shutdown then calls daemon.EventsService.Close() on a nil EventsService and dockerd dies with SIGSEGV in events.Close before reaching ready, while containerd stays healthy (moby/moby#54483).
  - q: "Should I replace max-count with max-file, and does PR #54484 make max-count valid?"
    a: >-
      Yes, replace max-count with max-file, paired with max-size, and keep both values as JSON strings, for example "max-size": "50m" and "max-file": "3". max-file is the supported json-file rotation count; max-count stays invalid. moby/moby PR #54484 (daemon: initialize events before fallible setup) initializes EventsService in the Daemon struct literal before the cleanup defer is installed, and current master already has a nil check around EventsService.Close(). The PR fixes the crash on invalid configuration only, not the rejection of max-count, and was still open and unmerged as of 2026-12-23.
  - q: "After fixing daemon.json, why do existing containers still have the old logging settings?"
    a: >-
      Docker's docs state that changing the default logging driver or log-opts in the daemon configuration only affects containers created after the change. Existing containers keep the HostConfig.LogConfig they were created with until they are recreated with the desired options. Check them with docker inspect -f '{{.HostConfig.LogConfig.Type}} {{.HostConfig.LogConfig.Config}}' <CONTAINER>, then recreate the containers that should pick up the new max-size and max-file defaults (for a Compose project, docker compose up -d --force-recreate).
sources:
  - title: "moby/moby#54483 — dockerd 29.1.3: SIGSEGV at daemon init when daemon.json log-opts contains max-count (nil-deref in log-rotation wiring)"
    url: "https://github.com/moby/moby/issues/54483"
  - title: "moby/moby#54484 — daemon: initialize events before fallible setup"
    url: "https://github.com/moby/moby/pull/54484"
  - title: "moby/moby#53734 — dockerd panics (SIGSEGV) in health-check monitor: nil reflect rtype in Container.CommitInMemory"
    url: "https://github.com/moby/moby/issues/53734"
  - title: "Docker Docs — JSON File logging driver"
    url: "https://docs.docker.com/engine/logging/drivers/json-file/"
  - title: "Docker Docs — Configure logging drivers"
    url: "https://docs.docker.com/engine/logging/configure/"
  - title: "moby/moby — daemon/logger/jsonfilelog/jsonfilelog.go at docker-v29.1.3"
    url: "https://github.com/moby/moby/blob/docker-v29.1.3/daemon/logger/jsonfilelog/jsonfilelog.go"
  - title: "moby/moby — daemon/daemon.go at docker-v29.1.3"
    url: "https://github.com/moby/moby/blob/docker-v29.1.3/daemon/daemon.go"
  - title: "Docker Docs — dockerd CLI reference (--validate)"
    url: "https://docs.docker.com/reference/cli/dockerd/"
draft: false
---

**Short answer:** On Docker Engine 29.1.3, a `/etc/docker/daemon.json` whose `log-opts` contains `max-count` makes `dockerd` crash with `SIGSEGV` during daemon initialization (`moby/moby#54483`, opened 2026-12-19 by `zettcoinc`). `max-count` is not a valid `json-file` option — startup rejects it with `unknown log opt 'max-count' for json-file log driver` — and on 29.1.3 the error-handling cleanup path then calls `Daemon.Shutdown` on a partially initialized daemon whose `EventsService` is still `nil`, so `events.Close` nil-dereferences. Replace `max-count` with `max-file` and pair it with `max-size` (both quoted strings in `daemon.json`). `moby/moby` PR #54484 fixes the crash on invalid configuration, **not** the rejection of `max-count`, and was still open as of 2026-12-23.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if you run Docker Engine 29.1.3 (the report is on the Ubuntu package <code>docker.io 29.1.3-0ubuntu3~24.04.2</code>) and your <code>/etc/docker/daemon.json</code> has <code>"log-opts"</code> containing <code>max-count</code>, alone or together with <code>max-size</code>: <code>dockerd</code> never reaches ready, every container-dependent unit fails, and <code>containerd</code> itself stays healthy. <strong>Unaffected</strong>: <code>max-size</code> alone is fine, no <code>log-opts</code> is fine, and <code>max-file</code> with <code>max-size</code> is the supported rotation pair for <code>json-file</code>. <strong>Not this bug:</strong> <code>dockerd</code> panicking in steady state inside the container health-check monitor with <code>nil reflect rtype</code> in <code>Container.CommitInMemory</code> (<code>moby/moby#53734</code>, a different crash site), the <a href="/blog/docker-29-nftables-ip-forward-drop-sigabrt/">nftables firewall backend SIGABRT</a> under high file-descriptor counts, the <a href="/blog/docker-29-containerd-image-store-docker-images-empty/">containerd image store switch</a> after 29, and <code>client version is too old</code> from the <a href="/blog/docker-29-client-version-too-old-minimum-api-1-44-1-40/">minimum API version floor</a>.</p>
</div>

**Verified against moby/moby #54483 / PR #54484 (2026-12-23):** issue #54483 was created `2026-12-19T03:47:54Z` by `zettcoinc`, labeled `kind/bug`, and is `open`. PR #54484 (`daemon: initialize events before fallible setup`, by `sanketpatel32`) was created `2026-12-19T08:09:34Z`, has `merged_at: null`, and is `open` (head `5ad3ef5f6122…`, base `a59bf47e8f11…`). The related issue #53734 was created `2026-09-20T08:56:18Z` by `0xphusit` and is also `open`. Source lines quoted below were read at tag `docker-v29.1.3`; Docker Docs pages for the `json-file` driver, logging configuration and `dockerd --validate` were checked on the same day.

## Which row is your daemon.json?

Each row is a different `log-opts` value or related symptom. Find the exact configuration or string first.

| daemon.json log-opts | Docker 29.1.3 result | Why | Action |
| :--- | :--- | :--- | :--- |
| `{"log-driver": "json-file", "log-opts": {"max-count": "3"}}` | `SIGSEGV` at daemon init; daemon never ready, `containerd` healthy | `max-count` is an unknown `json-file` option, so `defaultLogConfig` returns an error; the cleanup `defer` then calls `Daemon.Shutdown` while `EventsService` is still `nil` | Replace `max-count` with `max-file` and add `max-size`: `"max-size": "50m", "max-file": "3"` |
| `{"max-count": "3", "max-size": "50m"}` in `log-opts` | `SIGSEGV` at daemon init | Adding `max-size` does not make `max-count` valid; the config still fails log-opt validation and hits the same shutdown path | Delete `max-count`; keep `max-size` and add `"max-file": "3"` |
| `{"max-size": "50m"}` alone in `log-opts` | Daemon starts fine | `max-size` is a supported `json-file` option | Keep it; add `max-file` if you want more than the default 1 rotated file |
| No `log-opts` | Daemon starts fine | Default `json-file` logging with no rotation | Optionally add `max-size` + `max-file`, or switch the default driver to `local` per Docker Docs |
| `{"max-file": "3", "max-size": "50m"}` in `log-opts` | Accepted (valid rotation config; PR #54484's `TestDefaultLogConfig` confirms it) | `max-file` and `max-size` are the supported `json-file` rotation pair; `max-file` only takes effect when `max-size` is also set | Use this as the corrected config, with values as quoted strings |

![Isometric illustration of four white dioramas in a two-by-two grid: two amber cracked gates with sparks and halted flow, and two clean mint-green flows passing freely through open silver channels](/images/dockerd-29-sigsegv-daemon-json-max-count-log-opts-1.jpg)

## What is actually crashing: `max-count` is rejected, then cleanup dereferences a nil EventsService

Issue #54483 reproduces in two steps on Docker Engine 29.1.3 (Ubuntu 24.04.5, kernel `6.8.0-155-generic`, `docker.io 29.1.3-0ubuntu3~24.04.2`, `containerd 2.2.1`, `runc 1.3.4`, cgroup v2/systemd):

```json
{"log-driver": "json-file", "log-opts": {"max-count": "3"}}
```

After `sudo systemctl restart docker`, `dockerd` crashes with `SIGSEGV` during daemon init. The reporter's bisect on the same 29.1.3 box is the clearest map of the trigger:

| daemon.json log-opts | Result on 29.1.3 |
| :--- | :--- |
| `{"max-count": "3"}` alone | `SIGSEGV` at init |
| `{"max-count": "3", "max-size": "50m"}` | `SIGSEGV` at init |
| `{"max-size": "50m"}` alone | fine |
| no `log-opts` | fine |

Two things happen, in this order:

1. **The configuration error is expected.** `json-file`'s validator accepts `max-file`, `max-size`, `compress`, `labels`, `labels-regex`, `env`, `env-regex` and `tag`; any other key returns `fmt.Errorf("unknown log opt '%s' for json-file log driver", key)` (`daemon/logger/jsonfilelog/jsonfilelog.go` at `docker-v29.1.3`). `defaultLogConfig` in `daemon/logs.go` wraps it as `failed to set log opts`. In other words, `max-count` was never a `json-file` option.
2. **The SIGSEGV is the bug.** In `NewDaemon()` on `docker-v29.1.3`, the cleanup `defer` that runs `d.Shutdown(context.Background())` when initialization fails is installed around line 911, but `d.EventsService = events.New()` is not assigned until around line 1095. The failing `defaultLogConfig` call is at line 1060 — before `EventsService` exists. `Daemon.Shutdown` then calls `daemon.EventsService.Close()` (around line 1513) on a nil pointer. The reporter's core-dump forensics describe exactly that: a nil-pointer dereference in `events.Close`, reached via `Daemon.Shutdown` during init error handling, with `dockerd` itself as the faulting frame — not a plugin.

`containerd` stays healthy throughout because it is a separate daemon; `dockerd` dies before reaching ready, and every container-dependent unit fails with it. The reporter's expected behavior is worth keeping in mind when reading PR #54484: either `max-count` works at init, or `dockerd` fails cleanly with a named config-validation error at startup — not a `SIGSEGV` that takes the daemon down at boot.

![Isometric illustration of a startup pipeline on a white plinth: an early silver config validation gate ejects a glowing amber error token, a mint-green EventsService module sits unplugged beside the line, and a dashed wire toward the shutdown module is broken with an amber spark](/images/dockerd-29-sigsegv-daemon-json-max-count-log-opts-2.jpg)

## The fix: use `max-file` with `max-size`, both as strings

Docker Docs lists the valid `json-file` options and their defaults:

| Option | Meaning | Default |
| :--- | :--- | :--- |
| `max-size` | Maximum size of the log before it is rolled. Positive integer plus a unit modifier (`k`, `m`, `g`; case-insensitive) | `-1` (unlimited) |
| `max-file` | Maximum number of log files that can be present; the oldest is removed when rolling creates excess files. Only effective when `max-size` is also set. Positive integer | `1` |
| `labels`, `labels-regex` | Comma-separated labels or regex for advanced log tag options | — |
| `env`, `env-regex` | Comma-separated environment variables or regex for advanced log tag options | — |
| `compress` | Toggles compression for rotated logs | `false` |

Two rules from the docs matter as much as the key name: `log-opts` values in `daemon.json` must be provided as **strings** — numeric and boolean values such as the value for `max-file` must be enclosed in quotes — and `max-file` does nothing on its own unless `max-size` is also set. The corrected config for the reproduction above is:

```json
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "50m",
    "max-file": "3"
  }
}
```

If you do not need JSON log files, Docker Docs recommends the `local` logging driver instead: it performs log-rotation by default and uses a more efficient file format, whereas `json-file` is kept as the default without rotation for backward compatibility and Kubernetes use. Setting `"log-driver": "local"` in `daemon.json` is a different driver choice, not a rename of `max-count`.

Also note the scope of the change: editing logging defaults in `daemon.json` only affects **containers created after** the daemon restarts. Existing containers retain the logging driver options they were created with (`HostConfig.LogConfig`) until they are recreated.

![Isometric illustration of two stacked glass log-rotation canisters on white plinths: a clean mint-green cylinder with three neat glowing rings on the left, and an amber-tinted cylinder with a blocked key slot and jammed notched pin on the right](/images/dockerd-29-sigsegv-daemon-json-max-count-log-opts-3.jpg)

## Why PR #54484 fixes the crash, not your config error

PR #54484 is titled `daemon: initialize events before fallible setup` and describes itself as fixing #54483. Its diff in `daemon/daemon.go` is small:

- `EventsService: events.New()` is added to the `&Daemon{...}` struct literal at construction time, **before** the initialization cleanup `defer` is installed.
- The late `d.EventsService = events.New()` assignment around line 1161 is removed.
- The PR notes that current `master` already has defensive nil handling (`if daemon.EventsService != nil { daemon.EventsService.Close() }`), while the event service was still initialized late; moving the initialization removes the ordering hazard for init failures that shut down a partially initialized daemon.
- Regression tests were added: `daemon/daemon_shutdown_test.go` `TestShutdownWithIncompleteInitialization` (described as reproducing the `events.Close` nil-dereference against `docker-v29.1.3`), and `daemon/logs_test.go` `TestDefaultLogConfig` (accepts `max-file: "3"` and `max-size: "50m"`) plus `TestDefaultLogConfigRejectsMaxCount` (expects `unknown log opt 'max-count' for json-file log driver`).

Read that last test carefully: **PR #54484 does not make `max-count` valid for `json-file`.** Even after it lands, a `daemon.json` with `max-count` will still be rejected — the difference is that a fixed daemon reports a named configuration error during startup instead of crashing with `SIGSEGV` and taking every container-dependent unit down with it. As of 2026-12-23 PR #54484 is still open and unmerged; the reporter ran the Ubuntu `docker.io` package `29.1.3-0ubuntu3~24.04.2`, and no claim is made here that a distro package carries the PR.

### Do not confuse this with #53734

Issue #53734 is another `dockerd` nil-pointer `SIGSEGV` from the 29.x era, but it is a different fault: on Docker Engine 29.7.2 (64-bit Ubuntu 26.04.1), `dockerd` panics in the container health-check monitor after days of steady state — no CLI/API activity and no config change — with a stack through `reflect.(*rtype).Elem` and `encoding/json.(*state).object` into `Container.CommitInMemory` (`daemon/container/container.go:311`), called from `handleProbeResult` (`daemon/health.go:242`). The journal line is `unexpected fault address 0x0` / `fatal error: fault` / `[signal SIGSEGV: segmentation violation code=0x80 addr=0x0 …]`, not a startup error from `daemon.json`. After systemd restarts the daemon, the reporter's `unless-stopped` containers stayed `Exited (0)`, and he lists `"live-restore": true` as the operator workaround. Different crash site, different trigger, same nil-pointer SIGSEGV family — do not apply the `max-count` fix to it, and do not apply #53734's analysis to a daemon that will not start at all.

![Isometric illustration of a silver server plinth where a robotic arm replaces an amber notched config chip with a clean glowing mint-green chip while a silver init gate with an amber latch swings open in the background](/images/dockerd-29-sigsegv-daemon-json-max-count-log-opts-4.jpg)

## Diagnostic CLI: five annotated command blocks

Run these on the host. The first block confirms this is the startup crash and that `containerd` is not the failing unit.

```bash
# 1. Is dockerd crash-looping with SIGSEGV while containerd stays healthy?
systemctl status docker --no-pager
systemctl status containerd --no-pager
sudo journalctl -u docker -n 50 --no-pager
```

You are in this bug if `docker` is failed or restarting, `containerd` is active (running), and the docker journal shows the `SIGSEGV` during initialization with an `events.Close` / `Daemon.Shutdown` nil-dereference path. If the journal shows a different crash site in a healthy steady-state daemon, check #53734 instead.

```bash
# 2. Read daemon.json and locate every log rotation key
sudo cat /etc/docker/daemon.json
python3 -m json.tool /etc/docker/daemon.json
grep -n 'max-count\|max-file\|max-size' /etc/docker/daemon.json
```

Any `max-count` inside `log-opts` is the trigger. Note whether `max-size` is present so you do not lose rotation when editing.

```bash
# 3. Back up daemon.json before touching it
sudo cp /etc/docker/daemon.json /etc/docker/daemon.json.bak
```

```bash
# 4. If daemon.json contains ONLY logging settings, write the corrected config
sudo tee /etc/docker/daemon.json >/dev/null <<'EOF'
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "50m",
    "max-file": "3"
  }
}
EOF
```

```bash
# 5. If daemon.json has other daemon settings, edit only the log-opts key instead of overwriting
sudo python3 - <<'EOF'
import json

path = "/etc/docker/daemon.json"
with open(path) as f:
    cfg = json.load(f)

opts = cfg.get("log-opts", {})
if opts.pop("max-count", None) is not None:
    opts.setdefault("max-file", "3")
if cfg.get("log-driver", "json-file") == "json-file":
    opts.setdefault("max-size", "50m")
cfg["log-opts"] = opts

with open(path, "w") as f:
    json.dump(cfg, f, indent=2)
    f.write("\n")
EOF
```

```bash
# 6. Verify the JSON and config syntax, then restart and confirm the daemon answers
python3 -m json.tool /etc/docker/daemon.json >/dev/null
sudo dockerd --validate --config-file /etc/docker/daemon.json
sudo systemctl restart docker
systemctl is-active docker containerd
docker info --format '{{.LoggingDriver}}'
sudo journalctl -u docker -n 20 --no-pager
```

One caution about step 6: `dockerd --validate` checks daemon configuration and exits with `configuration OK`, but the per-driver log-opt check (`logger.ValidateLogOpts` inside `defaultLogConfig`) runs inside `NewDaemon()`, not in `--validate`'s config validation. So `--validate` does **not** prove `max-count` is gone — confirm that with `grep` before restarting. After the restart, `docker info --format '{{.LoggingDriver}}'` should print `json-file` (or `local` if you chose that driver), and the `docker` journal should have no new `SIGSEGV`.

```bash
# 7. Existing containers keep their old LogConfig until recreated — inspect and recreate as needed
docker inspect -f '{{.Name}} {{.HostConfig.LogConfig.Type}} {{.HostConfig.LogConfig.Config}}' $(docker ps -aq)

# For a Compose project, recreate its containers so they pick up the new daemon defaults
docker compose up -d --force-recreate

# Confirm a recreated container now carries max-size and max-file
docker inspect -f '{{.HostConfig.LogConfig.Config}}' <CONTAINER>
```

`docker inspect` showing the old config on a long-running container is expected, not a failure of the fix: the new defaults apply only to containers created after the restart.

![Isometric illustration of old semi-transparent silver container cubes holding amber log trays on the left, and newly spawned mint-green glass container cubes connected to a refreshed silver daemon tower on the right, with a sorting arm moving a cube between them](/images/dockerd-29-sigsegv-daemon-json-max-count-log-opts-5.jpg)

## Recovery and rollback

The backup from step 3 is the rollback. Restore it and restart the daemon:

```bash
# Restore the pre-change daemon.json and restart the daemon
sudo cp /etc/docker/daemon.json.bak /etc/docker/daemon.json
sudo systemctl restart docker
systemctl status docker containerd --no-pager
```

Key points about recovery:

- `containerd` is a separate daemon and stays healthy while `dockerd` is down or crash-looping; restarting `docker` does not restart `containerd`.
- If the backup itself contains `max-count`, restoring it returns the daemon to the crashing state. Restore only to undo a change made after a working state, then confirm the file has no `max-count` in `log-opts` before restarting.
- If you switched the default driver to `local` and want the previous default back, put `"log-driver": "json-file"` back in `daemon.json`, restart, and recreate containers that should use the old default.
- If you are already on a host where `docker.service` has been failing since the config change, fixing `daemon.json` and running `sudo systemctl restart docker` is the forward path — `containerd` does not need to be restarted.
- Nothing in this bug deletes your container data or log files; the failure is at daemon initialization before ready.

## Verified clean state

After the fix and restart, these checks should pass before you walk away:

```bash
# 1. Both units are active and the daemon answers
systemctl is-active docker containerd
docker info --format '{{.LoggingDriver}}'

# 2. No max-count remains in daemon.json
grep -n 'max-count' /etc/docker/daemon.json || echo 'no max-count key'

# 3. No fresh SIGSEGV in the docker journal since the restart
sudo journalctl -u docker -n 50 --no-pager

# 4. A recreated container has the intended rotation keys
docker inspect -f '{{.HostConfig.LogConfig.Type}} {{.HostConfig.LogConfig.Config}}' <CONTAINER>
```

`active` for both `docker` and `containerd`, `json-file` (or `local`) from `docker info`, no `max-count` key in `daemon.json`, a clean journal, and `max-size`/`max-file` on a recreated container is the clean state.

![Isometric illustration of an elevated brushed silver server tower on a raised white plinth with a docked glowing mint-green EventsService module, a smooth stack of mint-green log-rotation rings, and connected container cubes glowing mint-green](/images/dockerd-29-sigsegv-daemon-json-max-count-log-opts-6.jpg)

## Ten pitfalls that waste an evening

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Treating `max-count` as a `json-file` option | `SIGSEGV` at daemon init on 29.1.3 | `max-count` is an unknown key for `json-file`; the supported rotation count is `max-file`, paired with `max-size`. The crash is the bug; the config is still invalid |
| Adding `max-size` to try to neutralize `max-count` | `{"max-count": "3", "max-size": "50m"}` still crashes | The #54483 bisect shows both `max-count` configurations crash; `max-count` itself fails validation regardless of `max-size` |
| Writing numbers or booleans as JSON values in `log-opts` | `"max-file": 3` (no quotes) instead of `"max-file": "3"` | Docker Docs: `log-opts` options in `daemon.json` must be strings; numeric and boolean values must be enclosed in quotes |
| Setting `max-file` without `max-size` | `"log-opts": {"max-file": "3"}` but no rotation happens | Docs: `max-file` is only effective when `max-size` is also set; default `max-size` is `-1` (unlimited) |
| Expecting existing containers to update after restart | `docker inspect` still shows the old `LogConfig` | Docs: changing daemon logging defaults only affects containers created after the change; existing containers keep `HostConfig.LogConfig` until recreated |
| Relying on `dockerd --validate` alone | `--validate` prints `configuration OK` even with `max-count` present | Per-driver log-opt validation runs in `defaultLogConfig` during `NewDaemon()`, not in `--validate`'s config validation; grep `daemon.json` for `max-count` too |
| Assuming the Ubuntu package includes the fix | Running `docker.io 29.1.3-0ubuntu3~24.04.2` and expecting PR #54484 behavior | #54483 was reproduced on the Ubuntu package; PR #54484 targets `moby/moby` `main` and was open/unmerged on 2026-12-23. There is no stated distro backport |
| Reading PR #54484 as "max-count is now supported" | Waiting for the PR instead of fixing `daemon.json` | PR #54484 initializes `EventsService` earlier so invalid config fails cleanly; its own `TestDefaultLogConfigRejectsMaxCount` asserts `max-count` is rejected |
| Confusing the crash with #53734 | A steady-state 29.7.2 daemon panics in the health-check monitor after days; containers end `Exited (0)` | #53734 is a nil `reflect` rtype in `Container.CommitInMemory` via `handleProbeResult`, not a config-init crash; `max-count` is irrelevant there |
| Choosing between `local` and `json-file` halfway | Mixing `json-file` options into a `local` driver config, or expecting `local` to fix `max-count` | Docker Docs recommends `local` for automatic rotation by default, but it is a different logging driver with a different format; pick one driver and its valid options. Neither makes `max-count` valid |

## FAQ

**Why does dockerd 29.1.3 crash with SIGSEGV when daemon.json has max-count?**
`max-count` is not a valid `json-file` log option, so daemon startup fails validation with `unknown log opt 'max-count' for json-file log driver`. On Docker Engine 29.1.3 that ordinary config error takes a buggy cleanup path: `NewDaemon()` installs a `defer` that calls `Daemon.Shutdown()` when initialization returns an error, but `d.EventsService = events.New()` is assigned later in `NewDaemon()` than the failing log config check. `Shutdown` then calls `daemon.EventsService.Close()` on a nil `EventsService` and `dockerd` dies with `SIGSEGV` in `events.Close` before reaching ready, while `containerd` stays healthy (moby/moby#54483).

**Should I replace max-count with max-file, and does PR #54484 make max-count valid?**
Yes, replace `max-count` with `max-file`, paired with `max-size`, and keep both values as JSON strings — for example `"max-size": "50m"` and `"max-file": "3"`. `max-file` is the supported `json-file` rotation count; `max-count` stays invalid. moby/moby PR #54484 (`daemon: initialize events before fallible setup`) initializes `EventsService` in the `Daemon` struct literal before the cleanup `defer` is installed, and current `master` already has a nil check around `EventsService.Close()`. The PR fixes the crash on invalid configuration only, not the rejection of `max-count`, and was still open and unmerged as of 2026-12-23.

**After fixing daemon.json, why do existing containers still have the old logging settings?**
Docker's docs state that changing the default logging driver or `log-opts` in the daemon configuration only affects containers created after the change. Existing containers keep the `HostConfig.LogConfig` they were created with until they are recreated with the desired options. Check them with `docker inspect -f '{{.HostConfig.LogConfig.Type}} {{.HostConfig.LogConfig.Config}}' <CONTAINER>`, then recreate the containers that should pick up the new `max-size` and `max-file` defaults (for a Compose project, `docker compose up -d --force-recreate`).

## Sources

- moby/moby#54483 — dockerd 29.1.3: SIGSEGV at daemon init when daemon.json log-opts contains max-count (nil-deref in log-rotation wiring): https://github.com/moby/moby/issues/54483
- moby/moby#54484 — daemon: initialize events before fallible setup: https://github.com/moby/moby/pull/54484
- moby/moby#53734 — dockerd panics (SIGSEGV) in health-check monitor: nil reflect rtype in Container.CommitInMemory: https://github.com/moby/moby/issues/53734
- Docker Docs — JSON File logging driver: https://docs.docker.com/engine/logging/drivers/json-file/
- Docker Docs — Configure logging drivers: https://docs.docker.com/engine/logging/configure/
- moby/moby — `daemon/logger/jsonfilelog/jsonfilelog.go` at `docker-v29.1.3`: https://github.com/moby/moby/blob/docker-v29.1.3/daemon/logger/jsonfilelog/jsonfilelog.go
- moby/moby — `daemon/daemon.go` at `docker-v29.1.3`: https://github.com/moby/moby/blob/docker-v29.1.3/daemon/daemon.go
- Docker Docs — dockerd CLI reference (`--validate`): https://docs.docker.com/reference/cli/dockerd/

## Related fixes

- [Docker category](/categories/docker/) — Docker 29 upgrade and troubleshooting posts.
- [Docker 29 nftables Firewall Backend: Fix IPv4 Forwarding Errors, Dropped Ports, DOCKER-USER, and SIGABRT](/blog/docker-29-nftables-ip-forward-drop-sigabrt/) — another Docker 29 family of startup and crash failures (nftables forwarding, iptables FORWARD policy, and the `FD_SETSIZE` SIGABRT).
- [Docker 29 "docker images" Is Empty: containerd-snapshotter vs overlay2, and What Is Only Hidden](/blog/docker-29-containerd-image-store-docker-images-empty/) — what changed with the containerd snapshotter after 29 if your images appear to be missing.
- [Docker 29 "client version 1.24 is too old": Minimum API 1.44 vs 1.40, Traefik, Watchtower, and daemon.json](/blog/docker-29-client-version-too-old-minimum-api-1-44-1-40/) — the Docker 29 API floor error when an old client talks to a 29 daemon.
