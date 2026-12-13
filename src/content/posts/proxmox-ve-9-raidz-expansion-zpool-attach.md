---
title: 'Proxmox VE 9 RAIDZ Expansion with zpool attach: One Disk, One Feature Flag, Two Ways to Lose the Pool'
description: 'Proxmox VE 9 can widen a RAIDZ vdev with zpool attach. Enable raidz_expansion, partition a boot disk, skip zpool add -f, and know what cannot be undone.'
pubDate: 2026-12-14
updatedDate: 2026-12-14
category: "Proxmox"
tags:
  - proxmox
  - zfs
  - raidz
  - storage
  - homelab
testedVersion: "Proxmox VE 9.0 – 9.3 (ZFS 2.3.3 – 2.4.4-pve1); OpenZFS 2.3.0 – 2.4.5; GRUB 2.12"
heroImage: "/images/proxmox-ve-9-raidz-expansion-zpool-attach.jpg"
heroImageAlt: "Isometric illustration of a five-column isometric disk row with a sixth glossy disk sliding into place beside a translucent parity column"
faq:
  - q: "Why does zpool attach say raidz_expansion feature must be enabled?"
    a: >-
      Because the pool predates ZFS 2.3 or was last upgraded before it. `raidz_expansion` is a pool feature, not a kernel switch: the running module supports it, but the pool has to record it. Proxmox VE 9.0 ships ZFS 2.3.3 and later releases ship 2.4, so the module is never the problem on a current host — `zpool get feature@raidz_expansion <pool>` reporting `disabled` is. Turn it on with `zpool set feature@raidz_expansion=enabled <pool>`, then attach again. Note that enabling is reversible in name only: the first attached disk makes the feature active, and from that moment the pool needs ZFS 2.3 or newer to be imported at all, read-only included.
  - q: "Can I undo a RAIDZ expansion and go back to the old number of disks?"
    a: >-
      No. There is no cancel, no detach and no remove for an expansion. `zpool detach` is documented for mirrors only, and `zpool remove` refuses to remove a top-level vdev from any pool whose primary storage contains a raidz or draid vdev, so even the accidental single-disk stripe that `zpool add -f` creates cannot be removed again. A checkpoint is not a way out either, because `zpool checkpoint` prohibits `attach` while one exists. The only way back is a destroy and recreate plus a restore from backup, which is why the backup belongs before the command.
  - q: "Does zpool attach work on the Proxmox rpool?"
    a: >-
      It does, with two conditions. The rpool members are partitions, not whole disks — the installer puts a 1 MB BIOS boot partition, a 512 MB ESP and the rest as partition 3 — so the new disk needs the same layout and the attach targets its third partition. And the host must boot through `proxmox-boot-tool`, which reads the kernel from the ESP and never asks GRUB to parse ZFS. On a host whose GRUB reads the pool directly, `raidz_expansion` is outside the feature set GRUB 2.12 understands, and the next boot is `grub rescue>`.
sources:
  - title: "Proxmox VE Wiki — ZFS on Linux (Extend RAIDZ-N, bootable device replacement)"
    url: "https://pve.proxmox.com/wiki/ZFS_on_Linux"
  - title: "Proxmox VE Wiki — Host Bootloader (installer partitioning, proxmox-boot-tool)"
    url: "https://pve.proxmox.com/wiki/Host_Bootloader"
  - title: "OpenZFS — zpool-attach(8): expanding a RAID-Z vdev"
    url: "https://openzfs.github.io/openzfs-docs/man/master/8/zpool-attach.8.html"
  - title: "OpenZFS — zpool-features(7): raidz_expansion, enabled vs active, read-only compatibility"
    url: "https://openzfs.github.io/openzfs-docs/man/master/7/zpool-features.7.html"
  - title: "OpenZFS — zpool-remove(8): top-level vdevs cannot be removed from a pool with a raidz vdev"
    url: "https://openzfs.github.io/openzfs-docs/man/master/8/zpool-remove.8.html"
draft: false
---

