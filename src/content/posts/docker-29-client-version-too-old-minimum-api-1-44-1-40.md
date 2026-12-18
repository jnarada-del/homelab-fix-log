---
title: 'Docker 29 "client version 1.24 is too old": Minimum API 1.44 vs 1.40, Traefik, Watchtower, and daemon.json'
description: 'Docker 29 returns "client version 1.24 is too old" for Traefik, Watchtower, Portainer and cAdvisor. Why the API floor is 1.44 or 1.40, and the fix for each.'
pubDate: 2026-12-19
updatedDate: 2026-12-19
category: "Docker"
tags:
  - docker
  - docker-29
  - traefik
  - watchtower
  - portainer
testedVersion: "Docker Engine 29.0.0 – 29.10.2 (API 1.52–1.57; MinAPIVersion 1.44 in 29.0–29.2, 1.40 in 29.3+); Traefik 3.6.1+ / 2.11.31+; Portainer 2.33.5 LTS / 2.36.0 STS; cAdvisor 0.53.0 / 0.54.0"
heroImage: "/images/docker-29-client-version-too-old-minimum-api-1-44-1-40.jpg"
heroImageAlt: "Isometric illustration of a tall silver gatekeeper tower with a glowing mint archway, a mint client cube passing through it while amber blocks wait behind a translucent amber barrier"
faq:
  - q: "Why does the error say Minimum supported API version is 1.44 on one host and 1.40 on another?"
    a: >-
      Because the floor moved inside the Docker 29 line. Docker Engine 29.0.0 (2025-11-10) raised the daemon's minimum API version from 1.24 to 1.44 for Docker v25.0+ clients, which is why every November 2025 report shows "is 1.44". Docker Engine 29.3.0 (2026-03-05) lowered it back to 1.40 for Docker 19.03+ clients (moby/moby#52067), and the API version matrix lists 1.40 as the minimum from 29.3 through 29.10. The second number in the error message is that daemon's MinAPIVersion, so a host that has moved to 29.3 or later says "is 1.40" and accepts any client asking for API 1.40 or higher. Upgrading to 29.3+ is therefore the fix when your client asks for 1.40–1.43 against a 1.44 daemon.
  - q: "Does DOCKER_API_VERSION fix Traefik and Watchtower on Docker 29?"
    a: >-
      For Watchtower 1.7.1 it is a working temporary pin, as long as you set it to the daemon's current minimum: 1.40 on Docker 29.3+ or 1.44 on 29.0–29.2. A lab run of containrrr/watchtower on 29.10.0 with DOCKER_API_VERSION=1.40 finished normally instead of panicking. Traefik 3.6.0 and earlier ignore the variable because the Docker provider was built with a fixed API 1.24 (traefik/traefik#12420, where a tcpdump shows requests to /v1.24/*); the fix is Traefik v3.6.1+ or v2.11.31+, which removed the fixed version and negotiate with WithAPIVersionNegotiation(). On 3.6.1+ a stray DOCKER_API_VERSION left in the container environment pins the version again and disables negotiation, bringing the error back.
  - q: "Is leaving \"min-api-version\": \"1.24\" in daemon.json safe?"
    a: >-
      It works, but treat it as a bridge, not a destination. Docker's source comment calls both DOCKER_MIN_API_VERSION and the min-api-version key exceptional-case overrides, says API versions older than the default (1.40 in current 29.x) are deprecated and will be removed in a future release, and validates the value between 1.24 and the daemon's maximum API version. While the floor sits at 1.24, unmaintained clients such as the archived Watchtower, Dockge, Yacht and Swarmpit keep working and stop giving you a reason to replace them, so they also miss security fixes. After a lab edit on 29.10.0, systemctl reload docker left the minimum unchanged; systemctl restart docker applied it, and the restart stops containers without a restart policy. Remove the key and restart when the clients are updated.
sources:
  - title: "Docker Engine version 29 release notes"
    url: "https://docs.docker.com/engine/release-notes/29/"
  - title: "Docker Engine v29: Foundational Updates for the Future"
    url: "https://www.docker.com/blog/docker-engine-version-29/"
  - title: "Docker Engine API version matrix"
    url: "https://docs.docker.com/reference/api/engine/"
  - title: "Traefik v3.6.1 Release (PR #12256 Auto-negotiate Docker API)"
    url: "https://github.com/traefik/traefik/releases/tag/v3.6.1"
  - title: "Portainer: Docker v29, and the fall-out"
    url: "https://www.portainer.io/blog/docker-v29-and-the-fall-out"
  - title: "containrrr/watchtower (Archived Repository)"
    url: "https://github.com/containrrr/watchtower"
  - title: "cAdvisor Issue #3749: Docker 29 API & containerd-snapshotter"
    url: "https://github.com/google/cadvisor/issues/3749"
draft: false
---

