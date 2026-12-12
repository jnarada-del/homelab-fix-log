---
title: 'Proxmox VE 9 LXC + Docker "permission denied": Match the Error String Before You Disable AppArmor'
description: 'Docker in a Proxmox LXC prints permission denied for five different reasons. Match the exact runc, AppArmor or overlay string to a fix that keeps AppArmor on.'
pubDate: 2026-12-13
updatedDate: 2026-12-13
category: "Proxmox"
tags:
  - proxmox
  - lxc
  - apparmor
  - runc
  - docker
testedVersion: "Proxmox VE 9.1 – 9.3.1 (lxc-pve 6.0.5-2 – 7.0.0-2); runc 1.2.8 – 1.6.0; Docker Engine 27 – 29.x"
heroImage: "/images/proxmox-lxc-docker-permission-denied.jpg"
heroImageAlt: "Isometric illustration of a translucent host cabinet holding a smaller container cabinet with three glossy cubes inside, a red padlock on the outer wall and a key on a chain"
faq:
  - q: "Why does Docker inside an unprivileged Proxmox LXC fail with permission denied after a runc or containerd upgrade?"
    a: >-
      Because the guest upgraded runc to 1.2.8, 1.3.3 or newer, which writes sysctls through a detached procfs mount as part of the fix for CVE-2025-52881. AppArmor resolves the path of a file inside a detached mount without the mount prefix, so /proc/sys/net/ipv4/ip_unprivileged_port_start is evaluated as /sys/net/ipv4/ip_unprivileged_port_start and hits the deny /sys/[^fdck]* rule that LXC embeds in its generated profile when nesting is off. Proxmox removed those /proc and /sys denies for nesting containers in lxc-pve 6.0.5-2, so the fix is a host package update plus features: nesting=1, not a guest rollback.
  - q: "Does lxc.apparmor.profile: unconfined fix Docker in LXC, and is it safe?"
    a: >-
      It gets containers starting, but it works by removing AppArmor confinement from the entire container, and Docker then still fails its own check on /sys/kernel/security/apparmor/profiles unless you also bind-mount /dev/null over /sys/module/apparmor/parameters/enabled. The LXC maintainer calls that option terrible because host profiles can end up applying to container processes at random, and a profile cannot be repaired afterwards with lxc.apparmor.raw, since AppArmor has no allow rule that overrides an explicit deny. Keep it only for a host that cannot be updated, and remove it once lxc-pve is at 6.0.5-2 or newer.
  - q: "Can I just downgrade runc to 1.1.0 to get Docker containers starting again?"
    a: >-
      Do not. runc 1.2.7 and 1.3.2 are the last releases without the November 2025 security patchset, and everything older is worse. Downgrading reopens CVE-2025-31133, CVE-2025-52565 and CVE-2025-52881, three high-severity container-escape flaws, and CVE-2025-52881 specifically bypasses AppArmor, which is the layer you would be relying on after disabling anything else. Fix the host's LXC userspace or move Docker into a VM instead.
sources:
  - title: "opencontainers/runc #4968 — CVE-2025-52881: fd reopening causes issues with AppArmor profiles"
    url: "https://github.com/opencontainers/runc/issues/4968"
  - title: "GitHub Advisory GHSA-cgrx-mc8f-2prm — runc container escape via procfs write redirects (CVE-2025-52881)"
    url: "https://github.com/advisories/GHSA-cgrx-mc8f-2prm"
  - title: "Proxmox VE Documentation — pct.conf(5): features (nesting, keyctl, fuse, mount)"
    url: "https://pve.proxmox.com/pve-docs/pct.conf.5.html"
  - title: "lxc/lxc v7.0.0 — src/lxc/lsm/apparmor.c (generated profile: AA_PROFILE_BASE_NO_NESTING vs AA_PROFILE_NESTING_BASE)"
    url: "https://github.com/lxc/lxc/blob/v7.0.0/src/lxc/lsm/apparmor.c"
  - title: "Docker Docs — AppArmor security profiles for Docker (docker-default)"
    url: "https://docs.docker.com/engine/security/apparmor/"
draft: false
---

