---
title: 'Docker 29.7–29.10 Swarm Task Stuck in "Preparing" Forever After Image Pull Timeout (#54463)'
description: "Docker Engine 29.7+ Swarm tasks stay in Preparing forever after a timeout pull. The cached pull error is retried every second; force a new task to recover."
pubDate: 2026-12-25
updatedDate: 2026-12-25
category: "Docker"
tags:
  - docker
  - docker-swarm
  - engine-29
  - image-pull
  - regression
testedVersion: "Docker Engine 29.5.3 – 29.10.1 (overlay2 and containerd image store)"
heroImage: "/images/docker-29-7-swarm-task-stuck-preparing-pull-timeout-fix.jpg"
heroImageAlt: "Isometric illustration of two brushed silver server towers on a white plinth linked by a transparent glass pipe, where a stream of glowing mint-green glass cubes is stopped by a frosted amber ring gate and turns cracked and amber beyond it, with a small silver lever and a loose amber plug beside it"
faq:
  - q: "Is there an official fix for moby/moby#54463?"
    a: >-
      No. The issue was opened on 2026-12-17 and is still open, with no comments and no linked pull request as of 2026-12-25. The Docker Engine 29.10.2 release notes (2026-12-10) list no fix, and master's daemon/cluster/executor/container/controller.go still starts the pull only when r.pulled == nil and keeps the cached r.pullErr. The recovery named in the report is docker service update --force <service>; node-level mitigations are DOCKER_SERVICE_PREFER_OFFLINE_IMAGE=1, replacing a firewall DROP rule with REJECT so the task is rejected and replaced, or pinning Engine 29.6.0, which predates PR #53212. Pulling the missing image onto the stuck node by hand also makes the next one-second retry fall through to create(), because imageExists() is re-evaluated on every Prepare call.
  - q: "Why does a connection refused recover but a connection timeout hangs forever?"
    a: >-
      Both fail the pull, but swarmkit classifies them differently. Since PR #53212, Prepare() returns the pull error whenever the image is missing locally. A Go net/http client timeout is temporary, so exec.IsTemporary(err) is true, exec.Do() returns ErrTaskRetry, and agent/task.go re-runs Prepare() after one second — where the already-closed r.pulled channel makes it return the same cached error without pulling again. A connection refused error is not temporary, so Do() moves the task to Rejected (its state is below Starting) and Swarm schedules a replacement task whose new controller pulls again. On 29.6.0 and earlier neither error was returned from Prepare(), so both took the Rejected-and-replaced path through the non-temporary "No such image" create error.
  - q: "Does DOCKER_SERVICE_PREFER_OFFLINE_IMAGE=1 fix the hang?"
    a: >-
      It bypasses the path rather than fixing it. With the variable set to 1 on the daemon, Prepare() skips the entire pull block (controller.go line 143), so no r.pulled channel and no cached pull error exist. A task whose image is already on the node starts without contacting the registry; a task whose image is missing fails in create() with "No such image", is rejected and replaced — the pre-29.7 behavior. The trade-offs: the setting is daemon-wide, needs a daemon restart, stops Swarm from refreshing tags on deploy (pre-pull and deploy by digest), and makes service create/update skip image-digest resolution while it is set.
sources:
  - title: "moby/moby#54463 — swarm: task stays in \"Preparing\" forever after an image pull times out (regression in 29.7)"
    url: "https://github.com/moby/moby/issues/54463"
  - title: "moby/moby#53212 — daemon/cluster: only fail a task on a pull error if the image is missing"
    url: "https://github.com/moby/moby/pull/53212"
  - title: "moby/moby#52698 — fix: propagate registry auth error in swarm image pull"
    url: "https://github.com/moby/moby/pull/52698"
  - title: "moby/moby — daemon/cluster/executor/container/controller.go (master)"
    url: "https://github.com/moby/moby/blob/master/daemon/cluster/executor/container/controller.go"
  - title: "moby/swarmkit — agent/exec/controller.go (Do, fatal, IsTemporary)"
    url: "https://github.com/moby/swarmkit/blob/master/agent/exec/controller.go"
  - title: "moby/swarmkit — agent/task.go (ErrTaskRetry one-second re-dispatch)"
    url: "https://github.com/moby/swarmkit/blob/master/agent/task.go"
  - title: "Docker Docs — Docker Engine 29 release notes (29.5.3 – 29.10.2)"
    url: "https://docs.docker.com/engine/release-notes/29/"
draft: false
---