**Short answer:** Docker Engine 29.0.0 (2025-11-10) raised the daemon's minimum accepted API version from `1.24` to `1.44`, so any client still asking for API 1.24–1.43 gets `Error response from daemon: client version 1.24 is too old. Minimum supported API version is 1.44, please upgrade your client to a newer version`. Docker Engine 29.3.0 (2026-03-05) lowered the floor back to `1.40`, which is why a current 29.x daemon answers with `is 1.40` instead — and if your error says a client at 1.40–1.43 against a 1.44 daemon, simply upgrading the Engine to 29.3+ fixes it without touching `daemon.json`. For clients below 1.40 the durable fix is a newer client (Traefik v3.6.1+ / v2.11.31+, Portainer 2.33.5 LTS / 2.36.0 STS, cAdvisor v0.53.0+, or the maintained Watchtower fork), and `"min-api-version": "1.24"` in `/etc/docker/daemon.json` is only the bridge for tools that have no fixed release.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if <code>docker version</code> reports <code>API version: 1.52 – 1.57 (minimum version 1.44)</code> or <code>(minimum version 1.40)</code> and any daemon log line ends in <code>is too old. Minimum supported API version is …</code>; if you run Traefik 3.6.0 or older (v3) / 2.11.30 or older (v2.11), Portainer before 2.33.5 LTS / 2.36.0 STS, cAdvisor from <code>gcr.io/cadvisor/cadvisor:latest</code>, or <code>containrrr/watchtower</code> on a host that just moved to Engine 29; or if a background monitor, dashboard or update bot went quiet the day Docker was upgraded while the containers themselves kept running. <strong>Also exposed, silently:</strong> anyone who "fixed" it by adding <code>"min-api-version": "1.24"</code> to <code>daemon.json</code> in November 2025 and forgot it, because the override now hides archived and unmaintained containers from you; and anyone whose compose file or <code>docker inspect</code> still carries a <code>DOCKER_API_VERSION</code> pin from an earlier incident, which disables negotiation even on fixed clients. <strong>Not this problem:</strong> an empty <code>docker images</code> list after 29 (that is the <a href="/blog/docker-29-containerd-image-store-docker-images-empty/">containerd image store switch</a>), <code>413 Request Entity Too Large</code> behind Traefik or nginx (the <a href="/blog/immich-upload-413-request-entity-too-large-proxy-body-size/">proxy body-size post</a>), <code>permission denied</code> from Docker inside an unprivileged Proxmox LXC (the <a href="/blog/proxmox-lxc-docker-permission-denied/">AppArmor post</a>), and a daemon that will not start at all after an edit (<code>invalid character</code> in <code>daemon.json</code> — fix the JSON and restart). Each is a different row below.</p>
</div>

**Verified against 2026-12-19:** Docker Engine 29 release notes through **29.10.2** (2026-12-10, API 1.57) and the 29.0.0 (2025-11-10) and 29.3.0 (2026-03-05) release entries; the Docker Engine API version matrix (28.5 minimum 1.24, 29.0–29.2 minimum 1.44, 29.3–29.10 minimum 1.40); the Docker blog post "Docker Engine v29: Foundational Updates for the Future" (2025-11-11); `moby/moby` pull requests #51186 and #52067 and `docker/cli` #6551; `moby/moby` `daemon/config/config.go` (`MinAPIVersion = "1.24"`, `defaultMinAPIVersion = "1.40"`, `min-api-version` JSON tag); Traefik v3.6.1 and v2.11.31 release notes and PRs #12256 / #12262, issues #12279, #12420 and #12966; the Portainer blog "Docker v29, and the fall-out" (2026-03-11); `containrrr/watchtower` (archived) and discussion #2135, issues #2124 / #2126; `nicholas-fedor/watchtower` README; `google/cadvisor` issue #3749, release v0.54.0 (2025-12-02) and PR #3709; and the 29.10.0 lab reproduction published 2026-12-10 (daemon floor tests, reload vs restart, and the Watchtower pin).

## Which row is you?

Every row is a different client and a different cause. The second column matters: the same client fails on 29.0–29.2 and is accepted on 29.3+ if the API version it asks for is at least 1.40.

