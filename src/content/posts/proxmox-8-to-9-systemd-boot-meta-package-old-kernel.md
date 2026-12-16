---
title: 'Proxmox VE 8 to 9 "systemd-boot meta-package installed": Remove It, Then Fix the ESP Still Booting 6.8'
description: 'pve8to9 FAILs on the systemd-boot meta-package, then Proxmox VE 9 boots kernel 6.8. What the warning means, how to test the ESP, and how to repair it.'
pubDate: 2026-12-17
updatedDate: 2026-12-16
category: "Proxmox"
tags:
  - proxmox
  - systemd-boot
  - zfs
  - bootloader
  - upgrade
testedVersion: "Proxmox VE 8.4 – 9.3 (kernel 6.8.12 – 7.0 default, 7.3 opt-in); systemd 252.39-1~deb12u2 – 257.13-1~deb13u1; proxmox-kernel-helper proxmox-boot-tool; pve8to9 (pve-manager stable-8 / 9.x)"
heroImage: "/images/proxmox-8-to-9-systemd-boot-meta-package-old-kernel.jpg"
heroImageAlt: "Isometric illustration of a server chassis on a platform with a thin boot-partition slab beside it, one dark package cube lifted away along a dashed mint path and a second slab linked by a lane with a single amber break"
faq:
  - q: "Is it safe to remove systemd-boot on a Proxmox host that boots with systemd-boot (ZFS on root, UEFI, Secure Boot off)?"
    a: >-
      Yes, as long as you remove the meta-package only. On Debian Trixie systemd-boot is an integration package whose description says "Installing systemd-boot will configure and install it in the ESP"; Proxmox does not use it, because proxmox-boot-tool owns the ESP on those hosts. What proxmox-boot-tool needs is bootctl and the EFI binaries, which live in systemd-boot-tools and systemd-boot-efi, and those stay installed. Check before you touch anything: command -v bootctl and ls /usr/lib/systemd/boot/efi. The one case where the wiki says to keep the meta-package is a system where you set up systemd-boot yourself instead of proxmox-boot-tool.
  - q: "Why does Proxmox VE 9 still boot kernel 6.8.12 after a successful upgrade?"
    a: >-
      Because the kernel on the ESP was never replaced, not because the upgrade failed. proxmox-boot-tool copies kernels to the ESP by filesystem UUID taken from /etc/kernel/proxmox-boot-uuids; if that UUID does not resolve, or the partition is not actually vfat, the sync step prints a warning during the dist-upgrade and skips the copy. The new kernel is installed in /boot and appears in proxmox-boot-tool kernel list, while proxmox-boot-tool status still lists only the old versions on the ESP. Compare those two outputs plus uname -r, then repair the ESP and refresh before rebooting again.
  - q: "pve8to9 --full shows the systemd-boot FAIL before I have changed anything. Should I just remove the package and upgrade?"
    a: >-
      No. Before the dist-upgrade, a healthy systemd-boot host does not get this FAIL: the check reads proxmox-boot-tool status, and when an ESP reports "configured with: uefi (versions: ...)" it logs SKIP with "not yet upgraded, systemd-boot still needed for bootctl" and returns. Seeing FAIL at that point means proxmox-boot-tool status printed no ESP line at all, so the tool has no ESP it can resolve - the same condition that will leave you on the old kernel after the upgrade. Repair the ESP first, confirm status lists the current kernel versions, and only then run the upgrade.
sources:
  - title: "Proxmox VE Wiki — Upgrade from 8 to 9 (Systemd-boot meta-package changes the bootloader configuration automatically and should be uninstalled)"
    url: "https://pve.proxmox.com/wiki/Upgrade_from_8_to_9"
  - title: "Proxmox VE Wiki — Host Bootloader (proxmox-boot-tool, systemd-boot, Determine which Bootloader is Used)"
    url: "https://pve.proxmox.com/wiki/Host_Bootloader"
  - title: "pve-manager — PVE/CLI/pve8to9.pm (check_bootloader)"
    url: "https://git.proxmox.com/?p=pve-manager.git;a=blob_plain;f=PVE/CLI/pve8to9.pm;hb=HEAD"
  - title: "proxmox-kernel-helper — src/bin/proxmox-boot-tool and src/proxmox-boot/zz-proxmox-boot"
    url: "https://git.proxmox.com/?p=proxmox-kernel-helper.git;a=tree;hb=HEAD"
  - title: "Proxmox Support Forum 181956 — [SOLVED] Advice needed: upgrade PVE 8 to 9 using systemd-boot with ZFS rpool, UEFI, no Secure Boot"
    url: "https://forum.proxmox.com/threads/advice-needed-upgrade-pve-8-to-9-using-systemd-boot-with-zfs-rpool-uefi-and-no-secure-boot.181956/"
  - title: "Proxmox Support Forum 185532 — [SOLVED] After upgrade to PVE 9 one node stuck on Loading initial ramdisk"
    url: "https://forum.proxmox.com/threads/after-upgrade-to-pve9-one-node-stuck-on-loading-initial-ramdisk.185532/"
  - title: "Proxmox Support Forum 186950 — [PVE 9] Clean up remnants of old, uninstalled kernels in /boot"
    url: "https://forum.proxmox.com/threads/pve-9-how-to-clean-up-remnants-of-old-uninstalled-kernels-in-boot-initramfs-throwing-warnings-when-updated.186950/"
  - title: "Proxmox Support Forum 180354 — Proxmox server not booting kernel 6.17.9 (ESP list with a stale UUID)"
    url: "https://forum.proxmox.com/threads/proxmox-server-not-booting-kernel-6-17-9.180354/"
