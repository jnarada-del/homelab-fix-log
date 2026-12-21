---
title: 'Intel e1000e Detected Hardware Unit Hang on Proxmox VE 9: Fix TSO Offload Drops on I219 and 82579'
description: 'Fix Intel e1000e Detected Hardware Unit Hang on Proxmox VE 8/9: why TSO breaks bridged VM traffic on I219, why offload-tso fails, and persistent ethtool fixes.'
pubDate: 2026-12-21
updatedDate: 2026-12-21
category: "Hardware"
tags:
  - e1000e
  - proxmox
  - intel-i219
  - hardware
  - ethtool
testedVersion: "Proxmox VE 8.4 – 9.0 (kernels 6.8.12-9-pve, 6.14.11-x-pve, 6.17.2-1-pve); Intel e1000e (I219-LM, I219-V, I217-LM, 82579LM, 82574L)"
heroImage: "/images/intel-e1000e-detected-hardware-unit-hang-proxmox-tso-offload-fix.jpg"
heroImageAlt: "Isometric illustration of a silver server tower beside a glowing mint network chip, a stream of translucent packets passing through a glass channel toward an amber boundary ring where one long packet jams, while a side lane with a silver lever routes mint packets around the gate to a row of small VM boxes"
faq:
  - q: "Why does Intel e1000e log Detected Hardware Unit Hang on Proxmox VE 9?"
    a: "It is a hardware erratum in the TSO path of the Intel e1000e driver, not a failing cable or a dead NIC. When the first buffer of a TSO packet is long and a 4 KB boundary falls 1 to 16 bytes after the TCP checksum field, the NIC repeats a DMA read, sends stream data from 128 bytes earlier with a valid checksum, and then stalls the Tx DMA with Detected Hardware Unit Hang in the kernel log. Andre Brait's October 2026 patch series reproduced it on an I219-LM (8086:15bb) and matched it to Intel errata 82571/82572 #76, 82574 #17 and 82583V #7. Forwarded guest traffic through tun/vhost-net onto a bridged e1000e port produces exactly those long first-buffer TSO packets, which is why Proxmox VE hosts with VMs or backups hit it within minutes. The v3 patch (2026-10-24, reviewed by Intel's Aleksandr Loktionov on 2026-10-26) is not in torvalds/linux master as of 2026-12-21, so Proxmox VE 8.4 and 9.0 kernels including 6.8.12-9-pve, 6.14.11-x-pve and 6.17.2-1-pve still need the ethtool workaround."
  - q: "Why did offload-tso off in /etc/network/interfaces not survive a reboot?"
    a: "Because the offload-* lines are not a hook that the physical bridge slave reliably reads. Reporters in Proxmox forum thread 106001 had offload-gso off, offload-gro off, offload-tso off and the rest under iface eno1 inet manual, yet ethtool -k eno1 still showed the features on; the lines are either ignored for that interface or sit on the wrong block (vmbr0 instead of the physical port), and a manual ethtool -K run is runtime-only anyway. Put post-up /sbin/ethtool -K eno1 gso off gro off tso off tx off rx off rxvlan off txvlan off sg off under iface eno1 inet manual and apply it with ifreload -a, or create a systemd oneshot unit such as /etc/systemd/system/disable-nic-offload-eno1.service that runs After=network.target with RemainAfterExit=true, then confirm with ethtool -k eno1 after a reboot."
  - q: "Will a Proxmox kernel update fix the e1000e TSO hang, or do I need ethtool?"
    a: "As of 2026-12-21 no Proxmox VE 8.4 or 9.0 kernel carries the fix. The upstream v3 patch that caps the first data descriptor of a TSO packet at 3 * (max_read_request - 4) bytes, 372 bytes on the I219, was posted on 2026-10-24 and reviewed by Intel on 2026-10-26, but drivers/net/ethernet/intel/e1000e/netdev.c in torvalds/linux master has no such change. Until a kernel with that patch arrives in proxmox-default-kernel, disable the offloads with ethtool -K eno1 tso off gso off gro off (or the full eight-feature set) and persist it with a post-up hook or a systemd oneshot service. Pinning an older kernel such as 6.8.12-8-pve only works around some hosts and freezes security updates."
sources:
  - title: "andrebrait/e1000e-i219-tso-hang — Intel I219 (e1000e) transmit hang and payload corruption on TSO packets whose headers cross a 4 KB boundary: reproducer, tools, evidence"
    url: "https://github.com/andrebrait/e1000e-i219-tso-hang"
  - title: "netdev — [PATCH iwl-net v3] e1000e: work around TSO erratum that corrupts data and hangs Tx (Andre Brait, 2026-10-24)"
    url: "https://lists.openwall.net/netdev/2026/10/24/5"
  - title: "netdev — RE: [PATCH iwl-net v3] e1000e: work around TSO erratum that corrupts data and hangs Tx (Reviewed-by: Aleksandr Loktionov, Intel, 2026-10-26)"
    url: "https://lists.openwall.net/netdev/2026/10/26/443"
  - title: "torvalds/linux — drivers/net/ethernet/intel/e1000e/netdev.c (master, checked 2026-12-21)"
    url: "https://github.com/torvalds/linux/blob/master/drivers/net/ethernet/intel/e1000e/netdev.c"
  - title: "Community Scripts — Intel e1000e NIC Offloading Fix (Proxmox VE helper script, systemd unit, undo steps)"
    url: "https://community-scripts.org/docs/tools/pve/nic-offloading-fix"
  - title: "Proxmox Support Forum — e1000e nic hangs in 6.17 (thread 175207: 82579LM and 82574L on PVE 9.0.0, kernel 6.17.2-1-pve)"
    url: "https://forum.proxmox.com/threads/e1000e-nic-hangs-in-6-17.175207/"
  - title: "Proxmox Support Forum — Proxmox 6.8.12-9-pve kernel has introduced a problem with e1000e Driver and network connection lost after some hours (thread 164439)"
    url: "https://forum.proxmox.com/threads/proxmox-6-8-12-9-pve-kernel-has-introduced-a-problem-with-e1000e-driver-and-network-connection-lost-after-some-hours.164439/"