**Short answer:** Inside a Proxmox LXC container, `permission denied` from Docker is five different failures wearing one message: the runc sysctl write through a detached procfs that AppArmor mis-resolves, Docker's `docker-default` profile probe, `apparmor_parser` running where the generated profile does not allow loading into a namespace, `overlay2` on a ZFS pool older than 2.2, and a container that was never given `nesting`. Only the first is the November 2025 runc regression, and Proxmox fixed that one on their side in `lxc-pve 6.0.5-2`, which arrived with Proxmox VE 9.1. On a current host the fix is `features: nesting=1,keyctl=1` on an unprivileged container, not `lxc.apparmor.profile: unconfined` and not a runc downgrade.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if an unprivileged container runs Docker and the host's <code>lxc-pve</code> is older than 6.0.5-2 — a Proxmox VE 9.0 host, or any host whose LXC packages were last updated before November 2025. You are <em>also</em> exposed, in a different way, if that container still carries the 2025 workaround lines <code>lxc.apparmor.profile: unconfined</code> or <code>lxc.mount.entry: /dev/null sys/module/apparmor/parameters/enabled …</code>, or if Docker runs in a <em>privileged</em> container without nesting. <strong>Not this:</strong> <code>permission denied</code> on a directory bind-mounted into the container is a file-permission problem one layer up, not a container-security problem — that is the <a href="/blog/immich-external-library-permission-denied-photos-not-showing/">Immich external library case</a>. Docker installed directly on the Proxmox host is a third, unsupported setup that Proxmox advises against.</p>
</div>

**Verified against 2026-12-13:** the Proxmox VE 9 `trixie` no-subscription repository currently carries `pve-manager 9.3.1` and `lxc-pve` through **7.0.0-2** (rebuilt 2026-05-19), with 6.0.5-2, 6.0.5-3, 6.0.5-4 and 7.0.0-1 still in the pool. Upstream, `runc` is at **1.6.0** (2026-11-27); the AppArmor compatibility break was introduced by the security releases **1.2.8, 1.3.3 and 1.4.0-rc.3** (2025-11-05). Docker's own AppArmor page already documents the 29.x engine line, including custom `docker-default` templates added in 29.8.

## Read the string, then pick the fix

The five walls are distinguishable by the text the daemon prints. Copy the failing line and find it here before changing a single config key — the wrong fix for the wrong wall is how a working container becomes unconfined.

| Where it appears | Exact string | What it actually is | Fix, and what it costs |
| :--- | :--- | :--- | :--- |
| `docker run` or `docker compose up` | `runc create failed: unable to start container process: error during container init: open sysctl net.ipv4.ip_unprivileged_port_start file: reopen fd 8: permission denied: unknown` | LXC's generated AppArmor profile still denies `/proc` and `/sys` because the host's `lxc-pve` predates 6.0.5-2 | Update the host, keep the container unprivileged, set `features: nesting=1`, restart. Cost: nesting exposes host procfs/sysfs; no security patch is given up |
| After adding the 2025 workaround | `Could not check if docker-default AppArmor profile was loaded: open /sys/kernel/security/apparmor/profiles: permission denied` | The container is `unconfined`, and Docker's own probe of the AppArmor profile list fails | On a fixed host, delete `lxc.apparmor.profile: unconfined` and the `/dev/null` bind-mount line, then restart. Cost of leaving it: AppArmor off for the whole container |
| Inside a privileged container, or any container with nesting off | `AppArmor enabled on system but the docker-default profile could not be loaded: … Unable to replace "docker-default". Permission denied; attempted to load a profile while confined?` | `apparmor_parser` cannot load `docker-default`: the generated profile has no rule that permits profile loading, and a privileged container also lacks `mac_admin` | Unprivileged container with nesting, so the profile gains the namespace-loading rules. Cost: none beyond nesting itself |
| `docker info` shows `Storage Driver: vfs`, or a pull fails | `failed to register layer: … unlinkat …: invalid argument` and `overlayfs: upper fs does not support RENAME_WHITEOUT` in `dmesg` | `overlay2` on a ZFS pool older than 2.2, which lacks whiteout support | Give `/var/lib/docker` an ext4 zvol, or run ZFS 2.2+ (Proxmox VE 8.1 and later, 9.3 ships ZFS 2.4). Cost: no ZFS snapshots of the image cache; no security change |
| Any `docker run`, container never had nesting | `error mounting "proc" to rootfs at "/proc": … permission denied` | The container is not allowed to create its own namespaces and mounts | `pct set <id> --features nesting=1,keyctl=1`, restart. Cost: host procfs/sysfs become visible |
| Everything above keeps recurring after host updates | — | A shared kernel means LXC and the container runtime update independently | Run Docker in a QEMU VM. Cost: RAM and a second OS to patch |