**Short answer:** On Proxmox VE 9 a RAIDZ vdev can be widened one disk at a time with `zpool attach <pool> <raidzN-0> <device>`, and the only prerequisite is the `raidz_expansion` pool feature being enabled — which ZFS 2.3 and 2.4 support, but which an older pool does not record until you enable it. Proxmox documents the procedure as a command-line operation, not a GUI one, and there are two ways to get it badly wrong: `zpool add -f` adds a stripe next to your RAIDZ and cannot be undone, and the same expansion on a root pool that GRUB reads itself makes the host unbootable because `raidz_expansion` is not in GRUB's feature set. Neither mistake is recoverable by rolling back the pool.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are the target reader</strong> if you built a Proxmox VE 9 pool as a single RAIDZ1/2/3 vdev — the usual small-homelab layout — and you want more space without buying a second full set of disks or rebuilding the pool. You are <em>also</em> exposed if you are about to type <code>zpool add</code> because it is the command you already know, or if your root pool is itself a RAIDZ and you have not looked at how the host boots. <strong>Not this article:</strong> a pool of mirrors grows by attaching a disk to the mirror vdev (a different code path, no feature flag, same <code>zpool attach</code> verb), and a pool with a grown-but-not-replaced disk is fixed with <code>autoexpand</code>/<code>zpool online -e</code>, which does nothing at all for an expanded vdev. Neither of those is a RAIDZ expansion.</p>
</div>

**Verified against 2026-12-14:** Proxmox VE **9.3** (released 25 November 2026) is the current release and ships **ZFS 2.4**, with `zfs-linux 2.4.4-pve1` as the newest package in both the `pve-enterprise` and `pve-no-subscription` `trixie` pools; upstream OpenZFS is at **2.4.5** (2026-12-03) but is not packaged for Proxmox yet. Earlier 9.x releases carried ZFS **2.3.3** (9.0, August 2025) and **2.3.4** (9.1), and Proxmox VE 8.4 carries **ZFS 2.2.3** — the number that matters in the rollback section. `raidz_expansion` exists since **OpenZFS 2.3.0**, and the Proxmox wiki's "Extend RAIDZ-N" section states the feature "only works starting with Proxmox VE 9 (ZFS 2.3.3)".

## Which command you are actually holding

![Isometric illustration of a long slab linking five glossy discs with a translucent rail, and a single disc standing alone on its own small slab outlined in red](/images/proxmox-ve-9-raidz-expansion-zpool-attach-1.jpg)

Six command forms look like "add a disk", and half of them do something other than what the typist expects. Find your line before you type it.

| What you type | Pool it lands on | What ZFS really does | Verdict |
| :--- | :--- | :--- | :--- |
| `zpool attach tank raidz1-0 sdg` | RAIDZ, `raidz_expansion` enabled | Widens the existing vdev, reflows all allocated blocks across N+1 disks, then scrubs | **This is the expansion** |
| `zpool attach tank raidz1-0 sdg` | RAIDZ, feature `disabled` | Refuses: `raidz_expansion feature must be enabled in order to attach a device to raidz` | Enable the feature, then repeat |
| `zpool add tank sdg` | RAIDZ | Refuses: `mismatched replication level: pool uses raidz and new vdev is disk` | Safe, and it is the last safe moment |
| `zpool add -f tank sdg` | RAIDZ | Creates a single-disk top-level vdev striped beside the RAIDZ. No redundancy on that disk, and no way to remove it | **Never** |
| `zpool attach rpool mirror-0 sde2` | Mirror `rpool` | Turns the 2-way mirror into a 3-way mirror. Fault tolerance up, capacity unchanged | Not an expansion — the installer's default layout grows this way |
| `zpool attach rpool raidz1-0 sde3` | RAIDZ `rpool`, `proxmox-boot-tool` | Same expansion as row 1, but you must also give partition 2 an ESP | Works — see the root-pool section |
| `zpool attach rpool raidz1-0 sde3` | RAIDZ `rpool`, plain GRUB reading ZFS | Feature becomes active; GRUB cannot read the pool on the next boot | **Unbootable host** |
| `zpool replace tank sda sdg` | RAIDZ, larger disk | Resilver, then capacity only after *every* disk in the vdev is replaced | The older, slower route — still valid |