draft: false
---

**Short answer:** Intel's `e1000e` driver hangs with `Detected Hardware Unit Hang` because a TSO packet whose first buffer is long and whose headers end 1–16 bytes before a 4 KB boundary triggers a documented Intel erratum: the NIC repeats a DMA read, sends stream data from 128 bytes earlier with a valid checksum, then stalls the Tx DMA. Forwarded VM traffic through `tun`/`vhost-net` onto a bridged I219, I217, 82579 or 82574 port produces exactly those packets, which is why Proxmox VE 8.4 and 9.0 hosts (`6.8.12-9-pve`, `6.14.11-x-pve`, `6.17.2-1-pve`) lose the network during VM backups and large transfers. The upstream fix (v3 patch, 2026-10-24) is reviewed but not merged as of 2026-12-21, so the working fix today is to turn TSO offload off with `ethtool -K <iface> tso off gso off gro off` and make that setting persist through reboot with a `post-up` hook or a systemd oneshot service — not with `offload-tso off` in `/etc/network/interfaces`.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if a Proxmox VE 8.4 or 9.0 host with an onboard Intel I219-LM, I219-V, I217-LM, 82579LM or 82574L (<code>lspci -nnk</code> shows <code>Kernel driver in use: e1000e</code>) loses its network during VM backups, VM-to-VM or VM-to-NAS transfers, or VLAN-tagged guest traffic while the same machine is stable on Windows or on a Realtek/Intel I210 card; if <code>journalctl -k</code> shows <code>e1000e 0000:00:1f.6 eno1: Detected Hardware Unit Hang:</code> or <code>Reset adapter unexpectedly</code>; or if the link dies only when the host is idle and does not come back until you pull power or toggle the switch port. <strong>Also exposed, silently:</strong> anyone who added <code>offload-tso off</code> (or <code>offload-gso</code>, <code>offload-gro</code>, …) to <code>/etc/network/interfaces</code> and trusted it — <code>ethtool -k <iface></code> after a reboot often still reports <code>tcp-segmentation-offload: on</code>; and anyone who ran <code>ethtool -K</code> once in a shell and never checked after <code>ifreload -a</code> or the next kernel update. <strong>Not this problem:</strong> Intel I225-V/I226-V ports using the <code>igc</code> driver — <code>igc: Failed to read reg 0xc030</code> and <code>PCIe link lost</code> (<a href="/blog/igc-failed-to-read-reg-0xc030-pcie-link-lost/">igc PCIe link lost post</a>), <code>can't disable ASPM; OS doesn't have ASPM control</code> on I226-V (<a href="/blog/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control/">I226-V ASPM post</a>), and <code>NETDEV WATCHDOG</code> timeouts on Realtek RTL8125 (<a href="/blog/realtek-rtl8125-2-5gbe-r8169-vs-r8125-dkms-proxmox-linux/">RTL8125 r8169 vs r8125-dkms post</a>) share the words "network drops" but not the driver or the fix. Each symptom below has its own row.</p>
</div>