![Isometric illustration of three server cubes behind three different gates: open, chained, and sealed, with a magnifying glass above](/images/proxmox-lxc-docker-permission-denied-2.jpg)

## Wall 1 — `reopen fd 8` is an AppArmor path bug, not a Docker permission problem

The November 2025 runc releases patched three container-escape flaws by removing every unsafe write to `/proc`. To do that safely, runc now opens sysctls through a **detached procfs mount** instead of a path in the visible filesystem. AppArmor is path-based and builds names from the kernel's dentry names, and a dentry inside a detached mount has no mount prefix. The maintainer's own explanation of the collision:

> "when we try to write to `/proc/sys/net/ipv4/ip_unprivileged_port_start`, AppArmor sees this as us trying to write to `/sys/net/ipv4/ip_unprivileged_port_start` which is forbidden by the `/sys` denial rules." — runc issue #4968

That rule exists in LXC's generated profile. In `src/lxc/lsm/apparmor.c` the deny block is stored as `AA_PROFILE_BASE_NO_NESTING` and appended **only when nesting is disabled**; it contains exactly the two patterns that matter here:

```text
deny /proc/sys/net?*{,/**} wklx,
deny /sys/[^fdck]*{,/**} wklx,
```

Proxmox generates this profile (`lxc.apparmor.profile = generated`), so editing `/etc/apparmor.d/abstractions/lxc/container-base` on the host does nothing. And because these are explicit `deny` rules, they are silent: there is no `apparmor="DENIED"` line in `dmesg` to find, and `lxc.apparmor.raw` cannot override a deny, because AppArmor has no allow statement that beats one.

![Isometric illustration of an amber arrow deflecting off a translucent shield dome around a cube, with stacked translucent file-tree planes behind](/images/proxmox-lxc-docker-permission-denied-1.jpg)

Proxmox's fix moved the whole block behind the nesting check. The `lxc-pve 6.0.5-2` changelog says it plainly: *"fix #7006: do not restrict /proc or /sys if nesting is enabled anyway, as then one can mount a fresh instance of procfs and sysfs inside the container anyway already, making any extra restriction useless and only allowing for breakage."* Upstream LXC shipped the same change in 6.0.6 and 7.0; Debian 13 got it as a cherry-pick in `lxc 1:6.0.4-4+deb13u4` (Debian 13.7), and Debian 12's LXC 5.0 package never received it.

Do this on the host first:

```bash
# 1. Host userspace must be 6.0.5-2 or newer; below that, nesting cannot help
pveversion -v | grep -E '^(pve-manager|lxc-pve)'

# 2. Confirm the container is unprivileged and see its current features
pct config 105 | grep -E '^(unprivileged|features)'

# 3. Enable nesting and keyctl, then restart the container so the profile is regenerated
pct set 105 --features nesting=1,keyctl=1
pct reboot 105
```

The first command should print `lxc-pve` at 6.0.5-2 or above and `pve-manager` at 9.1 or above; the second should print `unprivileged: 1` and, after step 3, `features: keyctl=1,nesting=1`.

`keyctl` is not optional decoration for Docker. The `pct.conf(5)` manual says it *"is required to use docker inside a container"*, and it adds a trade-off worth reading twice: *"Essentially, you can choose between running systemd-networkd or docker."* On a container with a static address and `ifupdown2`, the trade-off usually costs nothing; on one that depends on `systemd-networkd`, it can take networking down at the same time it fixes Docker.

![Isometric illustration of a blank crate sliding into a server rack slot with a green check badge](/images/proxmox-lxc-docker-permission-denied-3.jpg)

