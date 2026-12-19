---
title: 'Realtek RTL8125 2.5GbE Drops on Linux and Proxmox 9: r8169 vs r8125-dkms, EEE, and IOMMU'
description: 'Realtek RTL8125 2.5GbE drops on Linux and Proxmox 9: tell EEE, r8169 driver flapping, IOMMU and ASPM apart before you swap drivers or touch the kernel.'
pubDate: 2026-12-19
updatedDate: 2026-12-19
category: "Hardware"
tags:
  - realtek
  - rtl8125
  - r8169
  - proxmox
  - networking
testedVersion: "Linux 6.12 – 6.18 / 7.3; Proxmox VE 9.0 – 9.2 (kernel 6.14); realtek-r8125-dkms 9.018.00-1; Realtek RTL8125 / 8125B / 8125BG / 8125D (10ec:8125)"
heroImage: "/images/realtek-rtl8125-2-5gbe-r8169-vs-r8125-dkms-proxmox-linux.jpg"
heroImageAlt: "Isometric illustration of a silver PCIe network card on a white slab with four paths branching out to an amber valve, two stacked driver blocks, a mint arch and a staircase of power slabs"
faq:
  - q: "Do I need r8125-dkms to fix RTL8125 drops on Proxmox 9?"
    a: >-
      Not always, and usually not first. Match the symptom to the decision table. In Arch forum thread 305277 the reporter was already running the r8125 driver with r8169 blacklisted and still lost the link until EEE was turned off with ethtool --set-eee; a second reporter in the same thread on r8169 with drops only at 2.5GbE was fixed the same way. The RTL8125D (rev 0c, XID 688) link flapping in omacom/omarchy issue #16771 did need the r8125 driver (9.018.00), because the in-tree r8169 never held the link. The quad-port RTL8125BG NETDEV WATCHDOG case in Proxmox forum thread 168975 kept timing out on both r8169 and r8125 across kernel 6.5, kernel 6.14 and Fedora until IOMMU was turned off in the BIOS. Move to realtek-r8125-dkms 9.018.00-1 when the drop is a driver or firmware failure, not as an opening move.
  - q: "Why does r8169 keep ASPM L1 disabled on an RTL8125, and should I enable it?"
    a: >-
      At probe r8169 calls rtl_aspm_is_safe(). It returns true only when the chip is a newer MAC and the low nibble of MAC OCP register 0xc0b2 is set, the register Realtek uses to mark a platform that has tested ASPM L1.2. Otherwise r8169 calls pci_disable_link_state(pdev, PCIE_LINK_STATE_L1), with the comment that ASPM L1 causes random device stop-working problems and full system hangs for some PCIe devices. The cost is idle power: Zero Zero Lab reports Intel CPUs staying at C2/C3. You can re-enable L1 for one device with echo 1 > /sys/bus/pci/devices/<PCI address>/link/l1_aspm (wrap it in a systemd oneshot to survive reboot), or move to r8125, which the same article says enables ASPM out of the box. Test at 2.5GbE and watch dmesg for "ASPM disabled on Tx timeout": that line means r8169 has just turned L1 and L0S back off after a transmit timeout, so the default was right for that link.
  - q: "What does \"rtl_rxtx_empty_cond == 0 (loop: 42, delay: 100)\" mean?"
    a: >-
      It comes from rtl_loop_wait() in r8169. During a reset, rtl_wait_txrx_fifo_empty() writes StopReq to ChipCmd for RTL8125-family MACs and waits for the MCU register's RXTX_EMPTY bits (rtl_rxtx_empty_cond) and then the IntrMitigate 0x0103 bits (rtl_rxtx_empty_cond_2). The helper polls 42 times at 100 microseconds and, if the condition is still false, prints "<condition> == 0 (loop: 42, delay: 100)". It means the MAC did not drain its TX/RX FIFOs within about 4.2 ms, so the driver's reset path could not finish. The Omarchy RTL8125D report saw it when reloading r8169 on a link that was already flapping. It is a symptom of a stuck MAC and the r8169 counterpart of the NETDEV WATCHDOG timeout, not a separate fault.
sources:
  - title: "awesometic/realtek-r8125-dkms — README (install, blacklist r8169, RTL8156 excluded)"
    url: "https://github.com/awesometic/realtek-r8125-dkms"
  - title: "awesometic/realtek-r8125-dkms Releases — 9.018.00-1 (2026-07-25) and release history"
    url: "https://github.com/awesometic/realtek-r8125-dkms/releases"
  - title: "Proxmox Support Forum: RTL8125BG NETDEV WATCHDOG & IOMMU (thread 168975)"
    url: "https://forum.proxmox.com/threads/i-cant-get-my-rtl8125bg-network-card-to-work-on-proxmox-in-any-way.168975/"
  - title: "omacom/omarchy #16771: RTL8125D (rev 0c) r8169 Link Flapping & r8125-dkms"
    url: "https://github.com/omacom/omarchy/issues/16771"
  - title: "Arch Linux Forums: RTL8125 / RTL8125BG 2.5GbE EEE Fix (ethtool --set-eee)"
    url: "https://bbs.archlinux.org/viewtopic.php?id=305277"
  - title: "Lennar Kivistik: Proxmox Network Disconnects, EEE & ASPM Diagnostics"
    url: "https://lennarkivistik.com/howtos/2025/proxmox-network-disconnects-eee-aspm/"
  - title: "Zero Zero Lab: Enabling ASPM on RTL8125B in Proxmox/Linux"
    url: "https://00l.uk/2026/04/05/enabling-aspm-on-a-realtek-rtl8125b-2-5gbe-nic-in-proxmox-linux/"