**Verified against 2026-12-21:** `drivers/net/ethernet/intel/e1000e/netdev.c` in `torvalds/linux` master has no TSO-erratum workaround (`tx_hdr_buf_max` is absent; the file's last commit is 2026-10-09), so the v3 patch is still unmerged; `[PATCH iwl-net v3] e1000e: work around TSO erratum that corrupts data and hangs Tx` (Andre Brait, 2026-10-24, Message-ID `20261024004630.24579-1-andrebrait@gmail.com`), its `Reviewed-by: Aleksandr Loktionov` reply (Intel, 2026-10-26), the `andrebrait/e1000e-i219-tso-hang` repository and README; Proxmox forum threads 175207 (PVE 9.0.0, kernel 6.17.2-1-pve, 82579LM and 82574L) and 164439 (6.8.12-9-pve, I217-LM and I219-LM); Proxmox forum thread 106001 and the PVE network configuration wiki for the `post-up` / `offload-*` behavior; the Community Scripts `nic-offloading-fix` documentation (unit text, checks, undo).

## Which row is you?

Four different failures produce the same "the network died" incident. Find the exact string you see, then go to the fix for that row — only the first row is the TSO erratum itself.

| Symptom / exact log | Layer | Why it happens | Primary fix |
| :--- | :--- | :--- | :--- |
| `e1000e 0000:00:1f.6 eno1: Detected Hardware Unit Hang:` repeats (followed by `TDH`, `TDT`, `next_to_use`, `next_to_clean`, `MAC Status`, `PHY Status`, `PCI Status`) and `Reset adapter unexpectedly`; VMs, backups or large transfers stall for minutes then recover or stay dead | NIC Tx DMA / TSO (`e1000e`) | A TSO packet with a long first buffer and a 4 KB boundary 1–16 bytes after the TCP checksum field hits Intel's documented erratum (82571/82572 #76, 82574 #17, 82583V #7; reproduced on I219-LM). The NIC repeats a DMA read, emits data from 128 bytes earlier with a valid checksum, and hangs the Tx DMA; bridged VM traffic via `tun`/`vhost-net` generates those packets | `ethtool -K <iface> tso off gso off gro off` (or the full eight-feature offload shutdown), persisted with Fix 1 (path A or B) |
| `/etc/network/interfaces` has `offload-tso off` (and `offload-gso`, `offload-gro`, …) under the NIC, yet after reboot or `ifreload -a`, `ethtool -k <iface>` still shows `tcp-segmentation-offload: on` | ifupdown2 / bridge configuration | The `offload-*` lines are not a reliable hook for the physical bridge slave: they are ignored or sit on the `vmbr0` block instead of `iface <phys> inet manual`, and `ethtool -K` typed in a shell is runtime-only. Proxmox forum thread 106001 has the exact before/after: lines in the file, features still on | Add `post-up /sbin/ethtool -K <iface> ...` under the physical port's `iface <phys> inet manual` block and apply with `ifreload -a` (Fix 1, path A) |
| Link dies at idle or low load, and after a reboot it does not come back until the host loses all power; `ethtool --show-eee <iface>` reads `EEE status: enabled - active` | EEE (LPI) / PCIe power management + `e1000e` | Low-power idle transitions overlap the silicon erratum: the link enters a low-power state and the MAC does not recover on its own. `ethtool -K` alone does not always bring it back | Turn off EEE as well: `ethtool --set-eee <iface> eee off` (persist with a unit), and see the emergency recovery section for switch port toggle vs cold power-cycle |
| `ethtool -K` worked until reboot or `ifreload -a`, then the hang returns; nothing in `/etc/network/interfaces` or systemd reapplies it | Persistence missing | `ethtool -K` changes runtime features only. Network reload or reboot resets them to the driver defaults; there is no config file written by `ethtool` | Create a systemd oneshot service (`/etc/systemd/system/disable-nic-offload-<iface>.service`) or the `post-up` hook, then verify with `ethtool -k <iface>` after a real reboot (Fix 1, path B) |

Read the table as a branch, not a menu: if `journalctl -k` shows `Detected Hardware Unit Hang` on an `e1000e` interface and `ethtool -k` shows TSO on, that is row 1; if you already added `offload-tso off` and TSO is still on, that is row 2; if the hang follows idle periods and EEE is active, add the EEE step from row 3; if it only comes back after a reboot, you solved the hang and forgot row 4.

![Isometric illustration of four white plinth dioramas: a network card under a bridge arch clamped by an amber gate, a bridge arch with an unconnected grey tag block and an unused mint lever, a sleeping network card under amber power haze beside a plug, and a console desk with a lever springing back up under a reboot ring](/images/intel-e1000e-detected-hardware-unit-hang-proxmox-tso-offload-fix-1.jpg)

## What actually hangs: a TSO erratum at a 4 KB boundary

The hang is not a random driver crash and it is not a failing cable. In October 2026 Andre Brait posted a three-revision patch series to `intel-wired-lan` and `netdev` with a byte-verified reproducer, and the root cause turned out to be an Intel hardware erratum the `e1000e` driver had never worked around.

The mechanics, from the v3 patch message and the repository README:

- A TSO (TCP Segmentation Offload) packet is handed to the NIC as a descriptor whose first buffer carries the headers and some of the linear payload. When that first buffer is **long** and a **4 KB boundary falls just after the headers** — on the I219 that window is **1 to 16 bytes after the TCP checksum field** — the NIC repeats a DMA read.
- The repeat makes the NIC transmit TCP segments carrying **stream data from 128 bytes earlier**, and the checksum is still valid, so the corruption passes checksum offload undetected on the sender side. Right after that, the transmit DMA stops.
- The driver's watchdog then fires and prints the ring dump you see in the log. The kernel source in `netdev.c` prints this layout (hex values differ per hang):

```text
e1000e 0000:00:1f.6 eno1: Detected Hardware Unit Hang:
  TDH                  <...>
  TDT                  <...>
  next_to_use          <...>
  next_to_clean        <...>
buffer_info[next_to_clean]:
  time_stamp           <...>
  next_to_watch        <...>
  jiffies              <...>
  next_to_watch.status <...>
MAC Status             <...>
PHY Status             <...>
PHY 1000BASE-T Status  <...>
PHY Extended Status    <...>
PCI Status             <...>
e1000e 0000:00:1f.6 eno1: Reset adapter unexpectedly
```

- Intel documented this erratum for the 82571/82572 (erratum #76), 82574 (#17) and 82583V (#7): if the first buffer is larger than `3 * (max_read_request - 4)` bytes and a 4 KB boundary falls just after the headers, a read is repeated, wrong data goes out with a correct checksum, and the Tx DMA hangs. The `e1000e` driver never implemented the documented workaround.
- Brait reproduced it on an **I219-LM (`8086:15bb`)** — the usual `0000:00:1f.6` onboard port of consumer and small-office boards — with verified guest and host traffic. Without the fix the I219-LM hung about every **7 to 13 minutes** with TCP timestamps on and **within minutes** with them off (MTU 1500, EEE and flow control on).

**Why hypervisors hit it so often.** Ordinary single-host TCP traffic rarely builds a long first-buffer TSO packet that lands its checksum field 1–16 bytes before a page boundary. **Forwarded VM traffic does.** The README states it directly: packets from `tun`/`vhost-net` bridged onto the I219 produce such packets, so hypervisor hosts hit it within minutes. On Proxmox that is every VM and container packet crossing `vmbr0` to the physical `eno1` port — VM backups, live migrations, NFS/SMB sync jobs, and VLAN-tagged guest traffic.

The Proxmox forum reports match both the log signature and the workload shape:

- **Thread 175207** (2025-11-03): Proxmox VE 9.0.0 running kernel **6.17.2-1-pve**, `pve-manager 9.0.11`, with an onboard **82579LM** (`8086:1502`, `0000:00:19.0 eno1`) and an **82574L** (`8086:10d3`, `09:00.0`), both `Kernel driver in use: e1000e`. The log shows `e1000e 0000:00:19.0 eno1: Detected Hardware Unit Hang:` at 09:00:20, again at 09:00:22, and again at 09:00:24 — every two seconds — while the console itself stayed up.
- **Thread 164439** (2025-04-01, started when 6.8.12-9-pve arrived): I217-LM and I219-V hosts died after hours; one reporter with an **I219-LM** carrying VLAN-tagged VM data traffic lost VM connectivity during every backup or large transfer until he ran `shut`/`no shut` on the switch port, and downgrading the kernel did **not** fix that host — the `ethtool -K` line did.

**Why a kernel update has not fixed it yet.** Brait's v3 patch (posted 2026-10-24) takes Intel's documented workaround and applies it to all `e1000e` MACs: limit the first data descriptor of a TSO packet in `e1000_tx_map()` to `3 * (max_read_request - 4)` bytes — **372 bytes on the I219**, where `pcie_get_readrq()` returns 128 — and put the rest of the linear part in the next descriptor. Hardware TSO stays on. Patched, the I219-LM ran 40–60 minutes per workload with no hangs, no corruption, no Tx timeouts or drops, and 26.5 million hardware TSO segments. **Aleksandr Loktionov (Intel) replied `Reviewed-by: Aleksandr Loktionov <aleksandr.loktionov@intel.com>` on 2026-10-26.** But as of **2026-12-21**, `drivers/net/ethernet/intel/e1000e/netdev.c` in `torvalds/linux` master contains none of it (`tx_hdr_buf_max` does not exist in the file; its latest commit is 2026-10-09, "e1000e: add system to disable K1 list" and BAR0/IRQ fixes). Proxmox VE 8.4 and 9.0 kernels (`6.8.12-9-pve`, `6.14.11-x-pve`, `6.17.2-1-pve`) are built from upstream trees without the patch, so **disabling the offload in `ethtool` is the current practical workaround**, not a legacy superstition.

![Isometric illustration of a silver conveyor carrying translucent mint packet cubes toward a white boundary wall with an amber vertical ring, where a long packet jams against a small silver block while an amber arrow loops back to grab a blue diamond cube and a stalled network chip sits behind an amber lock gate](/images/intel-e1000e-detected-hardware-unit-hang-proxmox-tso-offload-fix-2.jpg)

## Four commands that tell you which row you are

Run these on the Proxmox host before changing anything, and keep the output. After a reboot it is your only record of what the failing state looked like.

```bash
# 1. Which chip is this, and which driver actually holds it?
lspci -nnk -s 00:1f.6
#   Kernel driver in use: e1000e        <- the bound driver (this is the one that matters)
#   Kernel modules: e1000e              <- every module that claims this PCI ID
#   (I219-LM is 8086:15bb; 82579LM is 8086:1502 at 00:19.0; 82574L is 8086:10d3)

# 2. Driver name and version as the kernel reports them
ethtool -i eno1
#   driver: e1000e
#   version: 6.8.12-9-pve (or 6.14.11-x-pve / 6.17.2-1-pve)
#   firmware-version: ...

# 3. Are the offloads the erratum needs still enabled?
ethtool -k eno1 | grep -E 'tcp-segmentation-offload|generic-segmentation-offload|generic-receive-offload|scatter-gather|rx-vlan-offload|tx-vlan-offload|rx-checksumming|tx-checksumming'
#   tcp-segmentation-offload: on    -> row 1 has not been fixed yet
#   (after the fix all of these should read off)

# 4. What did the kernel say at probe and each time the link died?
journalctl -k -b | grep -Ei 'e1000e|Detected Hardware Unit Hang|Reset adapter unexpectedly'
#   also count carrier drops since boot:
cat /sys/class/net/eno1/carrier_changes
```

If command 4 prints `Detected Hardware Unit Hang` on an interface whose command 2 says `e1000e`, go to Fix 1. If command 3 still shows `tcp-segmentation-offload: on` even though `/etc/network/interfaces` contains `offload-tso off`, go to path A and check which block the lines sit under. If the hang only appears after idle hours and `ethtool --show-eee eno1` reads `EEE status: enabled - active`, add the EEE step. If the log is clean and the only complaint is a Realtek or `igc` port, this is not your article — follow the links in the callout above.

![Isometric illustration of a white console panel with four inspection stations: a network card under a magnifying glass, a silver driver chip, a row of small toggle levers, and a paper log scroll emerging from a slot beside an amber warning cube](/images/intel-e1000e-detected-hardware-unit-hang-proxmox-tso-offload-fix-3.jpg)

## `tso off` vs full offload shutdown: what to disable

The erratum lives in the TSO path, so `tso off` is the narrow change. The Proxmox community workaround (thread 164439, the Community Scripts helper, and forum thread 178800) turns off eight features at once. Both stop the hang on a 1GbE link; they differ in how much work moves to the CPU and how many side effects you take on.

| What you run | Features disabled | When to use it | Cost / caveat |
| :--- | :--- | :--- | :--- |
| `ethtool -K eno1 tso off gso off gro off` | TCP segmentation, generic segmentation, generic receive | Minimal fix that directly blocks the TSO erratum; good starting point on a 1GbE link with plenty of CPU headroom | GSO/GRO off moves segmentation and receive aggregation into the TCP stack; the NIC no longer absorbs VLAN/checksum aggregation from those paths |
| `ethtool -K eno1 gso off gro off tso off tx off rx off rxvlan off txvlan off sg off` | The three above plus TX/RX checksum offload, RX/TX VLAN offload, and scatter-gather (the Community Scripts `nic-offloading-fix.sh` line) | What most Proxmox forum reports confirm end-to-end, including VLAN-tagged guest traffic; what the helper script writes into a systemd unit | Every feature the NIC did in hardware is done by the CPU: slightly higher CPU use, and "scatter-gather off" can cap some paths — on 1GbE this is normally acceptable. Community Scripts notes the work moves to the CPU |
| `ethtool -K eno1 tx off rx off` only | Checksum offload only | **Not recommended** as a TSO fix | Does not stop TSO packets from reaching the NIC, so the 4 KB erratum remains reachable. Some old forum posts mention it; the TSO flag must be off |

Apply the narrow set first, live, and confirm what changed:

```bash
# 1. Record the state before changing it
ethtool -k eno1 > ~/ethtool-before.txt

# 2. Narrow fix: stop the NIC from receiving TSO packets (runtime only)
ethtool -K eno1 tso off gso off gro off

# 3. Confirm the flags flipped
ethtool -k eno1 | grep -E 'tcp-segmentation-offload|generic-segmentation-offload|generic-receive-offload'
#   tcp-segmentation-offload: off
#   generic-segmentation-offload: off
#   generic-receive-offload: off
```

If your logs still show hangs after that (for example on a VLAN-aware bridge, where VLAN offload interacts with the packet layout), move to the full eight-feature line. Either way, the change is runtime-only until you persist it.

## Fix 1 — make the offload change persist: two paths

There are two supported ways to survive a reboot on Proxmox VE. Use one, not both, and apply it to the **physical interface** (`eno1`), not to `vmbr0`.

### Path A — `post-up` hook in `/etc/network/interfaces`

Back up the file first, then add one line under the physical NIC block. On a default Proxmox install that block looks like this:

```ini
# /etc/network/interfaces
auto lo
iface lo inet loopback

iface eno1 inet manual
    post-up /sbin/ethtool -K eno1 gso off gro off tso off tx off rx off rxvlan off txvlan off sg off

auto vmbr0
iface vmbr0 inet static
    address 192.168.10.2/24
    gateway 192.168.10.1
    bridge-ports eno1
    bridge-stp off
    bridge-fd 0
```

```bash
# 1. Back up before editing
cp /etc/network/interfaces /etc/network/interfaces.bak

# 2. Check for an existing (broken) offload-* block first
grep -nE 'offload-|post-up' /etc/network/interfaces
#   remove stale offload-* lines under the NIC and vmbr0; they are what gave you false confidence

# 3. Apply the edited file without a reboot (ifupdown2)
ifreload -a

# 4. Confirm the hook ran and the features are off
ethtool -k eno1 | grep -E 'tcp-segmentation-offload|generic-segmentation-offload|generic-receive-offload|scatter-gather'
```

The Proxmox wiki documents the same pattern for NIC offloading (`iface nic0 inet manual` followed by `post-up ethtool -K nic0 ...`) and notes that `ifreload -a` applies manual edits live when ifupdown2 is installed — which is the default on Proxmox VE 7.0 and later.

**The `offload-*` trap.** Older guides (and Debian's `ifupdown` `ethtool` hook) use directives such as `offload-tso off`, `offload-gso off`, `offload-gro off`, `offload-tx off`, `offload-rx off`, `offload-rxvlan off`, `offload-txvlan off`, `offload-sg off` inside `/etc/network/interfaces`. In Proxmox forum thread 106001, reporters had exactly those lines under `iface eno1 inet manual` and `iface vmbr0`, rebooted, ran `ethtool -k eno1 | grep offload` — and the features were still on. A moderator's reply was to check the output and use a `post-up` directive instead. There are two reasons this happens: the lines end up on the `vmbr0` bridge block (where they never reach the physical slave), and ifupdown2's built-in ethtool options use different spellings than the legacy hook. The `post-up /sbin/ethtool -K ...` line avoids both: it is a literal command run against the exact interface name when that interface comes up.

![Isometric illustration of two mint glass lanes where one large lever and a row of eight small levers clear amber barriers, with a silver bridge arch over a physical port block and a mint hook clip attached beneath the port block](/images/intel-e1000e-detected-hardware-unit-hang-proxmox-tso-offload-fix-4.jpg)

### Path B — systemd oneshot service

If you prefer the setting to be independent of network reloads, or you want one unit per interface as the Community Scripts helper does, write a oneshot service. For `eno1`:

```ini
# /etc/systemd/system/disable-nic-offload-eno1.service
[Unit]
Description=Disable NIC offloading for Intel e1000e interface eno1
After=network.target

[Service]
Type=oneshot
# Disable all offloading features for Intel e1000e
ExecStart=/sbin/ethtool -K eno1 gso off gro off tso off tx off rx off rxvlan off txvlan off sg off
RemainAfterExit=true

[Install]
WantedBy=multi-user.target
```

```bash
# 1. Reload systemd, start now, enable at boot
systemctl daemon-reload
systemctl enable --now disable-nic-offload-eno1.service

# 2. Check the unit is active and enabled
systemctl status disable-nic-offload-eno1.service --no-pager
systemctl is-enabled disable-nic-offload-eno1.service

# 3. Verify the features are off
ethtool -k eno1 | grep -E 'tcp-segmentation-offload|generic-segmentation-offload|generic-receive-offload'
```

The Proxmox VE Helper-Script `nic-offloading-fix.sh` (Community Scripts) automates this: it finds interfaces whose driver is `e1000e` or `e1000` (ignoring `lo`, `tap*`, `fwbr*`, `veth*`, `vmbr*` and `bonding_masters`), lets you tick them in a checklist, writes `/etc/systemd/system/disable-nic-offload-<interface>.service` with the eight-feature `ExecStart` line above, then runs `systemctl daemon-reload`, starts each unit immediately and enables it for boot. Two limits are spelled out in its documentation: the service is **bound to the interface name**, so if a kernel or hardware change renames the port, run the script again and remove the old unit; and the script has **no remove option** — stopping the service does not switch offloading back on, so you undo it manually (see the rollback table). It also requires `ethtool`, installing it with `apt-get` if missing, and exits with "No Intel e1000e or e1000 network interfaces found!" when no matching port exists.

If you use Path A, do not also add Path B — two mechanisms setting the same flags will hide a broken one. If you use Path B, leave `/etc/network/interfaces` free of `offload-*` lines.

## Row 3 — EEE, idle lockups, and emergency recovery

The TSO erratum explains load hangs. A second failure mode reported on the same NICs is a link that dies while the host is idle, or comes back from a reboot still dead until the machine loses all power. That is the Energy-Efficient Ethernet (EEE) low-power path interacting with the same silicon: `e1000e` negotiates EEE on I219-family parts, and the transition into the low-power idle state can leave the MAC stuck. Check it before blaming the offload setting:

```bash
# 1. Is EEE negotiated and active?
ethtool --show-eee eno1
#   EEE status: enabled - active    -> row 3 is live; turn it off alongside the offload fix
#   EEE status: disabled            -> EEE is not involved

# 2. Turn EEE off on the running link (runtime only)
ethtool --set-eee eno1 eee off

# 3. Confirm it changed
ethtool --show-eee eno1 | grep 'EEE status'
#   EEE status: disabled
```

To keep EEE off across boots, add a second oneshot (or extend the offload unit's `ExecStart` with a second command):

```ini
# /etc/systemd/system/disable-eee-eno1.service
[Unit]
Description=Disable Energy-Efficient Ethernet for eno1
After=network.target

[Service]
Type=oneshot
ExecStart=/usr/sbin/ethtool --set-eee eno1 eee off
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
```

```bash
systemctl daemon-reload
systemctl enable --now disable-eee-eno1.service
ethtool --show-eee eno1 | grep 'EEE status'
```

**When the host is already unreachable.** Every report in threads 164439 and 175207 recovers the same way, and the order matters:

1. **Toggle the switch port** (`shut` / `no shut` on the port, or unplug and replug the Ethernet cable). In thread 164439 this restored access within seconds on I219-V, I217-LM and I219-LM hosts, and in thread 175207 the console stayed up while only the network was greyed out in the cluster view. Do this first — it needs no trip to the machine.
2. **Cold power-cycle** only if the port toggle does not bring it back. The I219 low-power lockup can survive a warm reboot, so remove power completely (pull the plug, drain for a few seconds, power on) rather than pressing the reset button. The same rule applied to Realtek RTL8125 cards in the earlier hardware posts: a NIC missing from `lspci` can return after full power removal.
3. **On the console**, once you have it, apply the offload fix and the EEE-off line before putting the host back into service — otherwise the same backup or the next idle night repeats the incident.

If the host is a cluster node and its management interface is the hanging NIC, treat every change as a console-window operation: a wrong `post-up` line or a failed `ifreload -a` can leave the node unreachable while all VMs are still running. Keep the `/etc/network/interfaces.bak` copy you made in Path A, and if `ifreload -a` fails, restore it and rerun `ifreload -a`.

![Isometric illustration of a silver server tower beside a gear-and-clip robot arm holding a mint cube, with an amber power haze over a small chip switched by a lever, a round mint button, and an unplugged Ethernet connector](/images/intel-e1000e-detected-hardware-unit-hang-proxmox-tso-offload-fix-5.jpg)

## Verify after reboot

A clean hour does not prove the fix. The reproducer's unpatched I219-LM hung every 7–13 minutes with TCP timestamps on and within minutes with them off, and the patch-test matrix had unpatched runs hanging within 12, 27, 20 and 7 minutes depending on the workload. Wait past the interval that used to fail you, and watch all three signals — the offload flags, the kernel log, and the link's carrier counter.

```bash
# 1. Offload flags after a real reboot
ethtool -k eno1 | grep -E 'tcp-segmentation-offload|generic-segmentation-offload|generic-receive-offload|scatter-gather|rx-vlan-offload|tx-vlan-offload'
#   all should read off

# 2. The unit or hook actually ran this boot
systemctl status disable-nic-offload-eno1.service --no-pager
grep -nE 'post-up|offload-' /etc/network/interfaces

# 3. EEE state (row 3)
ethtool --show-eee eno1 | grep 'EEE status'

# 4. Link health and how many times carrier dropped since boot
ethtool eno1 | grep -E 'Speed|Duplex|Link detected'
cat /sys/class/net/eno1/carrier_changes
#   2 = up once; a number that keeps climbing means the link is still dropping

# 5. Kernel messages since boot
journalctl -k -b | grep -Ei 'e1000e|Detected Hardware Unit Hang|Reset adapter unexpectedly'
#   empty output is the goal
journalctl --list-boots | tail -5
#   compare the previous boots to see when the hangs stopped
```

Then do the workload that used to trigger it: run a VM backup, copy a large file from a guest to a NAS, or `iperf3` from a VM through the bridge. In thread 164439 the I219-LM failure appeared on every backup and large transfer; if that completes twice without a `Detected Hardware Unit Hang` line appearing in `journalctl -k`, you have real confirmation rather than a quiet-timer guess.

## Rollback, backups, and what each change costs

| Change | How to undo | What it costs while applied |
| :--- | :--- | :--- |
| `post-up` line in `/etc/network/interfaces` | Restore `cp /etc/network/interfaces.bak /etc/network/interfaces` then `ifreload -a`, or delete the line and run `ifreload -a` | Runs `ethtool -K` on every `ifup` of the physical port; no systemd unit to forget. If someone later edits the file over SSH without `ifreload -a`, the running state and the file disagree until the next reload |
| systemd oneshot `disable-nic-offload-<iface>.service` (manual or Community Scripts helper) | `systemctl disable --now disable-nic-offload-eno1.service`, `rm /etc/systemd/system/disable-nic-offload-eno1.service`, `systemctl daemon-reload`; stopping does **not** re-enable features, so also run `ethtool -K eno1 gso on gro on tso on tx on rx on rxvlan on txvlan on sg on` or reboot | Bound to the interface name: a renamed port needs a new unit and removal of the old one. Full offload off moves segmentation, checksum, VLAN and scatter-gather work onto the CPU |
| EEE off (`ethtool --set-eee eno1 eee off` and its unit) | `ethtool --set-eee eno1 eee on`, then disable and remove the unit (`systemctl disable --now`, `rm`, `systemctl daemon-reload`) | Slightly higher idle power on that link. Only worth reverting if you confirm EEE was not part of the hang |
| Kernel pin `proxmox-boot-tool kernel pin 6.8.12-8-pve` (from thread 164439) | `proxmox-boot-tool kernel unpin` (or `--next-boot` for a one-boot test) | Pin freezes the host on an old kernel with no security patches until unpinned, and thread 164439 shows an I219-LM host where the downgrade did **not** stop the drops — the ethtool fix did. Not a substitute for the offload fix |
| Changing offloads on `vmbr0` instead of the physical port | Nothing to undo — the bridge has no `e1000e` TSO path to disable; remove the misdirected lines | The hang continues because the physical `eno1` still has TSO on. Use the physical interface name in every command |

Save the files you are about to edit before touching them:

```bash
cp /etc/network/interfaces /etc/network/interfaces.bak
cp /etc/network/interfaces /root/interfaces.$(date +%Y%m%d).bak   # dated copy for later comparison
```

![Isometric illustration of a silver network chip on a white slab with a mint arch letting translucent mint envelope packets pass, three mint check-shaped blocks, a backup drawer with a paper roll, a silver back-arrow lever, and an amber cube sealed in a clear glass jar](/images/intel-e1000e-detected-hardware-unit-hang-proxmox-tso-offload-fix-6.jpg)

## Ten things that waste a week

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Pinning `6.8.12-8-pve` and calling it fixed | No hangs for a while on some hosts | It only avoids whatever changed in one kernel; the erratum exists in all `e1000e` kernels without the October 2026 patch, thread 164439's I219-LM still dropped after the downgrade, and the pin freezes security updates |
| Trusting `offload-tso off` in `/etc/network/interfaces` | `ethtool -k eno1` still shows `tcp-segmentation-offload: on` after reboot (thread 106001) | The lines are ignored or sit on the `vmbr0` block; use `post-up /sbin/ethtool -K eno1 ...` under the physical port or a systemd oneshot |
| Running `ethtool -K` once in a shell | Works until the next reboot or `ifreload -a` | `ethtool -K` changes runtime features only; nothing persists it |
| Applying the command to `vmbr0` | No error, no effect on the hang | The TSO path is on the physical `e1000e` slave (`eno1`); the bridge is a software device. Fill in the physical interface name |
| Treating `Detected Hardware Unit Hang` as a dead NIC to replace | Buying a USB or PCIe NIC before trying a one-line fix | The NIC recovers after a port toggle or cold boot, and the fix is disabling TSO. Only the same Intel `e1000e` parts are affected — an I210 (`igb`) or Realtek card in the same host is irrelevant to this erratum |
| Turning off only `tx`/`rx` checksum offload | Hangs continue | The erratum is in TSO segmentation; `tso` (with `gso`/`gro`) must be off |
| Ignoring EEE on an idle-lockup host | Offloads off, yet the link still dies overnight and survives a warm reboot | EEE low-power transitions can wedge the MAC; add `ethtool --set-eee eno1 eee off` and use a cold power-cycle if already locked |
| Calling a hang fixed ten minutes after the change | No log line for ten minutes, then a backup fails | The unpatched I219-LM hung every 7–13 minutes with timestamps on and within minutes without; test through the real workload and past the old failure interval |
| Applying `igc` or Realtek fixes to an `e1000e` port | Disabling ASPM or swapping to `r8125-dkms` changes nothing | `igc` (I225/I226) and `r8169`/`r8125` (RTL8125) are different drivers and different faults — see the I225/I226 and RTL8125 posts linked above |
| Cloning a unit file with the wrong interface name | `systemctl status` shows failed or `ethtool -k` shows on after boot | The helper service is bound to `eno1` (or `enp0s31f6`, `enp1s0f0`); name changes after kernel or hardware changes require a new unit and removal of the old one |

## FAQ

**Why does Intel e1000e log Detected Hardware Unit Hang on Proxmox VE 9?**
It is a hardware erratum in the TSO path of the Intel e1000e driver, not a failing cable or a dead NIC. When the first buffer of a TSO packet is long and a 4 KB boundary falls 1 to 16 bytes after the TCP checksum field, the NIC repeats a DMA read, sends stream data from 128 bytes earlier with a valid checksum, and then stalls the Tx DMA with Detected Hardware Unit Hang in the kernel log. Andre Brait's October 2026 patch series reproduced it on an I219-LM (8086:15bb) and matched it to Intel errata 82571/82572 #76, 82574 #17 and 82583V #7. Forwarded guest traffic through tun/vhost-net onto a bridged e1000e port produces exactly those long first-buffer TSO packets, which is why Proxmox VE hosts with VMs or backups hit it within minutes. The v3 patch (2026-10-24, reviewed by Intel's Aleksandr Loktionov on 2026-10-26) is not in torvalds/linux master as of 2026-12-21, so Proxmox VE 8.4 and 9.0 kernels including 6.8.12-9-pve, 6.14.11-x-pve and 6.17.2-1-pve still need the ethtool workaround.

**Why did offload-tso off in /etc/network/interfaces not survive a reboot?**
Because the offload-* lines are not a hook that the physical bridge slave reliably reads. Reporters in Proxmox forum thread 106001 had offload-gso off, offload-gro off, offload-tso off and the rest under iface eno1 inet manual, yet ethtool -k eno1 still showed the features on; the lines are either ignored for that interface or sit on the wrong block (vmbr0 instead of the physical port), and a manual ethtool -K run is runtime-only anyway. Put post-up /sbin/ethtool -K eno1 gso off gro off tso off tx off rx off rxvlan off txvlan off sg off under iface eno1 inet manual and apply it with ifreload -a, or create a systemd oneshot unit such as /etc/systemd/system/disable-nic-offload-eno1.service that runs After=network.target with RemainAfterExit=true, then confirm with ethtool -k eno1 after a reboot.

**Will a Proxmox kernel update fix the e1000e TSO hang, or do I need ethtool?**
As of 2026-12-21 no Proxmox VE 8.4 or 9.0 kernel carries the fix. The upstream v3 patch that caps the first data descriptor of a TSO packet at 3 * (max_read_request - 4) bytes, 372 bytes on the I219, was posted on 2026-10-24 and reviewed by Intel on 2026-10-26, but drivers/net/ethernet/intel/e1000e/netdev.c in torvalds/linux master has no such change. Until a kernel with that patch arrives in proxmox-default-kernel, disable the offloads with ethtool -K eno1 tso off gso off gro off (or the full eight-feature set) and persist it with a post-up hook or a systemd oneshot service. Pinning an older kernel such as 6.8.12-8-pve only works around some hosts and freezes security updates.

## Sources

- andrebrait/e1000e-i219-tso-hang — README (symptom, erratum numbers 82571/82572 #76, 82574 #17, 82583V #7; I219-LM 8086:15bb, 1–16 bytes after TCP checksum; v1 2026-10-18, v2 2026-10-20, v3 2026-10-24; 372-byte cap = 3 * (max_read_request - 4); unpatched hang 7–13 min with TCP timestamps on, within minutes off; patched 40–60 min no hangs, 26.5M hardware TSO segments): https://github.com/andrebrait/e1000e-i219-tso-hang
- netdev — `[PATCH iwl-net v3] e1000e: work around TSO erratum that corrupts data and hangs Tx` (Andre Brait, 2026-10-24; full diff of `tx_hdr_buf_max`, `e1000_tx_map()` split, spare descriptor comment; test matrix; `Fixes: bc7f75fa9788`): https://lists.openwall.net/netdev/2026/10/24/5
- netdev — `RE: [PATCH iwl-net v3] e1000e: work around TSO erratum...` (`Reviewed-by: Aleksandr Loktionov <aleksandr.loktionov@intel.com>`, 2026-10-26): https://lists.openwall.net/netdev/2026/10/26/443
- torvalds/linux — `drivers/net/ethernet/intel/e1000e/netdev.c` (master checked 2026-12-21: no `tx_hdr_buf_max`; `Detected Hardware Unit Hang:` ring dump fields at `e1000e_dump`; `Reset adapter unexpectedly`; latest commit 2026-10-09): https://github.com/torvalds/linux/blob/master/drivers/net/ethernet/intel/e1000e/netdev.c
- torvalds/linux — commit history for `drivers/net/ethernet/intel/e1000e/netdev.c` (2026-10-09 commit `d867429` merge, 2026-10-08 `e357e76`, `8c37b77`, `1d65005`; no TSO erratum commit): https://github.com/torvalds/linux/commits/master/drivers/net/ethernet/intel/e1000e/netdev.c
- Community Scripts — Intel e1000e NIC Offloading Fix (`nic-offloading-fix.sh`; `/etc/systemd/system/disable-nic-offload-<interface>.service` template; root check, `ethtool` auto-install, e1000e/e1000 filter and ignored interface prefixes; no remove option; undo commands; interface-name binding): https://community-scripts.org/docs/tools/pve/nic-offloading-fix
- Proxmox Support Forum — "e1000e nic hangs in 6.17" (thread 175207, 2025-11-03; PVE 9.0.0, kernel 6.17.2-1-pve, pve-manager 9.0.11; 82579LM 8086:1502 at 00:19.0 and 82574L 8086:10d3 at 09:00.0, `Kernel driver in use: e1000e`; `Detected Hardware Unit Hang:` at 09:00:20, :22, :24): https://forum.proxmox.com/threads/e1000e-nic-hangs-in-6-17.175207/
- Proxmox Support Forum — "Proxmox 6.8.12-9-pve kernel has introduced a problem with e1000e Driver and network connection lost after some hours" (thread 164439, 2025-04-01; I217-LM/I219-V; 6.8.12-8-pve pin; `ethtool -K enp0s31f6 gso off gro off tso off tx off rx off rxvlan off txvlan off sg off`; I219-LM VLAN guest traffic, switch port shut/no shut, downgrade did not fix it): https://forum.proxmox.com/threads/proxmox-6-8-12-9-pve-kernel-has-introduced-a-problem-with-e1000e-driver-and-network-connection-lost-after-some-hours.164439/
- Proxmox Support Forum — "[SOLVED] Intel NIC e1000e hardware unit hang" (thread 106001; `offload-gso/gro/tso/rx/tx/rxvlan/txvlan/sg/ufo/lro off` in `/etc/network/interfaces`, `ethtool -k` still on, moderator reply to use `post-up` ethtool -K and `ifreload -a`): https://forum.proxmox.com/threads/intel-nic-e1000e-hardware-unit-hang.106001/
- Proxmox Support Forum — "Detected Hardware Unit Hang" (thread 178800, 2026-01-07; PVE 9.x, `0000:00:1f.6 eno1`, systemd unit `e1000e-offload-disable.service` and helper script confirmation): https://forum.proxmox.com/threads/detected-hardware-unit-hang.178800/
- Proxmox VE Wiki — Network Configuration (`ifreload -a` with ifupdown2, default since PVE 7.0; `post-up ethtool -K nic0 rx-vlan-filter off` pattern): https://pve.proxmox.com/wiki/Network_Configuration