**Short answer:** On Docker Engine 29.7.0 and later, a Swarm task whose image is not on the node stays in `Preparing` forever after the first pull times out (`net/http: request canceled while waiting for connection (Client.Timeout exceeded while awaiting headers)`), logging `pulling image failed` about once per second without contacting the registry again. PR #53212 (merged 2026-07-28, first shipped in 29.7.0) made `Prepare()` return the pull error whenever the image is missing locally, and swarmkit treats a timeout as a temporary error — so the agent retries `Prepare()` every second against the same cached error instead of pulling again. Recover with `docker service update --force <service>`; there is no merged upstream fix as of 2026-12-25.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if a Swarm node runs Docker Engine 29.7.0 or later (through 29.10.1 in the report), the image is not in that node's local store, and the first pull fails by <em>timeout</em> — the registry host is down or rebooting (the reporter hit it when the host running their registry rebooted), packets are dropped by a firewall or route, or the registry is busy past the client timeout. The task then sits in <code>Preparing</code> with the timeout in its <code>ERROR</code> column, <code>docker service ps</code> never moves, and <code>docker service update --force &lt;service&gt;</code> clears it immediately. <strong>Unaffected:</strong> a <code>connection refused</code> pull failure (port closed, or an iptables <code>REJECT</code> rule) — that error is not temporary, so the task is rejected and replaced on every version in the matrix; a task whose image is already present locally, which logs <code>pulling image failed</code> once and keeps running; authentication failures, which are reported and rejected; and Engine 29.6.0 or earlier, where the task is rejected and its replacement pulls the image. <strong>Not this bug:</strong> <a href="/blog/docker-29-containerd-image-store-docker-images-empty/">an empty <code>docker images</code> after Docker 29 switched image stores</a>, <a href="/blog/docker-29-nftables-ip-forward-drop-sigabrt/">Docker 29 nftables forwarding and SIGABRT</a>, <a href="/blog/docker-29-compose-build-new-image-id-provenance-snapshot-not-found/">containerd image store Compose rebuild digest churn</a>, and <a href="/blog/docker-29-client-version-too-old-minimum-api-1-44-1-40/">the API 1.44 minimum client version error</a>.</p>
</div>

**Verified against 2026-12-25:** moby/moby#54463 (opened 2026-12-17 by `bjornars` / Bjørnar Snoksrud, open, zero comments, no linked pull request); merged PRs #52698 (`a8029f67`, 2026-06-12) and #53212 (`3ddc9545`, 2026-07-28); `master` sources `daemon/cluster/executor/container/controller.go` (lines 143–190) and `adapter.go` (`imageExists`, `create`), `daemon/cluster/services.go`; moby/swarmkit `agent/exec/controller.go` and `agent/task.go`; Docker Engine 29 release notes (29.5.3 2026-06-03, 29.6.0 2026-06-18, 29.7.0 2026-07-30, 29.7.2 2026-08-05, 29.10.1 2026-11-24, 29.10.2 2026-12-10).

## Which row is your stuck task?

Match the symptom to a row before changing anything. Only rows 1 and 5 are this bug, and both start with the same condition: a timeout pull on an Engine 29.7.0 or later node that does not have the image.