draft: false
---

**Short answer:** Realtek's RTL8125 family (`10ec:8125`) fails on Linux and Proxmox 9 in four separate ways that share one card name: Energy-Efficient Ethernet (`EEE`) dropping a 2.5GbE link that is fine at 1GbE; the in-tree `r8169` driver losing RTL8125D links every one to three seconds; `NETDEV WATCHDOG` transmit timeouts tied to IOMMU/DMA; and `r8169` keeping PCIe ASPM L1 off so the CPU idles at C2/C3. Before you swap drivers or add `pcie_aspm=off` to the kernel command line, use `lspci -nnk`, `ethtool --show-eee` and `journalctl -k` to find which of the four you actually have — one is a single `ethtool` command, one is a driver package, and one is a BIOS setting.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if a Proxmox VE 9 or Debian host logs carrier drops or <code>NETDEV WATCHDOG: ... transmit queue 0 timed out</code> on an RTL8125, 8125B, 8125BG or 8125D port while the same machine is stable on Windows with Realtek's driver; if a 2.5GbE link drops every few seconds to minutes but a 1GbE link or a 10/100/1000 switch port is solid; if <code>lspci -nnk</code> says <code>Kernel driver in use: r8169</code> and <code>ethtool --show-eee</code> shows <code>EEE status: enabled - active</code> on a 2.5GbE link; or if the host idles at C2/C3 and <code>lspci -vv</code> shows <code>ASPM L1 Disabled</code> on the NIC and its root port. <strong>Before changing anything:</strong> read the chip <code>XID</code> in the <code>r8169 ... XID %x</code> probe line (<code>0x641</code> is RTL8125B, <code>0x688</code>/<code>0x689</code> is RTL8125D) and check whether this port is your Proxmox management interface — blacklisting r8169 and rebooting can cost you SSH access. <strong>Not this guide:</strong> USB 2.5GbE adapters built on RTL8156 (<code>r8152</code>), which the r8125-dkms README explicitly excludes; the <code>can't disable ASPM; OS doesn't have ASPM control</code> boot line from Intel i226-V (<a href="/blog/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control/">the 14th article</a>); <code>igc: Failed to read reg 0xc030</code> / <code>PCIe link lost</code> on I225-V/I226-V (<a href="/blog/igc-failed-to-read-reg-0xc030-pcie-link-lost/">the 16th article</a>); and NVMe APST/ASPM drops (<a href="/blog/nvme-controller-is-down-csts-0xffffffff-apst-vs-link/">the 18th article</a>), which share the words ASPM and power states but not the hardware. Each symptom below has its own row.</p>
</div>

**Verified against 2026-12-19:** `drivers/net/ethernet/realtek/r8169_main.c` at `master`; the awesometic/realtek-r8125-dkms README, the 9.018.00-1 release (published 2026-07-25) and release history back to 9.010.01-2; Proxmox forum thread 168975; omacom/omarchy issue #16771; Arch Linux forum thread 305277; Lennar Kivistik's September 2025 Proxmox network diagnostics article (an Intel e1000e case, used here only for how to read EEE/ASPM output); Zero Zero Lab's 2026-04-05 RTL8125B ASPM article; awesometic issues #25 and #55; the kernel parameters reference.

## Four failures behind one card name

Each row is a different layer. Only row 2 calls for a different driver; row 1 and row 4 are fixed inside the driver you already have, and row 3 followed the reporter to every driver and kernel they tried.

| Symptom / dmesg clue | Likely layer | First check | Primary fix |
| :--- | :--- | :--- | :--- |
| 2.5GbE link drops every few seconds to minutes; the same port is rock-steady at 1GbE | EEE negotiation | `ethtool --show-eee <iface>` shows `EEE status: enabled - active` while linked at 2500Mb/s | `ethtool --set-eee <iface> eee off`, made persistent with a systemd oneshot (Step 1) |
| `RTL8125D, XID 688` (rev 0c): `Link is Down` / `Link is Up - 100Mbps/Full` every 1–3 s even on a 10/100 switch; `ethtool -S` shows no errors | `r8169` driver and firmware | `lspci -nnk` (`Kernel driver in use: r8169`) + `dmesg \| grep -i r8169` | `realtek-r8125-dkms` 9.018.00-1, blacklist `r8169`, `update-initramfs -u`, reboot (Step 2) |
| `NETDEV WATCHDOG: CPU: 1: transmit queue 0 timed out 5202ms`; `rtl_rxtx_empty_cond == 0`; kernel, distro, driver and `pcie_aspm` changes do nothing | IOMMU / DMA mapping | `lspci -nnv -s <addr> \| grep IOMMU` and `dmesg \| grep -Ei 'DMAR\|AMD-Vi\|iommu'` | Test `iommu=pt`; if PCI passthrough is unused, turn IOMMU off in the BIOS (Step 3) |
| Link is stable, but the CPU idles at C2/C3 and `lspci -vv` shows `ASPM L1 Disabled` | `r8169` disables ASPM L1 by default | `cat /sys/bus/pci/devices/<PCI address>/link/l1_aspm`, `powertop` | `echo 1 > .../link/l1_aspm` via a systemd service, or move to `r8125-dkms` (Step 4) |

