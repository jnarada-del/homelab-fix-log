---
title: 'Proxmox VE 9 Intel iGPU and i915-sriov-dkms: Fix Missing renderD128, max_vfs Ignored, and Code 43'
description: 'Proxmox VE 9 Intel iGPU shows no /dev/dri/renderD128, ignores max_vfs, or fails Windows VMs with Code 43. Fix cmdline, headers, and DKMS release.'
pubDate: 2026-12-20
updatedDate: 2026-12-20
category: "Proxmox"
tags:
  - proxmox
  - intel-igpu
  - i915-sriov-dkms
  - gpu-passthrough
  - n100
testedVersion: "Proxmox VE 9.0 – 9.1 (kernel 6.14 / opt-in 6.17); i915-sriov-dkms 2025.12.10.2 (kernel 6.12–6.18) & 2026.11.26 (kernel 6.18–7.3)"
heroImage: "/images/proxmox-ve-9-intel-igpu-i915-sriov-dkms-renderd128-max-vfs.jpg"
heroImageAlt: "Isometric illustration of a silver server tower with a glowing mint-green graphics chip splitting into a fan of translucent mint cubes flowing to small silver boxes, with one amber gateway blocking a channel"
faq:
  - q: "Why is /dev/dri/renderD128 missing on Proxmox VE 9 even though lspci lists i915?"
    a: >-
      A leftover nomodeset on the kernel command line tells the kernel to skip modesetting drivers, so i915 or xe never binds to 00:02.0. In lspci -k -s 00:02.0, "Kernel modules: i915, xe" is only the list of modules the kernel could load; when no "Kernel driver in use:" line appears and lsmod | grep i915 prints nothing, the driver is not loaded, and /dev/dri holds only a card0 node from simpledrm or nothing at all. Remove nomodeset from the boot command line — /etc/default/grub for GRUB (then update-grub && update-initramfs -u) or /etc/kernel/cmdline for ZFS systemd-boot (then proxmox-boot-tool refresh) — and reboot. Check the result with cat /proc/cmdline and ls -la /dev/dri.
  - q: "i915 says unknown parameter 'max_vfs' ignored and driver does not support SR-IOV configuration via sysfs. What broke?"
    a: >-
      The running kernel loaded the stock in-tree i915 module instead of the DKMS build, and the stock module has no SR-IOV parameters. This happens after a Proxmox VE 9 kernel update (for example 6.14 to the opt-in 6.17.2-1-pve) when the matching headers — proxmox-default-headers or proxmox-headers-$(uname -r) — are not installed, so DKMS never built a module for the new kernel. Check dkms status (the module shows "added" but not built for the running kernel) and modinfo i915 | grep -E 'filename|version|srcversion' (the filename points to /kernel/drivers/gpu/drm/i915/i915.ko instead of /lib/modules/$(uname -r)/updates/dkms/i915.ko). Install proxmox-default-headers, run dkms autoinstall and update-initramfs -u -k all (plus proxmox-boot-tool refresh on systemd-boot), and reboot. Also match the release to the kernel: 2026.11.26 needs kernel 6.18.x–7.3.x, while kernel 6.12–6.18 (Proxmox 6.14 and 6.17) needs 2025.12.10.2.
  - q: "Why do Windows VMs show Code 43 on a passed-through Intel VF after the 2026.09.16 / 2025.12.10.1 update?"
    a: >-
      Since 2026.09.16 and 2025.12.10.1, the CCS engine (Compute Command Streamer) is disabled by default on Xe_LP platforms — Tiger Lake, Alder Lake and Raptor Lake, which includes the N100 and N150 — following upstream commit 78b8d6d05ad0a58da0375bbfd744e58a61a69ac0 (issue #498). Windows graphics drivers initialize CCS and fail with Code 43 when it is missing. Add i915.xelp_enable_ccs=1 (or xe.xelp_enable_ccs=1 when you use the xe driver) to the host kernel command line, then reboot; guests running drivers older than those releases need the same host parameter. Also pass only a VF (00:02.1–00:02.7) to a VM — passing the PF 00:02.0 crashes all other VFs. If you use direct PF passthrough on Proxmox VE 9 and hit aw-bits 48 > host aw-bits 39, remove viommu from the VM.
sources:
  - title: "strongtz/i915-sriov-dkms — README (required kernels, kernel parameters, Xe_LP CCS notice, VF/PF passthrough)"
    url: "https://github.com/strongtz/i915-sriov-dkms"
  - title: "i915-sriov-dkms release 2026.11.26 (kernel 6.18.x ~ 7.3.x)"
    url: "https://github.com/strongtz/i915-sriov-dkms/releases/tag/2026.11.26"
  - title: "i915-sriov-dkms release 2025.12.10.2 (kernel 6.12.x ~ 6.18.x, maintenance branch)"
    url: "https://github.com/strongtz/i915-sriov-dkms/releases/tag/2025.12.10.2"
  - title: "i915-sriov-dkms — docs/install-pve-host.md (Proxmox host install, sysfsutils, uninstall)"
    url: "https://github.com/strongtz/i915-sriov-dkms/blob/master/docs/install-pve-host.md"
  - title: "strongtz/i915-sriov-dkms#340 — PVE 9.0.5 with Linux 6.14.8-2-pve, unknown parameter 'max_vfs' ignored, driver does not support SR-IOV configuration via sysfs"
    url: "https://github.com/strongtz/i915-sriov-dkms/issues/340"
  - title: "strongtz/i915-sriov-dkms#384 — SR-IOV does not work on the new 6.17 PVE kernel"
    url: "https://github.com/strongtz/i915-sriov-dkms/issues/384"
  - title: "strongtz/i915-sriov-dkms#403 — Proxmox PVE Kernel Header Install (modinfo filename check)"
    url: "https://github.com/strongtz/i915-sriov-dkms/issues/403"
draft: false
---

**Short answer:** On Proxmox VE 9 the Intel iGPU failures fall into four different layers, and the string in front of you names the layer. A missing `/dev/dri/renderD128` with an empty `lsmod | grep i915` is a leftover `nomodeset` on the kernel command line — the kernel never binds `i915` or `xe`. `i915: unknown parameter 'max_vfs' ignored` plus `driver does not support SR-IOV configuration via sysfs` means a Proxmox kernel update (6.14 → opt-in 6.17) ran without matching headers, so DKMS did not rebuild and the stock in-tree `i915` loaded instead. VFs that never appear while both drivers are present mean the `i915`/`xe` parameter set is incomplete or mixed. And a Windows guest that shows **Code 43** after 2026.09.16 / 2025.12.10.1 is the CCS default change on Xe_LP (N100, N150, 12th–14th gen) — fix it with `i915.xelp_enable_ccs=1` on the host. Match the DKMS release to the kernel first: **2026.11.26 is for kernel 6.18–7.3**, while Proxmox VE 9's **6.12–6.18 (6.14 default and 6.17 opt-in) needs 2025.12.10.2**.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if you run Proxmox VE 9 on an Intel iGPU (N100/N150 mini PC or 12th–14th gen desktop) and one of these is true: you pass <code>/dev/dri/renderD128</code> into an LXC (Plex, Jellyfin, Frigate, Immich) and the node is missing or the container cannot open it; <code>lspci -k -s 00:02.0</code> lists <code>Kernel modules: i915, xe</code> but no <code>Kernel driver in use:</code> line; <code>dmesg</code> says <code>i915: unknown parameter 'max_vfs' ignored</code> and <code>driver does not support SR-IOV configuration via sysfs</code>; <code>sriov_numvfs</code> produces no VFs under <code>00:02.1</code>–<code>00:02.7</code>; or your Windows VM on a passed-through VF shows <code>Code 43</code>. <strong>Also exposed, silently:</strong> anyone who upgraded Proxmox VE 9 and got a new kernel without <code>proxmox-default-headers</code> (the DKMS module is not built for the new kernel, so the stock module takes over), anyone who uses <code>xe</code> without <code>xe.force_probe=&lt;device_id&gt;</code> or leaves both drivers un-blacklisted, anyone who creates VFs by hand without <code>/etc/sysfs.conf</code> (they vanish on reboot), and anyone with UEFI Secure Boot on, which blocks the unsigned out-of-tree DKMS module. <strong>Not this problem:</strong> a Proxmox 8→9 upgrade that boots the old kernel because of the meta package (see the <a href="/blog/proxmox-8-to-9-systemd-boot-meta-package-old-kernel/">systemd-boot meta package post</a>), <code>permission denied</code> from Docker inside an unprivileged LXC (the <a href="/blog/proxmox-lxc-docker-permission-denied/">AppArmor post</a>), and the GRUB rescue prompt after a ZFS pool upgrade (the <a href="/blog/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue/">rpool GRUB rescue post</a>).</p>
</div>

**Verified against 2026-12-20:** `strongtz/i915-sriov-dkms` README and `docs/install-pve-host.md` (required kernels 6.18.x–7.3.x for 2026.11.26, 6.12.x–6.18.x for 2025.12.10.2, 6.8–6.12 for 2025.07.22; i915/xe parameter sets; Xe_LP CCS notice; VF vs PF passthrough), release notes for **2026.11.26** (2026-11-26) and **2025.12.10.2** (2026-10-28), issues #340, #384, #403, #498 and #328, upstream commit `78b8d6d05ad0a58da0375bbfd744e58a61a69ac0`, and Proxmox forum thread 173215 (Oct 2025, Proxmox 9.0.0 / kernel 6.14.11-2-pve, `/dev/dri/renderD128` missing).

## Which row is you?

Find the exact line you see. Each row is a different layer: the kernel command line, the DKMS build, the driver selection, or the guest/CCS layer.

| Symptom / exact log | Layer | Why it happens | Primary fix |
| :--- | :--- | :--- | :--- |
| `/dev/dri/renderD128` missing (`ls -la /dev/dri` shows only `card0`, or nothing); `lsmod \| grep i915` prints nothing; `lspci -k -s 00:02.0` shows `Kernel modules: i915, xe` but no `Kernel driver in use:` line | Kernel command line / driver binding | A leftover `nomodeset` tells the kernel to skip modesetting drivers, so neither `i915` nor `xe` binds to `00:02.0`. Without a bound driver there is no DRM render node — `card0` alone is the simple framebuffer | Remove `nomodeset` from the correct boot file (GRUB: `/etc/default/grub` → `update-grub && update-initramfs -u`; ZFS systemd-boot: `/etc/kernel/cmdline` → `proxmox-boot-tool refresh`), reboot |
| `i915: unknown parameter 'max_vfs' ignored` and `driver does not support SR-IOV configuration via sysfs`; `dkms status` shows `i915-sriov-dkms/<version>: added`; `modinfo i915` filename points to `/kernel/drivers/gpu/drm/i915/i915.ko` | DKMS build / kernel headers | A Proxmox VE 9 kernel update (e.g. `6.14.8-2-pve` → opt-in `6.17.2-1-pve`) arrived without `proxmox-default-headers` or `proxmox-headers-$(uname -r)`, so DKMS could not build the module for the new kernel and the stock `i915` loaded in its place — the stock module has no `max_vfs` | `apt install proxmox-default-headers`, `dkms autoinstall`, `update-initramfs -u -k all` (add `proxmox-boot-tool refresh` on systemd-boot), reboot, then re-check `modinfo i915` |
| No VFs under `00:02.1`–`00:02.7` in `lspci`, or `i915` and `xe` both listed/loading; `sriov_numvfs` write fails or VFs disappear after reboot; build fails on kernel 6.17 with 2026.11.26 | Driver selection / release mismatch | The current release ships **both** `i915` and `xe`; without `module_blacklist=` they compete for `00:02.0`, and `xe` needs `xe.force_probe=<device_id>`. Separately, 2026.11.26 requires kernel 6.18–7.3, so it will not build on PVE 9's 6.14/6.17 | Use exactly one line: `intel_iommu=on i915.enable_guc=3 i915.max_vfs=7 module_blacklist=xe` **or** `intel_iommu=on xe.max_vfs=7 xe.force_probe=<device_id> module_blacklist=i915`; persist VFs with `sysfsutils` in `/etc/sysfs.conf` |
| Windows guest Device Manager shows `Code 43` on the Intel graphics VF; legacy Linux guest also fails; direct PF passthrough on PVE 9 shows `Code 43` or `failed to set vIOMMU: aw-bits 48 > host aw-bits 39` | Guest driver / CCS / PF vs VF | Since 2026.09.16 / 2025.12.10.1, CCS on Xe_LP platforms (Tiger Lake / Alder Lake / Raptor Lake — N100, N150, 12th–14th gen) is off by default after upstream commit `78b8d6d05ad0a5…`. Windows drivers require CCS init. Passing the PF (`00:02.0`) instead of a VF crashes the other VFs; vIOMMU on PVE 9 asks for 48-bit addresses while the host IOMMU reports 39 | Add `i915.xelp_enable_ccs=1` (or `xe.xelp_enable_ccs=1`) to the host command line; pass only VFs `00:02.1`–`00:02.7` to VMs; for direct PF passthrough remove `viommu` from the VM config |

![Isometric illustration of four white plinths showing four failure modes: an unlit graphics chip with a lowered gate, a silver module outside its socket next to an amber pillar, two chips colliding on a narrow bridge, and a small cube facing a chip across a broken cable](/images/proxmox-ve-9-intel-igpu-i915-sriov-dkms-renderd128-max-vfs-1.jpg)

## Match the kernel to the DKMS release (and the CCS default)

The DKMS package is a snapshot of the mainline `i915`/`xe` modules with SR-IOV patches, so it is built against one kernel range at a time. The README states the ranges, and the release notes repeat them on every tag. Picking a release outside your kernel range is the second failure people hit right after a Proxmox kernel update.

| Kernel version | i915-sriov-dkms release | Released | Notes |
| :--- | :--- | :--- | :--- |
| 6.1 – 6.7 | `intel-lts-v6.1` branch | legacy | Branch instead of a release; no longer maintained |
| 6.8 – 6.12 | `2025.07.22` | legacy | README: "For v6.8 ~ v6.12, please use the 2025.07.22 release" |
| 6.12 – 6.18 | `2025.12.10.2` | 2026-10-28 | **This is the Proxmox VE 9 line** (6.14 default, 6.17 opt-in). Maintenance branch for legacy kernels; includes the Xe_LP CCS default-off change from 2025.12.10.1 |
| 6.17 – 7.2 | `2026.09.16` | 2026-09-16 | Earlier 6.18-line snapshot; the README now points 6.12–6.18 users to 2025.12.10.2 |
| 6.18 – 7.3 | `2026.11.26` | 2026-11-26 | Current latest release. README: "**Required kernel**: 6.18.x ~ 7.3.x" |

The README also notes that the host and guest are not strictly required to use the same module version — you match each side to its own kernel.

**Xe_LP CCS compatibility — separate from the kernel table.** Starting from **2026.09.16 / 2025.12.10.1**, `CCS` (Compute Command Streamer) is no longer enabled by default on Xe_LP platforms (TGL / ADL / RPL, which covers N100/N150 mini PCs and 12th–14th gen desktops). The reason is upstream: Linux dropped CCS support on Xe_LP in commit `78b8d6d05ad0a58da0375bbfd744e58a61a69ac0` because Intel never formally supported it on those parts (issue #498). That splits guests two ways:

| Host module release | CCS on Xe_LP | What a guest needs |
| :--- | :--- | :--- |
| Older than 2026.09.16 / 2025.12.10.1 | Enabled by default | Nothing extra; Windows and older Linux guest drivers work as before |
| 2026.09.16 / 2025.12.10.1 or newer | **Disabled by default** | Add `i915.xelp_enable_ccs=1` for the `i915` driver, or `xe.xelp_enable_ccs=1` for the `xe` driver, to the **host** kernel command line. Required for Windows guests (otherwise Code 43), for Linux guests still on a driver older than those versions, and for any VF workload that implicitly relies on CCS |

The host-and-guest rule is absolute: *"The Host MUST have CCS enabled if the Guest needs it."* Setting the parameter on the guest does not help when the host leaves CCS off.

![Isometric illustration of three ascending white shelves holding progressively larger silver cubes, each meshing with a mint-trimmed gear, while an oversized amber gear sits detached on the lowest shelf](/images/proxmox-ve-9-intel-igpu-i915-sriov-dkms-renderd128-max-vfs-4.jpg)

## Five commands that say which row you are

```bash
# 1. Is a driver actually bound, or only listed as available?
lspci -nnk -s 00:02.0
#   "Kernel modules: i915, xe"  -> only modules the kernel could load
#   "Kernel driver in use: i915" (or xe) -> a driver is bound
#   no "Kernel driver in use:" line -> nothing is bound (row 1: look for nomodeset)

# 2. Does a render node exist at all?
ls -la /dev/dri
#   card0 + renderD128 -> the DRM driver is up
#   only card0, or empty -> no render node (LXC users need renderD128)

# 3. Is the loaded i915 the DKMS build or the stock kernel module?
modinfo i915 | grep -E 'filename|version|srcversion'
#   /lib/modules/$(uname -r)/updates/dkms/i915.ko  -> DKMS build is loaded
#   /kernel/drivers/gpu/drm/i915/i915.ko           -> stock module (row 2: headers/DKMS)

# 4. Did DKMS build anything for the running kernel?
dkms status
#   i915-sriov-dkms/2025.12.10.2, 6.14.11-2-pve, x86_64: installed -> built for this kernel
#   i915-sriov-dkms/2025.07.22: added                              -> not built (headers missing)

# 5. What is on the boot command line right now?
cat /proc/cmdline
#   nomodeset present        -> remove it (row 1)
#   i915.max_vfs=7 / xe.max_vfs=7 and module_blacklist=... -> confirm only one driver set
#   no intel_iommu=on or no xelp_enable_ccs=1 -> add them (rows 3-4)
```

Read them in order. If step 5 shows `nomodeset`, stop at row 1 — no DKMS work will help until the driver is allowed to bind. If step 1 shows a bound `i915` but step 3 prints the `/kernel/drivers/...` path, you are in row 2 and the fix is headers plus a DKMS rebuild, not a new config. If steps 1–4 are all clean but step 5 shows both `i915` parameters and no `module_blacklist=`, you are in row 3. If everything host-side is healthy and only the Windows guest fails, you are in row 4.

![Isometric illustration of a large silver graphics chip on a white slab with an amber-shuttered hatch lowered over its glowing mint channel, a grey wedge lying across the channel and three mint cubes waiting behind](/images/proxmox-ve-9-intel-igpu-i915-sriov-dkms-renderd128-max-vfs-2.jpg)

## Fix 1 — remove `nomodeset` and let i915/xe bind

Proxmox forum thread 173215 (Proxmox 9.0.0, kernel `6.14.11-2-pve`) is the exact shape of this failure: `lspci -k -s 00:02.0` shows `Kernel modules: i915, xe` with no driver-in-use line, `ls -l /dev/dri` shows only `card0` (from `simpledrm`/simple-framebuffer), `lsmod | grep i915` prints nothing, and `dmesg` logs `snd_hda_codec_hdmi … No i915 binding for Intel HDMI/DP codec`. IOMMU is on; the GPU is visible at `00:02.0`; the driver simply never gets to bind because `nomodeset` is on the kernel command line. With `nomodeset`, the kernel keeps the simple framebuffer and does not load a DRM modesetting driver, so there is never a `renderD128` node for an LXC to map.

The file you edit depends on how Proxmox VE 9 boots. Check `cat /proc/cmdline` first: if it contains `BOOT_IMAGE=/boot/vmlinuz-…`, you are on GRUB; if the kernel line comes from `/etc/kernel/cmdline` (the ZFS systemd-boot default), use that path.

```bash
# 1. Confirm nomodeset is the blocker
cat /proc/cmdline
# ... nomodeset ... -> remove it in the step that matches your bootloader

# 2a. GRUB: back up, remove nomodeset from GRUB_CMDLINE_LINUX_DEFAULT, regenerate
sudo cp /etc/default/grub /etc/default/grub.bak
sudo sed -i 's/\bnomodeset\b//g' /etc/default/grub
grep GRUB_CMDLINE_LINUX_DEFAULT /etc/default/grub
# GRUB_CMDLINE_LINUX_DEFAULT="quiet intel_iommu=on i915.enable_guc=3 i915.max_vfs=7 module_blacklist=xe"
sudo update-grub
sudo update-initramfs -u

# 2b. ZFS / systemd-boot: edit the single kernel cmdline file, then refresh the ESP
sudo cp /etc/kernel/cmdline /etc/kernel/cmdline.bak
sudo nano /etc/kernel/cmdline          # remove nomodeset; keep your other arguments
cat /etc/kernel/cmdline
sudo proxmox-boot-tool refresh

# 3. Reboot and verify the driver bound and the render node exists
sudo reboot
# after reboot:
cat /proc/cmdline | grep -o nomodeset || echo "nomodeset gone"
ls -la /dev/dri
# crw-rw---- 1 root video ... card0
# crw-rw---- 1 root video ... renderD128
lspci -nnk -s 00:02.0 | grep -E 'Kernel driver in use|Kernel modules'
# Kernel driver in use: i915
# Kernel modules: i915, xe
```

If you already have the i915-sriov-dkms parameters from Fix 3, keep them in the same file while you remove `nomodeset` — do not edit two files "to be safe". Editing `/etc/default/grub` on a systemd-boot host (or `/etc/kernel/cmdline` on a GRUB host) changes nothing that the current bootloader reads. That is also the trap behind the two Proxmox 8→9 posts linked above: the boot mode decides which file counts.

![Isometric illustration of two silver module blocks, one with mint-green trim seated in a white socket and glowing softly, the other a plain grey block lying outside beside a stack of white header cards and a flat ribbon cable](/images/proxmox-ve-9-intel-igpu-i915-sriov-dkms-renderd128-max-vfs-3.jpg)

## Fix 2 — rebuild DKMS for the running kernel (the `max_vfs` ignored error)

The message pair is diagnostic:

```text
i915: unknown parameter 'max_vfs' ignored
i915 0000:00:02.0: driver does not support SR-IOV configuration via sysfs
```

Both come from the stock in-tree `i915` module, which has no SR-IOV code. They appear when the DKMS module exists on disk from an earlier kernel but was never built for the kernel you just booted. Issue #340 (PVE 9.0.5, kernel `6.14.8-2-pve`) shows the whole chain: `dkms status` reports `i915-sriov-dkms/2025.07.22: added` with no build for the running kernel, `lspci -nnk -s 00:02.0` shows `Kernel driver in use: i915`, `dmesg` ignores `max_vfs`, and VFs never appear under `02:00.1`–`02:00.7`. The reporter's fix was installing the matching headers: `apt install -y proxmox-headers-6.14.8-2-pve`. Issue #384 is the same story on the opt-in `6.17.2-1-pve` kernel: the new kernel arrived, the headers package (`proxmox-headers-6.17`) did not. Issue #403 states the expected result of a correct build:

- `modinfo i915 | grep -E 'filename|version|srcversion'` → `filename:` must point into `/lib/modules/$(uname -r)/updates/dkms/i915.ko`, **not** `/kernel/drivers/gpu/drm/i915/i915.ko`.

```bash
# 1. Confirm which module the running kernel actually loaded
modinfo i915 | grep -E 'filename|version|srcversion'
# filename: /kernel/drivers/gpu/drm/i915/i915.ko -> stock module, DKMS build missing
dkms status
# i915-sriov-dkms/2025.12.10.2: added (no ", <kernel>, x86_64: installed" line)

# 2. Install headers for the running kernel (and build tools if they are missing)
sudo apt update
sudo apt install -y proxmox-default-headers build-essential dkms
#   or pin the exact version: sudo apt install -y proxmox-headers-$(uname -r)

# 3. Build the DKMS module for the new kernel
sudo dkms autoinstall
dkms status
# i915-sriov-dkms/2025.12.10.2, 6.17.2-1-pve, x86_64: installed

# 4. Rebuild initramfs for all kernels; refresh the ESP on systemd-boot hosts
sudo update-initramfs -u -k all
sudo proxmox-boot-tool refresh     # systemd-boot (ZFS) hosts only; skip on GRUB

# 5. Reboot and confirm the DKMS module is the one in use
sudo reboot
modinfo i915 | grep filename
# filename: /lib/modules/6.17.2-1-pve/updates/dkms/i915.ko
dmesg | grep -i i915 | grep -iE "unknown parameter|max_vfs" || echo "no max_vfs error"
```

**Match the release before you rebuild.** If step 3 fails to compile on kernel `6.17.x` while the installed package is `2026.11.26`, the package is simply newer than the kernel line it supports (`2026.11.26` requires 6.18.x–7.3.x). On Proxmox VE 9's 6.14 and 6.17 kernels, install the `2025.12.10.2` release (`wget` the `.deb` from the release page and `dpkg -i` it, replacing the old package), then repeat `dkms autoinstall`. `proxmox-default-headers` is the rolling metapackage the PVE host guide names: *"Install the kernel and headers for desired version: `apt install proxmox-default-kernel proxmox-default-headers`"*. Keep the metapackage installed so the next Proxmox kernel update pulls matching headers with it.

If a rebuild for a kernel you no longer use leaves stale entries, remove that version with `dkms remove i915-sriov-dkms/<version> --all` before re-running `dkms autoinstall`. And do not pin the kernel forever: forum and issue replies often settle for pinning an older kernel (for example `6.14.11-7-pve`), which works but stops receiving fixes — the header + DKMS rebuild is the durable fix.

## Fix 3 — pick one driver (`i915` or `xe`), blacklist the other, and persist the VFs

The README is explicit that the current release provides **both** drivers: *"Starting from the current version, this repo provides both the i915 and xe drivers. You can switch between them by modifying the kernel parameters."* That means the parameter line has to name one driver and blacklist the other; leaving both eligible lets them compete for `00:02.0` and produces an iGPU that binds to the wrong module or to neither.

| Driver you want | Kernel command line (put in the boot file from Fix 1) | Extra requirement |
| :--- | :--- | :--- |
| `i915` | `intel_iommu=on i915.enable_guc=3 i915.max_vfs=7 module_blacklist=xe` | None; this is the default path most PVE 9 guides show |
| `xe` | `intel_iommu=on xe.max_vfs=7 xe.force_probe=<device_id> module_blacklist=i915` | Replace `<device_id>` with the output of `cat /sys/devices/pci0000:00/0000:00:02.0/device` |

```bash
# 1. Read the PCI device ID if you chose the xe driver (e.g. 0x46d1 on an N100)
cat /sys/devices/pci0000:00/0000:00:02.0/device

# 2. Persist the single driver line in the file your bootloader reads
#    GRUB:    append to GRUB_CMDLINE_LINUX_DEFAULT in /etc/default/grub, then update-grub && update-initramfs -u
#    systemd-boot: put the line in /etc/kernel/cmdline, then proxmox-boot-tool refresh
cat /proc/cmdline
# ... intel_iommu=on i915.enable_guc=3 i915.max_vfs=7 module_blacklist=xe ...  (after reboot)

# 3. Create the VFs at every boot with sysfsutils (manual echo is lost on reboot)
sudo apt install -y sysfsutils
echo "devices/pci0000:00/0000:00:02.0/sriov_numvfs = 7" | sudo tee -a /etc/sysfs.conf

# 4. Reboot, then confirm only one driver is loaded and seven VFs exist
sudo reboot
lsmod | grep -E '^(i915|xe)'          # only the driver you chose
lspci | grep -E '00:02\.[0-7]'         # 00:02.0 PF + 00:02.1 ... 00:02.7 VFs
cat /sys/devices/pci0000:00/0000:00:02.0/sriov_numvfs
# 7
ls -la /dev/dri                        # renderD128 present for the PF / LXC path
```

Two hard rules from the host guide that decide which node goes where:

- **VMs get VFs only.** *"You can passthrough any VF (00:02.1–00:02.7) to your VMs, never pass the PF (02:00.0) to VM which would crash all other VFs."* Add the individual VF (`00:02.1` etc.) as the PCI device in the VM's Hardware tab; do not hand over `00:02.0`.
- **LXCs use the PF's render node directly.** *"For containers/LXCs, you can directly passthrough the render node of the PF."* Bind-mount or map `/dev/dri/renderD128` (plus `card0` if the app wants it) into the container — no SR-IOV parameters are needed just for that path, but Fix 1 and Fix 2 still have to put the driver up.

**The optional host guide details that bite:** the guide also recommends blocking VFs from the host once they exist (exposed VFs give the host no benefit and can cause instability), and **UEFI Secure Boot blocks out-of-tree DKMS modules**. Either disable Secure Boot or sign the module: install `mokutil`, import `/var/lib/dkms/mok.pub` with `sudo mokutil --import /var/lib/dkms/mok.pub` before rebooting, and complete "Enroll MOK" on the blue MOK screen at boot (`docs/secure-boot.md`). The guide notes that on ZFS installs with Secure Boot on, you should enable Secure Boot when installing PVE, or the unsigned kernel will not support it.

## Fix 4 — Windows VM Code 43: enable CCS on the host, and pass a VF rather than the PF

After the 2026.09.16 / 2025.12.10.1 releases, a Windows guest on an Xe_LP platform (Tiger Lake, Alder Lake, Raptor Lake — the N100/N150 and 12th–14th gen chips) can fail with **Code 43** the moment the Intel driver initializes, even though the VF is assigned and the host looks healthy. Issue #498 explains it: upstream Linux removed CCS support on Xe_LP (`78b8d6d05ad0a58da0375bbfd744e58a61a69ac0`) because Intel never formally supported it on those platforms, so the DKMS releases turned CCS into an opt-in parameter. Windows graphics drivers *"typically require CCS initialization, failing with Code 43 if missing."* Guests on Linux drivers older than those releases are in the same bucket — *"All guest drivers prior to 2026.09.16/2025.12.10.1 implicitly rely on CCS on Xe_LP platforms."*

```bash
# 1. Add CCS to the HOST kernel command line (same boot file as Fix 1/Fix 3)
#    i915 driver: add  i915.xelp_enable_ccs=1
#    xe driver:   add  xe.xelp_enable_ccs=1
#    Example /etc/kernel/cmdline (systemd-boot):
#    root=ZFS=rpool/ROOT/pve-1 boot=zfs intel_iommu=on i915.enable_guc=3 i915.max_vfs=7 i915.xelp_enable_ccs=1 module_blacklist=xe
sudo proxmox-boot-tool refresh     # or: sudo update-grub && sudo update-initramfs -u (GRUB)
sudo reboot

# 2. Confirm the parameter reached the running kernel
cat /proc/cmdline | tr ' ' '\n' | grep -E 'xelp_enable_ccs|module_blacklist'

# 3. Confirm the VM has a VF (00:02.1-00:02.7), not the PF (00:02.0)
qm config <vmid> | grep -i hostpci
# hostpci0: 0000:00:02.1,pcie=1   -> a VF, correct
# hostpci0: 0000:00:02.0,pcie=1   -> the PF; remove it and give a VF instead

# 4. For a Windows VM: start it and check Device Manager for Code 43
#    A Code 43 that appeared right after upgrading the DKMS module is the CCS default, not a driver-install problem.
```

**Direct PF passthrough (no SR-IOV) on Proxmox VE 9** is a different path and has its own Code 43 reports in issue #328, where PVE 9 dropped the GPU passthrough setup that worked on PVE 8 (forum thread 169296). Two known PVE 9 side effects show up there: `failed to set vIOMMU: aw-bits 48 > host aw-bits 39` — remove `viommu` from the VM configuration (the guest-phys-bits 48 setting collides with Intel hosts whose IOMMU reports a 39-bit address width) — and Code 43 appearing when people hide the hypervisor (`kvm=off`/`-hypervisor`) with a passed-through VF, which one reporter in #328 concluded is not achievable on a VF. For SR-IOV, the reliable arrangement is the one the README gives: host uses the PF render node for LXCs, each VM gets one VF, and CCS is enabled on the host if the guest needs it.

![Isometric illustration of a glowing mint graphics chip on a white slab with seven translucent mint cubes floating above it, a small silver box linked to one cube, an amber gate blocking a tube down to the chip, and a glass jar connected straight to the chip by a mint pipe](/images/proxmox-ve-9-intel-igpu-i915-sriov-dkms-renderd128-max-vfs-5.jpg)

## Verification

```bash
# 1. No nomodeset; the driver set and CCS parameters are on the kernel line
cat /proc/cmdline | tr ' ' '\n' | grep -E 'nomodeset|intel_iommu|max_vfs|module_blacklist|xelp_enable_ccs'
# intel_iommu=on
# i915.enable_guc=3
# i915.max_vfs=7
# i915.xelp_enable_ccs=1        (only if a Windows / legacy guest needs it)
# module_blacklist=xe

# 2. The DKMS module is the one loaded, not the stock module
modinfo i915 | grep filename
# filename: /lib/modules/$(uname -r)/updates/dkms/i915.ko
dkms status
# i915-sriov-dkms/2025.12.10.2, <kernel>, x86_64: installed

# 3. A driver is bound and the render node exists
lspci -nnk -s 00:02.0 | grep -E 'Kernel driver in use|Kernel modules'
ls -la /dev/dri
# renderD128 and card0 present

# 4. VFs exist and are persistent config
lspci | grep -E '00:02\.[0-7]'
cat /sys/devices/pci0000:00/0000:00:02.0/sriov_numvfs
# 7

# 5. No ignored-parameter or SR-IOV errors in the ring buffer
dmesg | grep -iE "i915.*(unknown parameter|does not support SR-IOV)" || echo "clean"
# clean

# 6. LXC path: the container sees the render node
pct exec <ctid> -- ls -la /dev/dri/renderD128
# crw-rw---- 1 root video ... /dev/dri/renderD128
```

Steps 1–5 cover the host. Step 6 is the LXC check for the Plex/Jellyfin/Frigate case; for VMs, start the guest and confirm the VF appears in Device Manager without Code 43 — that combination means the command line, the DKMS build, the driver choice, and the CCS layer all agree.

## Rollback, backups, and what each change costs

| Change | How to undo (with backup) | What it costs while applied |
| :--- | :--- | :--- |
| Editing `GRUB_CMDLINE_LINUX_DEFAULT` in `/etc/default/grub` | `sudo cp /etc/default/grub /etc/default/grub.bak` first; to revert, copy the `.bak` back and run `sudo update-grub && sudo update-initramfs -u` | Removing `nomodeset` lets the iGPU driver bind on a headless host — usually fine, but if the host's only display is the iGPU console, a driver bug can black-screen the local console (recovery below) |
| Editing `/etc/kernel/cmdline` (systemd-boot / ZFS) | `sudo cp /etc/kernel/cmdline /etc/kernel/cmdline.bak` first; restore the `.bak` and run `sudo proxmox-boot-tool refresh` | Same as above; the ESP entries are regenerated, so a wrong line affects every installed kernel until restored |
| Installing `proxmox-default-headers` and running `dkms autoinstall` | `dkms remove i915-sriov-dkms/<version> --all` or `dpkg -P i915-sriov-dkms`; removing the header metapackage is not recommended (future kernel updates need it) | The DKMS build is out-of-tree and rebuilt on every kernel update; a kernel newer than your module release fails the build until you install the matching release |
| `i915.max_vfs=7` / `xe.max_vfs=7` and `module_blacklist=` choice | Restore the cmdline backup and reboot; to go back to the stock driver, remove the parameters and `dpkg -P i915-sriov-dkms` | The blacklisted driver cannot be used at the same time; `enable_guc=3` changes GuC/HuC submission behavior; all VFs share the one iGPU's memory and engines |
| `sysfsutils` line `sriov_numvfs = 7` in `/etc/sysfs.conf` | `sudo cp /etc/sysfs.conf /etc/sysfs.conf.bak` first; restore the `.bak`, or set `sriov_numvfs = 0` and reboot | Seven VFs are created at every boot and stay visible to the host until blocked; the README warns exposed VFs give the host no benefit and can cause instability |
| `i915.xelp_enable_ccs=1` / `xe.xelp_enable_ccs=1` on the host | Remove the parameter from the boot file and regenerate (`update-grub && update-initramfs -u` or `proxmox-boot-tool refresh`), reboot | CCS is not formally supported by Intel on Xe_LP; the project says the exact performance/stability impact across workloads is not determined — enabling it to fix a Windows guest also exposes it to every other guest and the host |
| The whole DKMS package | `sudo dpkg -P i915-sriov-dkms`, or if the package manager leaves files in the kernel tree: `sudo dkms remove i915-sriov-dkms/<version>` | Back to stock `i915`/`xe`: no `max_vfs`, no VFs, no SR-IOV. LXCs still get `/dev/dri/renderD128` from the stock driver once `nomodeset` is gone |

**Emergency boot when a cmdline change hangs the host or black-screens it:** at the boot menu, edit the entry for one boot only and append `module_blacklist=i915,xe` to the end of the kernel line (preceded by a space). On **GRUB2**, select the kernel and press `e`, find the line starting with `linux`, append `module_blacklist=i915,xe`, then boot with **F10** or **Ctrl+X**. On **systemd-boot**, press `e` at the menu, append `module_blacklist=i915,xe` to the existing line, and press **Enter**. Once you are back in, inspect `dmesg` and fix the boot file; that temporary edit is not saved.

## Ten things that waste a week

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Reading `Kernel modules: i915, xe` as "the driver is loaded" | `lspci -k -s 00:02.0` lists both modules, yet `lsmod \| grep i915` is empty and `/dev/dri` has only `card0` | `Kernel modules:` is only the list of modules the kernel could load. Look for the `Kernel driver in use:` line — its absence with `nomodeset` on the cmdline is row 1 |
| Editing the wrong boot file | You removed `nomodeset` from `/etc/default/grub` on a ZFS systemd-boot host (or vice versa) and nothing changed after reboot | Proxmox or the README's own guide splits GRUB (`/etc/default/grub` + `update-grub`) from systemd-boot (`/etc/kernel/cmdline` + `proxmox-boot-tool refresh`). `cat /proc/cmdline` shows which one your boot came from |
| Installing `2026.11.26` on Proxmox VE 9's 6.14 / 6.17 kernel | DKMS build fails or the module never loads after an upgrade | The README states 2026.11.26 is for kernel **6.18.x–7.3.x**; kernel **6.12–6.18** needs `2025.12.10.2` (and 6.8–6.12 `2025.07.22`). Pull the release that matches the kernel you run |
| Updating the Proxmox kernel without headers | `i915: unknown parameter 'max_vfs' ignored`, `driver does not support SR-IOV configuration via sysfs`, `dkms status` shows only `added` | The headers package (`proxmox-default-headers` or `proxmox-headers-$(uname -r)`) is separate from the kernel. Without it DKMS cannot build for the new kernel and the stock module loads |
| Checking only `lsmod` instead of `modinfo i915` | `i915` is in `lsmod` and `lspci` says `Kernel driver in use: i915`, so you assume the DKMS module is running | Both the stock and DKMS modules are named `i915`. `modinfo i915 \| grep filename` must show `/lib/modules/$(uname -r)/updates/dkms/i915.ko`, not `/kernel/drivers/gpu/drm/i915/i915.ko` |
| Leaving both `i915` and `xe` eligible | VFs do not appear, or the GPU binds to a driver you did not configure | The current release ships both drivers; the README requires `module_blacklist=xe` with the i915 parameter set, or `module_blacklist=i915` with the xe set, plus `xe.force_probe=<device_id>` for `xe` |
| Writing `sriov_numvfs` with a one-off `echo` | VFs show up in `lspci` right now, then vanish after every reboot | A sysfs write is not persistent. Install `sysfsutils` and add `devices/pci0000:00/0000:00:02.0/sriov_numvfs = 7` to `/etc/sysfs.conf` |
| Passing the PF (`00:02.0`) to a VM, or expecting an LXC to use a VF | The VM starts but other VFs stop working; or the container has no render node to map | The guide is blunt: pass only VFs `00:02.1`–`00:02.7` to VMs; passing the PF crashes all other VFs. LXCs use the PF's `/dev/dri/renderD128` directly |
| UEFI Secure Boot left on after installing the DKMS package | The module is installed but never loads after reboot; dmesg has no DKMS `i915` at all | Out-of-tree DKMS modules are unsigned and blocked under Secure Boot. Disable it or enroll `/var/lib/dkms/mok.pub` with `mokutil` before rebooting (`docs/secure-boot.md`) |
| Blaming the Windows guest driver for Code 43 after 2026.09.16 / 2025.12.10.1 | Reinstalling the Intel driver in the VM changes nothing; Device Manager still shows Code 43 | CCS is off by default on Xe_LP (N100/N150, 12th–14th gen) since those releases. The fix is on the **host** cmdline: `i915.xelp_enable_ccs=1` or `xe.xelp_enable_ccs=1`. And direct PF passthrough on PVE 9 with `viommu` also shows `aw-bits 48 > host aw-bits 39` — remove `viommu` |

![Isometric illustration of a white staircase with a silver server tower toppled on the steps below a dark blank screen, while a glowing mint-railed walkway arcs around the staircase to an open gate with a golden key and a small lever switch at the bottom](/images/proxmox-ve-9-intel-igpu-i915-sriov-dkms-renderd128-max-vfs-6.jpg)

## FAQ

**Why is /dev/dri/renderD128 missing on Proxmox VE 9 even though lspci lists i915?**
A leftover `nomodeset` on the kernel command line tells the kernel to skip modesetting drivers, so `i915` or `xe` never binds to `00:02.0`. In `lspci -k -s 00:02.0`, "Kernel modules: i915, xe" is only the list of modules the kernel could load; when no "Kernel driver in use:" line appears and `lsmod | grep i915` prints nothing, the driver is not loaded, and `/dev/dri` holds only a `card0` node from `simpledrm` or nothing at all. Remove `nomodeset` from the boot command line — `/etc/default/grub` for GRUB (then `update-grub && update-initramfs -u`) or `/etc/kernel/cmdline` for ZFS systemd-boot (then `proxmox-boot-tool refresh`) — and reboot. Check the result with `cat /proc/cmdline` and `ls -la /dev/dri`.

**i915 says unknown parameter 'max_vfs' ignored and driver does not support SR-IOV configuration via sysfs. What broke?**
The running kernel loaded the stock in-tree `i915` module instead of the DKMS build, and the stock module has no SR-IOV parameters. This happens after a Proxmox VE 9 kernel update (for example 6.14 to the opt-in `6.17.2-1-pve`) when the matching headers — `proxmox-default-headers` or `proxmox-headers-$(uname -r)` — are not installed, so DKMS never built a module for the new kernel. Check `dkms status` (the module shows "added" but not built for the running kernel) and `modinfo i915 | grep -E 'filename|version|srcversion'` (the filename points to `/kernel/drivers/gpu/drm/i915/i915.ko` instead of `/lib/modules/$(uname -r)/updates/dkms/i915.ko`). Install `proxmox-default-headers`, run `dkms autoinstall` and `update-initramfs -u -k all` (plus `proxmox-boot-tool refresh` on systemd-boot), and reboot. Also match the release to the kernel: `2026.11.26` needs kernel 6.18.x–7.3.x, while kernel 6.12–6.18 (Proxmox 6.14 and 6.17) needs `2025.12.10.2`.

**Why do Windows VMs show Code 43 on a passed-through Intel VF after the 2026.09.16 / 2025.12.10.1 update?**
Since 2026.09.16 and 2025.12.10.1, the CCS engine (Compute Command Streamer) is disabled by default on Xe_LP platforms — Tiger Lake, Alder Lake and Raptor Lake, which includes the N100 and N150 — following upstream commit `78b8d6d05ad0a58da0375bbfd744e58a61a69ac0` (issue #498). Windows graphics drivers initialize CCS and fail with Code 43 when it is missing. Add `i915.xelp_enable_ccs=1` (or `xe.xelp_enable_ccs=1` when you use the xe driver) to the host kernel command line, then reboot; guests running drivers older than those releases need the same host parameter. Also pass only a VF (`00:02.1`–`00:02.7`) to a VM — passing the PF `00:02.0` crashes all other VFs. If you use direct PF passthrough on Proxmox VE 9 and hit `aw-bits 48 > host aw-bits 39`, remove `viommu` from the VM.

## Sources

- strongtz/i915-sriov-dkms — README (required kernels, i915/xe kernel parameters, Xe_LP CCS notice, VF 00:02.1–00:02.7 vs PF, LXC render node, emergency `module_blacklist=i915,xe` boot, Secure Boot note): https://github.com/strongtz/i915-sriov-dkms
- i915-sriov-dkms release 2026.11.26 (2026-11-26; required kernel 6.18.x ~ 7.3.x; Xe_LP CCS notice): https://github.com/strongtz/i915-sriov-dkms/releases/tag/2026.11.26
- i915-sriov-dkms release 2025.12.10.2 (2026-10-28; required kernel 6.12.x ~ 6.18.x, maintenance branch for legacy kernels): https://github.com/strongtz/i915-sriov-dkms/releases/tag/2025.12.10.2
- i915-sriov-dkms release 2025.12.10.1 (2026-10-09; CCS no longer enabled by default on Xe_LP): https://github.com/strongtz/i915-sriov-dkms/releases/tag/2025.12.10.1
- i915-sriov-dkms — docs/install-pve-host.md (Proxmox host steps, `proxmox-default-headers`, GRUB vs systemd-boot, `sysfsutils`, uninstall `dpkg -P` / `dkms remove`): https://github.com/strongtz/i915-sriov-dkms/blob/master/docs/install-pve-host.md
- i915-sriov-dkms — docs/secure-boot.md (`mokutil --import /var/lib/dkms/mok.pub`): https://github.com/strongtz/i915-sriov-dkms/blob/master/docs/secure-boot.md
- strongtz/i915-sriov-dkms#340 — "PVE 9.0.5 with Linux 6.14.8-2-pve ，unknown parameter 'max_vfs' ignored，driver does not support SR-IOV configuration via sysfs" (2025-08-25; resolved by installing `proxmox-headers-6.14.8-2-pve`): https://github.com/strongtz/i915-sriov-dkms/issues/340
- strongtz/i915-sriov-dkms#384 — "SR-IOV does not work on the new 6.17 PVE kernel" (2025-11-19; 6.17.2-1-pve headers missing): https://github.com/strongtz/i915-sriov-dkms/issues/384
- strongtz/i915-sriov-dkms#403 — "Proxmox PVE Kernel Header Install" (2026-01-25; `modinfo i915` filename check, `proxmox-default-headers`, `dkms autoinstall`, `update-initramfs -u -k all`, `proxmox-boot-tool refresh`): https://github.com/strongtz/i915-sriov-dkms/issues/403
- strongtz/i915-sriov-dkms#498 — "Why CCS is no longer enabled by default on Xe_LP" (2026-10-06; `i915.xelp_enable_ccs=1` / `xe.xelp_enable_ccs=1`, Windows Code 43, legacy Linux guests): https://github.com/strongtz/i915-sriov-dkms/issues/498
- strongtz/i915-sriov-dkms#328 — "Proxmox VE 9.0: Status of i915 DKMS Driver in Latest Proxmox?" (2025-08-06; `aw-bits 48 > host aw-bits 39`, remove viommu, Code 43 reports): https://github.com/strongtz/i915-sriov-dkms/issues/328
- Proxmox Support Forum thread 173215 — "[HELP] Proxmox 9 – Intel iGPU not binding driver and not exposing /dev/dri/renderD128" (Oct 2025; kernel 6.14.11-2-pve, `card0` only, empty `lsmod | grep i915`, `nomodeset` resolution): https://forum.proxmox.com/threads/173215/
- torvalds/linux commit `78b8d6d05ad0a58da0375bbfd744e58a61a69ac0` — upstream removal of Xe_LP CCS support: https://github.com/torvalds/linux/commit/78b8d6d05ad0a58da0375bbfd744e58a61a69ac0
