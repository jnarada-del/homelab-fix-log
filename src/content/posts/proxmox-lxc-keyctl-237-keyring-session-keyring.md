---
title: "Proxmox VE 9 LXC keyctl=1: \"status=237/KEYRING\" Is Not \"unable to join session keyring\""
description: "Proxmox hides keyctl() behind ENOSYS. Turn keyctl=1 on and the errno changes — and that errno decides whether Docker or a systemd service dies."
pubDate: 2026-12-14
updatedDate: 2026-12-14
category: "Docker"
tags:
  - proxmox
  - lxc
  - keyctl
  - systemd-networkd
  - containers
testedVersion: "Proxmox VE 9.1 – 9.3.1 (lxc-pve 6.0.5-2 – 7.0.0-2); systemd 237 – 258 (guest); runc 1.4 – 1.6.0; Docker Engine 27 – 29.x"
heroImage: "/images/proxmox-lxc-keyctl-237-keyring-session-keyring.jpg"
heroImageAlt: "Isometric illustration of a glass server cabinet holding a smaller glass box with three blue cubes and a golden keyring, with a robotic arm presenting a key outside the wall"
faq:
  - q: "Does Docker inside a Proxmox LXC really need features: keyctl=1?"
    a: >-
      The pct manual says it is required, and that is still the safe default for anything that stores kernel keys. But runc, the runtime Docker uses, only tolerates one errno when it joins its per-container session keyring: ENOSYS. Proxmox's default unprivileged seccomp profile returns exactly that — keyctl errno 38 — which is why runc's own patch for this case was written for LXC. On a container that prints nothing but runs docker normally, the keyring step is being skipped with a warning, not failing. Enable keyctl=1 when a workload needs real keyring access, and expect any denial after that to become fatal instead of silent.
  - q: "Why does status=237/KEYRING still happen in 2026, and why does keyctl=1 not fix it?"
    a: >-
      Because that exit status is systemd's KEYRING exec step, not a keyctl permission problem. If the line above it reads Failed to change UID for user keyring: Invalid argument, the syscall was never reached: systemd calls setreuid() to the unit's user before it joins the keyring, and setreuid() returns EINVAL when the target UID is not valid in that user namespace. systemd logs ENOSYS, EPERM, EACCES and EDQUOT from the keyctl call and carries on, so those cannot produce 237. Setting KeyringMode=inherit in a drop-in for the unit skips the whole step.
  - q: "Why does the keyctl warning name systemd-networkd at all?"
    a: >-
      Because of a systemd bug that was fixed in v239. Until v238, systemd made the per-service keyring owned by the service user with KEYCTL_CHOWN, which fails with EACCES or EPERM in an unprivileged container and took the unit down with Failed to change ownership of session keyring and status=237/KEYRING. systemd-networkd, which runs as User=systemd-network, was usually the first non-root service at boot, so it was always the one that fell over. v239 replaced the chown with a setreuid trick, which is why Proxmox still writes the sentence into pct.conf while current guests no longer reproduce it.
sources:
  - title: "Proxmox VE Documentation — pct.conf(5): features (keyctl, nesting, force_rw_sys)"
    url: "https://pve.proxmox.com/pve-docs/pct.conf.5.html"
  - title: "pve-container — src/PVE/LXC.pm (make_seccomp_config, pve-userns.seccomp, rules.seccomp)"
    url: "https://git.proxmox.com/?p=pve-container.git;a=blob_plain;f=src/PVE/LXC.pm;hb=HEAD"
  - title: "pve-devel [PATCH container] disable keyctl in user namespaces (2018-03-16)"
    url: "https://lists.proxmox.com/pipermail/pve-devel/2018-March/031080.html"
  - title: "opencontainers/runc #1893 — keyring: handle ENOSYS with keyctl(KEYCTL_JOIN_SESSION_KEYRING)"
    url: "https://github.com/opencontainers/runc/pull/1893"
  - title: "opencontainers/runc v1.6.0 — libcontainer/standard_init_linux.go"
    url: "https://github.com/opencontainers/runc/blob/v1.6.0/libcontainer/standard_init_linux.go"
  - title: "systemd #8447 — use setreuid/setregid trick to create session keyring with right ownership"
    url: "https://github.com/systemd/systemd/pull/8447"
  - title: "systemd v238 — src/core/execute.c (KEYCTL_CHOWN in keyring setup)"
    url: "https://github.com/systemd/systemd/blob/v238/src/core/execute.c"
  - title: "advplyr/audiobookshelf #4948 — status=237/KEYRING after update on a Proxmox LXC"
    url: "https://github.com/advplyr/audiobookshelf/issues/4948"
  - title: "setreuid(2) — EINVAL when a target user ID is not valid in this user namespace"
    url: "https://man7.org/linux/man-pages/man2/setreuid.2.html"