## Wall 2 — the workaround that outlived its bug

During the two weeks between the runc update and `lxc-pve 6.0.5-2`, the published workaround was two lines in `/etc/pve/lxc/<id>.conf`:

```text
lxc.apparmor.profile: unconfined
lxc.mount.entry: /dev/null sys/module/apparmor/parameters/enabled none bind 0 0
```

The first line removes confinement from every process in the container. The second exists only to lie to Docker: with `unconfined`, Docker's profile probe on `/sys/kernel/security/apparmor/profiles` fails with `permission denied`, so the bind-mount makes the daemon believe AppArmor is disabled and skip the check.

Those two lines are the second wall in this list for a reason: they stay in configs long after the host is patched. They also cost real protection. LXC's maintainer on `lxc.apparmor.profile=unconfined`:

> "makes your container run without apparmor confinement, that doesn't however mean that profiles cannot be loaded and used by it nor that existing apparmor profiles on the host cannot apply to it. That's why that option is so terrible, it effectively allows the host to mess with apparmor profiles on the host and any host apparmor profile to randomly apply to container processes." — Stéphane Graber, LXC forum

On a host at `lxc-pve 6.0.5-2` or newer, remove both lines and restart. The container returns to a generated profile, seccomp filter and user namespace, and nesting keeps Docker working:

```bash
# 1. Back up the container config before removing anything
cp /etc/pve/lxc/105.conf /root/105.conf.bak

# 2. Drop the two 2025 workaround lines and write the result back in place
#    (/etc/pve is pmxcfs: sed -i fails there because it renames the file)
grep -v -E '^lxc\.apparmor\.profile: unconfined$|^lxc\.mount\.entry: /dev/null sys/module/apparmor/parameters/enabled' \
  /etc/pve/lxc/105.conf > /root/105.conf.new
cp /root/105.conf.new /etc/pve/lxc/105.conf

# 3. Restart and check that the generated profile is back
pct reboot 105
```

After the restart, `pct config 105` should show no `lxc.apparmor.profile` line, and Docker should still start containers — the sysctl wall is gone because the profile no longer contains the deny, not because AppArmor is off.

![Isometric illustration of a cube with a shattered shield outline and an open door frame behind it](/images/proxmox-lxc-docker-permission-denied-5.jpg)

## Wall 3 — `docker-default` could not be loaded

Docker generates its default profile in a tmpfs and loads it into the kernel; the documentation is explicit that *"this profile is used on containers, not on the Docker daemon."* Inside an LXC container, `apparmor_parser` has to install that profile into an AppArmor namespace the container is allowed to write to. LXC grants that only when nesting is on: the generated profile then grows an *"apparmor profile loading (in namespace)"* section and `change_profile` rules for the container's namespace. A privileged container is worse off still — it has no user namespace to load into, so the parser needs `mac_admin` on the host, and LXC drops exactly that.

The capability part is visible in the package itself. `lxc-pve 7.0.0-2` ships `/usr/share/lxc/config/common.conf` with:

```text
lxc.cap.drop = mac_admin mac_override sys_time sys_module sys_rawio
```

With nesting off, nothing in the generated profile permits that load, so the parser call is denied and every `docker run` fails with `Unable to replace "docker-default"`.

Two ways out, and they are not equal:

- **Unprivileged container with `nesting=1`** — the supported shape. Docker keeps its per-container profile, the container keeps its own profile, seccomp and uid mapping.
- **`docker run --security-opt apparmor=unconfined`** — the narrow switch, documented by Docker, which drops the profile for that one container while the container itself stays confined. Use it for a single image that genuinely needs it, not as a daemon-wide habit.

A privileged container with an emptied `lxc.cap.drop` is not a fix; it is the removal of the boundary that made the container worth running.

## Wall 4 — overlay2, `vfs`, and a ZFS pool from before 2.2

`overlay2` needs the backing filesystem to support rename whiteouts. ZFS gained that in OpenZFS 2.2, which Proxmox shipped in VE 8.1, and Proxmox VE 9.3 runs ZFS 2.4 — so on a current host with ZFS-backed container storage, `overlay2` is fine. On an older pool the symptoms are indirect: a pull that dies with `failed to register layer: … unlinkat …: invalid argument`, kernel lines about `RENAME_WHITEOUT`, or Docker quietly falling back to `vfs`, where every layer is a full copy and a dozen images eat the disk.