Read the table as a decision, not a menu. If the link drops only at 2.5GbE, start with EEE. If the probe line names RTL8125D and the link flaps from the first second after boot, go to the driver. If `NETDEV WATCHDOG` appears on a multi-port card that worked on Windows, check IOMMU before touching the driver. If nothing is broken except idle power, that is ASPM, not a fault.

![Isometric illustration of four small dioramas on a white board: a cable joint with an amber valve, a chip with a flapping amber indicator, a mint arch with cubes passing through, and a staircase of four power slabs topped by a glowing chip](/images/realtek-rtl8125-2-5gbe-r8169-vs-r8125-dkms-proxmox-linux-1.jpg)

## What Linux binds: r8169, r8125, and the XID line

Two drivers claim the same PCI ID `10ec:8125`. `r8169` is the in-tree driver that ships with every kernel, including Proxmox's. `r8125` is Realtek's out-of-tree driver, packaged as a DKMS module by awesometic so it rebuilds for new kernels. They do not cooperate: the README notes that the existing `r8169` module is loaded ahead of `r8125` and prevents it from working, which is why the install ends with a blacklist and an initramfs rebuild.

The probe line tells you which chip you have before any driver question matters. `drivers/net/ethernet/realtek/r8169_main.c` maps the XID (the chip revision reported by the MAC) to a name, an internal MAC version and a firmware file:

| `r8169 ... XID` | Chip | MAC version | Firmware r8169 loads |
| :--- | :--- | :--- | :--- |
| `0x609` | RTL8125A | `RTL_GIGA_MAC_VER_61` | `rtl_nic/rtl8125a-3.fw` |
| `0x641` | RTL8125B | `RTL_GIGA_MAC_VER_63` | `rtl_nic/rtl8125b-2.fw` |
| `0x688` | RTL8125D | `RTL_GIGA_MAC_VER_64` | `rtl_nic/rtl8125d-1.fw` |
| `0x689` | RTL8125D | `RTL_GIGA_MAC_VER_64` | `rtl_nic/rtl8125d-2.fw` |

Two real log lines from the reports below show the shape:

```text
r8169 0000:08:00.0 eth1: RTL8125B, 7e:db:75:e7:e6:e0, XID 641, IRQ 44
r8169 0000:82:00.0 eth0: RTL8125D, xx:xx:xx:xx:xx:xx, XID 688, IRQ 249
```

The first is a four-port RTL8125BG card on Proxmox VE (all four ports `XID 641`), the second an ASUS laptop on Linux 7.2 with `RTL8125D, XID 688` and `rev 0c` in `lspci`. The Omarchy reporter confirmed the laptop's `linux-firmware-realtek 20260916-1` already shipped `rtl8125d-1.fw` and `rtl8125d-2.fw`, so the flapping was not a missing firmware file.

![Isometric illustration of a network card socket on a white slab with a grey driver block set aside and a silver mint-trimmed block sliding into the slot beneath a small firmware chip on a ribbon](/images/realtek-rtl8125-2-5gbe-r8169-vs-r8125-dkms-proxmox-linux-2.jpg)

## Diagnostic: four commands, one branch each

Run these before changing anything, and keep the output — after a reboot it is your only record of what the failing state looked like.

```bash
# 1. Which chip is this, and which driver actually holds it?
lspci -nnk -s 01:00.0
#   Kernel driver in use: r8169      <- the bound driver (this is the one that matters)
#   Kernel modules: r8169, r8125     <- every module that claims this PCI ID

# 2. Driver and firmware version as the driver reports them
ethtool -i enp1s0
#   driver: r8169  firmware-version: rtl8125b-2_0.0.2 07/13/20   (in-tree)
#   driver: r8125  version: 9.018.00-NAPI-DASH                    (after Step 2)

# 3. Is EEE negotiated and active on the current link?
ethtool --show-eee enp1s0
#   EEE status: enabled - active    -> suspect row 1
#   EEE status: enabled - inactive  -> the link partner is not advertising EEE; turning it off changes nothing

# 4. What the kernel said at probe and since
journalctl -k | grep -Ei 'r8169|r8125|NETDEV WATCHDOG|rtl_rxtx_empty_cond|ASPM'
#   add up link flaps per boot:
cat /sys/class/net/enp1s0/carrier_changes
```

If command 4 shows `NETDEV WATCHDOG ... transmit queue 0 timed out` or `rtl_rxtx_empty_cond == 0`, go to Step 3. If command 3 says `EEE status: enabled - active` and the link is at 2500Mb/s, go to Step 1. If command 1 shows `r8169` bound to an `XID 688` RTL8125D and the log repeats `Link is Down` / `Link is Up - 100Mbps/Full`, go to Step 2. If the log is clean and the only complaint is idle power, go to Step 4.

## Step 1 — Turn off EEE and see whether 2.5GbE stabilizes

The Arch Linux forum thread 305277 is the clean case. The original poster was already running the `r8125` driver with `r8169` blacklisted and had tried `pcie_aspm=off pcie_port_pm=off`, `pcie_port_pm=off pcie_aspm.policy=performance`, and `pcie_aspm=performance pcie_port_pm=off`; the link still dropped under load with `dhcp lease lost, link down, lost carrier`. What solved it was:

```bash
sudo ethtool --show-eee en0
sudo ethtool --set-eee en0 eee off
```

and a systemd oneshot to reapply it at boot. A second reporter in the same thread (December 2025) had an RTL8125BG on the in-tree `r8169` driver: "I can't maintain a stable 2.5Gb link (no problems with a 1Gb link). It disconnects every few seconds or minutes. I tried the r8125 driver, and many other settings without success. With this fix, no disconnects anymore, for hours." That is the signature of row 1: the failure scales with the 2.5GbE rate, not with the driver.