draft: false
---

**Short answer:** On an unprivileged Proxmox container, `features: keyctl=1` does one thing: it deletes the `keyctl errno 38` line that Proxmox appends to LXC's seccomp profile, so `keyctl()` stops pretending the kernel has no such syscall and starts returning the kernel's real answer. Everything after that depends on which errno comes back — Docker's runtime tolerates `ENOSYS` and aborts on `EPERM`, while systemd's exec step tolerates `ENOSYS`, `EPERM` and `EACCES` and aborts with `status=237/KEYRING` on `EINVAL`. The `pct.conf` warning that you must "choose between running systemd-networkd or docker" describes `Failed to change ownership of session keyring`, a code path systemd deleted in **v239** back in 2018, so on Proxmox VE 9 the flag still matters but that is not the failure you will see.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if an unprivileged container prints <code>unable to join session keyring: unable to create session key: operation not permitted</code> from <code>docker run</code>, or if a service inside the container dies at every boot with <code>Failed at step KEYRING</code> and <code>status=237/KEYRING</code>. You are <em>also</em> exposed, silently, if the container's config carries a hand-written <code>lxc.seccomp.profile</code> next to <code>features:</code> — a custom profile overrides the feature, so <code>keyctl=1</code> becomes a no-op. <strong>Not this problem:</strong> <code>permission denied</code> on a directory bind-mounted into the container (a file-permission problem, see the <a href="/blog/immich-external-library-permission-denied-photos-not-showing/">Immich external library case</a>), services failing with <code>226/NAMESPACE</code> or <code>243/CREDENTIALS</code> (missing <code>nesting=1</code>, covered in the <a href="/blog/proxmox-lxc-docker-permission-denied/">AppArmor post</a>), and anything on a privileged container, where the <code>keyctl</code> feature is never written and never needed.</p>
</div>

**Verified against 2026-12-14:** `pct.conf(5)` as published on pve.proxmox.com; `pve-container` HEAD (`src/PVE/LXC.pm`, `src/PVE/LXC/Config.pm`); systemd v238, v239 and current `main`; `runc` 1.6.0 `libcontainer/standard_init_linux.go`; the Proxmox VE 9.3 `trixie` no-subscription pool, where `pve-manager` is 9.3.1 and `lxc-pve` runs through 7.0.0-2. Guest systemd versions on those templates are 252 (Debian 12) and 257 (Debian 13).

## Match the string, then choose

Two containers can print two different errors after the same `pct set` and need two different fixes. Find your line here before changing anything else.

| What you see | Which errno `keyctl()` returned | Who stopped, and where | What to do |
| :--- | :--- | :--- | :--- |
| Nothing fails; `docker run --rm hello-world` works | `ENOSYS` (38) — Proxmox's default | Nobody. runc logs `KeyctlJoinSessionKeyring: …` as a warning and skips its keyring | Leave `keyctl=0` unless something inside needs kernel keys for real |
| `unable to join session keyring: unable to create session key: operation not permitted` | `EPERM` (1) or `EACCES` (13) | runc, during container init | Check that the feature reached the profile — see the three commands below. A hand-written `lxc.seccomp.profile` wins over `features:` |
| `Failed at step KEYRING spawning …: Invalid argument` then `status=237/KEYRING` | `EINVAL` (22), from the `setreuid()` before the keyctl call | systemd's exec step, inside the guest | `KeyringMode=inherit` drop-in for that unit, or fix the unit's `User=` against the container's idmap |
| `Failed to change ownership of session keyring: Permission denied` then `status=237/KEYRING` | `EACCES`/`EPERM` from `KEYCTL_CHOWN` | systemd **v238 or older** | Update the guest. v239 removed that call; no Proxmox setting brings it back |
| `systemd-networkd` will not start right after `keyctl=1` | any of the above — read the line before `Failed at step KEYRING` | systemd's KEYRING step, with `User=systemd-network` | The errno names the cause; "networkd or Docker" is not it on a v239+ guest |
| `keyctl=1` set on a privileged container, nothing changes | — | Nobody. Proxmox writes no seccomp profile for privileged containers | Don't expect the flag to do anything there; privileged containers already reach `keyctl()` |