draft: false
---

**Short answer:** The `FAIL: systemd-boot meta-package installed` line is about a package that owns the ESP behind Proxmox's back, not about your bootloader being systemd-boot — on ZFS on root with UEFI and Secure Boot off, `systemd-boot` stays your bootloader and `proxmox-boot-tool` stays the thing that writes to the ESP. Removing the meta-package is the documented step and it does not break boot, as long as `systemd-boot-tools` and `systemd-boot-efi` remain installed. The old 6.8.12 kernel you land on after the upgrade is a separate failure: `proxmox-boot-tool` skipped the ESP sync, most often because the ESP has no vfat filesystem UUID (it shows up as `data`), so the new kernel sits in `/boot` and never reaches the partition the firmware boots from.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if the node has ZFS on root and boots through the ESP — UEFI, Secure Boot off, installed from a Proxmox VE 8.1 to 8.4 ISO — and <code>pve8to9</code> prints this FAIL. <strong>Already broken, quietly:</strong> if the same FAIL appears <em>before</em> you have run the Trixie dist-upgrade, or if <code>proxmox-boot-tool status</code> prints nothing but "System currently booted with uefi", your ESP has not been syncing for a while and PVE 8 was probably booting an older kernel than the one installed. <strong>Not this problem:</strong> a legacy-BIOS host gets only <code>WARN: systemd-boot package installed on legacy-boot system is not necessary</code> and cannot be affected by it; a UEFI host with root on LVM or ext4 boots GRUB and its <code>root=</code> comes from <code>/etc/default/grub</code>; and <code>Loading initial ramdisk</code> that never finishes is a kernel-command-line problem, not a package or ESP one.</p>
</div>

**Verified against 2026-12-16:** Proxmox VE 8 → 9 upgrade wiki (section "Systemd-boot meta-package changes the bootloader configuration automatically and should be uninstalled"), the Host Bootloader wiki, `PVE/CLI/pve8to9.pm` on both `stable-8` and `master`, `proxmox-boot-tool` and `zz-proxmox-boot` from proxmox-kernel-helper, Debian packaging for `systemd-boot` in trixie (`257.13-1~deb13u1`) and bookworm (`252.39-1~deb12u2`), the Roadmap entries for 9.0 (2025-08-05, kernel 6.14.8-2), 9.1 (2025-11-19, 6.17.2-1), 9.2 (2026-05-21, 7.0) and 9.3 (2026-11-25, 7.0 default with 7.3 opt-in), plus Proxmox forum threads 181956, 185532, 186950 and 180354.

## Two different failures wear one warning

Start with what the check actually does, because the message is misleading by design. In `pve8to9.pm` the test is a single `-f` on a documentation file, not an inspection of what your firmware boots:

```perl
my $sd_boot_installed = -f "/usr/share/doc/systemd-boot/changelog.Debian.gz";
...
if ($sd_boot_installed) {
    log_fail(
        "systemd-boot meta-package installed. This will cause problems on upgrades of other"
            . " boot-related packages. Remove 'systemd-boot' See"
            . " https://pve.proxmox.com/wiki/Upgrade_from_8_to_9#sd-boot-warning for more information."
    );
    $boot_ok = 0;
}
```

So "installed" means "the meta-package's doc directory exists". That is why the answer to "but I *do* boot systemd-boot" is: both statements are true, and they are about different layers.

The wiki explains the split that arrived with Trixie:

> With Debian Trixie the `systemd-boot` package got split up a bit further into `systemd-boot-efi` (containing the EFI-binary used for booting), `systemd-boot-tools` (containing `bootctl`) and the `systemd-boot` meta-package (containing hooks which run upon upgrades of itself and other packages and install systemd-boot as bootloader).

and then the reason PVE wants it gone:

> As Proxmox Systems usually use `systemd-boot` for booting only in some configurations (ZFS on root and UEFI booted without secure boot), which are managed by `proxmox-boot-tool`, the meta-package `systemd-boot` should be removed. The package was automatically shipped for systems installed from the PVE 8.1 to PVE 8.4 ISOs, as it contained `bootctl` in bookworm.

That last sentence is checkable in the packages themselves. Bookworm's `systemd-boot` `252.39-1~deb12u2` installs `/usr/bin/bootctl` and a `../extra/kernel etc/` set — which is why every 8.1–8.4 ISO install carries it whether or not it boots with it. Trixie's `systemd-boot` `257.13-1~deb13u1` describes itself as "simple UEFI boot manager - integration and services", depends on `systemd-boot-tools` and `systemd-boot-efi` (or the signed variant), and states plainly: "Installing systemd-boot will configure and install it in the ESP."

| Package (trixie) | What it puts on disk | Who uses it on Proxmox |
| :--- | :--- | :--- |
| `systemd-boot-efi` | `/usr/lib/systemd/boot/efi/…` — the binary that gets copied to the ESP | `proxmox-boot-tool init`/`reinit`; keep it |
| `systemd-boot-tools` | `/usr/bin/bootctl` | `proxmox-boot-tool init`/`reinit`; keep it |
| `systemd-boot` | kernel and initramfs hooks (Debian ships them via `extra/kernel`), `systemd-boot-update.service`, and an ESP install on configure | Nothing on a PVE host that uses `proxmox-boot-tool`; remove it |

Now the conflict becomes concrete. `proxmox-boot-tool` does not merely coexist with those hooks, it disables them by name — the function is `disable_systemd_boot_hook()` in `zz-proxmox-boot`, and it rewrites exactly three files with a marker:

```
/etc/initramfs/post-update.d/systemd-boot
/etc/kernel/postinst.d/zz-systemd-boot
/etc/kernel/postrm.d/zz-systemd-boot
```

Two systems writing boot entries for the same kernel on the same partition is the "problems on upgrades of other boot-related packages" the warning promises: every kernel install, initramfs rebuild or systemd package update is a moment when the meta-package's hook can install or update sd-boot in the ESP, re-create an EFI entry, and touch `loader/loader.conf` — the same files `proxmox-boot-tool` writes from `proxmox-*` entries. Remove the package and only one owner remains.

![Isometric illustration of a thin package slab with two hook prongs hanging over a lower slab holding a row of kernel blocks, the dashed link between them interrupted by amber](/images/proxmox-8-to-9-systemd-boot-meta-package-old-kernel-1.jpg)

## The timing of the FAIL is the diagnostic

Here is the part almost nobody quotes, and it is what tells you whether you have a packaging task or a broken boot chain. The check runs `proxmox-boot-tool status` and, on a host that has not been upgraded yet, it looks for one specific pattern before it ever reaches the FAIL:

```perl
if (-f "/etc/kernel/proxmox-boot-uuids") {
    if (!$upgraded) {
        my $sd_boot_used = 0;
        # runs: proxmox-boot-tool status
        if ($line =~ m#configured with:.* (uefi|systemd-boot) \(versions:#) { $sd_boot_used = 1; }
        if ($sd_boot_used) {
            log_skip("not yet upgraded, systemd-boot still needed for bootctl");
            return;
        }
    }
}
```

`$upgraded` is set in `check_pve_packages` when `proxmox-ve` reports a major version above 8, so the same script changes its verdict exactly at the moment the packages become 9.x. The consequences:

| Output | When it appears | What it means | What to do |
| :--- | :--- | :--- | :--- |
| `SKIP: not yet upgraded, systemd-boot still needed for bootctl` | Before the dist-upgrade, ESP resolvable | Normal. The check is waiting for Trixie, where `bootctl` moves to `systemd-boot-tools` | Nothing yet; run `pve8to9` again after `apt dist-upgrade` |
| `FAIL: systemd-boot meta-package installed…` **before** the dist-upgrade | PVE 8.4, systemd-boot host | `proxmox-boot-tool status` printed no `configured with:` line, so the tool has no ESP to sync — a boot-chain fault that already exists | Fix the ESP first (next sections), then upgrade |
| `FAIL: systemd-boot meta-package installed…` **after** the dist-upgrade, before reboot | Any 8.1–8.4 ISO install | Expected. The meta-package now only owns hooks that fight `proxmox-boot-tool` | `apt remove systemd-boot`, keep `-tools` and `-efi`, rerun `pve8to9` |
| `WARN: systemd-boot package installed on legacy-boot system is not necessary, consider removing it` | Legacy BIOS | The package is a leftover; the host boots GRUB from the BIOS Boot partition | Removing is cosmetic; not a boot risk either way |