Read the output carefully before you write anything, because `ethtool --show-eee` has four different fields. Lennar Kivistik's Proxmox write-up (an Intel e1000e case, but the reading rules apply to any NIC) makes the point: `disabled`, `enabled - active`, `enabled - inactive`, the supported modes, the advertised modes and the link partner's advertised modes are not the same claim. If EEE is already `enabled - inactive` or the partner reports `Not reported`, EEE is not negotiating and switching it off proves nothing. The Omarchy RTL8125D report is the example: its `ethtool --show-eee` during the flapping showed `EEE status: enabled - inactive`, partner `Not reported`, and no EEE change helped because the fault was the driver.

```bash
# 1. Record the state before changing it
ethtool --show-eee enp1s0 | tee ~/eee-before.txt

# 2. Applies to the running link only - try it live first
ethtool --set-eee enp1s0 eee off

# 3. Confirm the field changed
ethtool --show-eee enp1s0 | grep 'EEE status'
#   EEE status: disabled   -> applied to the interface (not yet persistent)
```

`/etc/systemd/system/disable-eee.service` makes it survive every boot (this is the unit from Arch thread 305277, with the interface name changed):

```ini
[Unit]
Description=Disable Energy-Efficient Ethernet for enp1s0
After=network.target

[Service]
Type=oneshot
ExecStart=/usr/sbin/ethtool --set-eee enp1s0 eee off
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
```

```bash
# 1. Install and enable the unit
systemctl daemon-reload
systemctl enable --now disable-eee.service

# 2. Verify it ran and applied
systemctl status disable-eee.service --no-pager
ethtool --show-eee enp1s0 | grep 'EEE status'
#   EEE status: disabled

# 3. If the NIC is a Proxmox bridge port, confirm the bridge is still up
ip -br link show enp1s0
```

The interface name is per system (`en0` in the thread, `enp1s0` here) and the setting is per interface. `ethtool` must be installed (`apt install ethtool` on Proxmox). If you have a bonded or bridged management port, leave the oneshot as `Type=oneshot` with `After=network.target` and check `ip -br link` after enabling it — it only changes a PHY setting and does not bounce the link.

![Isometric illustration of an Ethernet plug and cable passing through a mint valve wheel, with a small power-save leaf fading on the wire and a gear and clock beside it](/images/realtek-rtl8125-2-5gbe-r8169-vs-r8125-dkms-proxmox-linux-3.jpg)

## Step 2 — Move from r8169 to r8125-dkms (9.018.00-1)

The RTL8125D reports in omacom/omarchy issue #16771 (opened 2026-10-27) are the case for replacing the driver. On Omarchy 4.0.6.1 with Linux 7.2.8-9-omarchy, and again on 4.5.0-3 with 7.2.15-1-omarchy on a second board (ASUS ROG Strix SCAR 16 G635LR, subsystem `1043:208f`; MSI PRO B840M-B, subsystem `1462:7e76`), an RTL8125 rev 0c (`RTL8125D, XID 688`) on `r8169` flapped:

```text
r8169 0000:82:00.0 enp130s0: Link is Down
r8169 0000:82:00.0 enp130s0: Link is Up - 100Mbps/Full - flow control rx/tx
```

The reporter counted 47, 195 and 434 link-down events in three boots on one day, including 39 after a full power-off; the link never stayed at gigabit and against a 1G partner came up `100Mbps/Full (downshifted)`. `ethtool -S` showed no errors and dmesg had no `r8169` error other than the link messages; the same cable and switch port gave 1 Gbps on another PC, and Windows with Realtek's driver worked. Reloading `r8169` on the wedged boot logged `rtl_rxtx_empty_cond == 0 (loop: 42, delay: 100)`. Installing the Arch `r8125-dkms` package (driver 9.018.00, built against 7.2.15) and blacklisting `r8169` fixed it on both boards: 1000Mb/s right away, zero link drops. On Omarchy that was `yay -S r8125-dkms`, a blacklist file, `sudo limine-mkinitcpio` and reboot.

On Proxmox the equivalent is awesometic's DKMS package. The latest release is **9.018.00-1** (published 2026-07-25; Debian package 9.018.00-1, Realtek driver 9.018.00, built on Ubuntu 24.04 by GitHub Actions, with the `.deb` attached). Do not install the 9.016.00-1 pre-release from August 2025: the author marked it pre-release and removed its package file after his own controller vanished from `lspci` after a reinstall and reboot, and recovered it only with a cold boot. 9.016.01-1 and 9.018.00-1 superseded it.

Install kernel headers first. DKMS has to compile the module against the running Proxmox kernel, and PVE manages its own kernel flavour:

```bash
# 1. Headers for the RUNNING Proxmox kernel must exist before DKMS builds
apt update
apt install -y dkms build-essential pve-headers-$(uname -r)
#   Newer PVE releases also accept the metapackage:
#   apt install -y dkms build-essential proxmox-default-headers

# 2. Download the 9.018.00-1 Debian package from GitHub Releases
wget https://github.com/awesometic/realtek-r8125-dkms/releases/download/9.018.00-1/realtek-r8125-dkms_9.018.00-1_amd64.deb
dpkg -i realtek-r8125-dkms_9.018.00-1_amd64.deb
apt --fix-broken install   # only if dpkg reports missing dependencies

# 3. Confirm DKMS built and installed it for this kernel
dkms status
#   r8125/9.018.00, 6.14.x-...-pve, x86_64: installed

# 4. Blacklist r8169 so it does not claim the card first (README commands)
tee -a /etc/modprobe.d/blacklist-r8169.conf > /dev/null <<'EOT'
# To use r8125 driver explicitly
blacklist r8169
EOT
update-initramfs -u

# 5. Reboot, then verify what is bound
reboot
```

