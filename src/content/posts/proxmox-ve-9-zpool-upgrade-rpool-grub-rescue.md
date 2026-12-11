---
title: 'Proxmox VE 9.3 rpool "zpool upgrade": GRUB rescue After a ZFS Feature Upgrade'
description: 'Proxmox VE 9.3 ships ZFS 2.4, and zpool upgrade on a GRUB-booted rpool is one way: which pool features break GRUB, how to check, and how to recover.'
pubDate: 2026-12-11
updatedDate: 2026-12-11
category: "Proxmox"
tags:
  - proxmox
  - zfs
  - grub
  - bootloader
  - homelab
testedVersion: "Proxmox VE 9.0 – 9.3; ZFS 2.4.0 – 2.4.4-pve1; GRUB 2.12-9+deb13u4"
heroImage: "/images/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue.jpg"
heroImageAlt: "Isometric illustration of a server chassis with two mirrored disk platters in the upper tray, an empty module bay in the lower tray, and an amber warning triangle linked by a dashed line"
faq:
  - q: "Do I have to run zpool upgrade after upgrading Proxmox VE 8 to 9?"
    a: "No. The Upgrade from 8 to 9 guide never asks for it, and Proxmox left it out deliberately. A pool that has not been upgraded keeps working with every PVE 9 kernel; the only thing you lose is access to ZFS features added after your pool's format, such as raidz expansion, which needs its feature enabled before zpool attach will extend a raidz vdev. If you do not need one of those features, leaving the warning in zpool status alone is a valid permanent choice."
  - q: "Does setting compatibility=grub2 make a zpool upgrade on rpool safe?"
    a: "It removes one class of failure, not every risk. With compatibility=grub2 set, zpool upgrade only enables features present in /usr/share/zfs/compatibility.d/grub2, which on Proxmox's ZFS 2.4 package is a symlink to grub2-2.12, so it cannot switch on head_errlog, raidz_expansion or vdev_zaps_v2 and GRUB stays able to parse the pool. What it cannot do is undo features that are already active, make an older kernel or an older PVE ISO able to import the pool, or turn the change into something you can reverse."
  - q: "Can I undo a zpool upgrade if the host no longer boots?"
    a: "Not by rolling the pool back. Features cannot be disabled once they have been enabled, and there is no downgrade command. The way back is a restore: reinstall or re-create the pool and restore from your vzdump or PBS backup, which is why the backup has to exist before the command, not after. What you can fix in place is the boot chain, by reinitialising the ESP with proxmox-boot-tool, by using a grub new enough to identify the pool, or on UEFI by switching the ESP to systemd-boot, which never reads ZFS."
sources:
  - title: "Proxmox VE Wiki — Upgrade from 8 to 9"
    url: "https://pve.proxmox.com/wiki/Upgrade_from_8_to_9"
  - title: "Proxmox VE Wiki — ZFS on Linux (ZFS Pool Features)"
    url: "https://pve.proxmox.com/wiki/ZFS_on_Linux"
  - title: "Proxmox VE Wiki — Host Bootloader"
    url: "https://pve.proxmox.com/wiki/Host_Bootloader"
  - title: "OpenZFS — zpool-features(7): Compatibility feature sets"
    url: "https://openzfs.github.io/openzfs-docs/man/master/7/zpool-features.7.html"
  - title: "OpenZFS — zpoolprops(7): the compatibility property"
    url: "https://openzfs.github.io/openzfs-docs/man/master/7/zpoolprops.7.html"
  - title: "Proxmox Support Forum — Tip: check for storage pool upgrades after a major version upgrade (8 to 9)"
    url: "https://forum.proxmox.com/threads/tip-if-you-host-pve-on-zfs-check-for-storage-pool-upgrades-after-a-major-version-upgrade-example-8-to-9.169748/"
  - title: "Debian Bug #848945 — grub-probe cannot identify a ZFS root pool with newer features (fix in trixie grub2 2.12-9+deb13u1)"
    url: "https://alioth-lists.debian.net/pipermail/pkg-grub-devel/2026-February/019683.html"
draft: false
---

