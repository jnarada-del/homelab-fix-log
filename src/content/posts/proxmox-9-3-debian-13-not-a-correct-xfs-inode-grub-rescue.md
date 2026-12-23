---
title: 'Proxmox 9.3 & Debian 13 "error: not a correct XFS inode" at grub rescue: Recreate i386-pc or Move /boot'
description: 'Fix "error: not a correct XFS inode" at grub rescue on Proxmox VE 9.3 and Debian 13 legacy BIOS XFS hosts: recreate i386-pc or move /boot to FAT.'
pubDate: 2026-12-23
updatedDate: 2026-12-23
category: "Proxmox"
tags:
  - proxmox
  - debian
  - grub
  - xfs
  - troubleshooting
testedVersion: "Proxmox VE 9.2 – 9.3 (GRUB 2.12-9+pmx4); Debian 13 Trixie (grub-common 2.12-9+deb13u4)"
heroImage: "/images/proxmox-9-3-debian-13-not-a-correct-xfs-inode-grub-rescue.jpg"
heroImageAlt: "Isometric illustration of a brushed silver server tower on a white plinth beside an open silver directory tray holding three mint-green glass cubes and one empty amber-outlined gap, with a slim silver reader arm halted at the gap by a tiny amber spark and a distant silver leaf tray on a dotted line"
faq:
  - q: "Why does GRUB say \"error: not a correct XFS inode\" when the XFS filesystem is healthy?"
    a: >-
      Because GRUB's directory iterator infers the number of directory data blocks from inode.size instead of walking the extent list, so a valid gap in a directory's logical data blocks (an unmapped block such as block #2 in Red Hat bug #2254370) is read anyway. grub_fshelp_read_file() fills the unmapped block with zeroes, grub_xfs_iterate_dir() parses those zeroes as directory entries pointing at inode 0, and grub_xfs_read_inode()'s magic check fails. The filesystem itself is fine: xfs_repair -n is clean and the Linux XFS driver reads the same files. Debian 13's grub-common 2.12-9+deb13u4 and Proxmox's 2.12-9+pmx4 lack the upstream fix 68dd65cfdaad08b1f8ec01b84949b0bf88bc0d8c (fs/xfs: Handle non-continuous data blocks in directory extents).
  - q: "Will running grub-install and update-grub again fix the error?"
    a: >-
      Not by themselves. Both commands complete successfully on an affected host, but they write new modules into the existing /boot/grub/i386-pc directory, which can still have a missing logical block. The verified fix is to move that directory aside first (mv /boot/grub/i386-pc /boot/grub/i386-pc.old), then run grub-install --target=i386-pc --recheck /dev/<disk>, update-grub and sync so the directory is recreated with contiguous logical data blocks. As of 2026-12-23 Debian bug #1156265 is a request to backport the upstream fix to Debian 13, and the Proxmox GRUB in forum thread #188012 reports 2.12-9+pmx4.
  - q: "What if grub-fstest reads every file fine in the Proxmox ISO rescue shell but the host still drops to grub rescue?"
    a: >-
      That is the separate case reported in Proxmox forum thread #188012: legacy-BIOS-only Supermicro boards, NVMe, LVM with an XFS root and no separate /boot, where grub-fstest read every /boot file from the PVE ISO rescue shell yet BIOS-mode GRUB still printed "error: not a correct XFS inode." on reboot. The reporter's unproven hypothesis is that /boot/grub sat far into the disk (roughly 38 to 80 GiB in) where BIOS-mode GRUB could not read reliably, and his workaround moves /boot onto the 512 MB FAT partition at the start of the disk. That path is only for legacy BIOS + LVM + XFS hosts and does not apply to UEFI or proxmox-boot-tool (ZFS root) systems.
sources:
  - title: "Debian Bug #1156265 — grub-common 2.12-9+deb13u4: Missing upstream XFS directory extent fix causes boot failures on Debian Trixie"
    url: "https://www.mail-archive.com/debian-bugs-dist@lists.debian.org/msg2137761.html"
  - title: "Proxmox Support Forum #188012 — 9.2 → 9.3 upgrade: \"error: not a correct XFS inode\" at grub rescue (legacy BIOS, LVM + XFS root) – workaround"
    url: "https://forum.proxmox.com/threads/9-2-%E2%86%92-9-3-upgrade-error-not-a-correct-xfs-inode-at-grub-rescue-legacy-bios-lvm-xfs-root-%E2%80%93-workaround.188012/"
  - title: "Red Hat Bugzilla #2254370 — GRUB2 Fails to boot off XFS Partition"
    url: "https://bugzilla.redhat.com/show_bug.cgi?id=2254370"
  - title: "GNU GRUB bug #66433 — \"error: not a correct XFS inode\" errors and slow boot"
    url: "https://www.mail-archive.com/bug-grub@gnu.org/msg17515.html"
draft: false
---

**Short answer:** On legacy BIOS (`i386-pc`) hosts that boot from an XFS `/boot` — the root LV or a separate `/boot` LV — GRUB 2.12-9+deb13u4 (Debian 13 Trixie) and 2.12-9+pmx4 (Proxmox VE 9.2–9.3) can stop at `Welcome to GRUB!`, print `error: not a correct XFS inode.` and fall to `grub rescue>`. The filesystem is not corrupt: XFS directory extents may contain a valid gap — an unmapped logical data block — and GRUB's directory iterator reads that block anyway because it infers the block count from `inode.size` instead of walking the extent list; the missing upstream fix is `fs/xfs: Handle non-continuous data blocks in directory extents` (Debian bug #1156265, Red Hat bug #2254370). Recreate `/boot/grub/i386-pc` so the directory has no gap (Path A), or, when `grub-fstest` reads cleanly from the PVE ISO rescue shell yet BIOS boot still fails (Proxmox forum #188012), move `/boot` onto a 512 MB FAT partition at the start of the disk (Path B).

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if the host boots in legacy BIOS mode (<code>[ -d /sys/firmware/efi ] &amp;&amp; echo UEFI || echo BIOS</code> prints <code>BIOS</code>), uses LVM with an XFS root or XFS <code>/boot</code> logical volume, and either just upgraded Proxmox VE 9.2 → 9.3 or restored a <code>vzdump</code> backup, then rebooted into <code>Welcome to GRUB!</code> / <code>error: not a correct XFS inode.</code> / <code>grub rescue&gt;</code>. The same failure is confirmed on Debian 13 Trixie (<code>grub-common</code>, <code>grub-pc</code>, <code>grub-pc-bin</code>, <code>grub2-common</code> all at <code>2.12-9+deb13u4</code>) and on Proxmox VE 9.3 (<code>2.12-9+pmx4</code>). <strong>Check before you reboot:</strong> if you upgraded to 9.3 and have not rebooted yet, run the <code>grub-fstest</code> loop below first — the failure is already present on a running host and the reboot is what exposes it. <strong>Unaffected:</strong> UEFI systems (<code>efi</code> GRUB has no <code>i386-pc</code> module directory), ZFS-root hosts using <code>proxmox-boot-tool</code>, and XFS directories whose logical data blocks are contiguous — physical fragmentation and a higher extent count on their own do not trigger it. <strong>Not this bug:</strong> the GRUB rescue after a <a href="/blog/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue/">zpool upgrade on a ZFS rpool</a> (ZFS pool features newer than GRUB), the <a href="/blog/proxmox-8-to-9-systemd-boot-meta-package-old-kernel/">systemd-boot meta-package that keeps booting the old 6.8 kernel</a> after a Proxmox VE 8 → 9 upgrade, and a <code>permission denied</code> from Docker in an unprivileged LXC (the <a href="/blog/proxmox-lxc-docker-permission-denied/">AppArmor post</a>). Each is a different row below.</p>
</div>

**Verified against Debian bug #1156265, Red Hat bug #2254370, GNU GRUB bug #66433 and Proxmox forum thread #188012 (2026-12-23):** Debian #1156265 was filed 2026-12-03 by N1 Support against `grub-common 2.12-9+deb13u4` (Debian 13.8, BIOS/i386-pc, Proxmox VE / QEMU-KVM, LVM with a dedicated XFS `/boot` LV) and asks for a backport of upstream commit `68dd65cfdaad08b1f8ec01b84949b0bf88bc0d8c` (`fs/xfs: Handle non-continuous data blocks in directory extents`, Jon DeVree); the regression comes from `07318ee7e` (`fs/xfs: Fix XFS directory extent parsing`). Red Hat bug #2254370 was reported 2023-12-13 by Shane Hart on Fedora 39 (`error: ../../grub-core/fs/xfs.c:541:not a correct XFS inode.`) and is `CLOSED ERRATA`; Jon DeVree's analysis in comment #57 gives the extent map and mechanism quoted below. GNU GRUB bug #66433 was filed 2024-11-12 by lunik1 on GRUB 2.12 with `/boot` on XFS in an MBR system. Proxmox forum thread #188012 was started by `cathode` on 2026-12-08 and covers the 9.2 → 9.3 upgrade case and its Path B workaround.

## Which row is your boot failure?

Find the exact symptom or check first. Path A and Path B are not interchangeable: row 1 is the directory-extent bug, rows 2–3 are the separate forum case where `grub-fstest` succeeds in the rescue shell.

| Symptom / Check | Boot layout | Likely cause | Fix path |
| :--- | :--- | :--- | :--- |
| `error: not a correct XFS inode.` at `grub rescue>`; `grub-fstest "$DEV" crc /grub/i386-pc/normal.mod` fails with `not a correct XFS inode.` while `/grub/grub.cfg`, the kernel and the initrd read fine; `xfs_repair -n` is clean | Legacy BIOS (`i386-pc`), LVM, XFS root or separate XFS `/boot` LV; Debian 13 `2.12-9+deb13u4` or Proxmox `2.12-9+pmx4` | Non-contiguous directory extents: a valid unmapped logical data block inside `/boot/grub/i386-pc` (Debian #1156265, BZ #2254370) | **Path A** — move the directory aside, reinstall `i386-pc`, `update-grub` |
| Same GRUB error on reboot, but inside the PVE ISO `Advanced Options → Rescue Boot` shell `grub-fstest` reads every `/boot` file fine, `dmesg` is clean, and `grub-install` changes nothing (disk boot code already `2.12-9+pmx4`) | Legacy BIOS-only board (no UEFI option), NVMe, LVM with XFS root and **no separate `/boot`**; `/boot/grub` sits roughly 38–80 GiB into the disk | Unproven: BIOS-mode GRUB cannot reliably read that far into the disk (forum #188012 — reporter's own hypothesis) | **Path B** — move `/boot` to the 512 MB FAT partition at the start of the disk |
| Path A done and `grub-fstest` now passes, but BIOS boot still drops to `grub rescue>` | Legacy BIOS, NVMe, LVM + XFS root, no separate `/boot` | Same class as row 2 — the directory fix alone does not reach those files | **Path B** |
| GRUB rescue after `zpool upgrade`, no XFS error string | BIOS or UEFI with a ZFS `rpool` booted by GRUB | ZFS pool feature enabled that this GRUB cannot parse | [Proxmox VE 9.3 rpool zpool upgrade GRUB rescue](/blog/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue/) |
| Upgrade 8 → 9 boots the old 6.8 kernel, no GRUB rescue | UEFI, ZFS root, `proxmox-boot-tool` / systemd-boot ESP | systemd-boot meta-package and ESP not refreshed | [systemd-boot meta-package old kernel](/blog/proxmox-8-to-9-systemd-boot-meta-package-old-kernel/) |

![Isometric illustration of four white dioramas in a two-by-two grid: an amber-cracked legacy boot gate blocking a silver disk, a neat mint-green row flowing through an open silver gate, a modern silver chip with a smooth mint channel, and a stack of silver platters with an open gate](/images/proxmox-9-3-debian-13-not-a-correct-xfs-inode-grub-rescue-1.jpg)

## What is actually failing: one unmapped directory block inside `/boot/grub/i386-pc`

XFS stores a directory's data as logical blocks referenced by an extent list. Those data blocks do **not** have to be continuous — XFS may legitimately leave a logical block unmapped. On the affected hosts the directory inode for `/boot/grub/i386-pc` has four extents where three are real data blocks and one logical block is missing. From Debian bug #1156265 (first affected VM, inode 655456, `core.magic = 0x494e`, `core.version = 3`, `core.format = 2 (extents)`, `core.nextents = 4`, `core.size = 16384`, `core.nblocks = 4`):

    data offset 0        startblock 81930 (2/16394) count 1 flag 0
    data offset 2        startblock 81950 (2/16414) count 1 flag 0
    data offset 3        startblock 82787 (2/17251) count 1 flag 0
    data offset 8388608  startblock 81948 (2/16412) count 1 flag 0

The missing logical data block is at offset 1. A second affected VM had offsets 0, 1, 3 and 8388608 — offset 2 missing. The `8388608` entry is not a data block: it is XFS leaf information that GRUB's parser ignores. An unaffected Debian Trixie VM on the same GRUB version had offsets 0, 1, 2, 3 and 8388608: physically fragmented, more extents, no gaps — and every module read fine.

Why a gap breaks GRUB: `grub_xfs_iterate_dir()` in `grub-core/fs/xfs.c` reads each logical directory block through `grub_xfs_read_file()`, checks the byte count, and then parses the block as directory entries **without first checking its magic number** (Debian #1156265 source analysis). For an unmapped block, `grub_fshelp_read_file()` in `grub-core/fs/fshelp.c` fills the buffer with zeroes, so the zeroed block looks like a directory entry referencing inode 0, and `grub_xfs_read_inode()` fails its magic check with `not a correct XFS inode.`.

Jon DeVree's root-cause comment in Red Hat bug #2254370 (comment #57, 2024-01-21) describes the same iterator behaviour from the other side: GRUB's directory code "doesn't parse this extent list, it actually infers the number of data blocks from the inode.size field", which includes unmapped blocks such as block #2 but excludes leaf blocks like #8388608. `xfs_db` on the Fedora image showed:

    u3.bmx[0-3] = [startoff,startblock,blockcount,extentflag]
    0:[0,8461707,1,0]
    1:[1,8498650,1,0]
    2:[3,9638708,1,0]
    3:[8388608,8461706,1,0]

    xfs_db> dblock 2
    file data block is unmapped

The original XFS parser skipped the unmapped block as a side effect of its attempt to incorrectly read leaf information from the end of the data block; when the leaf-parsing bug was fixed, the only code that had been skipping unmapped blocks was removed. The upstream fix `68dd65cfdaad08b1f8ec01b84949b0bf88bc0d8c` handles non-continuous data blocks in directory extents. Debian #1156265 reports that commit is absent from both the Debian patch series and the patched `xfs.c` in `2.12-9+deb13u4`. Debian does carry three later patches — `fs-xfs-Fix-grub_xfs_iterate_dir-return-value-in-case-of-f.patch`, `fs-xfs-Propagate-incorrect-inode-error-from-grub_xfs_read.patch` and `fs-xfs-Handle-root-inode-read-failure-in-grub_xfs_mount.patch` — and the error-propagation one makes the missing-extent regression more disruptive by preserving the error and stopping directory iteration once `grub_errno` is set.

Two details from the reports are easy to miss. First, `grub-install` and `update-grub` both complete **successfully** on an affected host despite the problem, "leaving the system potentially unbootable" (Debian #1156265), and reinstalling the latest Trixie GRUB over the existing installation does not resolve it. Second, in the Debian report the failure was first noticed after a VM was restored from a Proxmox `vzdump` backup, but the same failure was already present on the original running VM — the backup and restore merely exposed it.

### The forum case is a different, unproven mechanism

In Proxmox forum thread #188012 the reporter could not reproduce the directory-level failure from the rescue shell: from the PVE ISO `Rescue Boot`, GRUB's own `grub-fstest` read every `/boot` file fine and `dmesg` was clean. His evidence was positional — kernels and initrds sat near the start of the root LV, while `/boot/grub`, `grub.cfg` and the GRUB modules sat roughly 38 to 80 GiB into the disk on the three nodes, because they had been rewritten over the years. He wrote: "I haven't proven this, it's just what the evidence points at." His workaround (Path B below) makes GRUB read only from the 512 MB FAT partition at the very start of the disk. Treat that explanation as a hypothesis; the Debian #1156265 / Red Hat #2254370 directory-extent mechanism is the confirmed one.

![Isometric illustration of a brushed silver directory tray with four block positions: three mint-green glass cubes and an empty amber-outlined gap holding a faint wireframe ghost cube, with a slim silver robot arm touching the ghost cube and a small silver leaf plate at the far end](/images/proxmox-9-3-debian-13-not-a-correct-xfs-inode-grub-rescue-2.jpg)

## Step 1: Confirm the boot mode and reproduce the directory failure

Run these on the host, or from a root shell in the PVE ISO rescue environment. The first block establishes that the boot path is legacy BIOS `i386-pc`, not UEFI.

```bash
# 1. Legacy BIOS or UEFI? The i386-pc GRUB directory only exists on the BIOS path
[ -d /sys/firmware/efi ] && echo UEFI || echo BIOS
```

If this prints `UEFI`, this article does not apply: UEFI GRUB is `x86_64-efi` and has no `/boot/grub/i386-pc` module directory. If it prints `BIOS`, continue.

```bash
# 2. Point grub-fstest at the filesystem that holds /boot
DEV=$(findmnt -n -o SOURCE --mountpoint /boot)

# 3. List the directory tree step by step
grub-fstest "$DEV" ls /
grub-fstest "$DEV" ls /grub/
grub-fstest "$DEV" ls /grub/i386-pc/

# 4. Try reading the config and two i386-pc modules
grub-fstest "$DEV" crc /grub/grub.cfg
grub-fstest "$DEV" crc /grub/i386-pc/normal.mod
grub-fstest "$DEV" crc /grub/i386-pc/linux.mod
```

What Debian #1156265 saw on an affected VM: `/` and `/grub/` list correctly, **listing `/grub/i386-pc/` returns no entries**, `grub.cfg` reads fine, and the modules fail with:

    grub-fstest: error: cannot open `/grub/i386-pc/normal.mod': not a correct XFS inode.
    grub-fstest: error: cannot open `/grub/i386-pc/linux.mod': not a correct XFS inode.

The kernel and initrd are readable through `grub-fstest`, and the Linux XFS driver reads every file normally. That combination — XFS healthy, Linux happy, the `i386-pc` directory unreadable only through GRUB — is the signature.

```bash
# 5. Read the whole i386-pc module directory through grub-fstest
for f in /boot/grub/i386-pc/*.mod; do
    grub-fstest "$DEV" crc "${f#/boot}" >/dev/null || echo "FAILED: $f"
done
```

Every line starting with `FAILED:` is a module GRUB will not be able to load at boot.

```bash
# 6. Inspect the directory inode's extent list with xfs_db (read-only)
INO=$(ls -di /boot/grub/i386-pc | awk '{print $1}')
xfs_db -r -c "inode $INO" -c "print core" -c "bmap" "$DEV"
```

Look at the `data offset` values. A gap such as offsets `0, 2, 3` with the leaf at `8388608` (offset 1 missing), or offsets `0, 1, 3, 8388608` (offset 2 missing), is the failure. Do not count `8388608` — that is leaf information, not a data block.

```bash
# 7. Rule out real filesystem corruption (read-only; best run on an unmounted device)
xfs_repair -n "$DEV"
```

The Debian report's offline `xfs_repair -n` on an affected filesystem reported no filesystem corruption. If it does report damage, stop and treat that as a filesystem problem instead.

![Isometric illustration of a large pale mint-green glass magnifier ring hovering over a row of six brushed silver module cubes on a white plinth, five glowing mint-green and one amber-tinted with a crack](/images/proxmox-9-3-debian-13-not-a-correct-xfs-inode-grub-rescue-3.jpg)

## Path A: recreate `/boot/grub/i386-pc` (keep XFS `/boot`)

This is the minimal change and the workaround confirmed in both Debian bug #1156265 and Red Hat bug #2254370: make the directory a fresh one so its logical data blocks have no gap, then write new BIOS GRUB modules into it. The Debian reporter used it successfully on multiple affected VMs.

```bash
# 1. Keep the current module directory as the rollback copy
mv /boot/grub/i386-pc /boot/grub/i386-pc.old

# 2. Reinstall the BIOS GRUB core image and populate the new i386-pc directory
grub-install --target=i386-pc --recheck /dev/<disk>

# 3. Regenerate grub.cfg against the new directory
update-grub

# 4. Flush writes before rebooting
sync
```

Replace `/dev/<disk>` with the disk that holds the BIOS boot code — the one `debconf-show grub-pc` or your install notes name (the Debian report used `/dev/sda`). Pass the whole disk, not a partition, for the `i386-pc` target.

The fresh directory on the Debian reporter's VM had `core.nextents = 3`, `core.size = 8192`, `core.nblocks = 3`, with data offsets `0`, `1` and the leaf `8388608` — contiguous, no gap. Re-run the `grub-fstest` module loop from Step 1 to confirm:

```bash
# 5. Confirm every module now reads through grub-fstest
for f in /boot/grub/i386-pc/*.mod; do
    grub-fstest "$DEV" crc "${f#/boot}" >/dev/null || echo "FAILED: $f"
done
```

If the loop still reports failures on a mounted `/boot`, unmount and remount it once and run the loop again. Debian #1156265 notes that in some cases an unmount/remount of `/boot` was additionally required before `grub-fstest` consistently reported successful reads, which the reporter suspected was a separate metadata-cache effect of reading a mounted block device directly.

### Rollback for Path A

The old directory is untouched until you delete it. To go back:

```bash
# Restore the previous i386-pc directory
mv /boot/grub/i386-pc /boot/grub/i386-pc.new
mv /boot/grub/i386-pc.old /boot/grub/i386-pc
sync
```

Keep `i386-pc.old` until the host has booted cleanly at least once; remove it afterwards with `rm -rf /boot/grub/i386-pc.old`.

![Isometric illustration of a white plinth with a silver cabinet: a small robot arm lifts an old amber-tinted cracked directory crate with a broken seal while a fresh mint-green glass crate holding three neat blocks slides into the slot under a silver stamp tool](/images/proxmox-9-3-debian-13-not-a-correct-xfs-inode-grub-rescue-4.jpg)

## Path B: move `/boot` to the 512 MB FAT partition at the start of the disk

Use this only after Path A has not fixed the boot, or when your host matches the Proxmox forum #188012 profile: a legacy-BIOS-only board, NVMe, LVM with an XFS root and no separate `/boot`, where `grub-fstest` reads every file fine from the PVE ISO rescue shell yet BIOS-mode GRUB still stops at `error: not a correct XFS inode.`. Moving `/boot` to a small FAT partition at the front of the disk makes GRUB read only from the start of the disk; the kernel mounts the XFS root itself afterwards.

**Do not apply this** on a UEFI host (`[ -d /sys/firmware/efi ]` succeeds) or a `proxmox-boot-tool` / ZFS-root setup — the forum's own heads-up lists both. Check the numbers before starting: the FAT partition is 512 MB and each kernel is about 90 MB, so budget for three kernels and watch `df -h /boot`.

Boot the Proxmox VE ISO, choose **Advanced Options → Rescue Boot**, and run the following from the installed system after setting the disk variables for your host (`DISK=/dev/nvme0n1`, `FAT=${DISK}p2`, `BIOSGRUB=${DISK}p1`, `BYID=/dev/disk/by-id/<your boot disk>` — `debconf-show grub-pc` shows the boot disk):

```bash
# 1. Set the disk, FAT partition, BIOS boot partition and by-id path for your host
DISK=/dev/nvme0n1
FAT=${DISK}p2
BIOSGRUB=${DISK}p1
BYID=/dev/disk/by-id/<your boot disk>   # see: debconf-show grub-pc

# 2. Back up the boot code, fstab and current grub directory first
mkdir -p /root/fatboot && cd /root/fatboot
dd if=$DISK of=mbr.bin bs=512 count=1
dd if=$BIOSGRUB of=biosgrub.bin
cp /etc/fstab fstab.before
tar -C /boot -cpf boot-grub.tar grub

# 3. Mount the FAT partition and copy up to three kernels, their initrds, and grub
mount $FAT /mnt
cd /boot
for v in 7.0.14-32-pve 7.0.14-28-pve <a known good kernel>; do
  for f in vmlinuz-$v initrd.img-$v config-$v System.map-$v; do
    cp --no-preserve=all $f /mnt/$f && cmp $f /mnt/$f
  done
done
cp -r --no-preserve=all grub /mnt/
cp --no-preserve=all memtest86+* /mnt/
umount /mnt

# 4. Make the FAT partition /boot
echo "UUID=$(blkid -s UUID -o value $FAT) /boot vfat defaults,umask=0022,quiet,nofail 0 2" >> /etc/fstab
mount /boot
grub-probe -t fs /boot        # should say: fat

# 5. Reinstall BIOS GRUB and regenerate grub.cfg
grub-install --target=i386-pc $BYID
update-grub

# 6. Make sure kernel updates still work on the new /boot
update-initramfs -u -k 7.0.14-32-pve
update-grub
```

Notes on the block: list the kernels actually present (`ls /boot/vmlinuz-*`) and replace the three version names in step 3; if there is no `memtest86+*` file on the host, skip that `cp` or it will error before you reach step 4. In the forum thread all three nodes booted from disk after this, rejoined the cluster, and kernel updates landed on the FAT `/boot` automatically.

### Rollback for Path B

The backups from step 2 are the rollback: put `fstab.before` back, unmount `/boot`, and restore the saved boot code.

```bash
# 1. Put the original fstab back and unmount the FAT /boot
cp /root/fatboot/fstab.before /etc/fstab
umount /boot

# 2. Restore the saved MBR and BIOS boot partition code
dd if=/root/fatboot/mbr.bin of=$DISK bs=512 count=1
dd if=/root/fatboot/biosgrub.bin of=$BIOSGRUB

# 3. Flush writes
sync
```

The original XFS `/boot` directory still holds the copied-from `grub/` directory; after restoring the old fstab, verify it is intact from a rescue shell before rebooting.

![Isometric illustration of a silver disk platter on a white plinth with a small mint-green partition block at its leading edge, a robot arm carrying tiny silver kernel cubes and a module crate from an amber-lit inner region toward the front, and a small silver boot gate](/images/proxmox-9-3-debian-13-not-a-correct-xfs-inode-grub-rescue-5.jpg)

## Ten pitfalls that waste an evening

| Pitfall | What it looks like | Why it misleads | Do this instead |
| :--- | :--- | :--- | :--- |
| Re-running `grub-install` and `update-grub` over the existing directory | Both commands finish with no error, but the reboot still hits `error: not a correct XFS inode.` | New modules go into the same `/boot/grub/i386-pc` directory and its extent gap remains (Debian #1156265: both complete successfully despite the problem) | Move the directory aside first — Path A step 1 |
| Treating it as filesystem corruption | Expecting `xfs_repair` to fix the boot | `xfs_repair -n` is clean and Linux reads the files; the directory has a valid hole that GRUB's iterator mishandles | Diagnose with `grub-fstest`, not `xfs_repair` |
| Stopping at `grub-fstest ls /grub/` | `/` and `/grub/` list correctly, so "GRUB can read XFS" | The unreadable directory is `/grub/i386-pc/`: its listing returns no entries while modules fail with `not a correct XFS inode.` | Run the module `crc` loop over `/grub/i386-pc/*.mod` |
| Testing only while `/boot` is mounted | `grub-fstest` fails inconsistently after a fix | Debian #1156265: unmounting and remounting `/boot` was sometimes required before `grub-fstest` consistently reported successful reads | `umount /boot && mount /boot`, then rerun the loop |
| Blaming physical fragmentation or extent count | `xfs_db` shows more extents than expected | An unaffected VM had 5 extents and no gap and read fine; the trigger is the missing logical data block | Check the `data offset` values for gaps, not `nextents` |
| Counting offset `8388608` as a data block | Misreading the map as "offset 3 missing before 8388608" | `8388608` is XFS leaf information, which GRUB's parser ignores and which does not count toward data blocks | Only offsets `0, 1, 2, …` are logical data blocks |
| Applying Path B on a UEFI or ZFS-root host | Copying `/boot` to FAT on a machine with an `efi` directory or `proxmox-boot-tool` | Forum #188012 explicitly limits the workaround to legacy BIOS and excludes `proxmox-boot-tool` (ZFS root) setups | Run `[ -d /sys/firmware/efi ] && echo UEFI || echo BIOS` first; stop if UEFI |
| Filling the 512 MB FAT `/boot` | Copying every kernel until the partition runs out | Each kernel is about 90 MB on a 512 MB partition; the forum keeps three kernels | Copy at most three known-good kernels and watch `df -h /boot` |
| Skipping `update-initramfs` and `update-grub` after Path B | Kernels copied, then a kernel update fails to boot | The FAT `/boot` must have matching initrds and a regenerated `grub.cfg`; the forum's last steps are `update-initramfs -u -k <ver>` then `update-grub` | Run both steps and confirm `grub-probe -t fs /boot` prints `fat` |
| First reboot after the 9.2 → 9.3 upgrade without testing | Upgrading and scheduling a reboot later | The failure is already present on the running host (Debian #1156265); the forum author fixed two un-rebooted nodes before they hit it | Run the `grub-fstest` loop before the first reboot after the upgrade |

## Verified clean state

Before you reboot and walk away, run the checks that match the path you took:

```bash
# 1. Every i386-pc module is readable through GRUB's own XFS reader
for f in /boot/grub/i386-pc/*.mod; do
    grub-fstest "$DEV" crc "${f#/boot}" >/dev/null || echo "FAILED: $f"
done

# 2. Directory extents have no gap (after Path A)
INO=$(ls -di /boot/grub/i386-pc | awk '{print $1}')
xfs_db -r -c "inode $INO" -c "print core" -c "bmap" "$DEV"

# 3. After Path B: /boot is the FAT partition and grub.cfg sees the kernels
grub-probe -t fs /boot
df -h /boot
ls /boot/vmlinuz-* /boot/initrd.img-*
```

No `FAILED:` lines, contiguous `data offset` values (plus the `8388608` leaf), a `fat` result from `grub-probe -t fs /boot` after Path B, and free space for at least one more kernel on the FAT partition is the state to confirm before a reboot. The Debian report ends on the warning that matters most for production: the failure stays undetected during normal operation and can wait until the next reboot or a disaster-recovery restore to show itself.

![Isometric illustration of a brushed silver server tower on a white plinth with a warm mint-green glow, four pristine mint-green glass directory cubes flowing through an open silver gate into a mint-lit boot channel, and a small mint partition holding three silver kernel cubes beside a disk platter](/images/proxmox-9-3-debian-13-not-a-correct-xfs-inode-grub-rescue-6.jpg)

## FAQ

**Why does GRUB say "error: not a correct XFS inode" when the XFS filesystem is healthy?**
Because GRUB's directory iterator infers the number of directory data blocks from `inode.size` instead of walking the extent list, so a valid gap in a directory's logical data blocks (an unmapped block such as block #2 in Red Hat bug #2254370) is read anyway. `grub_fshelp_read_file()` fills the unmapped block with zeroes, `grub_xfs_iterate_dir()` parses those zeroes as directory entries pointing at inode 0, and `grub_xfs_read_inode()`'s magic check fails. The filesystem itself is fine: `xfs_repair -n` is clean and the Linux XFS driver reads the same files. Debian 13's `grub-common 2.12-9+deb13u4` and Proxmox's `2.12-9+pmx4` lack the upstream fix `68dd65cfdaad08b1f8ec01b84949b0bf88bc0d8c` (`fs/xfs: Handle non-continuous data blocks in directory extents`).

**Will running grub-install and update-grub again fix the error?**
Not by themselves. Both commands complete successfully on an affected host, but they write new modules into the existing `/boot/grub/i386-pc` directory, which can still have a missing logical block. The verified fix is to move that directory aside first (`mv /boot/grub/i386-pc /boot/grub/i386-pc.old`), then run `grub-install --target=i386-pc --recheck /dev/<disk>`, `update-grub` and `sync` so the directory is recreated with contiguous logical data blocks. As of 2026-12-23 Debian bug #1156265 is a request to backport the upstream fix to Debian 13, and the Proxmox GRUB in forum thread #188012 reports `2.12-9+pmx4`.

**What if grub-fstest reads every file fine in the Proxmox ISO rescue shell but the host still drops to grub rescue?**
That is the separate case reported in Proxmox forum thread #188012: legacy-BIOS-only Supermicro boards, NVMe, LVM with an XFS root and no separate `/boot`, where `grub-fstest` read every `/boot` file from the PVE ISO rescue shell yet BIOS-mode GRUB still printed `error: not a correct XFS inode.` on reboot. The reporter's unproven hypothesis is that `/boot/grub` sat far into the disk (roughly 38 to 80 GiB in) where BIOS-mode GRUB could not read reliably, and his workaround moves `/boot` onto the 512 MB FAT partition at the start of the disk. That path is only for legacy BIOS + LVM + XFS hosts and does not apply to UEFI or `proxmox-boot-tool` (ZFS root) systems.

## Sources

- Debian Bug #1156265 — grub-common 2.12-9+deb13u4: Missing upstream XFS directory extent fix causes boot failures on Debian Trixie: https://www.mail-archive.com/debian-bugs-dist@lists.debian.org/msg2137761.html
- Proxmox Support Forum #188012 — 9.2 → 9.3 upgrade: "error: not a correct XFS inode" at grub rescue (legacy BIOS, LVM + XFS root) – workaround: https://forum.proxmox.com/threads/9-2-%E2%86%92-9-3-upgrade-error-not-a-correct-xfs-inode-at-grub-rescue-legacy-bios-lvm-xfs-root-%E2%80%93-workaround.188012/
- Red Hat Bugzilla #2254370 — GRUB2 Fails to boot off XFS Partition: https://bugzilla.redhat.com/show_bug.cgi?id=2254370
- GNU GRUB bug #66433 — "error: not a correct XFS inode" errors and slow boot: https://www.mail-archive.com/bug-grub@gnu.org/msg17515.html

## Related fixes

- [Proxmox category](/categories/proxmox/) — Proxmox VE 9 upgrade, bootloader and troubleshooting posts.
- [Proxmox VE 9.3 rpool "zpool upgrade": GRUB rescue After a ZFS Feature Upgrade](/blog/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue/) — the ZFS-root GRUB rescue case, a different cause from this XFS inode error.
- [Proxmox VE 8 to 9 "systemd-boot meta-package installed": Remove It, Then Fix the ESP Still Booting 6.8](/blog/proxmox-8-to-9-systemd-boot-meta-package-old-kernel/) — the UEFI/systemd-boot path after the 8 → 9 upgrade.
- [Proxmox VE 9 LXC + Docker "permission denied": Match the Error String Before You Disable AppArmor](/blog/proxmox-lxc-docker-permission-denied/) — another Proxmox 9 upgrade issue, but inside an unprivileged container.