The check has other branches worth knowing, because they explain warnings you may see instead: with no `/etc/kernel/proxmox-boot-uuids` at all it falls into the GRUB branch and warns when `/boot/efi` is not mounted or when `grub-efi-amd64` is missing, and on a legacy-BIOS host it returns before any of that.

The forum case that motivated this article is the middle row. A node on PVE 8.4.17, ZFS on root, UEFI, Secure Boot off, ran `pve8to9 --full` and got the FAIL with this alongside it:

```text
~# proxmox-boot-tool status
Re-executing '/usr/sbin/proxmox-boot-tool' in new private mount namespace..
System currently booted with uefi
```

No ESP line. That is not how a healthy `proxmox-boot-tool` host looks — the tool prints one line per configured ESP, and the checklist's regex is written against exactly that line. The package was removed, the upgrade completed, and the reboot came up as Proxmox VE 9 on **6.8.12**, the kernel the ESP still had. The pve8to9 FAIL and the old kernel were the same symptom, one layer apart.

![Isometric illustration of a boot card slot in a host chassis holding one lit entry card while a second card lies aside, linked by an amber dotted path](/images/proxmox-8-to-9-systemd-boot-meta-package-old-kernel-2.jpg)

## What `proxmox-boot-tool` actually trusts

Everything about "the new kernel never got applied" follows from one design decision: `proxmox-boot-tool` addresses ESPs by **filesystem UUID**, not by device path, not by PARTUUID.

```sh
ESP_LIST="/etc/kernel/proxmox-boot-uuids"      # one vfat UUID per line
```

`init` refuses to register a partition that fails any of three tests — partition type must be the EFI System Partition GUID `c12a7328-f81f-11d2-ba4b-00a0c93ec93b`, filesystem must be `vfat`, and a filesystem UUID must exist ("has no UUID set, required for mounting"). It then writes that UUID into the list file.

The sync path re-checks the same thing on every kernel install, in `update_esp_func()`:

```sh
if ! (echo "${curr_uuid}" | grep -qE '[0-9a-fA-F]{4}-[0-9a-fA-F]{4}'); then
    warn "WARN: ${curr_uuid} read from ${ESP_LIST} does not look like a VFAT-UUID - skipping"
    return
fi
path="/dev/disk/by-uuid/$curr_uuid"
if [ ! -e "${path}" ]; then
    warn "WARN: ${path} does not exist - clean '${ESP_LIST}'! - skipping"
    return
fi
```

Read that literally: an entry that is a PARTUUID, a stale UUID from a replaced disk, or a UUID of a partition that is now formatted as something else all end in the same place — `return`, no copy, no failure, no exit code that stops `apt`. The kernel packages install fine. The ESP keeps whatever entries it had. On the next boot systemd-boot loads the highest `proxmox-*.conf` **that is actually on the ESP**, which is why "successful upgrade, old kernel" is a coherent state.

When it does copy, the layout is fixed and worth knowing for manual checks:

```text
ESP /loader/loader.conf                 ->  timeout 3 / default proxmox-*
ESP /loader/entries/proxmox-<ver>.conf  ->  title, version, options, linux, initrd
ESP /EFI/proxmox/<ver>/vmlinuz-<ver>
ESP /EFI/proxmox/<ver>/initrd.img-<ver>
```

The `options` line comes from `/etc/kernel/cmdline` if it exists, otherwise from `/proc/cmdline` with `initrd=` stripped — and if `/etc/kernel/cmdline` exists without any `root=`, the hook exits 1 with `No root= parameter in /etc/kernel/cmdline found!`. That detail decides the `Loading initial ramdisk` case further down.

Two more behaviours to keep in mind, because they explain entries that look "missing":

- **Which kernels get copied** is not "all installed kernels". The list is the running kernel, the kernel being installed, the two latest installed kernels, the latest kernel of the second-to-last series, anything in `/etc/kernel/proxmox-boot-manual-kernels`, and a pinned kernel. `proxmox-boot-tool kernel list` prints that set; it is not a list of packages.
- **`status` succeeds even when it prints nothing.** If `/etc/kernel/proxmox-boot-uuids` exists, `status` exits 0 whether or not any entry resolves; it only exits 2 when the file itself is missing. Scripts and checklists that trust the exit code learn nothing.

![Isometric illustration of a thin partition plate whose socket is missing its metal collar, a cable end hovering beside it with amber glow](/images/proxmox-8-to-9-systemd-boot-meta-package-old-kernel-3.jpg)

## Seven checks that separate the two failures

Run these on the PVE 8.4 host before the upgrade. Every step ends with the reading that matters, so the output decides the next action instead of a forum guess.