Two fixes, in order of preference: put `/var/lib/docker` on an ext4 zvol, or update the host so the pool sits on ZFS 2.2 or newer. `fuse=1` plus `fuse-overlayfs` is the third option and is slower by design. Check which driver you actually got before touching storage:

```bash
# 1. Which driver, and on what backing filesystem
docker info --format '{{.Driver}} / {{json .DriverStatus}}'

# 2. Did the kernel complain about whiteouts during a pull?
dmesg | grep -iE 'overlayfs|RENAME_WHITEOUT'
```

`overlay2` with a `zfs` or `extfs` backing entry means the storage layer is not your problem; `vfs` in the first field means it is.

If you are about to modernise the pool for this, read the [zpool upgrade / GRUB rescue caveat](/blog/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue/) first — the storage fix and the boot fix have very different rollback stories.

![Isometric illustration of two stacks of translucent discs, one on a cracked spinning platter and one on a solid block](/images/proxmox-lxc-docker-permission-denied-6.jpg)

## Wall 5 — nesting was never on

A container created with `pct create` gets no features unless you pass `--features`, and the same switches sit under Options → Features in the web UI. They are per container, not per host, which is why the same Docker setup runs on one container and fails on the next. Without nesting, the container cannot mount a fresh `proc` for its nested containers, and the runtime fails at the mount step with `permission denied`, before any AppArmor rule is even relevant.

```bash
# 1. Enable both features in one validated write
pct set 105 --features nesting=1,keyctl=1

# 2. A feature change is a pending change until the container restarts
pct reboot 105

# 3. Verify from inside the container
pct exec 105 -- docker run --rm hello-world
```

The `hello-world` line is the only check that matters: `systemctl status docker` can be green while every container start fails.

![Isometric illustration of three translucent boxes nested one inside another with glossy cubes in the centre](/images/proxmox-lxc-docker-permission-denied-4.jpg)

## The security ledger: what each "fix" actually removes

This is the comparison the forum threads skip. Read the second column as "what stops being a boundary", because that is what you are spending.

| Option | What it really changes | What still protects you | What you give up |
| :--- | :--- | :--- | :--- |
| `nesting=1` on `lxc-pve` ≥ 6.0.5-2 | Removes the `/proc` and `/sys` deny block from the generated profile, and allows profile loading in the container's namespace | Generated AppArmor profile, seccomp filter, user namespace, Docker's own `docker-default` for each container | Nothing real: with nesting on, the container can mount a fresh procfs/sysfs anyway, which is why LXC calls the removed rules useless |
| `lxc.apparmor.profile: unconfined` + `/dev/null` bind | Turns AppArmor off for the whole container and hides that from Docker | seccomp, user namespace, cgroups | AppArmor entirely; host profiles can apply to container processes at random, and no `lxc.apparmor.raw` rule can repair a deny later |
| `lxc.apparmor.raw` surgical rules | Appends lines to the generated profile | Everything else | Does not work for this bug: AppArmor has no allow that overrides an explicit `deny` |
| Privileged container, emptied `lxc.cap.drop` | Container root is host root; apparmor_parser still needs nesting to load profiles | Nothing worth counting | The user namespace boundary; the LXC team does not treat escapes from privileged containers as CVE-worthy |
| Downgrade runc to ≤ 1.2.7 / 1.3.2 | Restores the pre-November 2025 sysctl write path | Nothing extra — you are back to the pre-fix behaviour | CVE-2025-31133, CVE-2025-52565, CVE-2025-52881 — CVSS 7.3, with 52881 explicitly bypassing AppArmor |
| Docker in a QEMU VM | Gives the runtime its own kernel and boot | Hypervisor isolation, independent update cadence | RAM, a second OS to patch, and live migration trade-offs |

The honest summary: on a current Proxmox host, the "less secure" fix and the "correct" fix are the same command. The options that look like they preserve security — a surgical AppArmor rule, a pinned runc — are the two that either cannot work or actively reopen a container escape.