| Error / client | Daemon version | Why it fails | Best fix |
| :--- | :--- | :--- | :--- |
| `client version 1.24 is too old` — Traefik 3.6.0 or older (v3 line), 2.11.30 or older (v2.11 line) | 29.0–29.2 (`is 1.44`) **and** 29.3+ (`is 1.40`) | The Docker provider was built with a fixed API 1.24, which is below both floors; a fixed version never consults `DOCKER_API_VERSION` | Upgrade Traefik to **v3.6.1+** or **v2.11.31+** (PR #12256, `WithAPIVersionNegotiation()`). If a socket proxy is in front of the socket, allow `/_ping` and `/version` |
| `client version 1.25 is too old` followed by a Go `panic: runtime error: invalid memory address or nil pointer dereference` / `[signal SIGSEGV: segmentation violation …]` — `containrrr/watchtower:1.7.1` / `:latest` | 29.0–29.2 **and** 29.3+ | Watchtower 1.7.1 pins API 1.25; the repository was archived 2025-12-17, so the merged bump was never released | Switch to the maintained fork **`ghcr.io/nicholas-fedor/watchtower:latest`** (negotiates by default), or as a temporary pin `-e DOCKER_API_VERSION=1.40` on 29.3+ / `1.44` on 29.0–29.2 |
| `client version 1.41 is too old` — Portainer before 2.33.5 LTS / 2.36.0 STS, or `gcr.io/cadvisor/cadvisor:latest` (v0.49.1) | 29.0–29.2 only (`is 1.44`); accepted by 29.3+ | The client tops out at API 1.41, just below the 1.44 floor; cAdvisor also has a separate storage problem on all 29.x | Upgrade Portainer to **2.33.5 LTS / 2.36.0 STS**; move cAdvisor to **`ghcr.io/google/cadvisor:v0.54.0`** (v0.53.0 fixes the API floor, v0.54.0 adds `containerd-snapshotter` support, PR #3709) |
| `client version 1.43 is too old` — Docker 24.x CLI, CapRover before 1.14.1, CasaOS App Store manager (Testcontainers Java before 2.0.2 asks for `1.32`) | 29.0–29.2 only | The client asks for 1.43 (one short of 1.44) or older; 29.3's 1.40 floor accepts it | `apt upgrade` the Docker Engine to **29.3+** (drops the floor to 1.40) and/or upgrade the app: CapRover 1.14.1, Testcontainers Java 2.0.2, LazyDocker 0.24.2 |
| Any `client version … is too old` from a tool with no newer release — Dockge, Yacht, Swarmpit (archived), an appliance you cannot update | any 29.x | No fixed client exists | Bridge only: add `"min-api-version": "1.24"` to `/etc/docker/daemon.json`, validate the JSON, `systemctl restart docker`; remove it once the tool is replaced |

![Isometric illustration of four differently shaped client blocks approaching a tall silver gatekeeper arch: two amber blocks stopped by a translucent amber barrier, one slate block at a side fork, and two mint blocks passing through the glowing arch](/images/docker-29-client-version-too-old-minimum-api-1-44-1-40-1.jpg)

## The floor moved twice: 1.24 → 1.44 → 1.40

Docker Engine 29.0.0 was published on 2025-11-10 with a `Breaking Changes` item that read: *"The daemon now requires API version `v1.44` or later (Docker v25.0+)."* The same release included the daemon change `moby/moby#51186` (raise the minimum API version to v1.44) and the CLI change `docker/cli#6551` (remove API version compatibility for API versions below v1.44). The Docker blog post the next day gave the reason in one sentence: *"Docker versions older than v25 are now end of life, and as such, we have increased the Minimum API version to 1.44 (Moby v25)."*

Four months later, Docker Engine **29.3.0** (2026-03-05) carried this line in its `New` section: *"Lower minimum API version from v1.44 to v1.40 (Docker 19.03). moby/moby#52067."* The pull request behind it, "Add compatibility with API v1.40 and up" (merged 2026-02-27), explains the scope: *"Restores API versions all the way back to v1.40. All the API gates were still in place."* From 29.3.0 onward the floor has stayed at 1.40; 29.10.2 (2026-12-10) reports API 1.57 as the maximum with minimum 1.40.

| Docker Engine | Maximum API | Minimum API | Clients rejected |
| :--- | :--- | :--- | :--- |
| 25.0 – 28.5 | 1.44 – 1.51 | 1.24 | nothing newer than 2016-era clients — the floor everyone remembered |
| 29.0 – 29.1 | 1.52 | 1.44 | every client below API 1.44 (Docker 24.x and older) |
| 29.2 | 1.53 | 1.44 | same |
| 29.3 – 29.4 | 1.54 | 1.40 | clients below API 1.40 — Traefik ≤3.6.0 (1.24) and Watchtower 1.7.1 (1.25) are still rejected |
| 29.5 – 29.6 | 1.55 | 1.40 | same |
| 29.7 – 29.8 | 1.56 | 1.40 | same |
| 29.9 – 29.10 | 1.57 | 1.40 | same |

**How to read the error.** The first number is the API version the client asked for; the second is the daemon's current minimum (`MinAPIVersion`). `client version 1.41 is too old. Minimum supported API version is 1.44` therefore means: a client that speaks up to API 1.41, talking to a 29.0–29.2 daemon. `client version 1.24 is too old. Minimum supported API version is 1.40` means: a Traefik-era 1.24 client, talking to a 29.3+ daemon. Both numbers change with who asks and who answers.

**The practical shortcut.** If your error mentions `client version 1.40`, `1.41`, `1.42` or `1.43` against `Minimum supported API version is 1.44`, you are on Docker 29.0–29.2 and the client already speaks at least 1.40. Upgrading the Engine to 29.3+ (`apt upgrade` / `dnf upgrade`) lowers the floor to 1.40 and accepts it without any `daemon.json` edit. Traefik's 1.24 and Watchtower's 1.25 are still below 1.40, so the same Engine upgrade does not rescue those two — they need a client change.

![Isometric illustration of a silver two-level drawbridge between two white platforms, with a barrier lowered by pulleys from the upper deck toward a mint-lit lower deck where mint cubes travel, while an amber barrier still guards the tall side](/images/docker-29-client-version-too-old-minimum-api-1-44-1-40-2.jpg)

## Three commands that say which side is too old

```bash
# 1. Client API, server API, and the daemon's minimum — all in one line
docker version --format 'Client: {{.Client.APIVersion}} | Server: {{.Server.APIVersion}} (min {{.Server.MinAPIVersion}})'
# Client: 1.24 | Server: 1.52 (min 1.44)   -> an old client talking to a 29.0–29.2 daemon
# Client: 1.57 | Server: 1.57 (min 1.40)   -> a 29.3+ daemon; clients below 1.40 still fail

# 2. Ask the daemon directly over the socket — no CLI negotiation involved
curl --unix-socket /var/run/docker.sock http://localhost/version
# "ApiVersion":"1.57","MinAPIVersion":"1.40"  -> the same pair the error's second number comes from

# 3. Reproduce what a pinned client sends (the CLI honours DOCKER_API_VERSION)
DOCKER_API_VERSION=1.24 docker ps
# Error response from daemon: client version 1.24 is too old. Minimum supported API version is 1.40, please upgrade your client to a newer version

# 4. Check whether a container carries a stale DOCKER_API_VERSION pin from an earlier fix
docker inspect traefik --format '{{range .Config.Env}}{{println .}}{{end}}' | grep DOCKER_API_VERSION
# DOCKER_API_VERSION=1.24 -> the client is pinned and negotiation is disabled; remove it and recreate the container
```

Read step 1 like this: `min 1.44` means Engine 29.0–29.2, `min 1.40` means 29.3 or later (unless someone has overridden the floor — the verification step in Fix 2 shows the overridden value here too). Step 2 is the daemon's own `/version` endpoint; it returns `ApiVersion` and `MinAPIVersion` even when your CLI is too old to parse anything else. Step 3 is the same check a container runs: the API version travels as a prefix in the request URL (`/v1.24/...`), and the daemon rejects it before the request reaches the router. Step 4 catches the second failure mode on Traefik 3.6.1+: a fixed version in the environment turns negotiation off.

## DOCKER_API_VERSION, DOCKER_MIN_API_VERSION, and min-api-version are three different knobs

| Name | Where it is read | What it does |
| :--- | :--- | :--- |
| `DOCKER_API_VERSION` | The client process environment; read by the Go SDK option `client.FromEnv` | Pins the API version that client asks for and **disables API version negotiation**. Docker's docs: *"This environment variable disables API version negotiation, so you should only use it if you must use a specific version of the API, or for debugging purposes."* A client that sets its version explicitly never reads it |
| `DOCKER_MIN_API_VERSION` | The daemon process environment (systemd drop-in for `docker.service`, or `-e` on a `dockerd` container) | Lowers the daemon's minimum accepted API version. Source comment in `daemon/config/config.go`: *"The DOCKER_MIN_API_VERSION allows overriding the minimum API version within constraints of the minimum and maximum (current) supported API versions… should only be used for exceptional cases."* |
| `"min-api-version"` in `/etc/docker/daemon.json` | The daemon JSON configuration at startup (`MinAPIVersion string \`json:"min-api-version,omitempty"\``) | The same floor, set through the config file that the Docker blog recommends. Takes effect on `systemctl restart docker`; a reload does not apply it |

**Why `DOCKER_API_VERSION` works on Watchtower but not on Traefik.** Watchtower 1.7.1 builds its Docker client from the environment, so the variable changes the API version it asks for: with `-e DOCKER_API_VERSION=1.40` on Docker 29.10.0 the same image completes a session (`Failed=0`, `Scanned=2`, `Updated=0`) instead of panicking, and on 29.2.1 the value has to be `1.44`. Traefik 3.6.0 and earlier did not go through the environment: the Docker provider set a fixed API 1.24 when it created the client, which is why `traefik/traefik#12420` reports *"DOCKER_API_VERSION environment variable is ignored"* and a capture showing Traefik sending requests to `/v1.24/*`. PR #12256 deleted the fixed version and added `client.WithAPIVersionNegotiation()`, so 3.6.1 negotiates by itself. Keep in mind that `FromEnv` is still there in 3.6.1+: a `DOCKER_API_VERSION` that leaks into the container pins the version and turns negotiation off again (the Traefik maintainer's list of causes in issue #12966 starts with exactly that).

**Why `DOCKER_API_VERSION=1.57` on an old client does not "upgrade" it.** The variable only changes the version number written into the request path. The client code still uses the API schema it was compiled with. Against a newer daemon you get 1.57-labelled requests built from 1.24-era types; against an older daemon you get the mirror error from issue #12279: `client version 1.51 is too new. Maximum supported API version is 1.47`. When you must pin, pin to the daemon's current minimum (`1.40` on 29.3+, `1.44` on 29.0–29.2), never higher.

**Set one daemon-side method, not both.** The Docker blog lists two ways to override the minimum: start `dockerd` with `DOCKER_MIN_API_VERSION=1.24`, or put `"min-api-version": "1.24"` in `daemon.json`. Pick one. A lab test on 29.10.0 (Debian 13, systemd 257) set a `daemon.json` value of 1.24 and a systemd `Environment` value of 1.30 at the same time, and the daemon came up with 1.24 — the file wins. Leaving both in place makes the effective floor depend on which one you edited last, so `docker version` stops being a reliable answer. There is also no `--min-api-version` flag on `dockerd`; the JSON key and the environment variable are the only two ways.

![Isometric illustration of three dioramas on white plinths: a silver client cube with a mint dial and key, a sealed slate capsule clamped with a fixed bolt, and a broad daemon base plate with a large adjustable mint knob under a silver tower](/images/docker-29-client-version-too-old-minimum-api-1-44-1-40-3.jpg)

## Which client asks for which API, and the release that fixes it

| Client | API it asks for | Fails on Docker 29 | Fixed in |
| :--- | :--- | :--- | :--- |
| Traefik 3.6.0 and earlier (v3 line) | 1.24 | 29.0–29.2 and 29.3+ | v3.6.1 (2025-11-13, PR #12256) |
| Traefik 2.11.30 and earlier (v2.11 line) | 1.24 | 29.0–29.2 and 29.3+ | v2.11.31 (2025-11-13, PR #12262, based on #12256) |
| Watchtower 1.7.1 / `containrrr/watchtower:latest` | 1.25 | 29.0–29.2 and 29.3+ | None — repository archived 2025-12-17; fork `ghcr.io/nicholas-fedor/watchtower` |
| Portainer before 2.33.5 LTS / 2.36.0 STS | up to 1.41 | 29.0–29.2 only; accepted by 29.3+ | 2.33.5 (LTS) / 2.36.0 (STS) |
| cAdvisor `gcr.io/cadvisor/cadvisor:latest` (v0.49.1) | 1.41 | 29.0–29.2 for the API; a separate `containerd-snapshotter` failure on all 29.x | v0.53.0 fixes the API; v0.54.0 adds `containerd-snapshotter` support (PR #3709) |
| CapRover before 1.14.1 | 1.43 | 29.0–29.2 only | 1.14.1 |
| CasaOS App Store manager | 1.43 | 29.0–29.2 only | None reported as of the March 2026 Portainer writeup |
| LazyDocker before 0.24.2 | could not negotiate high enough | early 29.x | 0.24.2 (API 1.52 support) |
| Testcontainers for Java before 2.0.2 | 1.32 | 29.0–29.2 and 29.3+ | 2.0.2 |
| Dockge, Yacht, Swarmpit (archived) | fixed old API | 29.x | None |

## Fix 1 — update the client (the durable fix)

### Traefik

```bash
# 1. See which API version the Docker provider is using (3.6.1+ logs the negotiated API on connect)
docker logs traefik 2>&1 | grep -i -E "docker|API" | tail -5
# "Provider connection established with docker (API 1.47)" -> negotiation is working, no more /v1.24/ requests

# 2. Move to the first fixed release on your line and keep the tag exact
#    v3 users: v3.6.1 or newer      v2.11 users: v2.11.31 or newer
#    compose: image: traefik:v3.6.1
docker compose pull traefik && docker compose up -d traefik

# 3. Confirm the error is gone
docker logs traefik --since 2m 2>&1 | grep "too old"
# no output = the Docker provider is talking to the daemon again
```

Three things trip up this upgrade even after 3.6.1:

- **The `v3.6` tag is not the same everywhere.** In April 2026, issue #12966 reported that on `ghcr.io/traefik/traefik` the tag `v3.6` still pointed at 3.6.0 (with the fixed 1.24 client) while Docker Hub's `traefik:v3.6` pointed at 3.6.13. The reporter's fix was to use `ghcr.io/traefik/traefik:3.6` without the `v`. Pin the exact version tag (`v3.6.1` or newer) and confirm what is running.
- **A socket proxy blocks negotiation.** Traefik 3.6.1 negotiates with a `HEAD /_ping` or `/version` request before its first API call. If a Docker socket proxy in front of `/var/run/docker.sock` does not allow those endpoints, negotiation silently fails, the SDK falls back to its default 1.24, and the old error comes back (issue #12279 comments; wollomatic/socket-proxy documents the `/_ping` and `/version` allowance for Traefik 3.6.1). Against an older daemon the same failure shows up as `client version 1.51 is too new. Maximum supported API version is 1.47`.
- **A leftover `DOCKER_API_VERSION` in the container environment.** Step 4 of the diagnostic block above. Delete the line and recreate the container.

### Portainer

```bash
# 1. What is actually running (the dashboard version, not the tag you think you pulled)
docker exec portainer portainer --version
# older than 2.33.5 (LTS) / 2.36.0 (STS) -> "client version 1.41 is too old" on a 1.44 daemon

# 2. Upgrade to the LTS or STS release and confirm the image tag afterwards
docker inspect portainer --format '{{.Config.Image}}'
# portainer/portainer-ce:2.33.5 or newer (LTS) / 2.36.0 (STS)
```

Portainer's own account says older releases were *"hardcoded to use API versions up to 1.41"* and were fixed in 2.33.5 on the LTS track and 2.36.0 on the STS track. Because 1.41 is above the 1.40 floor of Engine 29.3+, this specific error only appears against 29.0–29.2 — but the upgrade is still the right move rather than relying on the lowered floor.

### cAdvisor

```bash
# 1. Check which image you are running — the gcr.io "latest" tag has been v0.49.1 for a long time
docker inspect cadvisor --format '{{.Config.Image}}'
# gcr.io/cadvisor/cadvisor:latest -> logs "client version 1.41 is too old" on 29.0–29.2

# 2. Move to the GitHub registry and pin the tag (v0.54.0 from 2025-12-02)
docker pull ghcr.io/google/cadvisor:v0.54.0
# compose: image: ghcr.io/google/cadvisor:v0.54.0

# 3. After restart, the Docker factory should register instead of logging a version error
docker logs cadvisor --since 2m 2>&1 | grep -E "Docker factory|too old"
# "Registration of the docker container factory successfully"
```

The registry detail from issue #3749 is worth knowing: on `gcr.io` the `latest` tag is pinned at v0.49.1, the newest image pushed there is 0.52.0 (April), and new releases are published on `ghcr.io` without a `latest` tag — so pulling `:latest` again never gets you a fixed build. Two separate failures were mixed in that issue. The API error (`client version 1.41 is too old`) is fixed from v0.53.0. The second one, `Failed to create existing container … open /rootfs/var/lib/docker/image/overlayfs/layerdb/mounts/…/mount-id: no such file or directory`, appears on Docker 29's default `containerd-snapshotter` store and is fixed only in v0.54.0 by PR #3709. That storage default is the same change covered in [Docker 29 "docker images" Is Empty](/blog/docker-29-containerd-image-store-docker-images-empty/).

### Watchtower

```bash
# 1. Confirm what you run — 1.7.1 prints a version error and then a panic
docker logs watchtower --tail 20 2>&1 | grep -E "Watchtower|too old|panic|SIGSEGV"
# level=info msg="Watchtower 1.7.1"
# level=error msg="Error response from daemon: client version 1.25 is too old. Minimum supported API version is 1.40..."
# panic: runtime error: invalid memory address or nil pointer dereference
# [signal SIGSEGV: segmentation violation code=0x1 addr=0x30 ...]

# 2. Temporary pin: tell Watchtower which API to ask for
#    Docker 29.3+ -> 1.40      Docker 29.0–29.2 -> 1.44
#    compose: environment: ["DOCKER_API_VERSION=1.40"]
docker run --rm -e DOCKER_API_VERSION=1.40 -v /var/run/docker.sock:/var/run/docker.sock containrrr/watchtower --run-once
# ends with "Session done" and "Failed=0" instead of the panic

# 3. Durable: move to the maintained fork that negotiates the API itself
#    compose: image: ghcr.io/nicholas-fedor/watchtower:latest
```

`containrrr/watchtower` was archived on 2025-12-17: maintainer simonaronsson opened discussion #2135 ("Goodbye containrrr/watchtower!"), the README gained a "no longer maintained" notice in commit `ca0e86e`, and the last release is 1.7.1. A fix PR (#2127) was merged on 2025-11-14 but no release followed, so the official `:latest` image will not change. The active fork by nicholas-fedor (`ghcr.io/nicholas-fedor/watchtower:latest`, also `nickfedor/watchtower` on Docker Hub) says in its README: *"This version autonegotiates the API version by default. If the `DOCKER_API_VERSION` variable is explicitly set, Watchtower validates the version and falls back to autonegotiation on failure."* A lab run on Docker 29.10.0 started it as `Watchtower 1.24.1 using Docker API v1.57` and completed a session with no environment variable at all. The archived maintainers noted they cannot vouch for forks — that is your own call; the alternative is stopping the automatic updater and replacing it with a scheduled `docker compose pull`.

![Isometric illustration of three glowing mint modules — an arrow frame, a shield panel and a dial gauge — plugged into a central mint-lit silver hub while a dusty grey sealed block is lifted away by a crane and replaced by a fresh mint-green block](/images/docker-29-client-version-too-old-minimum-api-1-44-1-40-4.jpg)

## Fix 2 — lower the daemon floor with min-api-version (bridge only)

Use this when the client has no fixed release: Dockge, Yacht, Swarmpit (archived), a vendor appliance, an internal CI image you do not control yet, or the short window before a Watchtower replacement is deployed. On 29.3+ you can also set any value from 1.24 up to the daemon's maximum (`1.57` on 29.10.x).

```bash
# 1. Show what is already in daemon.json so you do not overwrite other keys
sudo cat /etc/docker/daemon.json 2>/dev/null || echo '{}'

# 2. Back it up before touching it
sudo cp /etc/docker/daemon.json /etc/docker/daemon.json.bak 2>/dev/null || true

# 3. Add the key inside the same JSON object, for example:
#    { "min-api-version": "1.24" }
sudo nano /etc/docker/daemon.json

# 4. Validate the JSON before restarting — a syntax error stops dockerd from starting
python3 -m json.tool /etc/docker/daemon.json > /dev/null && echo "JSON OK"
# JSON OK        (jq . /etc/docker/daemon.json works too)

# 5. Restart, not reload — reload does not apply min-api-version
sudo systemctl restart docker
# running containers stop during the restart; containers without a restart policy stay exited

# 6. Confirm the new floor from the daemon itself
docker version --format 'Server: {{.Server.APIVersion}} (min {{.Server.MinAPIVersion}})'
# Server: 1.57 (min 1.24)
```

If `daemon.json` already holds other settings, add the key beside them — the result must stay one valid JSON object with no trailing comma:

```json
{
  "log-driver": "json-file",
  "min-api-version": "1.24"
}
```

**The systemd alternative.** Instead of editing the file, put the daemon environment variable in a drop-in:

```bash
# Alternative: leave daemon.json alone and set the daemon environment
sudo systemctl edit docker.service
# In the drop-in:
# [Service]
# Environment="DOCKER_MIN_API_VERSION=1.24"
sudo systemctl daemon-reload
sudo systemctl restart docker
systemctl show docker -p Environment
# Environment=DOCKER_MIN_API_VERSION=1.24
```

Use **one** of the two. The Docker blog lists both; a lab test on 29.10.0 set both at once (file 1.24, systemd 1.30) and the file's value won. Keeping both makes the effective floor depend on which one you last touched.

**What the bridge does and does not do.**

- The accepted range is `1.24` to the daemon's maximum API (`1.57` on 29.10.x). The source in `daemon/config/config.go` defines `MinAPIVersion = "1.24"` as the hard lower bound and `defaultMinAPIVersion = "1.40"` as the default, and its comment says: *"API versions older than defaultMinAPIVersion are deprecated and to be removed in a future release. The DOCKER_MIN_API_VERSION env var and this configuration option should only be used for exceptional cases."*
- There is no `--min-api-version` flag on `dockerd`; the JSON key and the environment variable are the only ways.
- `dockerd --validate` does **not** catch a bad `min-api-version`: on 29.10.0 a value of `"1.10"` returned `configuration OK`, and the next start failed with `failed to start API server: invalid minimum API version (1.10): must be between 1.24 and 1.57`. Check with `docker version` after the restart, not only with `--validate`.
- It admits the old request; it does not make the old client modern. The lab test with the floor at 1.24 saw container listing and a Watchtower session work, but API versions below the default are deprecated, and `docker/cli#6551` removed API-version compatibility for clients below 1.44. Do not assume every endpoint of a 1.24-era client behaves as it did on Engine 28.

![Isometric illustration of a stack of blank white cards in a silver bracket with an identical copy behind a glass pane, a silver wrench tightening a bolt on a small silver tower, and a large circular mint-green restart arrow looping around the tower base](/images/docker-29-client-version-too-old-minimum-api-1-44-1-40-5.jpg)

## Rollback, cost, and what stays behind

| Change | How to undo | What it costs while applied |
| :--- | :--- | :--- |
| `"min-api-version": "1.24"` in `/etc/docker/daemon.json` | Restore the backup (`sudo cp /etc/docker/daemon.json.bak /etc/docker/daemon.json`) or delete the key, validate with `python3 -m json.tool`, `sudo systemctl restart docker`, confirm `min 1.40` on 29.3+ | Every client below the default is admitted again, including unmaintained containers (archived Watchtower, Dockge, Yacht, Swarmpit) that then miss security fixes and may break outright in a future Engine release; API versions below the default are deprecated and will be removed; each restart stops containers without a restart policy |
| `DOCKER_MIN_API_VERSION` systemd drop-in | Remove the drop-in you created (for example `sudo rm /etc/systemd/system/docker.service.d/override.conf`, checking it holds no other settings), `sudo systemctl daemon-reload`, `sudo systemctl restart docker` | Same as above. Easy to forget, because `daemon.json` looks clean and the override lives in systemd |
| `-e DOCKER_API_VERSION=1.40` on a Watchtower container | Remove the variable and recreate the container, or switch the image to the fork | Pins the API version and disables negotiation for that client; only 1.7.1-era clients need it; the client stays unmaintained |
| Downgrading Docker Engine to 28.x | Not a supported rollback path — a package downgrade with the containerd image store in use is not a simple swap | Loses 29's security fixes; a November 2025 report rolled back to 28.5.2 as a stopgap, but upgrading the client or the Engine to 29.3+ is the smaller move |
| Upgrading Traefik / Portainer / cAdvisor / Watchtower fork | Pin the previous image tag and recreate the container | No daemon change; if Traefik 3.6.1 still logs version errors behind a socket proxy, restore `/_ping` and `/version` access or go back to the previous tag while you fix the proxy |

The main cost is the one you stop seeing. With `min-api-version` left at 1.24, the error goes away and the next reminder that a container is unmaintained never arrives — the archived Watchtower image, Dockge, an appliance from 2022 — so it also stops receiving security fixes while continuing to hold the Docker socket. Treat the setting as a dated bridge: note the date and the client it is for, check the floor with `docker version` after routine upgrades, and remove the key and restart once the client is replaced. The source comment's "exceptional cases" is the right frame.

![Isometric illustration of a central silver daemon slab with a glowing mint core connected by thin glowing mint tubes to five small homelab container modules — a media cube, a stacked photo block, a small house hub, a round gauge and a slim storage tower](/images/docker-29-client-version-too-old-minimum-api-1-44-1-40-6.jpg)

## Ten things that waste a week

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Swapping the two env vars | `DOCKER_API_VERSION=1.24` on `dockerd`, or `DOCKER_MIN_API_VERSION=1.24` on the Traefik container | `DOCKER_API_VERSION` is a client variable (read by `client.FromEnv`); `DOCKER_MIN_API_VERSION` is a daemon variable. Neither fixes a client that sets its version in code |
| Expecting `DOCKER_API_VERSION` to fix Traefik 3.6.0 or earlier | The variable is set, the error is unchanged, a capture shows `/v1.24/*` (issue #12420) | The Docker provider was built with a fixed API 1.24, so the variable was never read. Upgrade to v3.6.1 / v2.11.31 |
| `gcr.io/cadvisor/cadvisor:latest` is stuck at v0.49.1 | Pulling `latest` again still logs `client version 1.41 is too old` | On `gcr.io` the `latest` tag is pinned at 0.49.1 (newest pushed there is 0.52.0); new releases are on `ghcr.io` without a `latest` tag. Pin `ghcr.io/google/cadvisor:v0.54.0` |
| cAdvisor v0.53.0 on Docker 29's containerd snapshotter | The API error is gone, now `Failed to create existing container … open /rootfs/var/lib/docker/image/overlayfs/layerdb/mounts/…/mount-id: no such file or directory` | v0.53.0 fixed only the API floor; `containerd-snapshotter` support arrived in v0.54.0 (PR #3709). See the Docker 29 image store post |
| Hoping `containrrr/watchtower:latest` will be rebuilt | `client version 1.25 is too old` followed by `panic: … SIGSEGV` in a restart loop | The repository was archived 2025-12-17 and the last release is 1.7.1; the merged fix never shipped. Switch to the fork or pin `DOCKER_API_VERSION=1.40`/`1.44` temporarily |
| A trailing comma in `daemon.json` | `dockerd` will not start (`invalid character '}' looking for beginning of object key string`) and `docker ps` cannot connect to the daemon | JSON has no trailing comma. Run `python3 -m json.tool` or `jq .` before restarting and keep the `.bak` next to the file |
| Setting `DOCKER_API_VERSION=1.57` on an old client | Trying to "raise" a 1.24 client to the daemon's API | The variable only changes the version number in the request path; the client still speaks the schema it was compiled with, and the variable disables negotiation. Pin to the daemon's minimum (1.40 / 1.44) only |
| Applying a November 2025 answer to a 29.3+ daemon | Documentation says "minimum is 1.44" but the error says `is 1.40` | The floor moved from 1.44 to 1.40 in 29.3.0 (moby/moby#52067). The second number in the error is your daemon's `MinAPIVersion` |
| `systemctl reload docker` after editing `daemon.json` | The log says `Reloaded configuration`, but `docker version` still shows `min 1.40` | A lab test on 29.10.0 showed reload does not apply `min-api-version`; a restart is needed, and the restart stops containers without a restart policy |
| Trusting `dockerd --validate` for the new key | `configuration OK`, then the daemon refuses to start: `invalid minimum API version (1.10): must be between 1.24 and 1.57` | `--validate` does not check the `min-api-version` range; confirm the result after restart with `docker version` |

## FAQ

**Why does the error say Minimum supported API version is 1.44 on one host and 1.40 on another?**
Because the floor moved inside the Docker 29 line. Docker Engine 29.0.0 (2025-11-10) raised the daemon's minimum API version from 1.24 to 1.44 for Docker v25.0+ clients, which is why every November 2025 report shows "is 1.44". Docker Engine 29.3.0 (2026-03-05) lowered it back to 1.40 for Docker 19.03+ clients (moby/moby#52067), and the API version matrix lists 1.40 as the minimum from 29.3 through 29.10. The second number in the error message is that daemon's `MinAPIVersion`, so a host that has moved to 29.3 or later says "is 1.40" and accepts any client asking for API 1.40 or higher. Upgrading to 29.3+ is therefore the fix when your client asks for 1.40–1.43 against a 1.44 daemon.

**Does DOCKER_API_VERSION fix Traefik and Watchtower on Docker 29?**
For Watchtower 1.7.1 it is a working temporary pin, as long as you set it to the daemon's current minimum: 1.40 on Docker 29.3+ or 1.44 on 29.0–29.2. A lab run of `containrrr/watchtower` on 29.10.0 with `DOCKER_API_VERSION=1.40` finished normally instead of panicking. Traefik 3.6.0 and earlier ignore the variable because the Docker provider was built with a fixed API 1.24 (traefik/traefik#12420, where a capture shows requests to `/v1.24/*`); the fix is Traefik v3.6.1+ or v2.11.31+, which removed the fixed version and negotiate with `WithAPIVersionNegotiation()`. On 3.6.1+ a stray `DOCKER_API_VERSION` left in the container environment pins the version again and disables negotiation, bringing the error back.

**Is leaving `"min-api-version": "1.24"` in daemon.json safe?**
It works, but treat it as a bridge, not a destination. Docker's source comment calls both `DOCKER_MIN_API_VERSION` and the `min-api-version` key exceptional-case overrides, says API versions older than the default (1.40 in current 29.x) are deprecated and will be removed in a future release, and validates the value between 1.24 and the daemon's maximum API version. While the floor sits at 1.24, unmaintained clients such as the archived Watchtower, Dockge, Yacht and Swarmpit keep working and stop giving you a reason to replace them, so they also miss security fixes. After a lab edit on 29.10.0, `systemctl reload docker` left the minimum unchanged; `systemctl restart docker` applied it, and the restart stops containers without a restart policy. Remove the key and restart when the clients are updated.

## Sources

- Docker Docs — Docker Engine version 29 release notes (29.0.0 2025-11-10 through 29.10.2 2026-12-10; "The daemon now requires API version v1.44 or later", "Lower minimum API version from v1.44 to v1.40 (Docker 19.03)" in 29.3.0): https://docs.docker.com/engine/release-notes/29/
- Docker Docs — Docker Engine API, "API version matrix" and "Minimum API version" (28.5 min 1.24; 29.0–29.2 min 1.44; 29.3–29.10 min 1.40; `DOCKER_API_VERSION` disables negotiation): https://docs.docker.com/reference/api/engine/
- Docker blog — "Docker Engine v29: Foundational Updates for the Future" (2025-11-11; minimum API 1.44, `DOCKER_MIN_API_VERSION` and `daemon.json` `min-api-version` override): https://www.docker.com/blog/docker-engine-version-29/
- moby/moby release `docker-v29.0.0` (2025-11-10, Breaking Changes: "The daemon now requires API version v1.44 or later (Docker v25.0+)"): https://github.com/moby/moby/releases/tag/docker-v29.0.0
- moby/moby#51186 — "daemon: raise minimum API version to v1.44": https://github.com/moby/moby/pull/51186
- moby/moby#52067 — "Add compatibility with API v1.40 and up" (merged 2026-02-27; "Restores API versions all the way back to v1.40"): https://github.com/moby/moby/pull/52067
- moby/moby `daemon/config/config.go` — `defaultMinAPIVersion = "1.40"`, `MinAPIVersion = "1.24"`, `min-api-version` JSON key and its "exceptional cases" comment: https://github.com/moby/moby/blob/master/daemon/config/config.go
- Traefik v3.6.1 release (2025-11-13, "Auto-negotiate Docker API Version (#12256)"): https://github.com/traefik/traefik/releases/tag/v3.6.1
- Traefik PR #12256 — "Auto-negotiate Docker API Version" (removes the hardcoded 1.24, adds `WithAPIVersionNegotiation()`): https://github.com/traefik/traefik/pull/12256
- Traefik v2.11.31 release (2025-11-13, "Auto-negotiate Docker API version (#12262)"): https://github.com/traefik/traefik/releases/tag/v2.11.31
- traefik/traefik#12420 — "DOCKER_API_VERSION environment variable is ignored", requests to `/v1.24/*`: https://github.com/traefik/traefik/issues/12420
- traefik/traefik#12279 — 3.6.1 negotiation failure through a socket proxy (`HEAD /_ping`), and "client version 1.51 is too new. Maximum supported API version is 1.47": https://github.com/traefik/traefik/issues/12279
- traefik/traefik#12966 — GHCR `v3.6` tag pointed at 3.6.0, and a leaked `DOCKER_API_VERSION` disables negotiation: https://github.com/traefik/traefik/issues/12966
- Portainer blog — "Docker v29, and the fall-out" (2026-03-11; Portainer before 2.33.5 / 2.36.0, Traefik, CapRover 1.14.1, Watchtower, Dockge, CasaOS, Yacht, Swarmpit, LazyDocker 0.24.2, Testcontainers Java 2.0.2, cAdvisor v0.53.0): https://www.portainer.io/blog/docker-v29-and-the-fall-out
- containrrr/watchtower (archived 2025-12-17) and discussion #2135 "Goodbye containrrr/watchtower!": https://github.com/containrrr/watchtower/discussions/2135
- containrrr/watchtower issues #2124 and #2126 — `client version 1.25 is too old` on Docker 29: https://github.com/containrrr/watchtower/issues/2124 and https://github.com/containrrr/watchtower/issues/2126
- nicholas-fedor/watchtower — maintained fork, "autonegotiates the API version by default": https://github.com/nicholas-fedor/watchtower
- google/cadvisor#3749 — "Failure to get data in Prometheus on latest Docker" (gcr.io `latest` pinned at v0.49.1, `client version 1.41 is too old`, `containerd-snapshotter` failure): https://github.com/google/cadvisor/issues/3749
- google/cadvisor v0.54.0 release (2025-12-02, includes PR #3709 `containerd-snapshotter` support): https://github.com/google/cadvisor/releases/tag/v0.54.0
- google/cadvisor PR #3709 — "fix(3643) add containerd-snapshotter support": https://github.com/google/cadvisor/pull/3709
- Lab reproduction on Docker Engine 29.10.0 / 29.2.1 (published 2026-12-10) — minimum API per version, `systemctl reload` vs `restart`, `dockerd --validate` gap, Watchtower `DOCKER_API_VERSION` pin, and fork run: https://jacar.es/en/fix-docker-29-client-version-too-old-minimum-supported-api-version/