![Isometric illustration of a cutaway wall of hexagonal glass tiles, one glowing open tile passing a key token while a second token bounces off a closed tile](/images/proxmox-lxc-keyctl-237-keyring-session-keyring-1.jpg)

## What the flag actually rewrites

`keyctl=1` is not a mount option, a capability or an AppArmor rule. In `pve-container`, `make_seccomp_config()` builds a small rule set — `keyctl errno 38` for keyctl, a btrfs ioctl rule and an `AF_ALG` socket rule — and then removes the keyctl entry when the feature is on:

```perl
# pve-container src/PVE/LXC.pm (HEAD)
my $rules = { keyctl => ['errno 38'], ioctl => [...], socket => [...] };

# Unprivileged containers will get keyctl() disabled by default as a
# workaround for systemd-networkd behavior. But we have an option to
# explicitly enable it:
if ($features->{keyctl}) {
    delete $rules->{keyctl};
}
```

Three consequences follow from that code, and each one explains a support thread.

1. **Privileged containers get no profile at all.** `make_seccomp_config()` returns an empty string when the container is privileged, so `keyctl=1` is meaningless there. If a guide tells you to turn it on for a privileged container, it is fixing nothing.
2. **The default profile is a file LXC already ships.** While only the keyctl rule is in play, the generated config points at `/usr/share/lxc/config/pve-userns.seccomp`, which the packaging rule builds by copying LXC's `common.seccomp` and appending `keyctl errno 38`. Turn the feature on and that last line disappears — the other protections stay.
3. **With `keyctl=1` a per-container profile is written.** The remaining ioctl and socket rules mean the container no longer matches the stock profile, so Proxmox writes `/var/lib/lxc/<vmid>/rules.seccomp` (LXC's `common.seccomp` plus the remaining rules) and points `lxc.seccomp.profile` there. This file is regenerated on every start.

That last point is where most debugging goes wrong: the `lxc.seccomp.profile` line lives in the **generated** `/var/lib/lxc/<vmid>/config`, not in `/etc/pve/lxc/<vmid>.conf`, so `pct config` never shows it. And if you ever added `lxc.seccomp.profile` to the container yourself, `make_seccomp_config()` steps aside entirely and warns:

```text
explicitly configured lxc.seccomp.profile overrides the following settings: keyctl, mknod
```

```bash
# 1. What Proxmox stores for the container
pct config 105 | grep -E '^(features|unprivileged):'
#    no features line and no unprivileged: 1 means keyctl is irrelevant here

# 2. What LXC is actually handed at start (regenerated every boot)
grep -E 'seccomp|idmap' /var/lib/lxc/105/config
#    pve-userns.seccomp = keyctl hidden; rules.seccomp = keyctl allowed

# 3. The rules the container loads
cat /var/lib/lxc/105/rules.seccomp 2>/dev/null || echo "stock profile"
#    a hand-written profile in step 2 means the feature was never applied
```

If step 2 shows a path you chose yourself, `features: keyctl=1` did nothing and every Docker error after it is the old error.

![Isometric illustration of a glass box covered by a large blue blueprint sheet with a second smaller indigo sheet sliding over it and hexagonal tiles showing at the edges](/images/proxmox-lxc-keyctl-237-keyring-session-keyring-5.jpg)

## The errno is the decision, not the flag

Seccomp can answer a blocked syscall with any errno; Proxmox picks `38`, which is `ENOSYS`, on purpose. That choice was made in March 2018 in a one-line patch whose commit message is the clearest documentation this feature ever got: *"systemd-networkd keeps trying to use keyctl() and if it refuses to work it is apparently a fatal error, so let's make it think keyctl() support doesn't actually exist by letting it always fail with ENOSYS."*

Everything else is a table of who tolerates what.

| errno | Number | Where it comes from | runc / Docker | systemd exec step |
| :--- | :--- | :--- | :--- | :--- |
| `ENOSYS` | 38 | Proxmox's default seccomp rule | Tolerated — warning, keyring skipped | Tolerated — debug log, unit starts |
| `EPERM` | 1 | Seccomp profile answering EPERM, or the kernel refusing the keyring operation | **Fatal** — `docker run` aborts | Tolerated — debug log |
| `EACCES` | 13 | Kernel permission check on the keyring | **Fatal** | Tolerated — debug log |
| `EINVAL` | 22 | `setreuid()` with a UID not valid in the user namespace, before keyctl runs | **Fatal** | **Fatal** — `status=237/KEYRING` |
| `EDQUOT` | 122 | Kernel keyring quota | **Fatal** | Tolerated — debug log |

Two opposite strategies in one table: Docker's runtime treats only the "syscall does not exist" answer as survivable, while systemd treats every permission answer as survivable and only dies on the structurally impossible one.

![Isometric illustration of one funnel feeding two pipelines: the upper pipeline ends at a red padlocked door, the lower one ends at an open blue valve with golden rings flowing out](/images/proxmox-lxc-keyctl-237-keyring-session-keyring-2.jpg)

## Docker: runc tolerates exactly one errno

runc joins a fresh, named session keyring for every container it starts, then tightens its permissions. The code in `libcontainer/standard_init_linux.go` (identical in `setns_init_linux.go`, used by `docker exec`) is explicit about what it will accept:

```go
if sessKeyId, err := keys.JoinSessionKeyring(ringname); err != nil {
    logrus.Warnf("KeyctlJoinSessionKeyring: %v", err)
    // If keyrings aren't supported then it is likely we are on an
    // older kernel (or inside an LXC container). ...
    if !errors.Is(err, unix.ENOSYS) {
        return fmt.Errorf("unable to join session keyring: %w", err)
    }
}
```

The error text is assembled from two layers, which is why the message people paste is long: `unable to create session key: <errno>` comes from runc's `keys` package and `unable to join session keyring: …` wraps it. The comment naming LXC is not incidental — the ENOSYS tolerance was added in runc PR #1893 (2018), whose description says the problem is that *"LXC has a default seccomp profile that returns ENOSYS for this syscall"* and that it *"will help out the ChromeOS folks by allowing Docker to run inside their LXC container setup."*

Read that against Proxmox's default and the situation inverts from the manual's description: with `keyctl=0`, runc is handed `ENOSYS`, which is the one answer it was patched to survive — the container runtime still works, minus the keyring isolation it wanted. With `keyctl=1`, the call is real, and any refusal from the kernel becomes the fatal branch. The flag does not make the runtime more tolerant; it makes the runtime's own step able to fail.

That does not make `keyctl=1` pointless. A workload that stores keys — a Kerberos ticket cache, an agent that uses `keyctl padd`, a container inside the container — needs the syscall to work, not to vanish. The point is that "Docker needs keyctl" and "Docker breaks without keyctl" are different claims, and only the first is what the manual says.

![Isometric illustration of a small robot inside a glass cube reaching for a chain with a broken lower link while a golden ring falls away](/images/proxmox-lxc-keyctl-237-keyring-session-keyring-3.jpg)

## systemd: the step named KEYRING, and where 237 comes from

Before executing any service, systemd gives it a private session keyring (`KeyringMode=private` is the default for system services). That happens in the exec helper, and a failure sets the unit's exit status to the reserved code for the step:

```c
r = setup_keyring(context, params, uid, gid);
if (r < 0) {
        *exit_status = EXIT_KEYRING;
        return log_error_errno(r, "Failed to set up kernel keyring: %m");
}
```

That is the `Failed at step KEYRING spawning <path>: <error>` line, and `EXIT_KEYRING` is what the journal prints as `status=237/KEYRING`.

What changed over the years is *which* call can fail:

- **v238 and older** joined the keyring, then called `KEYCTL_CHOWN` to hand it to the service user. In an unprivileged container that chown fails with `EACCES`/`EPERM`, and the message is `Failed to change ownership of session keyring: Permission denied` — the exact failure the `pct.conf` sentence describes. systemd-networkd, which runs as `User=systemd-network`, was typically the first non-root service to start, so it was the visible casualty, and Proxmox's 2018 workaround was to make the syscall look absent.
- **v239 and newer** dropped the chown entirely. PR #8447 replaced it with the trick pam_keyinit uses: temporarily `setreuid()` to the target user, create the keyring as that user, then switch back, so *"changing ownership of the keyring is not required"*. On top of that, a failure of the join itself is now only fatal for errnos outside `ENOSYS`, `EACCES`, `EPERM` and `EDQUOT`.

So on a Proxmox VE 9 guest with systemd 252 or 257, the networkd story cannot happen the way the manual describes. If a service still dies with 237, the errno is the answer, and the one errno systemd does not forgive is the one from *before* the keyctl call — `setreuid()`, which returns `EINVAL` when the target UID is not valid in that user namespace.

A real 2026 case shows what that looks like. In audiobookshelf #4948 (31 December 2025) a Proxmox LXC service fails on every start with:

```text
audiobookshelf.service: Failed to change UID for user keyring: Invalid argument
audiobookshelf.service: Failed to set up kernel keyring: Invalid argument
audiobookshelf.service: Failed at step KEYRING spawning /usr/share/audiobookshelf/audiobookshelf: Invalid argument
audiobookshelf systemd[1]: audiobookshelf.service: Main process exited, code=exited, status=237/KEYRING
```

The reporter tried `features: keyctl=1,nesting=1` and `lxc.apparmor.profile: unconfined`; neither changed anything, because neither touches a `setreuid()` that runs before keyctl. The generic escape hatch is to tell systemd not to set the step up at all:

```bash
# 1. Confirm the step and the unit's user
systemctl show -p User -p KeyringMode -p ExecStart audiobookshelf.service

# 2. Skip the per-service keyring for this unit only
systemctl edit audiobookshelf.service
#    [Service]
#    KeyringMode=inherit

# 3. Restart and confirm the drop-in is live
systemctl daemon-reload && systemctl restart audiobookshelf.service
systemctl show -p KeyringMode audiobookshelf.service   # KeyringMode=inherit
```

`KeyringMode=inherit` returns early from `setup_keyring()`, so no `setreuid()`, no keyctl call, no KEYRING step. The cost is real but small: the service shares the session keyring it inherits instead of owning one, which matters only if the unit handles key material you wanted isolated per service.

![Isometric illustration of a glass factory cell with a conveyor, a stamping press placing a golden ring on a part and a red warning lamp lit above it](/images/proxmox-lxc-keyctl-237-keyring-session-keyring-4.jpg)

## Decide whether you need the feature at all

Work through this in order; each step removes a guess.

```bash
# 1. Baseline: does the container run Docker with the stock profile?
docker run --rm hello-world

# 2. If it does, look at what the runtime said about the keyring
#    (runc's warning lands under the daemon that spawned it, docker or containerd)
journalctl --no-pager | grep -i 'KeyctlJoinSessionKeyring'

# 3. If it does not, read the guest's own opinion before touching the host
systemctl --version | head -1
journalctl -b -u systemd-networkd --no-pager | grep -i keyring
```

A `KeyctlJoinSessionKeyring` warning with `function not implemented` in step 2 is the ENOSYS path doing exactly what it was designed to do. If step 1 fails with the `unable to join session keyring` text instead, the syscall is reachable but refused, and the fix is in the profile — not in a new feature flag layered on top of an old one.

Decide the flag by what the container has to do, not by the error message:

- **Docker, Compose and a few self-hosted apps only:** try the stock profile first. It is the configuration runc was patched for, and it keeps the keyring surface closed.
- **Anything that stores keys on purpose** (Kerberos, `keyctl`-based credential agents, containers inside the container): `features: nesting=1,keyctl=1`, then re-test the guest's own services, because you have now made a silent path loud.
- **A service that fails with 237 regardless of the flag:** leave the flag alone and fix the unit (`KeyringMode=inherit`) or its UID mapping.

![Isometric illustration of a calm transparent container on a round platform holding four blue cubes, a small network switch with mint cables and a single golden ring on a wall hook](/images/proxmox-lxc-keyctl-237-keyring-session-keyring-6.jpg)

## Rollback, and what is not reversible

Features are read at container start, so every change here is undone by putting the old line back and restarting — no data is at stake.

```bash
# 1. Snapshot before editing features or a unit inside the container
pct snapshot 105 pre-keyctl
#    directory storage without snapshots:
vzdump 105 --mode stop --storage local

# 2. Undo the feature
pct set 105 --delete features
pct reboot 105

# 3. Undo a systemd drop-in inside the guest
rm -f /etc/systemd/system/audiobookshelf.service.d/override.conf
systemctl daemon-reload && systemctl restart audiobookshelf.service

# 4. If the container itself will not come back
pct rollback 105 pre-keyctl && pct start 105
```

What is *not* reversible is the assumption that the profile is yours: once a container has a hand-written `lxc.seccomp.profile`, Proxmox stops managing it, and the warning at start is the only notice you get. Keep the custom profile only if you maintain it deliberately, and re-read it after every Proxmox upgrade.

## Pitfalls that cost people an evening

| Pitfall | Why it bites | What to do instead |
| :--- | :--- | :--- |
| Turning on `keyctl=1` to fix `status=237/KEYRING` | 237 is systemd's exec step; the flag changes what the syscall returns, not whether setreuid works | Read the errno line above `Failed at step KEYRING` |
| Looking for the seccomp line in `pct config` | `lxc.seccomp.profile` is written into the generated `/var/lib/lxc/<vmid>/config` | Read that file, plus `rules.seccomp` beside it |
| Adding `lxc.seccomp.profile` yourself "for Docker" | A hand-written profile overrides `features:` and Proxmox only warns | Delete it and let the feature generate the profile |
| Setting `keyctl=1` on a privileged container | Proxmox writes no seccomp profile for privileged containers | Nothing to do; the syscall is already reachable |
| Reading `docker info` as proof the keyring works | The daemon can report healthy while every `docker run` aborts | Test with `docker run --rm hello-world` |
| Assuming the `pct.conf` networkd sentence is current | It describes `KEYCTL_CHOWN`, removed in systemd v239 | Check the guest's systemd version before redesigning its networking |
| Blaming networkd when any other unit fails the same way | `User=systemd-network` just makes networkd start early and fail first | Grep the journal for `Failed at step KEYRING`, not for the unit name |
| Setting `KeyringMode=inherit` on the whole system | It removes per-service keyring isolation everywhere | Use a drop-in for the one unit that needs it |
| Copying a `rules.seccomp` from the internet | The file is regenerated at every container start | Change the feature and let Proxmox write it |
| Expecting a container restart to be enough after editing a unit | The drop-in needs `daemon-reload` first | `systemctl daemon-reload`, then restart the unit |

## Frequently asked questions

### Does Docker inside a Proxmox LXC really need `features: keyctl=1`?

The manual says it is required and it remains the safe default for workloads that store keys, but the runtime's behaviour is narrower than the sentence suggests: runc joins a session keyring per container and tolerates exactly one errno, `ENOSYS`, which is what Proxmox's default profile returns. That tolerance was written in runc PR #1893 specifically for LXC's default profile. So a container that prints a `KeyctlJoinSessionKeyring` warning but runs every `docker run` is not broken — it is running without the keyring isolation runc would have preferred. Turn the feature on when something inside needs real keyring access, and expect denials to become fatal from then on.

### Why does `status=237/KEYRING` still happen in 2026, and why does `keyctl=1` not fix it?

Because 237 is systemd's KEYRING exec step, not a keyctl permission error. If the line above it says `Failed to change UID for user keyring: Invalid argument`, the keyctl syscall was never reached — systemd calls `setreuid()` to the unit's user first, and `setreuid()` returns `EINVAL` when that UID is not valid in the container's user namespace. systemd logs `ENOSYS`, `EPERM`, `EACCES` and `EDQUOT` from the keyctl call and continues, so none of those can produce 237. A `KeyringMode=inherit` drop-in for the unit skips the whole step.

### Why does the keyctl warning name `systemd-networkd` at all?

Because of a systemd bug fixed in v239. Up to v238, systemd made each service's keyring owned by the service user with `KEYCTL_CHOWN`, which fails in an unprivileged container and produced `Failed to change ownership of session keyring` followed by `status=237/KEYRING`. systemd-networkd runs as `User=systemd-network`, so it was usually the first non-root service at boot and therefore the one that fell over. v239 replaced the chown with a `setreuid` trick, so the sentence stays in `pct.conf` while current guests no longer reproduce it.

## Related fixes

- [Proxmox VE 9 LXC + Docker "permission denied"](/blog/proxmox-lxc-docker-permission-denied/) — the five AppArmor and procfs walls around the same container, and why `unconfined` is the wrong first move.
- [Proxmox VE 9.3 rpool "zpool upgrade"](/blog/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue/) — the other Proxmox change that only bites at boot.
- [Immich external library permission denied](/blog/immich-external-library-permission-denied-photos-not-showing/) — when the denied path is a bind mount rather than a syscall.