**Short answer:** On Proxmox VE 9.3 the host runs ZFS 2.4, and `zpool upgrade` on `rpool` is still a one-way change, not a routine post-upgrade step — Proxmox deliberately keeps it out of the 8 → 9 guide because "once you've upgraded your zpools you cannot use a kernel that is shipping an older (minor) version for ZFS". On the hosts Proxmox warns about, the result of doing it anyway is `grub rescue>` with `error: unknown filesystem`, because GRUB's built-in ZFS reader only accepts a whitelist of pool features. On every GRUB-hosted system there is a second, quieter mechanism: `grub-mkconfig` has to probe the pool to write `root=ZFS=rpool/ROOT/pve-1` into the boot entry, and when that probe fails the entry silently becomes `root=ZFS=/ROOT/pve-1` and the host cannot find its root dataset on the next kernel update.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if the kernel is loaded straight out of <code>rpool</code> by GRUB — a host installed from an ISO older than Proxmox VE 5.4, or a legacy-BIOS box that was never converted to <code>proxmox-boot-tool</code>. You are <em>also</em> exposed, more quietly, if GRUB only generates your config: any GRUB-managed host on a <code>grub-common</code> older than trixie's <code>2.12-9+deb13u1</code> will write a boot entry without the pool name once the pool carries a feature GRUB does not know. <strong>Not exposed at boot:</strong> UEFI hosts without Secure Boot that use <code>systemd-boot</code> with the kernels on the vfat ESP, and any host whose root filesystem is not ZFS. <strong>Different problem:</strong> <code>error: disk `lvmid/…' not found</code> is the separate LVM/UEFI GRUB bug the 8 → 9 guide covers, and a pool you never upgraded cannot be the cause.</p>
</div>

**Verified against 2026-12-11:** Proxmox VE 9.3 was released 2026-11-25 (Debian 13.8 "Trixie", kernel 7.0, ZFS 2.4); the `zfsutils-linux` package in the PVE 9 `trixie` repository is currently **2.4.4-pve1**, and that package ships `/usr/share/zfs/compatibility.d/grub2` as a symlink to `grub2-2.12`. Debian trixie's current `grub2` source is **2.12-9+deb13u4**, which contains the fix for bug #848945. Proxmox VE 8 reached end of life in August 2026, so the 8 → 9 move is no longer optional for anything facing the internet.

## Decide by bootloader, not by ZFS version

The warning in `zpool status` appears on every pool that could take new features, which is why it feels routine. Whether it matters depends on exactly one thing: what reads the pool before the kernel is running.

| How the host boots | `zpool upgrade rpool` | What actually breaks | What to do |
| :--- | :--- | :--- | :--- |
| GRUB loading the kernel out of `rpool` (ISO older than PVE 5.4) | **No** | GRUB cannot parse the pool at all: `grub rescue>` / `error: unknown filesystem` | Convert first: [ZFS: Switch Legacy-Boot to Proxmox Boot Tool](https://pve.proxmox.com/wiki/ZFS:_Switch_Legacy-Boot_to_Proxmox_Boot_Tool) |
| GRUB + `proxmox-boot-tool`, kernels on the 512 MB ESP (legacy BIOS, or UEFI with Secure Boot) | **Documented as no**; boot survives only while `grub-probe` can still identify the pool | Next `update-grub` writes `root=ZFS=/ROOT/pve-1` instead of `root=ZFS=rpool/ROOT/pve-1` → unbootable after the next kernel upgrade | Get `grub-common` to 2.12-9+deb13u1 or newer, cap the pool with `compatibility=grub2`, then test |
| `systemd-boot`, UEFI, no Secure Boot, root on ZFS | Boot is safe | Nothing at boot; older kernels and older PVE ISOs can no longer import the pool | Keep a current ISO; accept that the change is one-way |
| Root on LVM/ext4 (GRUB, no ZFS root) | `rpool` is not involved; data pools are fine | Same one-way rule for any pool you upgrade | Upgrade data pools separately, never the boot disk by reflex |

Proxmox's own words are blunt: *"Do not upgrade your rpool if your system is still booted with GRUB, as this will render your system unbootable. This includes systems installed before Proxmox VE 5.4, and systems booting with legacy BIOS boot."* The three stated costs are a GRUB-booted root pool that stops booting, a pool that an older kernel can no longer import, and a pool that an older Proxmox ISO can no longer import for repair — the last one now lands harder, because the ISO you would reach for is an 8.x one that is out of support.

![Isometric illustration of a server block with two boot paths, one clean mint path and one ending at an amber warning triangle](/images/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue-1.jpg)

## What `zpool upgrade` is about to switch on

`zpool upgrade` with no arguments only lists; the change comes from `zpool upgrade rpool` or `zpool upgrade -a`. What it can enable is whatever your running ZFS module supports and your pool does not yet have. The output tells you so, and the note at the top is the whole policy:

```text
This system supports ZFS pool feature flags.