The vdev name in the middle is not optional. `zpool attach tank sdg` with no vdev name is not the same command; `zpool attach` takes the *vdev* as its second argument precisely because a mirror and a RAIDZ want different things done to them, and the manual spells out both behaviours in the same paragraph.

## `zpool add` is refused — `-f` is the door

This is the part homelab folklore gets wrong in both directions. The advice "never run `zpool add` on a RAIDZ pool" is right about the outcome and wrong about the mechanism: on a RAIDZ pool, plain `zpool add` does not silently ruin anything. It stops.

```
invalid vdev specification
use '-f' to override the following errors:
mismatched replication level: pool uses raidz and new vdev is disk
```

That output is generated by the replication check in `zpool_vdev.c`, which compares the new vdev specification with the pool's existing ones and refuses a bare `disk` next to a `raidz`. The problem is the second line: it reads like an instruction. Add `-f` — or the newer, more honest `--allow-replication-mismatch` that exists for exactly this purpose — and the check is skipped, the disk is labelled, and the pool gains a top-level vdev with one child.

What you have then is a pool that still works, still reports more space, and no longer has redundancy for anything written to that disk. And this is the one mistake in this article that cannot be undone:

```
# 1. The pool now has a raidz1 vdev and a single-disk vdev
zpool status tank
# 2. Removal is refused for a structural reason, not a permission one
zpool remove tank /dev/disk/by-id/<the-disk-you-added>
#    -> cannot remove ...: pool has a top-level raidz vdev
```

`zpool-remove(8)` is explicit: top-level vdevs can be removed only if the primary pool storage "does not contain a top-level raidz or draid vdev". Your RAIDZ is the reason the cleanup command is unavailable. `zpool detach` will not help either — it is documented as a mirror operation. The two things that are left are to attach a second disk to the lone vdev so it becomes a 2-way mirror (you keep the extra vdev, now redundant), or to rebuild the pool: create a new pool, `zfs send | zfs receive` the datasets, rename. Nothing else.

## The feature flag decides who can import the pool afterwards

`raidz_expansion` is a normal pool feature with three states, and the state is what makes the operation one-way. It is also *not* read-only compatible, which is the detail people skip.

| State | What it means | Can an older host import the pool? |
| :--- | :--- | :--- |
| `disabled` | Default on a pool created before ZFS 2.3, or one whose features were never enabled | Yes, every ZFS version that knows the other features |
| `enabled` | Recorded on the pool, no on-disk changes yet. `zpool attach` is allowed from here | Yes, but the format may change at any moment |
| `active` | The first attached disk put it into effect. Cannot be turned off again | **No.** Not read-write, not read-only |

```
# 1. What does your pool say today?
zpool get feature@raidz_expansion tank
#    NAME  PROPERTY                 VALUE     SOURCE
#    tank  feature@raidz_expansion  disabled  local
# 2. Enable just this feature — no need to flip the whole feature set
zpool set feature@raidz_expansion=enabled tank
# 3. Confirm before you touch a disk
zpool get feature@raidz_expansion tank
```

![Isometric illustration of a lever on a pedestal with an amber lamp, standing before a translucent glass gate frame and a row of glossy discs](/images/proxmox-ve-9-raidz-expansion-zpool-attach-2.jpg)

Enabling one feature with `zpool set` is the documented alternative to a blanket `zpool upgrade`, and on a non-root pool it is the smaller change: a pool upgraded end-to-end records features you may never use, and a pool that later has to be read by an older system is judged by its highest active feature. If you do want the whole set, that is the operation covered in [the rpool `zpool upgrade` article](/blog/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue/) — and it is a boot-chain question there, not a storage question.