```bash
# 1. Which bootloader does the firmware actually start?
efibootmgr -v
# File(\EFI\systemd\systemd-bootx64.efi)  -> systemd-boot on the ESP
# File(\EFI\proxmox\grubx64.efi)          -> GRUB on the ESP (LVM/ext4 root)
# "EFI variables are not supported"        -> legacy BIOS, GRUB
```

```bash
# 2. Does proxmox-boot-tool have a usable ESP? This is the decisive one.
proxmox-boot-tool status
# GOOD: 1234-ABCD is configured with: uefi (versions: 6.8.12-20-pve, ...)
# BROKEN: only "System currently booted with uefi" -> the list does not resolve
# BROKEN: "WARN: /dev/disk/by-uuid/... does not exist - clean ... - skipping" -> stale entry
```

```bash
# 3. What is in the list, and does it match a real vfat UUID?
cat /etc/kernel/proxmox-boot-uuids
lsblk -o NAME,FSTYPE,LABEL,UUID,PARTUUID /dev/<disk>
# Compare the UUID column (not PARTUUID) of the 512 MB partition with the file.
# An empty FSTYPE/UUID column is the failure mode: nothing for the tool to mount.
```

```bash
# 4. Is the partition even a filesystem?
file -s /dev/<esp-partition>
# "/dev/nvme2n1p2: data"  -> not vfat; proxmox-boot-tool has been skipping it
```

```bash
# 5. Old kernel running while newer ones are installed?
uname -r ; proxmox-boot-tool kernel list
# A newer version in the list but not in status = the ESP copy never happened.
```

```bash
# 6. The checklist, read with the table above
pve8to9 --full | grep -iE "bootloader|systemd-boot|kernel"
```

```bash
# 7. The two packages you must not lose on a systemd-boot host
command -v bootctl ; ls /usr/lib/systemd/boot/efi
# Both must answer before you remove the meta-package or format anything.
```

Step 2 is the one that pays. In the forum case, `bootctl status` had already said `Couldn't find EFI system partition. It is recommended to mount it to /boot or /efi.` — and `file -s` returned `data` for a partition that was supposed to be the ESP. The partition carried a PARTUUID only, the filesystem was never vfat, and the tool had been skipping it since long before PVE 9: the host was booting 6.8.12-2-pve while 6.8.12-18 and 6.8.12-20 were installed.

There is a second shape of the same bug, and it is the harder one to see. In forum thread 180354 a node upgraded from 8 to 9 on a ZFS mirror ran `apt dist-upgrade`, got 6.17.9-1, rebooted, and came back on 6.17.4-2. Pinning the new kernel changed nothing, and `status` showed why the picture was not clean:

```text
558A-C9B1 is configured with: uefi (versions: 6.14.11-5-pve, 6.17.4-2-pve, 6.17.9-1-pve)
WARN: /dev/disk/by-uuid/CBC1-2780 does not exist - clean '/etc/kernel/proxmox-boot-uuids'! - skipping
```

One ESP is current and even carries the new kernel; the other entry in the list points at a UUID that no longer exists. When that happens the useful question is not "why is the new kernel missing" — it is on the disk the tool can see — but "which partition does the firmware actually boot from". `efibootmgr -v` answers it: the active entry names `HD(<n>,GPT,<PARTUUID>,…)`, and if that PARTUUID belongs to the ESP whose UUID is no longer in the list, every refresh lands on the wrong disk while the boot entry keeps reading the stale one. Compare the PARTUUID in the EFI entry against `lsblk -o NAME,PARTUUID,UUID` for each disk's ESP before you reformat anything; the fix is to either point the EFI entry at the synced ESP, or bring the stale one back into the list with `proxmox-boot-tool init`.

## Repairing the ESP, in the order that keeps the host bootable

On a ZFS-on-root host the ESP holds the bootloader binary, the kernels and the initrds. `format` wipes it, and there is a window where the partition is empty, so the order is not optional and you should not reboot in the middle of it.

```bash
# 0. Preconditions. If either fails, install the package before you format anything.
command -v bootctl                        # else: apt install systemd-boot-tools
ls /usr/lib/systemd/boot/efi              # else: apt install systemd-boot-efi

# 1. Snapshot what you are about to destroy, if you have room
mkdir -p /root/esp-backup && mount /dev/<esp-partition> /root/esp-backup && \
  tar -C /root/esp-backup -czf /root/esp-backup-$(date +%F).tgz . ; umount /root/esp-backup

# 2. Format as ESP + vfat (sets the partition type GUID too)
proxmox-boot-tool format /dev/<esp-partition>
# add --force only if it reports a filesystem on the partition
```