![Isometric illustration of two towers, one sharing a thin base slab and one self-contained with its own base](/images/proxmox-lxc-docker-permission-denied-7.jpg)

## Rollback: one snapshot, then one command

Feature changes and config edits are cheap to reverse if you capture the state first. Snapshots need a snapshot-capable storage (ZFS, LVM-thin or Ceph RBD); on directory storage, take a stopped backup instead.

```bash
# 1. Before touching features or the config file
pct snapshot 105 pre-docker
#    or, on plain directory storage:
vzdump 105 --mode stop --storage local

# 2. If the container no longer starts, go back to the snapshot
pct rollback 105 pre-docker
pct start 105

# 3. If only the features were wrong, drop them and restart
pct set 105 --delete features
pct reboot 105
```

What is *not* reversible is the host's LXC version: Proxmox does not ship a downgrade path for `lxc-pve`, and a downgraded runc is the security hole described above, not a rollback. If a container is wedged and the host is already at 6.0.5-2 or newer, the safe order is: restore the container, then remove the 2025 workaround lines, then re-test with `hello-world`.

## Pitfalls that cost people an evening

| Pitfall | Why it bites | What to do instead |
| :--- | :--- | :--- |
| Setting `features` and not restarting | Features are applied at container start; the GUI shows a pending change, the CLI shows nothing | `pct reboot <id>` after `pct set` |
| Adding `keyctl=1` on a container that uses `systemd-networkd` | The manual states the trade-off: networkd or Docker | Use `ifupdown2`/static networking, or accept and test |
| Editing `/etc/apparmor.d/abstractions/lxc/container-base` | Proxmox uses `lxc.apparmor.profile = generated`; the edit never reaches the container | Update `lxc-pve` and use `nesting=1` |
| Looking for `apparmor="DENIED"` in `dmesg` | Explicit `deny` rules are silent by design | Compare the error string with the table above |
| `lxc.apparmor.profile: unconfined` kept "just in case" | It is the reason for the *next* permission error, and removes confinement | Delete it on any host at 6.0.5-2+ |
| Clearing `lxc.cap.drop` or allowing all devices | Widens the container without fixing the profile load | Keep defaults; fix nesting |
| Holding `runc` or `containerd.io` at an old version | Reopens three escape CVEs, one of which bypasses AppArmor | Update the host's LXC userspace instead |
| `fuse=1` without `fuse-overlayfs` installed | Nothing changes; Docker still falls back to `vfs` | Install the package or move to an ext4 zvol |
| Assuming every Debian-family host has the patch | Debian 12's LXC 5.0 package never received it; Ubuntu 24.04 still had an open bug on 2026-11-29 | Check the package version, not the distro name |
| Testing with `systemctl status docker` | The daemon can be healthy while every `docker run` fails | Test with `docker run --rm hello-world` |

## Frequently asked questions

### Does updating `lxc-pve` fix a container that is already running?

No. The new userspace is used the next time the container starts, so restart it. The same applies to the guest side: a `runc` or `containerd` upgrade inside the container takes effect when the daemon restarts.

### Is `nesting=1` safe on an unprivileged container?

It is the configuration Proxmox documents for nested containers, and it is what makes the `/proc` and `/sys` restrictions disappear — restrictions LXC itself calls useless once nesting is on, because the container can mount a clean procfs anyway. It does expose host procfs/sysfs contents, which is why the container should stay unprivileged.

### Why does the same error appear on a host that was already updated?

Two usual reasons: the container is still running with the old profile (restart it), or it is not actually a nesting container (`pct config` shows no `features` line), so the new code path never applies.

## Related fixes

- [Proxmox VE 9.3 rpool "zpool upgrade": GRUB rescue after a ZFS feature upgrade](/blog/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue/) — the boot-chain counterpart to Wall 4, with the rollback path that actually works.
- [Immich external library permission denied](/blog/immich-external-library-permission-denied-photos-not-showing/) — when the denied path is a bind-mounted directory rather than a container boundary.
- [Immich Postgres 14 → 16/18/19 with the -upgrade tag](/blog/immich-postgres-major-upgrade-tag/) — the same discipline for containerised state: verify the version, then change it.