One caveat about the command that fails: OpenZFS issue [#17082](https://github.com/openzfs/zfs/issues/17082) reports that `zpool attach -fsw` (and `-s`/`-w` combinations) returns the `raidz_expansion feature must be enabled` error even on a pool where the feature *is* enabled, while dropping the flags attaches normally. `-s` is documented for mirrors only anyway, so keep the RAIDZ attach bare and read `zpool status` instead of waiting on `-w`.

## The procedure that matches what Proxmox documents

For a data pool this is short, and the order matters only because of the backup.

```bash
# 1. Where you are: vdev shape, free space, feature state, ashift
zpool status tank
zpool list -v tank
zpool get feature@raidz_expansion,ashift tank

# 2. The new disk must be at least as large as the smallest member
ls -l /dev/disk/by-id/ | grep -i <your-disk-model>

# 3. Enable the feature (skip if already enabled)
zpool set feature@raidz_expansion=enabled tank

# 4. Attach it to the vdev, not to the pool
zpool attach tank raidz1-0 /dev/disk/by-id/<new-disk>

# 5. Watch the reflow; the expand: line is the progress bar
zpool status tank
```

The manual is precise about the target: the new device "must be at least as large as the smallest existing disk in the vdev". It is equally precise about what happens during the copy — "data redundancy is maintained during and after the expansion", and "if a disk fails while the expansion is in progress, the expansion pauses until the health of the RAID-Z vdev is restored". A resize survives a reboot: the expansion resumes after export/import. What does not exist is a way to slow it down or stop it.

![Isometric illustration of white cubes flowing through a curved translucent chute from a row of five discs into a row of six, with a long amber glass tube alongside](/images/proxmox-ve-9-raidz-expansion-zpool-attach-3.jpg)

The output you are watching has its own line, separate from `scan:` (example shape, from the OpenZFS/FreeBSD documentation of the feature):

```
  pool: tank
 state: ONLINE
  scan: scrub repaired 0B in 06:14:36 with 0 errors on Sat Jul 11 04:31:19 2026
expand: expansion of raidz2-0 in progress since Sun Jul 11 09:42:12 2026
        1.83T / 5.36T copied at 186M/s, 34.14% done, 05:31:43 to go
config:

        NAME        STATE     READ WRITE CKSUM
        tank        ONLINE       0     0     0
          raidz2-0  ONLINE       0     0     0
            ...seven children...
```

When it finishes, the same line reports the completed pass (`expanded raidz2-0 copied 5.36T in 08:23:35, on …`), and a pool-wide scrub starts on its own to verify the blocks that were copied. Two reported oddities are worth knowing before you see them: a progress figure above 100% is a known accounting artefact when data was deleted mid-expansion ([#18103](https://github.com/openzfs/zfs/issues/18103)), and a pool that looks "stuck" at 100% is usually finishing the final metadata pass, not hung.

## You get one disk of capacity, not one disk of free space

This is where most "it only gave me half the space" threads come from. Fault tolerance does not change — a RAIDZ2 stays a RAIDZ2 — so a vdev of N disks with parity P holds (N−P)×S of usable space; attach one disk and it holds (N+1−P)×S. The raw gain is exactly one disk, and the parity share of the vdev drops.

| vdev | Usable before | Usable after one attach | Change in parity share |
| :--- | :--- | :--- | :--- |
| raidz1, 3 → 4 wide | 2S | 3S | 1/3 → 1/4 |
| raidz1, 4 → 5 wide | 3S | 4S | 1/4 → 1/5 |
| raidz2, 4 → 5 wide | 2S | 3S | 2/4 → 2/5 |
| raidz2, 6 → 7 wide | 4S | 5S | 2/6 → 2/7 |
| raidz3, 5 → 6 wide | 2S | 3S | 3/5 → 3/6 |

![Isometric illustration of a slab of amber glass data blocks beside a thin column of pale teal parity slices, with one more glossy disc sliding in at the end](/images/proxmox-ve-9-raidz-expansion-zpool-attach-4.jpg)

The catch is the word *new*. Blocks written before the expansion keep their old data-to-parity ratio, distributed across the wider vdev, and only blocks written afterwards use the wider ratio. The vdev's assumed parity ratio does not change either, so `zfs list`, `df` and `ls -s` can report slightly less free space than the arithmetic suggests. In a Proxmox forum thread from January 2026, a 4×8 TB RAIDZ2 pool that grew by two disks showed 24 TB instead of the expected 32 TB — one disk of raw capacity per attach, worth 3/5 then 4/6 of that disk in freshly writable space, with the rest still carrying pre-expansion parity. `autoexpand=on` and `zpool online -e` change nothing here; those two are for a disk that grew underneath ZFS, not for a vdev that gained a child.

Reclaiming the difference is a rewrite, and ZFS 2.3 added the tool for it: `zfs rewrite -W` walks files and rewrites blocks that are still laid out at the old width. On a 102 TB array in the same thread it recovered about 2 TB, roughly the 3–4% the geometry predicts, and it took a long time. It is optional, it is not a rebalance, and it should not run while an expansion is still in progress.

## The root pool: partitions and an ESP, not a whole disk

![Isometric illustration of a small white server cube with a thin green circuit card slotted into its top, a gold key leaning against it, and a row of glossy discs beside it](/images/proxmox-ve-9-raidz-expansion-zpool-attach-5.jpg)

A RAIDZ `rpool` is a supported installer choice — Proxmox lists RAIDZ-1/2/3 among the root filesystem options — and the installer lays out **three partitions per disk**: a 1 MB BIOS boot partition, a 512 MB ESP, and the remainder as partition 3 holding the ZFS member. So the attach target is `…-part3`, and a whole disk would both break the layout and leave the new disk unable to boot anything.

```bash
# 1. Give the new disk the same partition table as a current member
sgdisk -R /dev/sde /dev/sda
# 2. New GUIDs, so the tables are not twins
sgdisk -G /dev/sde
# 3. Expand the vdev with the ZFS partition, not the disk
zpool attach rpool raidz1-0 /dev/disk/by-id/<new-disk>-part3
# 4. Give the new ESP the same content as the others
proxmox-boot-tool format /dev/sde2
proxmox-boot-tool init /dev/sde2          # add "grub" if the host boots via GRUB
proxmox-boot-tool status
```

Steps 1–2 and 4 are the commands the Proxmox wiki gives for replacing a bootable device, applied to a new one; `init` adds the UUID to `/etc/kernel/proxmox-boot-uuids` and refreshes every configured ESP, so the next kernel update lands on both disks. Skip step 4 and the pool has a new member while the boot chain still has one disk — the expansion works and the redundancy you were buying does not.

Now the bootloader question, which decides whether this is allowed at all:

| How the host boots | `raidz_expansion` on `rpool` | Why |
| :--- | :--- | :--- |
| `proxmox-boot-tool` with synced ESPs (UEFI default, or legacy BIOS converted) | Fine | The kernel and initrd live on the FAT ESP; GRUB never parses the pool. Proxmox states this outright: with `proxmox-boot-tool` "you can use all optional features on your root pool" |
| Plain GRUB reading ZFS (pre-6.4 installs, or a manual setup) | **Do not** | GRUB 2.12's supported set (`compatibility.d/grub2-2.12`) contains no `raidz_expansion`. Activate it and the bootloader cannot identify the filesystem: `grub rescue>` |

`proxmox-boot-tool status` is the one command that answers this without guessing. If it lists configured ESPs, the pool's feature set is your business and not GRUB's.

## Rollback: what you can undo, and what you cannot

![Isometric illustration of pale steps rising to a closed translucent gate with a red padlock, and a single amber arrow pointing up the steps](/images/proxmox-ve-9-raidz-expansion-zpool-attach-6.jpg)

Everything about this operation is one-way, and the two safety nets people reach for do not apply.

| Intended safety net | Reality |
| :--- | :--- |
| `zpool checkpoint` before the attach | **Refused.** `zpool-checkpoint(8)` states a checkpoint "prohibits the following `zpool` subcommands: `remove`, `attach`, `detach`, `split`, and `reguid`" — discard it first and you have no checkpoint |
| `zpool detach` the new disk afterwards | Detach is a mirror operation; on a RAIDZ child it fails with `only applicable to mirror and replacing vdevs` |
| `zpool remove` the added vdev | Not possible while the pool contains a top-level RAIDZ |
| Boot an older PVE ISO to undo the feature | A PVE 8.4 host runs ZFS 2.2.3 and cannot import an `active` `raidz_expansion` pool, not even read-only |
| Restore a dataset snapshot | A pool feature is not a dataset property; a snapshot cannot deactivate it |
| `zpool upgrade` again to "downgrade" | There is no downgrade path; features cannot be disabled once enabled |

So the backup is not a formality here. `vzdump`/PBS for the guests, and for the pool's own datasets a `zfs snapshot` plus `zfs send` to another machine — the send stream is what lets you rebuild on a plain pool afterwards. Before attaching, also check that nothing else is holding the pool still: an in-progress scrub is fine, a checkpoint is not, and the new disk should be verifiably empty (`zpool labelclear` if it came from another system).

## Pitfalls that cost people a weekend

| Pitfall | Why it bites | What to do instead |
| :--- | :--- | :--- |
| `zpool add -f` instead of `zpool attach` | The refusal message invites `-f`, and `-f` disables the only check standing between you and a stripe | Attach the disk to the vdev name from `zpool status` |
| Attaching several disks at once | A RAIDZ vdev takes one disk per expansion, each finishing before the next | Attach, wait for the `expand:` line to complete, then repeat |
| Expecting one disk of free space | Old blocks keep the old parity ratio and the vdev's assumed ratio never changes | Plan capacity with (N−P)×S, and treat `zfs rewrite -W` as an optional cleanup |
| `zpool attach tank sdg` without the vdev name | Wrong argument shape; the command needs the vdev to know whether it is mirroring or widening | `zpool attach <pool> raidzN-0 <device>` |
| Using `autoexpand=on` or `zpool online -e` afterwards | Both are for a disk that changed size, not for a vdev that gained a child | Nothing to do; the capacity is already there |
| Adding a disk smaller than the smallest member | The expansion is refused or biased by the smallest child | Match or exceed the smallest disk in the vdev |
| Forgetting the ESP on a root disk | The pool is redundant, the boot chain is not | `proxmox-boot-tool format` + `init` + `status` |
| Running `zpool upgrade -a` "to get the feature" | Flips every supported feature on every pool, including root pools GRUB reads | `zpool set feature@raidz_expansion=enabled <pool>` |
| Waiting on `zpool attach -w` | Reported to fail the feature check on some option combinations, and it blocks your shell for hours | Start it bare and poll `zpool status` |
| Assuming the PVE GUI has an expand action | Proxmox documents the procedure as `zpool attach`; forum answers through 2025 note it is not in the interface | Use the CLI, then refresh the storage view |

## Frequently asked questions

### Does the expansion change how many disks can fail?

No. Parity is a property of the vdev, not of its width: a RAIDZ2 stays a RAIDZ2 after expanding from 4 to 5 or 6 disks. What changes is the parity share of each block — from 2/4 to 2/5 — which is why the extra capacity per attached disk is the full disk size while the fault tolerance is unchanged.

### Can I expand a vdev that is already degraded?

Fix the degraded state first. The manual says an expansion that is running pauses if a disk fails, and resumes once the vdev is healthy again; starting one on a vdev with a failed member means a long copy with fewer replicas than you designed for. Replace the failed disk, wait for the resilver, then expand.

### How long does it take?

It is a full read and rewrite of every allocated block in the vdev, so budget the time a scrub takes and add write bandwidth pressure. A 17.9 TB RAIDZ2 reflow ran at 171 M/s in one published trace, and Proxmox users report expansions of multi-terabyte pools taking a day or more. During the copy the pool stays online and redundancy holds; performance will be lower, and the automatic scrub at the end is one more full pass.

## Related fixes

- [Proxmox VE 9.3 rpool `zpool upgrade`: GRUB rescue after a ZFS feature upgrade](/blog/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue/) — the boot-chain half of the same feature flag, including `compatibility=grub2` and how to check which bootloader you actually have.
- [Proxmox VE 9 LXC + Docker `permission denied`](/blog/proxmox-lxc-docker-permission-denied/) — the other Proxmox VE 9 change that lands on existing hosts, and the error strings that tell them apart.
- [Immich Postgres 14 → 16/18/19 with the `-upgrade` tag](/blog/immich-postgres-major-upgrade-tag/) — the same discipline applied to data: identify the version boundary before crossing it.