The README also offers the Launchpad PPA (`add-apt-repository ppa:awesometic/ppa`, then `apt install realtek-r8125-dkms`), which it marks as recommended for getting newer builds through `apt`. The `autorun.sh` route is Realtek's own script and does not use DKMS, so nothing rebuilds it on the next kernel upgrade.

After the reboot:

```bash
# 1. Bound driver and version
ethtool -i enp1s0 | grep -E 'driver|version'
#   driver: r8125
#   version: 9.018.00-NAPI-DASH

# 2. PCI binding view
lspci -nnk -s 01:00.0 | grep -E 'Kernel driver|Kernel modules'
#   Kernel driver in use: r8125
#   Kernel modules: r8169, r8125

# 3. r8169 should no longer be loaded
lsmod | grep -i r8169
#   (empty)
```

Two things surprise people here. `Kernel modules: r8169, r8125` can still appear after the blacklist — it is the list of modules whose alias table claims the PCI ID, not what is loaded; `Kernel driver in use:` and `ethtool -i` are the answer. And if this NIC is the host's only network port, do the reboot from the console or a virtual console, not over SSH. `blacklist r8169` plus a DKMS module that failed to build for a new kernel leaves the port with no driver at all.

The r8125 driver exposes module parameters such as `aspm` and `eee_enable` (`modinfo r8125` lists them), but the maintainer noted in issue #25 that the list shows the available parameters, not their current values, and this module has no `/sys/module/r8125/parameters` interface to read them back — verify behaviour from `ethtool` and dmesg, not from `modinfo`.

![Isometric illustration of a crane lowering a new mint-trimmed driver block into a white server slab beside a barrier gate, with a stack of blank kernel cards and a looping mint arrow below](/images/realtek-rtl8125-2-5gbe-r8169-vs-r8125-dkms-proxmox-linux-4.jpg)

## Step 3 — NETDEV WATCHDOG and rtl_rxtx_empty_cond: the IOMMU branch

Proxmox forum thread 168975 is the counterexample to "just swap the driver". A user put a cheap quad-port RTL8125BG card (`10ec:8125`, `rev 05`, all four ports `XID 641`) into Proxmox VE and got:

```text
NETDEV WATCHDOG: CPU: 1: transmit queue 0 timed out 5202ms
```

The card worked on Windows, the host's onboard Intel NIC worked, and each RTL8125 port listed `IOMMU group 20` (through `23`) in `lspci -nnv`. Over ten hours the reporter tried kernel 6.5, kernel 6.14, Fedora bare metal, and the out-of-tree `r8125` driver on all of those configurations — same timeouts. The thread is marked solved with one line: disabling IOMMU in the BIOS fixed it, and "disabling it by kernel params didn't make the card work". The driver was never the difference; what Linux turned on was.

When r8169 itself prints `rtl_rxtx_empty_cond == 0 (loop: 42, delay: 100)` it is a different piece of evidence from the watchdog, but it belongs to the same class of symptom: the MAC stopped moving packets. `rtl_wait_txrx_fifo_empty()` writes `StopReq` to `ChipCmd` for the RTL8125-class MACs and waits for the MCU's `RXTX_EMPTY` bits and the `IntrMitigate` `0x0103` bits; `rtl_loop_wait()` polls 42 times 100 µs apart and logs the failed condition. The timeout means the driver's reset path could not drain the FIFOs in about 4.2 ms.

```bash
# 1. Is this NIC behind an IOMMU group?
lspci -nnv -s 08:00.0 | grep -i 'IOMMU group'
#   Flags: ... IOMMU group 20   -> the IOMMU is translating this device's DMA

# 2. Is the IOMMU active, and as what?
dmesg | grep -Ei 'DMAR|AMD-Vi|iommu' | head -20
ls /sys/kernel/iommu_groups | wc -l

# 3. What did we ask the kernel for?
cat /proc/cmdline | tr ' ' '\n' | grep -Ei 'iommu|dmar'
#   intel_iommu=on | amd_iommu=on | iommu=pt | ... (empty if firmware default only)
```

Then pick the branch that matches your host:

- **PCI passthrough is not used on this host.** Turning IOMMU off in the BIOS/UEFI (the option may be labelled IOMMU, VT-d, or AMD-Vi alongside a separate "enable" switch) is the change that solved thread 168975. After reboot, confirm the `IOMMU group` text is gone from `lspci -nnv` and the watchdog stays away over the interval that used to fail.
- **You do need passthrough or SR-IOV.** Try `iommu=pt` (pass-through mode) before giving up IOMMU entirely. On a Proxmox host using systemd-boot the kernel command line lives in `/etc/kernel/cmdline` and is applied with `proxmox-boot-tool refresh`; on GRUB it is `GRUB_CMDLINE_LINUX_DEFAULT` in `/etc/default/grub` plus `update-grub`. Reboot and read `/proc/cmdline` back. Note the caveat from thread 168975: removing IOMMU by kernel parameter alone did not fix that reporter's card, so record whether `iommu=pt` holds the link across the failure interval rather than assuming it did.