Some supported features are not enabled on the following pools. Once a
feature is enabled the pool may become incompatible with software
that does not support the feature. See zpool-features(7) for details.

Note that the pool 'compatibility' feature can be used to inhibit
feature upgrades.

Features marked with (*) are not applied automatically on upgrade,
and must be applied explicitly with zpool-set(7).

POOL  FEATURE
-------------
rpool
      raidz_expansion
      head_errlog
      blake3
      ...
```

Two details in there decide the outcome:

- **A feature can go from `enabled` to `active` immediately.** `head_errlog`, for example, is registered with activate-on-enable, so the moment the upgrade switches it on it is part of the pool's on-disk format. There is no grace period in which you can test whether GRUB still copes.
- **Some features are marked `(*)` and are skipped.** `dynamic_gang_header` is flagged no-upgrade; it only appears if you set it by hand with `zpool set feature@dynamic_gang_header=enabled`, which is a deliberate extra step rather than an accident.

The features that hurt a GRUB-booted pool are the ones that are *not* read-only compatible: `raidz_expansion`, `head_errlog`, `vdev_zaps_v2`, `draid`, `blake3`, `extensible_dataset`, and `longname` (which pulls in `extensible_dataset`). A pool with any of those active is not merely unreadable in read-write mode by older software — it is unreadable, full stop, for anything whose implementation does not know the feature.

![Isometric illustration of a pool block with a row of feature toggle levers, some engaged in mint and others flat, one ringed in amber](/images/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue-2.jpg)

## Why GRUB is the weak link, in two separate places

### 1. GRUB's ZFS reader has a whitelist

GRUB's `grub-core/fs/zfs/zfs.c` walks the pool's metadata and compares every feature it finds against a compiled-in list. When it meets an unknown feature whose value is 1, it gives up and reports the device as an unrecognised filesystem — the failure mode documented in GRUB bug #58555, where `grub-probe -t fs_label -d /dev/sda3` answered `grub-probe: error: unknown filesystem.` and the verbose log showed the feature that stopped it. That is the `unknown filesystem` you see at the rescue prompt.

![Isometric illustration of a narrow reader slot refusing feature tiles that bounce off its edges](/images/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue-3.jpg)

The whitelist is not a single list. OpenZFS ships two compatibility sets, and Proxmox's ZFS 2.4 package installs both next to the generic ones:

```bash
# 1. what the package actually shipped (grub2 is a symlink on the PVE build)
ls -l /usr/share/zfs/compatibility.d/ | grep grub
#   grub2 -> grub2-2.12
#   grub2-2.06
#   grub2-2.12