```bash
# 3. Install the bootloader and register the UUID, then copy the kernels
proxmox-boot-tool init /dev/<esp-partition>
# Writes the new vfat UUID into /etc/kernel/proxmox-boot-uuids and runs a refresh.
```

```bash
# 4. Prove the result before rebooting
proxmox-boot-tool status
# expect: <vfat-UUID> is configured with: uefi (versions: 6.8.12-20-pve, ...)
proxmox-boot-tool kernel list
# the versions in status must be the ones you expect to boot
```

```bash
# 5. Reboot, verify the kernel, and only then start the upgrade
uname -r            # must be the newest 6.8 kernel you had installed
pveversion
```

On a mirrored rpool the installer created an ESP on every disk, so repeat steps 2–4 for each and confirm `proxmox-boot-uuids` has one line per ESP; the whole point of the mechanism is that the second disk boots when the first one is gone.

Two cautions that come from the tool's own code rather than from folklore. `format` refuses a mounted partition (`'$1' is mounted on '$MOUNTPOINT' - exiting`), so unmount `/boot/efi` first on hosts that mount it. And `--force` is only about an existing filesystem: if the partition currently reads as `data`, `format` proceeds without it, which is exactly the case that needs the repair. Repair the ESP **before** running the Trixie dist-upgrade: doing it after means a broken boot chain and a half-upgraded system at the same time, and the 9.x kernel you would want to fall back to is the one that never got copied.

![Isometric illustration of a thin plate being formatted, a plug reconnected with a mint collar, and kernel blocks sliding into slots on the plate](/images/proxmox-8-to-9-systemd-boot-meta-package-old-kernel-4.jpg)

## After the upgrade: is the new kernel the one running?

The 8 → 9 guide is explicit that the reboot is part of the upgrade, not a formality: "you should reboot even if you already used the 6.14 kernel previously, through the opt-in package on Proxmox VE 8. This is required to guarantee the best compatibility with the rest of the system". So a host that survives the dist-upgrade but comes back on 6.8 has not finished the job, and `pve8to9` says so in its own words:

```text
WARN: a suitable kernel (proxmox-kernel-6.14) is installed, but an unsuitable (6.8.12-2-pve) is booted, missing reboot?!
```

That line comes from `check_pve_packages`; it is printed when a PVE 9 kernel meta-package is installed and the running kernel is still a 6.8 one. Treat it as "the ESP did not get the new entry", not as "reboot again and hope": another reboot on the same ESP boots the same entry.

```bash
# 1. What the ESP has vs what the system has vs what is running
proxmox-boot-tool status ; proxmox-boot-tool kernel list ; uname -r

# 2. Force a sync and read the warnings it prints
proxmox-boot-tool refresh
# "No /etc/kernel/proxmox-boot-uuids found, skipping ESP sync."        -> no ESP registered at all
# "... does not exist - clean '/etc/kernel/proxmox-boot-uuids'! - skipping" -> stale UUID
# "WARN: ... does not look like a VFAT-UUID - skipping"                -> PARTUUID or junk in the file
```

```bash
# 3. Read the partition list a second time and compare UUID with PARTUUID
blkid /dev/<esp-partition>
# UUID="1234-ABCD" TYPE="vfat"          -> usable
# no UUID= at all, TYPE unset or data   -> back to the repair section
```

```bash
# 4. If the ESP is fine and you simply want the previous kernel for now
proxmox-boot-tool kernel pin 6.17.13-21-pve   # an ABI that is installed on this host
proxmox-boot-tool refresh
# remove it as soon as the reason is gone: proxmox-boot-tool kernel unpin && proxmox-boot-tool refresh
```

Pinning is for hardware or driver regressions (the 9.x kernel matrix below is where those live), not for an ESP that is not syncing — pinning a kernel that is not on the ESP does nothing useful, and the tool will refuse a version with no `/boot/vmlinuz-<ver>`.

| Proxmox VE | Released | Default kernel | ZFS | What a boot problem here usually is |
| :--- | :--- | :--- | :--- | :--- |
| 8.4 (last 8.x) | — | 6.8.x (`6.8.12-*`) | pre-2.3 | ESP not shown in `proxmox-boot-tool status`; the 8.1–8.4 ISO's `systemd-boot` package present |
| 9.0 | 2025-08-05 | 6.14.8-2 | 2.3.3 | First Trixie boot: meta-package now owns hooks, remove it |
| 9.1 | 2025-11-19 | 6.17.2-1 | 2.3.4 | Kernel-change regressions (Dell PowerEdge, LINSTOR/DRBD per the roadmap) rather than bootloader |
| 9.2 | 2026-05-21 | 7.0 | 2.4 | 7.0 as new default; memtest86+ added as a `proxmox-boot-tool` boot entry |
| 9.3 | 2026-11-25 | 7.0 default, 7.3 opt-in | 2.4 | Same boot chain; the package rules do not change again |