![Isometric illustration of a tall silver gate arch with a blank grid panel, mint cubes streaming through it toward a white server tower, and one amber cube left outside the gate](/images/realtek-rtl8125-2-5gbe-r8169-vs-r8125-dkms-proxmox-linux-5.jpg)

## Step 4 — ASPM and idle C-states: re-enable L1 or keep r8125

If nothing is dropping and the complaint is power, this is the row. Zero Zero Lab's April 2026 write-up on an RTL8125B (`rev 05`) in a Lenovo M720q shows what the in-tree driver does: `lspci -vv` reports `LnkCtl: ASPM L1 Disabled` on both the Intel root port and the NIC, and the consequence on an Intel CPU is that idle C-states stay at C2/C3. The article says r8169 keeps ASPM disabled by default for RTL8125 because early revisions were unstable at 2.5GbE, that the re-enable never came back for fixed revisions, that r8125 enables ASPM out of the box, and that r8169 also trails the dedicated driver in throughput.

The kernel source says the same in two functions. At probe:

```c
/* Disable ASPM L1 as that cause random device stop working
 * problems as well as full system hang for some PCIe devices users.
 */
if (rtl_aspm_is_safe(tp)) {
	dev_info(&pdev->dev, "System vendor flags ASPM as safe\n");
	rc = 0;
} else {
	rc = pci_disable_link_state(pdev, PCIE_LINK_STATE_L1);
}
tp->aspm_manageable = !rc;
```

and the test behind it:

```c
/* register is set if system vendor successfully tested ASPM 1.2 */
static bool rtl_aspm_is_safe(struct rtl8169_private *tp)
{
	if (tp->mac_version >= RTL_GIGA_MAC_VER_46 &&
	    r8168_mac_ocp_read(tp, 0xc0b2) & 0xf)
		return true;

	return false;
}
```

So only a board whose firmware set the low nibble of MAC OCP `0xc0b2` gets ASPM left alone, and the probe log then prints `System vendor flags ASPM as safe`. Everything else has L1 switched off by `r8169` itself. If the link later times out, `rtl_task()` calls `pci_disable_link_state(pci_dev, PCIE_LINK_STATE_L1 | PCIE_LINK_STATE_L0S)` and warns once `ASPM disabled on Tx timeout` — the driver treating ASPM as a suspect on its own.

```bash
# 1. What the kernel decided for this device
lspci -vv -s 01:00.0 | grep -i aspm
#   LnkCtl: ASPM L1 Disabled; RCB 64 bytes, LnkDisable- CommClk+
cat /sys/bus/pci/devices/0000:01:00.0/link/l1_aspm
#   0

# 2. Enable L1 for this device only (until reboot)
echo 1 > /sys/bus/pci/devices/0000:01:00.0/link/l1_aspm

# 3. Confirm it stuck
lspci -vv -s 01:00.0 | grep -i aspm
#   LnkCtl: ASPM L1 Enabled; ...

# 4. Which C-states is the CPU reaching?
cat /sys/devices/system/cpu/cpu0/cpuidle/state*/name
```

`/etc/systemd/system/aspm-rtl8125.service` makes the sysfs write persist (from Zero Zero Lab, interface renamed by PCI address):

```ini
[Unit]
Description=Enable ASPM L1 for Realtek RTL8125
After=network.target

[Service]
Type=oneshot
ExecStart=/bin/sh -c 'echo 1 > /sys/bus/pci/devices/0000:01:00.0/link/l1_aspm'
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
```

```bash
systemctl daemon-reload
systemctl enable --now aspm-rtl8125.service
systemctl status aspm-rtl8125.service --no-pager
```

The other route to the same result is Step 2: the r8125 driver enables ASPM without a service. Either way, apply one change at a time and check dmesg for `ASPM disabled on Tx timeout` and `carrier_changes` for a few days; if the chip or board is one of the unstable ones, r8169's default was the safer setting and the change should be reverted. Do not reach for `pcie_aspm=off` here: it stops the OS from managing ASPM at all and leaves firmware's configuration untouched, the `link/` attributes disappear, and later `pcie_aspm.policy=` writes return `-EPERM` — the same trap covered in the [18th article](/blog/nvme-controller-is-down-csts-0xffffffff-apst-vs-link/).

![Isometric illustration of a CPU chip on a mint-lit platform beside a staircase of four power slabs with the top two glowing mint, linked by a thin lane ribbon to a small network card](/images/realtek-rtl8125-2-5gbe-r8169-vs-r8125-dkms-proxmox-linux-6.jpg)

## Verify after reboot

```bash
# 1. Bound driver, version, firmware
ethtool -i enp1s0 | grep -E 'driver|version|firmware-version'

# 2. Link speed and carrier change counter since boot
ethtool enp1s0 | grep -E 'Speed|Duplex|Link detected'
cat /sys/class/net/enp1s0/carrier_changes
#   2 = up once; a number that keeps climbing means the link is still flapping

# 3. EEE state
ethtool --show-eee enp1s0 | grep 'EEE status'

# 4. Kernel parameters and DKMS build
cat /proc/cmdline | tr ' ' '\n' | grep -Ei 'iommu|aspm'
dkms status

# 5. Boot log since the last boot
journalctl -k -b | grep -Ei 'r8169|r8125|NETDEV WATCHDOG|rtl_rxtx_empty_cond|ASPM'
```