# 2. the GRUB 2.12 set, i.e. what compatibility=grub2 resolves to
cat /usr/share/zfs/compatibility.d/grub2
```

`grub2-2.12` lists 22 features, including `extensible_dataset`, `large_blocks`, `bookmarks` and `zilsaxattr`; `grub2-2.06` lists 14 and deliberately excludes `extensible_dataset` and everything that depends on it, because GRUB before 2.12 cannot find a pool whose top-level boot dataset has been snapshotted once that feature is active. Debian trixie — and therefore Proxmox VE 9.3 — carries GRUB 2.12, so `grub2` is the right set unless the host has been left on an old binary.

### 2. Even with kernels on the ESP, the config generator must read the pool

This is the part that surprises people, because the [Host Bootloader](https://pve.proxmox.com/wiki/Host_Bootloader) page correctly says `proxmox-boot-tool` exists so that you "can use all optional features on your root pool instead of the subset which is also present in the ZFS implementation in GRUB". That statement is about *boot time*: the kernel and initrd sit on the vfat ESP, so GRUB never has to open `rpool`.

It says nothing about *config-generation time*. The kernel command line that PVE writes for a ZFS root is `root=ZFS=rpool/ROOT/pve-1 boot=zfs`, and that pool name is obtained by running `grub-probe` against the root device during `grub-mkconfig`. When the pool carries a feature GRUB does not know, `grub-probe` refuses, the `10_linux` script gets an empty answer, and the generated entry reads:

```text
linux /vmlinuz-7.0.0-1-pve root=ZFS=/ROOT/pve-1 ro
```

That is not a cosmetic difference. The initramfs receives `root=ZFS=/ROOT/pve-1`, no pool is named, and the host drops to the initramfs prompt or `grub rescue>` — even though the ESP is intact and GRUB itself booted fine. Debian tracked this as bug #848945 and fixed it in `grub2` 2.12-9+deb13u1 by replacing the `grub-probe` call in `10_linux` with `findmnt`, so the pool name comes from the mounted root rather than from GRUB's parser. Proxmox VE 9.0 and 9.1 sat on earlier trixie grub builds; a host that has been upgraded recently has the fix, a host whose grub package was held does not.

Check which one you are on before you change anything:

```bash
# 1. is the root filesystem ZFS at all?
findmnt /
# expect: /  rpool/ROOT/pve-1  zfs  rw,...

# 2. which bootloader does the firmware start? (do not trust the file names)
efibootmgr -v
# "EFI variables are not supported"        -> GRUB in legacy BIOS mode
# File(\EFI\proxmox\grubx64.efi)           -> GRUB in UEFI mode
# File(\EFI\proxmox\shimx64.efi)           -> GRUB in UEFI mode with Secure Boot
# File(\EFI\systemd\systemd-bootx64.efi)   -> systemd-boot

# 3. what proxmox-boot-tool thinks is on the ESPs
proxmox-boot-tool status

# 4. the grub version that will generate the next config
dpkg -l grub-common | tail -1
# 2.12-9+deb13u4 -> bug #848945 fixed; 2.12-9 -> not fixed
```

If steps 1–3 say GRUB and step 4 says anything before `2.12-9+deb13u1`, the config-generation trap is live on that host already, before you touch a pool.

![Isometric illustration of a gear wheel and a configuration slab above a pool block, with the dashed link between them interrupted by an amber break](/images/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue-4.jpg)

## If you need a feature anyway: cap the pool first

Sometimes there is a real reason — raidz expansion needs `raidz_expansion` enabled before `zpool attach` will widen a raidz vdev, and that is a legitimate reason to accept the one-way change. In that case do not run a bare `zpool upgrade`. Put a compatibility set on the pool first, so the upgrade can only enable the intersection of your pool's possibilities and GRUB 2.12's supported set.

```bash
# 1. what is in force today ("off" or "-" means no restriction)
zpool get compatibility rpool

# 2. see which offered features are read-only compatible
zpool upgrade -v | grep -i 'read-only compatible'

# 3. cap the pool at GRUB 2.12's feature set (grub2 -> grub2-2.12)
zpool set compatibility=grub2 rpool
zpool get compatibility rpool

# 4. now upgrade: only the intersection is enabled
zpool upgrade rpool

# 5. prove the pool is still something GRUB can parse
grub-probe -t fs_label -d /dev/disk/by-id/<your-rpool-part3>
# expect the pool name, e.g. rpool
```

Step 5 is the test that failures in the wild skip. `grub-probe` is the exact call that returns `unknown filesystem` when the pool has grown past GRUB, so a clean answer here is the difference between a working next boot and a rescue prompt.

Then regenerate and read the result, rather than assuming it:

```bash
# 6. rebuild the config, then read the pool name back out of it
update-grub            # proxmox-boot-tool refresh runs from here on PVE