## "Loading initial ramdisk" that never finishes

A different sentence for a different fault, and it lands on GRUB hosts most often. In forum thread 185532 a node upgraded to 9.2 stopped at `Loading initial ramdisk` on every kernel, 7.0.14-8 and 6.8.12-39 alike, while `proxmox-boot-tool refresh` answered:

```text
(No /etc/kernel/proxmox-boot-uuids found, skipping ESP sync.)
```

That parenthesised line is the tool telling you it is not managing this host at all — GRUB is. The cause turned out to sit in `/etc/default/grub`, left over from an earlier installation on hardware without a BOSS card:

```text
GRUB_CMDLINE_LINUX="root=ZFS=rpool/ROOT/pve-1 boot=zfs"
```

On a host whose root is LVM, that line tells the kernel to switch root to a ZFS dataset that does not exist, so the initramfs never hands over. The fix is to delete the stale parameters, run `update-grub`, and check the generated entry names a device that exists:

```bash
# 1. What GRUB will pass to the kernel
grep -E "^GRUB_CMDLINE_LINUX" /etc/default/grub /etc/default/grub.d/*.cfg 2>/dev/null
# 2. Regenerate and read the result
update-grub
grep -m1 -E "^[[:space:]]*linux" /boot/grub/grub.cfg
```

The mirror image applies to systemd-boot hosts: `/etc/default/grub` is not read there at all, and the command line lives in one line in `/etc/kernel/cmdline`, applied by `proxmox-boot-tool refresh`. Editing GRUB files on a systemd-boot host changes nothing, which is its own trap when a forum answer tells you to add a parameter.

![Isometric illustration of kernel blocks queued behind a chute, one older block stuck in a groove while newer blocks stack up behind it](/images/proxmox-8-to-9-systemd-boot-meta-package-old-kernel-5.jpg)

## Clean up old kernels with the package manager, not `rm`

Once the host boots the new kernel, the leftover 6.5/6.8/6.14 trees become noise that shows up as `update-initramfs` warnings:

```text
W: missing /lib/modules/6.14.11-9-pve
depmod: FATAL: could not search modules: No such file or directory
```

Those come from `/boot` holding `initrd.img-*`/`vmlinuz-*` files whose kernel packages were removed or were never fully installed. Deleting files lowers the warning count and leaves dpkg inconsistent; purge the packages instead, after checking what dpkg owns:

```bash
# 1. Confirm you are running the kernel you want to keep
uname -r

# 2. Which packages own the files in /boot
for f in /boot/vmlinuz-*; do dpkg -S "$f"; done

# 3. Ask apt to purge the old kernel packages; read the plan before answering
apt purge proxmox-kernel-6.8 proxmox-kernel-6.8.12-13-pve-signed
# proxmox-ve, proxmox-default-kernel and the running kernel must NOT be in the removal list

# 4. Re-sync and confirm
proxmox-boot-tool refresh ; proxmox-boot-tool kernel list ; proxmox-boot-tool status
```

`pve8to9` will offer the meta-package part of this itself after a successful upgrade, in a line like `Found outdated kernel meta-packages, taking up extra space on boot partitions.` followed by an `apt remove pve-kernel-6.x …` command. Leftovers also hide in `ls /lib/modules`, `/var/lib/initramfs-tools`, and in `dpkg -l | grep '^rc'` (removed but not purged, which is the `rc systemd-boot` state some hosts show after the upgrade).

## Rollback

- **The supported way back is a restore.** Proxmox does not support downgrading 9.x to 8.x; a `vzdump`/PBS backup plus a copy of `/etc/pve`, `/etc/network/interfaces`, `/etc/kernel/cmdline` and `/etc/default/grub` is what lets you rebuild. Do this before the dist-upgrade, not after the first failed boot.
- **A root-dataset snapshot is a real but blunt rollback.** The forum reporter went back to PVE 8.4.17 on 6.8.12 by resetting `rpool` to a pre-upgrade snapshot. Know what that costs: it reverts the whole root dataset, including changes to `/etc/pve` state written after the snapshot, and the ESP still physically carries the 9.x kernel directories until the next refresh prunes them. Roll the dataset back only after confirming that a 6.8 entry is still on the ESP.
- **An ESP repair is not a rollback.** Reformatting and re-initialising the ESP changes nothing about installed packages; if you did it after a partial upgrade, the system is still PVE 9 and still needs the new kernel copied.
- **Keep an ISO that matches the installed version.** For a 9.x host that means the 9.x ISO — an 8.x rescue environment cannot import a pool that has already been upgraded, and its kernel would not manage the newer userland well enough to repair it comfortably.