| What you see | Pull error | Image store | Engine behavior and action |
| :--- | :--- | :--- | :--- |
| Task in `Preparing` for minutes after the registry is back; `ERROR` holds `Client.Timeout exceeded while awaiting headers` | Timeout — packets dropped, registry host down or rebooting, blackholed route | overlay2 or containerd | **Stuck on 29.7.0+** (29.5.3–29.6.0 reject and replace). Recover with `docker service update --force <service>`, then apply a mitigation below |
| Task is `Rejected` and a replacement task is pulling or already `Running` | `connection refused` — port closed, or an iptables `REJECT` rule | either | Not affected: refused is not temporary, so the task is rejected and replaced on every version in the table. No action |
| `Preparing` with `unauthorized: authentication required` in `ERROR` | Registry auth failure (HTTP 401) | either | Not this bug: rejected with the real error since 29.6.0 (#52698). Add `--with-registry-auth` to the service or fix the credentials |
| Task runs on the old local image while the registry is down; a single `pulling image failed` line in the log | Timeout or refused | either | Not affected: `imageExists()` is true, so `Prepare()` continues to `create()` and the task keeps running. No action |
| One task stuck in `Preparing`, and `journalctl -u docker \| grep -c 'pulling image failed'` climbs by about 30 per minute | Timeout | overlay2 (first error ≈ 30 s) or containerd (≈ 90 s) | This bug, in its retry loop. Only a new task clears the cached error: `docker service update --force <service>` — or `docker pull` the image onto the stuck node |

![Isometric illustration of four small white plinths in a two-by-two grid: a glass pipe with mint cubes blocked by a frosted amber plug, a server tower with a mint cube already inside a glass chamber while the registry pipe stays sealed, silver and mint cubes sliding down chutes into an amber reject tray, and a mint-lit robot arm pulling a silver lever with mint cubes flowing through a clear pipe](/images/docker-29-7-swarm-task-stuck-preparing-pull-timeout-fix-1.jpg)

## Diagnose it: three commands and one counter

Run these on the node named in the `NODE` column of `docker service ps`, or from any Swarm manager for the first and last commands.

```bash
# 1. Task state, node, and the stored pull error (--no-trunc keeps the full string)
docker service ps --no-trunc <service>

# 2. Is the once-per-second retry still running? Run it twice, a minute apart
journalctl -u docker --since "2 minutes ago" | grep -c 'pulling image failed'

# 3. Is the registry actually reachable from this node now?
curl -fsS http://<registry>:5000/v2/ && echo " registry up"

# 4. Is the image missing on this node? (empty output = missing locally)
docker image inspect <image>:<tag> --format '{{.Id}}'

# 5. Which engine is this node running? Exposure starts at 29.7.0
docker version --format '{{.Server.Version}}'
```

The `Preparing` line on 29.10.1 looks like this in the report (after the registry was back and `curl` to `/v2/` succeeded):

```console
$ docker service ps --no-trunc test
NAME     IMAGE                   NODE      DESIRED STATE   CURRENT STATE             ERROR
test.1   10.99.0.1:5000/test:1   machine   Running         Preparing 2 minutes ago   "Get "http://10.99.0.1:5000/v2/": net/http: request canceled while waiting for connection (Client.Timeout exceeded while awaiting headers)"

$ journalctl -u docker | grep -c 'pulling image failed'
120
```

Two minutes, 120 lines: one log line per second, which is exactly the cadence of the retry loop described below. The same pull failure on 29.6.0 looks completely different — the task is rejected in about six seconds, its replacement runs, and the failure is logged once:

```console
NAME         IMAGE                   NODE      DESIRED STATE   CURRENT STATE                     ERROR
test.1       10.99.0.1:5000/test:1   machine   Running         Running less than a second ago
 \_ test.1   10.99.0.1:5000/test:1   machine   Shutdown        Rejected 6 seconds ago            "No such image: 10.99.0.1:5000/test:1"

$ journalctl -u docker | grep -c 'pulling image failed'
1
```

To reproduce it on a test node, the issue's script drops packets to a local registry, creates a service whose image the node does not have, waits for the first `pulling image failed` line, then removes the rule:

```bash
# 1. Make the registry unreachable by timeout (DROP, not REJECT)
sudo iptables -I OUTPUT -d <registry> -p tcp --dport 5000 -j DROP

# 2. Create a task for an image this node does not have
#    (--no-resolve-image stops the CLI from asking the registry for a digest at create time)
docker service create --detach --no-resolve-image --name test <registry>:5000/test:1

# 3. Wait for the first "pulling image failed" line: ~30 s on overlay2, ~90 s on containerd
journalctl -u docker -f | grep --line-buffered 'pulling image failed'

# 4. Let the registry be reachable again
sudo iptables -D OUTPUT -d <registry> -p tcp --dport 5000 -j DROP
curl -fsS http://<registry>:5000/v2/

# 5. On 29.7+ the task stays Preparing; the log count keeps climbing
docker service ps test
journalctl -u docker | grep -c 'pulling image failed'
```

The issue states the detail that makes a reproduction work: "The packets must be dropped, not rejected." A rejected packet returns `connection refused` and never triggers this path.

![Isometric illustration of a large pale mint glass magnifying lens over a white plinth with a small silver console carrying an amber pulsing pod, a glowing mint pod, and a closed dark pod, while a glass tube from a distant silver registry tower is pinched shut by a frosted amber plug near a small server tower and mint cubes wait on the registry side](/images/docker-29-7-swarm-task-stuck-preparing-pull-timeout-fix-4.jpg)

## Root cause: PR #52698, PR #53212, and one cached error

Before 29.6.0, a failed Swarm image pull was only logged. `Prepare()` carried on to `create()`, and with the image missing that call failed with `No such image` — not a temporary error — so swarmkit marked the task `Rejected` and Swarm scheduled a replacement task, which pulled again. That is why 29.5.3 and 29.6.0 "recover" in the report's matrix: nothing retries in place, the task is replaced.

Two pull requests changed the path:

- **PR #52698** (`fix: propagate registry auth error in swarm image pull`, merged 2026-06-12, commit `a8029f67e2c0ce95b0217fbd418b4c81b5465af8`, shipped in **29.6.0** on 2026-06-18). Fixes #52570: when a worker pull failed with `unauthorized: authentication required`, the error was swallowed and replaced with a misleading `No such image`. The change made `Prepare()` return the pull error when it is classified as unauthorized. The 29.6.0 release notes say: "Fix a bug where registry authentication failures during worker image pulls were reported as a misleading "No such image" error."
- **PR #53212** (`daemon/cluster: only fail a task on a pull error if the image is missing`, merged 2026-07-28, commit `3ddc95450a80fda9a4cff70020bedecd9c7123f3`, shipped in **29.7.0** on 2026-07-30). A follow-up to #52698: returning the pull error for unauthorized pulls also rejected tasks whose image was already on the node (a service created without `--with-registry-auth` carries no credentials, so every task attempts an unauthenticated pull and nodes that hold the image rejected the task). #53212 replaced the error-class check with a local image-store check — "Keep the better error, but only when the image is genuinely unavailable, by checking the local image store instead of the error class." Its release note: "Fix Swarm tasks being rejected when their image could not be pulled from the registry but was already present on the node."

The second change is what breaks timeouts. `imageExists()` is false whenever the image is missing, whatever the pull error was — including a client timeout — so `Prepare()` now returns that error instead of proceeding to `create()`. The error class no longer matters, which is what #53212 intended; but `Prepare()` caches its single pull attempt, and that cache is never reset.

### `controller.go`, lines 143–190

This is the `master` code as of 2026-12-25 (comments trimmed where marked):

```go
if os.Getenv("DOCKER_SERVICE_PREFER_OFFLINE_IMAGE") != "1" {
	if r.pulled == nil {
		// Fork the pull to a different context to allow pull to continue
		// on re-entrant calls to Prepare. ...
		var pctx context.Context

		r.pulled = make(chan struct{})
		pctx, r.cancelPull = context.WithCancel(context.Background())

		go func() {
			defer close(r.pulled)
			r.pullErr = r.adapter.pullImage(pctx) // protected by closing r.pulled
		}()
	}

	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-r.pulled:
		if r.pullErr != nil {
			// ... (NOTE(stevvooe): we always try to pull the image to make sure we have
			// the most up to date version ...)
			log.G(ctx).WithError(r.pullErr).Error("pulling image failed")

			// If the image is not available locally, the pull error is the
			// actual cause, so return it instead of the misleading
			// "No such image" error ...
			if !r.adapter.imageExists(ctx) {
				return r.pullErr
			}
		}
	}
}
```

Read it as a state machine:

1. The first `Prepare()` call sees `r.pulled == nil`, starts one pull goroutine, and waits on the channel. The pull ends with the timeout error; `r.pullErr` is set and `defer close(r.pulled)` closes the channel.
2. The `select` takes `<-r.pulled`, logs `pulling image failed`, calls `imageExists(ctx)` — false, the image was never pulled — and returns the timeout error at line 186.
3. swarmkit's `exec.Do()` in `agent/exec/controller.go` called `ctlr.Prepare(ctx)` in the `TaskStatePreparing` case. On error it calls `fatal(err)`, which sets `status.Err = err.Error()` and then checks `if IsTemporary(err) { return retry() }`. A Go `net/http` client timeout is a temporary error, so `retry()` returns `ErrTaskRetry` and the status stays `Preparing`.
4. `agent/task.go` handles `exec.ErrTaskRetry` by re-dispatching after a fixed one-second timer (`time.AfterFunc(time.Second, ...)`, with a TODO to add exponential backoff). That timer is the once-per-second `pulling image failed` line.
5. On every retry the same controller runs `Prepare()` again. `r.pulled` is not nil — it is the closed channel from the first attempt — so no new pull starts; `select` falls straight through `<-r.pulled`; `r.pullErr` is still the cached timeout; `imageExists()` is still false; the same error is returned. The daemon never contacts the registry again.

### Why a refused connection does not loop

The two failures differ only in what swarmkit's `fatal()` does with them. `exec.IsTemporary(err)` reports whether the error implements `Temporary() bool` with a true value. Go's `net/http` timeout error satisfies that; a refused connection does not. So a refused pull reaches `fatal()` and is treated as fatal: the task state is below `Starting`, so `Do()` sets it to `TaskStateRejected`, Swarm schedules a replacement task, and that new task gets a new executor whose `r.pulled` is nil and who pulls again. The issue states it plainly: "A refused connection is not temporary, so that task is still rejected and replaced."

On 29.6.0 and earlier, `Prepare()` ignored the pull error, `create()` failed with `No such image`, and that error is not temporary either — so both timeout and refusal took the rejected-and-replaced path.

### Version matrix from the report

| Engine | Image store | Connection refused | Connection times out |
| :--- | :--- | :--- | :--- |
| 29.5.3 | overlay2 | recovers | recovers |
| 29.6.0 | overlay2 | recovers | recovers |
| 29.7.2 | overlay2 | recovers | **stuck** |
| 29.10.1 | overlay2 | recovers | **stuck** |
| 29.10.1 | containerd | recovers | **stuck** |

The report's note on the two stores: the first `pulling image failed` line appears after about 30 seconds with `overlay2` and about 90 seconds with the containerd image store, and both end in the same stuck state — the pull path in `controller.go` is shared.

| Release | Date | Change that matters |
| :--- | :--- | :--- |
| 29.5.3 | 2026-06-03 | Baseline in the matrix: a timed-out pull recovers by rejecting the task |
| 29.6.0 | 2026-06-18 | #52698 — pull error returned when classified unauthorized |
| 29.7.0 | 2026-07-30 | #53212 — pull error returned whenever the image is missing locally: the regression |
| 29.7.2 | 2026-08-05 | Reported stuck in #54463 |
| 29.10.1 | 2026-11-24 | Reported stuck on both image stores |
| 29.10.2 | 2026-12-10 | Latest release notes; no fix for #54463 listed |

The issue suggests one direction for a fix — "reset `r.pulled` when returning the error, so that the next `Prepare` starts a new pull" — and its author adds "I have not tested this." As of 2026-12-25 the issue is open with no comments and no linked pull request, and `master` still has `if r.pulled == nil`.

![Isometric illustration of two white plinths side by side: on the left a silver tower sends mint cubes through a glass pipe to a server tower while a small cube sits in an amber reject tray; on the right a glass pipe curled into a closed loop traps a small silver cube at a frosted amber ring, beside a glass case holding a single amber capsule](/images/docker-29-7-swarm-task-stuck-preparing-pull-timeout-fix-2.jpg)

![Isometric illustration of a cutaway mechanism on a white plinth: a glass pipe from a silver tower ends in a shut one-way valve, an amber capsule sits locked in a clear glass case, and a small silver cube travels around a circular rail with mint tick marks beside an open server drawer](/images/docker-29-7-swarm-task-stuck-preparing-pull-timeout-fix-3.jpg)

## Path 1: recover now with `docker service update --force`

This is the recovery named in #54463 — "`docker service update --force` fixes it immediately."

```bash
# 1. Note the stuck task and its error before replacing it
docker service ps --no-trunc <service>

# 2. Replace the tasks: the new task gets a new executor and a fresh pull
docker service update --force <service>

# 3. Wait for the new task to reach Running
docker service ps <service>

# 4. Confirm the retry loop stopped
journalctl -u docker --since "1 minute ago" | grep -c 'pulling image failed'
```

`--force` bumps the service's task template, so Swarm shuts the stuck task down and creates a new one; the new controller starts with `r.pulled == nil` and pulls again. Expect a rolling restart of that service's tasks, not only of the one that is stuck. And treat it as recovery, not a fix: nothing in the engine changed, so the next timeout pull puts a new task into the same `Preparing` loop.

The code shows one more route the report does not mention: `imageExists()` is evaluated again on every retry (line 185). If you pull the image onto the stuck node by hand, the next one-second retry sees a local image, skips the `return r.pullErr`, and falls through to `create()` — so the task can leave `Preparing` without `--force`. This follows from `controller.go` and `adapter.go` (`imageExists` calls the local image backend's `GetImage`); the tested recovery in the report is `--force`.

```bash
# On the stuck node, while the registry is reachable: put the image in the local store
docker pull <image>:<tag>
# Within about a second the retry finds it and proceeds to create
docker service ps <service>
```

## Path 2: stop Swarm from pulling with `DOCKER_SERVICE_PREFER_OFFLINE_IMAGE=1`

The pull block in `controller.go` is wrapped in `if os.Getenv("DOCKER_SERVICE_PREFER_OFFLINE_IMAGE") != "1"`. Set the variable to `1` on the daemon and the executor never creates `r.pulled` and never caches a pull error: `Prepare()` goes straight to `create()`. With the image present locally the task starts without contacting the registry; without it, `create()` fails with `No such image`, the task is rejected and replaced — the pre-29.7 behavior, where a failure never sits in `Preparing` forever.

Docker's own integration test suite documents the effect: test daemons are started with `DOCKER_SERVICE_PREFER_OFFLINE_IMAGE=1`, "which makes the executor skip the pull altogether", and `TestServiceCreateUnauthorizedRegistry` opts out of it because "the pull is what is being tested here."

```bash
# 1. Add the environment through a systemd drop-in for the daemon
sudo systemctl edit docker.service
# [Service]
# Environment=DOCKER_SERVICE_PREFER_OFFLINE_IMAGE=1

# 2. Reload and restart the daemon (all tasks on this node restart)
sudo systemctl daemon-reload
sudo systemctl restart docker

# 3. Confirm the variable reached the daemon process
sudo tr '\0' '\n' < /proc/$(pidof dockerd)/environ | grep DOCKER_SERVICE_PREFER_OFFLINE_IMAGE

# 4. Pre-pull on every node where tasks can land, whenever you ship a new tag
docker pull <image>:<tag>
```

What you give up, before you set it:

- **Tag refreshes.** With the variable set, deploying a service no longer makes the node pull. `:latest` and other mutable tags keep running whatever is in the local store until you `docker pull` on each node. Deploy by digest or immutable tag, or unset the variable when the registry is healthy.
- **Digest pinning at create/update.** `daemon/cluster/services.go` skips its image-digest lookup on service create and update while the variable is `1` (the code comment notes the check is still there for API versions below 1.30).
- **It is daemon-wide.** Every Swarm service on that node loses pull-on-start, including one that relies on a registry login to pull.

## Path 3: change DROP to REJECT, or pin 29.6.0

**Firewall REJECT.** Every "Connection refused" cell in the matrix recovers, because a refused connection is not temporary and the task is rejected and replaced. If the blackhole in front of your registry is a rule you own — a maintenance block, or a firewall that defaults to dropping rather than rejecting — replacing `DROP` with `REJECT` turns the hang into a fast failure and a normal replacement:

```bash
# iptables: replace the DROP rule with REJECT (same position, same match)
sudo iptables -R OUTPUT <rule-number> -d <registry> -p tcp --dport 5000 -j REJECT

# nftables: use "reject" instead of "drop" in the matching rule
```

This only helps where a rule can answer. A registry host that is powered off, or a route that silently blackholes packets, still times out — you cannot reject on someone else's behalf.

**Pin Engine 29.6.0.** The matrix shows 29.6.0 recovers both refused and timed-out pulls because #53212 is not in it. The costs: you lose every fix from 29.7.0 through 29.10.2, #52698's honest unauthorized error goes away (auth failures read as `No such image` again), and the pull happens on the worker daemon, so the pin has to be applied on every node that runs tasks, not only managers. Treat it as a lab stopgap, not a destination.

![Isometric illustration of three small white plinths in a row: a mint-lit robot arm pulling a silver lever on a server tower with mint cubes flowing through a glass pipe, a server tower with a neatly capped glass pipe and a plain mint cube inside a glass compartment, and a silver hinged gate in a glass pipe bouncing a small cube down a chute into a shallow amber tray](/images/docker-29-7-swarm-task-stuck-preparing-pull-timeout-fix-5.jpg)

### What recovery cannot do

| Action | What it changes | Limit | When it fits |
| :--- | :--- | :--- | :--- |
| `docker service update --force <service>` | Replaces the task with a fresh executor that pulls again (named in #54463) | Rolling restart of that service; does not fix the engine — the next timeout pull hangs again | Immediate recovery once the registry is reachable |
| `docker pull` on the stuck node | Puts the image in the local store so the next retry passes `imageExists()`, per the code in `controller.go` | Only where the registry is reachable from that node; the cached error stays in `status.Err` until the task leaves `Preparing` | A single stuck node when `--force` is too disruptive |
| `DOCKER_SERVICE_PREFER_OFFLINE_IMAGE=1` plus a daemon restart | Skips the pull block in `Prepare()` entirely; `create()` decides | No pull at task start: a missing image is rejected and replaced, an old tag stays old until you `docker pull`; daemon-wide; also skips digest lookup in `services.go` | Nodes whose images you pre-pull and deploy by digest or immutable tag |
| Firewall `DROP` → `REJECT` | Turns a timeout into a fast refusal the task manager treats as fatal | Only where the blackhole is a rule you control; a downed host still times out | Rules you own, and for reproducing the bug correctly |
| Pin Engine 29.6.0 | Restores the pre-#53212 path (task rejected and replaced) | Loses fixes from 29.7.0–29.10.2; auth errors read as `No such image` again; must be done on workers | A short lab stopgap |
| Waiting for a patch | Nothing | As of 2026-12-25: #54463 open, no comments, no linked PR; 29.10.2 (2026-12-10) lists no fix; `master` `controller.go` unchanged | Re-check #54463 before upgrading |

## Ten pitfalls that keep the task in `Preparing`

| Pitfall | What it looks like | Why it misleads | Do this instead |
| :--- | :--- | :--- | :--- |
| Waiting for the task to recover once the registry is back | `Preparing` stays; `pulling image failed` continues at about once per second | `r.pulled` is already closed; the daemon never contacts the registry again | `docker service update --force <service>`, then confirm with `curl` and the new task |
| Stopping at `docker service ls` | Service shows `1/1` or `2/2` with no hint | Task state and the stored pull error live one level down | `docker service ps --no-trunc <service>` |
| Reading the `ERROR` text as the registry's current state minutes later | The timeout string is still in `ERROR` | It is the cached first-pull error, not a fresh attempt | `curl -fsS http://<registry>:5000/v2/` from the node to check the registry now |
| Reproducing with `-j REJECT` and concluding it is fixed | Task is rejected and replaced | `connection refused` is not temporary, so it takes the normal rejection path, not #54463's | Reproduce with `-j DROP`, as the issue says |
| Blaming the containerd image store | The report's 29.10.1 containerd row is stuck too | Both stores share the `controller.go` pull path; only the time to the first error differs (~30 s vs ~90 s) | Check the engine version: 29.7.0+ and a timeout pull |
| Downgrading or setting the env var on the manager only | Managers look fixed, workers still hang | `Prepare()` runs in the worker's daemon executor, not on the manager | Apply node-level changes on every node that can run tasks |
| `DOCKER_SERVICE_PREFER_OFFLINE_IMAGE=1` and expecting `:latest` to update | Deploy succeeds, old image keeps running | With the variable set, Swarm never pulls at task start | `docker pull` the new tag on every node, or deploy by digest/immutable tag |
| Assuming `--force` cures the bug | Recovery looks complete | #54463 is in the engine: the next timeout pull starts the loop again | Use `--force` to recover and a mitigation to prevent; watch #54463 for a patch |
| Expecting an image from another node to be used | `imageExists()` looks at the local node only | Swarm can schedule the task anywhere; the node without the image is the one that hangs | Pre-pull on every node where tasks can land, or use the offline-image variable with pre-pulled images |
| Pulling the image by hand and expecting the logged error to vanish | Task leaves `Preparing`, but `ERROR` still shows the timeout | `status.Err` was set when `Prepare()` returned the cached error and is cleared only on a later state transition | Judge recovery by the task reaching `Running` and the log count stopping, not by the old `ERROR` text |

## Verified clean state

| Check | Command | Expected after recovery |
| :--- | :--- | :--- |
| Task state | `docker service ps --no-trunc <service>` | A new task ID in `Running`; the stuck task is `Shutdown` |
| No timeout on the running task | `docker service ps --no-trunc <service> --filter "desired-state=running"` | No `Client.Timeout exceeded` in `ERROR` |
| Retry loop stopped | `journalctl -u docker --since "2 minutes ago" \| grep -c 'pulling image failed'` | 0 new lines after the new task started |
| Registry reachable | `curl -fsS http://<registry>:5000/v2/` | `{}` with HTTP 200 |
| Image present locally | `docker image inspect <image>:<tag> --format '{{.Id}}'` | An image ID |
| Engine exposure known | `docker version --format '{{.Server.Version}}'` | 29.7.0 or newer means the bug is still in the binary |
| Offline-image variable reached the daemon | `sudo tr '\0' '\n' < /proc/$(pidof dockerd)/environ \| grep DOCKER_SERVICE_PREFER_OFFLINE_IMAGE` | `DOCKER_SERVICE_PREFER_OFFLINE_IMAGE=1` when using Path 2 |

```bash
# 1. Service converged on a fresh task
docker service ps --no-trunc <service> --filter "desired-state=running"

# 2. Registry, image and daemon version in one look
curl -fsS http://<registry>:5000/v2/ && echo
docker image inspect <image>:<tag> --format '{{.Id}}'
docker version --format '{{.Server.Version}}'

# 3. The loop is quiet
journalctl -u docker --since "2 minutes ago" | grep -c 'pulling image failed'
```

The state to confirm before walking away: the service runs on a task created after the recovery, the registry answers from the node, and the `pulling image failed` count does not move. Then write down the engine version — until #54463 is fixed, any node on 29.7.0 or newer is one registry outage away from doing this again.

![Isometric illustration of two brushed silver server towers on a white plinth joined by a clear glass pipe full of glowing mint cubes, a small silver cube carrying a mint check plate on a rail above them, a cut-open amber ring lying on the plinth, a glass gauge with one mint column, and a round silver shield badge with a mint check block](/images/docker-29-7-swarm-task-stuck-preparing-pull-timeout-fix-6.jpg)

## FAQ

**Is there an official fix for moby/moby#54463?**
No. The issue was opened on 2026-12-17 and is still open, with no comments and no linked pull request as of 2026-12-25. The Docker Engine 29.10.2 release notes (2026-12-10) list no fix, and `master`'s `daemon/cluster/executor/container/controller.go` still starts the pull only when `r.pulled == nil` and keeps the cached `r.pullErr`. The recovery named in the report is `docker service update --force <service>`; node-level mitigations are `DOCKER_SERVICE_PREFER_OFFLINE_IMAGE=1`, replacing a firewall `DROP` rule with `REJECT` so the task is rejected and replaced, or pinning Engine 29.6.0, which predates PR #53212. Pulling the missing image onto the stuck node by hand also makes the next one-second retry fall through to `create()`, because `imageExists()` is re-evaluated on every `Prepare` call.

**Why does a connection refused recover but a connection timeout hangs forever?**
Both fail the pull, but swarmkit classifies them differently. Since PR #53212, `Prepare()` returns the pull error whenever the image is missing locally. A Go `net/http` client timeout is temporary, so `exec.IsTemporary(err)` is true, `exec.Do()` returns `ErrTaskRetry`, and `agent/task.go` re-runs `Prepare()` after one second — where the already-closed `r.pulled` channel makes it return the same cached error without pulling again. A `connection refused` error is not temporary, so `Do()` moves the task to `Rejected` (its state is below `Starting`) and Swarm schedules a replacement task whose new controller pulls again. On 29.6.0 and earlier neither error was returned from `Prepare()`, so both took the rejected-and-replaced path through the non-temporary `No such image` create error.

**Does `DOCKER_SERVICE_PREFER_OFFLINE_IMAGE=1` fix the hang?**
It bypasses the path rather than fixing it. With the variable set to `1` on the daemon, `Prepare()` skips the entire pull block (`controller.go` line 143), so no `r.pulled` channel and no cached pull error exist. A task whose image is already on the node starts without contacting the registry; a task whose image is missing fails in `create()` with `No such image`, is rejected and replaced — the pre-29.7 behavior. The trade-offs: the setting is daemon-wide, needs a daemon restart, stops Swarm from refreshing tags on deploy (pre-pull and deploy by digest), and makes service create/update skip image-digest resolution while it is set.

## Sources

- moby/moby#54463 — swarm: task stays in "Preparing" forever after an image pull times out (regression in 29.7): https://github.com/moby/moby/issues/54463
- moby/moby#53212 — daemon/cluster: only fail a task on a pull error if the image is missing: https://github.com/moby/moby/pull/53212
- moby/moby#52698 — fix: propagate registry auth error in swarm image pull: https://github.com/moby/moby/pull/52698
- moby/moby — daemon/cluster/executor/container/controller.go (master): https://github.com/moby/moby/blob/master/daemon/cluster/executor/container/controller.go
- moby/swarmkit — agent/exec/controller.go (Do, fatal, IsTemporary): https://github.com/moby/swarmkit/blob/master/agent/exec/controller.go
- moby/swarmkit — agent/task.go (ErrTaskRetry one-second re-dispatch): https://github.com/moby/swarmkit/blob/master/agent/task.go
- Docker Docs — Docker Engine 29 release notes (29.5.3 – 29.10.2): https://docs.docker.com/engine/release-notes/29/

## Related fixes

- [Docker category](/categories/docker/) — Docker Engine 29 upgrade and troubleshooting posts.
- [Docker 29 "docker images" Is Empty: containerd-snapshotter vs overlay2, and What Is Only Hidden](/blog/docker-29-containerd-image-store-docker-images-empty/) — the other image-store difference in Engine 29, on the storage side rather than the Swarm pull path.
- [Docker 29 nftables Firewall Backend: Fix IPv4 Forwarding Errors, Dropped Ports, DOCKER-USER, and SIGABRT](/blog/docker-29-nftables-ip-forward-drop-sigabrt/) — when a firewall rule, not a timeout, is what stops traffic on a Docker 29 host.
- [Docker 29 containerd Image Store Builds: Fix Unchanged Compose Rebuilds, Provenance Digest Churn, and Snapshot GC Races](/blog/docker-29-compose-build-new-image-id-provenance-snapshot-not-found/) — image identity and provenance on the containerd store, a different failure from a stuck pull.
- [Docker 29 "client version 1.24 is too old": Minimum API 1.44 vs 1.40, Traefik, Watchtower, and daemon.json](/blog/docker-29-client-version-too-old-minimum-api-1-44-1-40/) — the other Engine 29 breaking change people hit right after upgrading.