A clean afternoon proves little. The Arch thread's link failed every few seconds to minutes, thread 168975 timed out after a while, and Lennar Kivistik's Proxmox host failed after 20 days and 22 hours online — which is why his rules were to change one thing at a time and wait past the old failure interval. Judge each change against that interval and against `carrier_changes`, `EEE status`, and the bound driver, not against uptime. If access to the host is lost during a driver change, the 9.016.00-1 note is the reminder that a controller missing from `lspci` can return after a cold boot (full power removal) before you declare it dead.

## Rollback, cost, and a cold boot

| Change | How to undo | What it costs while applied |
| :--- | :--- | :--- |
| `disable-eee.service` | `systemctl disable --now disable-eee.service`, `rm /etc/systemd/system/disable-eee.service`, `systemctl daemon-reload`; or live `ethtool --set-eee enp1s0 eee on` | EEE off on that link: no reboot persistence without the unit, slightly higher idle power on the wire |
| `blacklist r8169` + `realtek-r8125-dkms` | `apt remove realtek-r8125-dkms` (issue #55), delete `/etc/modprobe.d/blacklist-r8169.conf`, `update-initramfs -u`, reboot | Out-of-tree module: it must rebuild with DKMS for every PVE kernel. Install the matching headers before a kernel upgrade, or the blacklisted r8169 stays unloaded while r8125 has no build for the new kernel — on a management NIC that is a console-only fix. r8125 also misses in-tree kernel fixes |
| README firmware workaround `rm -f /lib/firmware/rtl_nic/rtl8125*` (only when both drivers are needed) | `apt install --reinstall pve-firmware` (or `linux-firmware` on Debian) | Must be reapplied after every kernel or firmware package update, and it removes firmware for every RTL8125 port on the host |
| IOMMU off in BIOS, or `iommu=pt` on the command line | Re-enable in BIOS; or remove the parameter from `/etc/kernel/cmdline` + `proxmox-boot-tool refresh` (systemd-boot) or `/etc/default/grub` + `update-grub`, reboot, check `/proc/cmdline` | IOMMU off: no PCI passthrough, no SR-IOV, no device assignment; VMs with passed-through devices lose them. `iommu=pt` keeps isolation for assigned devices |
| `aspm-rtl8125.service` / `link/l1_aspm` | `echo 0 > /sys/bus/pci/devices/0000:01:00.0/link/l1_aspm`, disable and remove the unit | L1 power saving on one link; on an unstable board the link may drop, and r8169 will switch L1 and L0S off itself on a Tx timeout and log `ASPM disabled on Tx timeout` |

Save the files you are about to edit first:

```bash
cp /etc/network/interfaces /etc/network/interfaces.bak
cp /etc/kernel/cmdline /etc/kernel/cmdline.bak     # Proxmox with systemd-boot
cp /etc/default/grub /etc/default/grub.bak          # Proxmox with GRUB
```

## Ten things that waste a week

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Installing r8125-dkms as the first move | The same drops continue after the driver swap | EEE (thread 305277, reporter already on r8125 with r8169 blacklisted) and IOMMU (thread 168975, tried r8125 on every config) remain after the swap. Match the row first |
| `dpkg -i` before kernel headers are installed | No `r8125.ko`; `dkms status` shows a failed build | DKMS needs the running kernel's headers: `pve-headers-$(uname -r)` (or `proxmox-default-headers`) plus `build-essential` |
| Picking 9.016.00-1 | No `.deb` asset on that release, marked pre-release | The author pulled the package after his controller disappeared from `lspci`; use 9.018.00-1 (2026-07-25) |
| Declaring the card dead when it vanishes from `lspci` after a reboot | No interface and no PCI device | The 9.016.00-1 note: a cold boot (remove power) cleared the residual state and the controller came back. Try that before RMA |
| Expecting r8125 to load beside r8169 | `lsmod \| grep -i r8169` still lists `r8169` | README: `r8169` loads first and prevents `r8125` from working; blacklist it, `update-initramfs -u`, reboot |
| Reading `Kernel modules: r8169, r8125` as two loaded drivers | Second-guessing a working `r8125` setup | That line lists every module claiming the PCI ID; `Kernel driver in use:` and `ethtool -i` show which one is bound |
| Switching EEE off when the output says `enabled - inactive` | Nothing changes | Inactive or `Not reported` means the partner is not advertising EEE; the Omarchy RTL8125D flapping showed exactly that and needed the driver. Supported, advertised, enabled and active are four fields |
| Testing on a 1GbE link | "It's stable, so the NIC is fine" | The Arch thread reporter had drops only at 2.5G ("no problems with a 1Gb link"); the RTL8125D came up at 100Mb/s downshifted against a 1G partner and flapped. Test at the speed you actually run |
| Adding `pcie_aspm=off` to fix ASPM | Idle power is unchanged and `link/l1_aspm` is gone | `pcie_aspm=off` leaves firmware's ASPM state untouched and stops OS management; r8169's issue is that it disables L1 itself. Use the per-device `link/l1_aspm` or `pcie_aspm.policy=` |
| Editing `/etc/default/grub` on a systemd-boot Proxmox host | `update-grub` succeeds but `/proc/cmdline` never changes | Proxmox systemd-boot hosts read `/etc/kernel/cmdline`; apply with `proxmox-boot-tool refresh` |

## FAQ

**Do I need r8125-dkms to fix RTL8125 drops on Proxmox 9?**
Not always, and usually not first. Match the symptom to the decision table. In Arch forum thread 305277 the reporter was already running the r8125 driver with r8169 blacklisted and still lost the link until EEE was turned off with `ethtool --set-eee`; a second reporter in the same thread on r8169 with drops only at 2.5GbE was fixed the same way. The RTL8125D (rev 0c, XID 688) link flapping in omacom/omarchy issue #16771 did need the r8125 driver (9.018.00), because the in-tree r8169 never held the link. The quad-port RTL8125BG NETDEV WATCHDOG case in Proxmox forum thread 168975 kept timing out on both r8169 and r8125 across kernel 6.5, kernel 6.14 and Fedora until IOMMU was turned off in the BIOS. Move to realtek-r8125-dkms 9.018.00-1 when the drop is a driver or firmware failure, not as an opening move.

**Why does r8169 keep ASPM L1 disabled on an RTL8125, and should I enable it?**
At probe r8169 calls `rtl_aspm_is_safe()`. It returns true only when the chip is a newer MAC and the low nibble of MAC OCP register `0xc0b2` is set, the register Realtek uses to mark a platform that has tested ASPM L1.2. Otherwise r8169 calls `pci_disable_link_state(pdev, PCIE_LINK_STATE_L1)`, with the comment that ASPM L1 causes random device stop-working problems and full system hangs for some PCIe devices. The cost is idle power: Zero Zero Lab reports Intel CPUs staying at C2/C3. You can re-enable L1 for one device with `echo 1 > /sys/bus/pci/devices/<PCI address>/link/l1_aspm` (wrap it in a systemd oneshot to survive reboot), or move to r8125, which the same article says enables ASPM out of the box. Test at 2.5GbE and watch dmesg for `ASPM disabled on Tx timeout`: that line means r8169 has just turned L1 and L0S back off after a transmit timeout, so the default was right for that link.

**What does `rtl_rxtx_empty_cond == 0 (loop: 42, delay: 100)` mean?**
It comes from `rtl_loop_wait()` in r8169. During a reset, `rtl_wait_txrx_fifo_empty()` writes `StopReq` to `ChipCmd` for RTL8125-family MACs and waits for the MCU register's `RXTX_EMPTY` bits (`rtl_rxtx_empty_cond`) and then the `IntrMitigate` `0x0103` bits (`rtl_rxtx_empty_cond_2`). The helper polls 42 times at 100 microseconds and, if the condition is still false, prints `"<condition> == 0 (loop: 42, delay: 100)"`. It means the MAC did not drain its TX/RX FIFOs within about 4.2 ms, so the driver's reset path could not finish. The Omarchy RTL8125D report saw it when reloading r8169 on a link that was already flapping. It is a symptom of a stuck MAC and the r8169 counterpart of the NETDEV WATCHDOG timeout, not a separate fault.

## Sources

- awesometic/realtek-r8125-dkms — README (install paths, `blacklist r8169`, `update-initramfs -u`, RTL8156/RTL8152 excluded): https://github.com/awesometic/realtek-r8125-dkms
- awesometic/realtek-r8125-dkms — Releases (9.018.00-1, 2026-07-25; 9.016.01-1; 9.016.00-1 pre-release cold-boot note): https://github.com/awesometic/realtek-r8125-dkms/releases
- awesometic/realtek-r8125-dkms issue #25 — `modinfo r8125` parameter list is not live state: https://github.com/awesometic/realtek-r8125-dkms/issues/25
- awesometic/realtek-r8125-dkms issue #55 — PVE kernel headers, `NETDEV WATCHDOG` with r8125 9.013.02 on PVE 8.2: https://github.com/awesometic/realtek-r8125-dkms/issues/55
- Proxmox forum thread 168975 — quad-port RTL8125BG, `NETDEV WATCHDOG: CPU: 1: transmit queue 0 timed out 5202ms`, resolved by disabling IOMMU in BIOS: https://forum.proxmox.com/threads/i-cant-get-my-rtl8125bg-network-card-to-work-on-proxmox-in-any-way.168975/
- omacom/omarchy issue #16771 — RTL8125D (rev 0c, XID 688) r8169 link flapping, r8125-dkms 9.018.00 fix, `rtl_rxtx_empty_cond == 0`: https://github.com/omacom/omarchy/issues/16771
- Arch Linux forum thread 305277 — `dhcp lease lost, link down, lost carrier`, solved by `ethtool --set-eee ... eee off` and `disable-eee.service`; RTL8125BG on r8169 follow-up: https://bbs.archlinux.org/viewtopic.php?id=305277
- Lennar Kivistik — "The Proxmox Network Cable I Kept Replugging" (September 2025): EEE/ASPM output fields, one change at a time, 20 days 22 hours to failure: https://lennarkivistik.com/howtos/2025/proxmox-network-disconnects-eee-aspm/
- Zero Zero Lab — "Enabling ASPM on a Realtek RTL8125B 2.5GbE NIC in Proxmox/Linux" (2026-04-05): https://00l.uk/2026/04/05/enabling-aspm-on-a-realtek-rtl8125b-2-5gbe-nic-in-proxmox-linux/
- Linux kernel — `drivers/net/ethernet/realtek/r8169_main.c` (XID table, `rtl_aspm_is_safe()`, `rtl_loop_wait()`, `rtl_wait_txrx_fifo_empty()`, `rtl_task()`): https://github.com/torvalds/linux/blob/master/drivers/net/ethernet/realtek/r8169_main.c
- Linux kernel parameters reference (`iommu=pt`, `pcie_aspm=`): https://docs.kernel.org/admin-guide/kernel-parameters.html
- Realtek PCIe FE/GbE/2.5G/5G/10G software download page (`r8125` 9.018.00 for kernel up to 7.1, 2026/07/03): https://www.realtek.com/Download/List?cate_id=584