![Isometric illustration of server blocks on a platform connected by two solid mint lanes, with a crated backup being carried back along a curved arrow](/images/proxmox-8-to-9-systemd-boot-meta-package-old-kernel-6.jpg)

## Traps worth naming

| Attempt | Result |
| :--- | :--- |
| Reading the FAIL as "systemd-boot is my bootloader, so I must keep the package" | The warning is about the Trixie integration package owning the ESP; your bootloader is the binary already on the ESP, driven by `proxmox-boot-tool` |
| Removing the meta-package and assuming the old-kernel boot is fixed | Only the hook conflict is gone; the ESP sync is a separate mechanism with its own state |
| `apt autoremove` right after removing `systemd-boot` | Can take `systemd-boot-tools` with it; `proxmox-boot-tool init`/`reinit` then stops with `E: bootctl is not available - make sure systemd-boot-tools is installed` |
| Rebooting between `proxmox-boot-tool format` and `init` | The ESP is empty at that moment; nothing will boot |
| Putting a PARTUUID or `/dev/disk/by-partuuid/…` into `/etc/kernel/proxmox-boot-uuids` by hand | Looks plausible, resolves to nothing; the sync warns and skips |
| Treating `proxmox-boot-tool status` exit code 0 as "ESPs are fine" | It exits 0 whenever the list file exists, even when no entry prints |
| Adding a kernel parameter to `/etc/default/grub` on a systemd-boot host | That file is ignored; `/etc/kernel/cmdline` plus `proxmox-boot-tool refresh` is the path |
| Deleting `/boot/vmlinuz-*` or `/lib/modules/*` to clean warnings | Breaks dpkg ownership and keeps `update-initramfs` noisy; purge the packages |
| Formatting the ESP while it is mounted at `/boot/efi` | `format` refuses it; unmount first on hosts that mount it |
| Expecting `apt dist-upgrade` to stop when the ESP copy fails | The hook warns and returns; apt completes, and the failure only appears at the next boot |

## Frequently asked questions

### Is it safe to remove `systemd-boot` on a host that boots with systemd-boot?

Yes — remove the meta-package, keep the two it depends on. The wiki's own wording is that the meta-package "is safe to remove unless you manually installed it and are using `systemd-boot` as a bootloader", and the one case where you keep it is a system you set up with sd-boot yourself instead of `proxmox-boot-tool`. On a normal ZFS-on-root PVE host, `bootctl` comes from `systemd-boot-tools` and the bootloader binary that gets copied to the ESP comes from `systemd-boot-efi`; those two are what `init` and `reinit` need. Confirm with `command -v bootctl` and `ls /usr/lib/systemd/boot/efi` before and after the removal.

### Why does PVE 9 still boot 6.8.12 when the new kernel is installed?

Because the ESP was never updated, and systemd-boot can only boot what is on it. `proxmox-boot-tool` copies kernels to ESPs listed in `/etc/kernel/proxmox-boot-uuids` by filesystem UUID; a UUID that is missing, stale, or belongs to a partition formatted as something other than vfat is skipped with a warning during the kernel install. The new kernel then lives in `/boot`, shows in `proxmox-boot-tool kernel list`, and never reaches the partition. `proxmox-boot-tool status` is where you see it: the versions after `uefi (versions: …)` are the ones physically on the ESP.

### Can I just leave the `systemd-boot` package installed and upgrade?

You can, and nothing will break immediately; you are only leaving two owners of the same ESP. The problem the check predicts shows up later, when a kernel or systemd package upgrade runs the meta-package's hooks next to `proxmox-boot-tool`'s and one of them rewrites entries or `loader.conf` the other just wrote. If you want to keep it, at least know that `proxmox-boot-tool` has been disabling the upstream hooks at `/etc/kernel/postinst.d/zz-systemd-boot`, `/etc/kernel/postrm.d/zz-systemd-boot` and `/etc/initramfs/post-update.d/systemd-boot`, so a package update that reinstates them is the moment to re-check.

## Related fixes

- [Proxmox category](/categories/proxmox/) — boot, storage and upgrade problems on Proxmox VE, grouped.
- [Proxmox VE 9.3 rpool "zpool upgrade": GRUB rescue after a ZFS feature upgrade](/blog/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue/) — the other way a 9.x upgrade loses boot: pool features instead of ESP contents.
- [Proxmox VE 9 RAIDZ expansion with `zpool attach`](/blog/proxmox-ve-9-raidz-expansion-zpool-attach/) — the same bootloader split (GRUB vs `proxmox-boot-tool`) deciding whether a pool feature is safe.
- [i226-V ASPM warning on Proxmox hosts](/blog/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control/) — when a kernel message looks like a boot problem and is really a firmware hand-off.