# 7. the entry must name the pool, not just the root dataset
grep -m1 -o 'root=ZFS=[^ ]*' /boot/grub/grub.cfg
# good: root=ZFS=rpool/ROOT/pve-1
# bad:  root=ZFS=/ROOT/pve-1
```

If step 7 prints `root=ZFS=/ROOT/pve-1`, stop and fix the grub package before rebooting again. If it prints the pool name, reboot deliberately — do not wait for the next unattended kernel upgrade to be the test. A reboot now costs a maintenance window; the same failure in three weeks costs an outage and an ISO.

<div class="callout callout-warning">
  <div class="callout-title">What <code>compatibility=grub2</code> cannot do</div>
  <p>It does not deactivate anything. Features cannot be disabled once enabled, so a pool that already has <code>head_errlog</code> or <code>raidz_expansion</code> active stays that way, and <code>zpool status</code> will say so directly: <em>"One or more features are enabled on the pool despite not being requested by the 'compatibility' property."</em> It also does not make older kernels or an 8.x ISO able to import the pool. And <code>compatibility=legacy</code> is a much harder stop than it looks — it blocks every feature, including ones set by hand with <code>zpool set feature@…=enabled</code>, and blocks moving the pool to a newer on-disk version at all.</p>
</div>

## Already at the rescue prompt

The recovery path is the documented one from [Recover From Grub Failure](https://pve.proxmox.com/wiki/Recover_From_Grub_Failure), with one addition at the end that matters for this specific failure.

1. **Boot the current Proxmox VE ISO and pick Debug Mode.** Do not use an 8.x ISO: a pool upgraded by ZFS 2.4 is not importable by the older module, which is one of the three costs Proxmox lists.
2. **Import the pool and chroot into it.**

```bash
mkdir /media/RESCUE
zpool import -f -R /media/RESCUE rpool
mount -o rbind /proc  /media/RESCUE/proc
mount -o rbind /sys   /media/RESCUE/sys
mount -o rbind /dev   /media/RESCUE/dev
mount -o rbind /run   /media/RESCUE/run
chroot /media/RESCUE
```

![Isometric illustration of a server opened for rescue, data folders lifted through the hatch and a chip reconnected by a mint cable outside](/images/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue-5.jpg)

3. **Repair the boot chain the way this host is built.** `proxmox-boot-tool status` decides it: if it prints the ESP list, run `proxmox-boot-tool reinit`; if it answers `E: /etc/kernel/proxmox-boot-uuids does not exist.`, mount the ESP and run `grub-install /dev/sdX`.
4. **Then check the config, not just the bootloader.** This is the step that separates a fix from a loop: `grep -m1 -o 'root=ZFS=[^ ]*' /boot/grub/grub.cfg`. A repaired GRUB with an entry that still says `root=ZFS=/ROOT/pve-1` will fail again. Either update `grub-common` to trixie's current build so `10_linux` uses `findmnt`, or — on a UEFI host — move the ESP to `systemd-boot`, which never touches ZFS: `proxmox-boot-tool init /dev/sdX2`, then `proxmox-boot-tool status` should no longer list `grub`. Legacy-BIOS hosts have no `systemd-boot` option and must stay on GRUB with a working config generator.
5. **After booting back in, import once more from the initramfs** if the pool does not come up: `zpool import -f rpool`. The installer environment has a different `hostid`, which the wiki calls out explicitly.

## Rollback

- **There is no downgrade for pool features.** `zpool upgrade` is not reversible in place; the rollback is a restore of the host from backup onto a pool that was never upgraded, or a reinstall. Take the `vzdump`/PBS backup before the command, and copy `${DB_DATA_LOCATION}`-style host config — `/etc/pve`, `/etc/network/interfaces`, `/etc/default/grub.d/` — with it.

![Isometric illustration of backup crates on a platform with one crate lifted by a mint return arrow beside an empty grey disk bay](/images/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue-6.jpg)
- **Keep an ISO whose ZFS is at least as new as the pool.** After the upgrade, the rescue medium is part of your recovery plan; an 8.x ISO is not one.
- **A kernel rollback only works within the pool's feature range.** The forum case that keeps coming up: a host did a raidz expansion, then developed unrelated stability problems, and the owner could no longer go back to the older kernel because it did not support `raidz_expansion` — "I can't downgrade to 8 due to the expansion and can't make 9 work". Upgrade the pool only after the kernel you are running has proven itself for a while, not in the same window as the release upgrade.
- **For non-root pools the risk is smaller but the door is the same.** Upgrading `rpool-backup` or a VM pool does not break boot, but it does remove the option of importing that pool from an older kernel or an older ISO.

## Traps worth naming

| Attempt | Result |
| :--- | :--- |
| `zpool upgrade -a` "to clear the warning" | Upgrades every pool including `rpool`; the convenient form is the one that breaks boot. |
| Treating the `zpool status` warning as a fault to be fixed | It is informational. "Some supported and requested features are not enabled on the pool" means the pool works; leaving it is a supported end state. |
| Setting `compatibility=grub2` *after* upgrading | Changes nothing about features already active, and adds the "despite not being requested" line to `zpool status`. |
| Reading `proxmox-boot-tool status` as proof that ZFS features are irrelevant | True at boot time, false at `update-grub` time; the pool name in the kernel command line still comes from a probe of the pool. |
| Assuming a UEFI host must be using GRUB | UEFI without Secure Boot on ZFS root uses `systemd-boot`; `efibootmgr -v` shows which binary the firmware actually starts. |
| Relying on `zpool upgrade -v` output as "what will happen" | It lists supported features; what your pool lacks, and what is marked `(*)`, is only in the plain `zpool upgrade` output for your pools. |
| Converting the ESP to `systemd-boot` on a legacy-BIOS host | `systemd-boot` is an EFI binary; on legacy BIOS the host must stay on GRUB with a working `grub-mkconfig`. |

## Frequently asked questions

### Do I have to run `zpool upgrade` after upgrading Proxmox VE 8 to 9?

No. The 8 → 9 guide never asks for it, and Proxmox left it out on purpose. A pool that has not been upgraded keeps working with every PVE 9 kernel; what you give up is access to features added after your pool's format — raidz expansion is the one people actually want, and it needs `raidz_expansion` enabled before `zpool attach` will widen a raidz vdev. If you do not need a specific feature, leaving the warning in `zpool status` alone is a valid permanent choice, and on a GRUB-booted host it is the recommended one.

### Does `compatibility=grub2` make a `zpool upgrade` on `rpool` safe?

It removes one class of failure, not every risk. With `compatibility=grub2` set, only features present in `/usr/share/zfs/compatibility.d/grub2` — on Proxmox's ZFS 2.4 package a symlink to `grub2-2.12` — can be enabled, so `head_errlog`, `raidz_expansion` and `vdev_zaps_v2` cannot switch on and GRUB stays able to parse the pool. It cannot undo features that are already active, make an older kernel or an 8.x ISO able to import the pool, or make the change reversible.

### Can I undo a `zpool upgrade` if the host no longer boots?

Not by rolling the pool back. Features cannot be disabled once enabled and there is no downgrade command; the way back is a restore onto a fresh pool. What can be fixed in place is the boot chain — reinitialise the ESP with `proxmox-boot-tool reinit`, use a grub new enough to identify the pool at config-generation time, or on UEFI switch the ESP to `systemd-boot`, which reads nothing but the ESP.

## Related fixes

- [Proxmox category](/categories/proxmox/) — boot, storage and cluster issues on Proxmox VE, grouped.
- [Immich external library permission denied: photos not showing](/blog/immich-external-library-permission-denied-photos-not-showing/) — the other case where host storage looks broken to a guest while the host itself is healthy.
- [Fix Immich PostgreSQL crash loop during a Docker Compose upgrade](/blog/immich-upgrade-pgvecto-rs-migration-fix/) — same discipline, different layer: pin the version, verify the state, keep the backup until the new state is proven.
