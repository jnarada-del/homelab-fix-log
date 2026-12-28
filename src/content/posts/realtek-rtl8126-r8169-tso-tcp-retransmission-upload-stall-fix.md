---
title: 'Realtek RTL8126 / RTL8126A r8169 TSO Bug: 25–67% TCP Retransmissions Fix'
description: 'Fix Realtek RTL8126/RTL8126A 5GbE upload stalls on r8169: TSO causes 25–67% TCP retransmissions and cwnd 4; ethtool -K tso off restores throughput.'
pubDate: 2026-12-28
updatedDate: 2026-12-28
category: "Hardware"
tags:
  - realtek
  - rtl8126
  - r8169
  - networking
  - tso
testedVersion: "Linux 6.17 – 7.2 / net/main (6baae996ecf6)"
heroImage: "/images/realtek-rtl8126-r8169-tso-tcp-retransmission-upload-stall-fix.jpg"
heroImageAlt: "Isometric illustration of a brushed silver server tower feeding mint glass cubes through a translucent glass pipe into a silver PCIe network card blocked by an amber glowing ring, with cubes piling up and tumbling out while a clear bypass pipe loops around the card"
faq:
  - q: "Why do uploads stall on RTL8126 with r8169 while downloads are fine?"
    a: >-
      Because the in-tree r8169 driver enables TSO (tcp-segmentation-offload) by default for the RTL8126/RTL8126A chip (RTL_GIGA_MAC_VER_70, PCI 10ec:8126, XID 64a), and with TSO on the outbound TCP path collapses: three independent reports measured 25–32%, 68% and roughly 99.9% of upload data retransmitted (2.3 Mbit/s send against 2353 Mbit/s receive on one host), with cwnd collapsing to 4 and no NETDEV WATCHDOG or ethtool -S TX error counters. Receive does not use the TSO path, so downloads stay at line rate. The fix is to turn TSO off for that interface with ethtool -K <if> tso off (one reporter also turned GSO off) and persist it; the upstream r8169 code had no fix for this as of 2026-11-26.
  - q: "Is ethtool -K tso off the permanent fix, or is there a patched kernel for the RTL8126 TSO bug?"
    a: >-
      As of 2026-11-26 there is no upstream kernel fix: reporter Zach Schneider reproduced the failure on net/main commit 6baae996ecf6 (which includes the VLAN fix c2124f80be4c) on 2026-11-04, and Martin Mollat reported no related change in r8169_main.c up to 2026-11-06. Turn TSO off and make it persistent with NetworkManager (ethtool.feature-tso off, plus ethtool.feature-gso off as one reporter used), a systemd oneshot running ethtool -K, or post-up in /etc/network/interfaces on Debian/Proxmox; verify with ethtool -k and ss -ti, and roll back with ethtool -K <if> tso on. Do not confuse this with the 6.12.y RTL8126A ALDPS bug fixed by commit 4af2f60bf737 (present in 6.13+), which leaves the link up with no frames passing after the partner was down 30–60 s.
  - q: "Does realtek-r8126-dkms fix the RTL8126 TSO retransmission bug?"
    a: >-
      Not reliably, and it is a different driver with its own trade-offs. The out-of-tree r8126 driver is packaged as realtek-r8126-dkms (latest release 10.018.00-1, 2026-07-28), and its README requires blacklisting r8169, rebuilding initramfs and rebooting; the module must be rebuilt for every kernel upgrade. One reporter (Mollat) found the DKMS r8126 10.017.00 with TSO on by default reached line rate in both directions, while the netdev reporter (Schneider) noted rtl8126_fix_features() in r8126 10.018.00 clears NETIF_F_ALL_CSUM unless built with CONFIG_R8126_VLAN — so TSO ends up off in some builds. Turning TSO off in r8169 is one runtime command and easy to undo; swap drivers only if you also need the vendor build for another reason.
sources:
  - title: "netdev — r8169: RTL8126A (XID 64a) TX packets lost with TSO enabled (Zach Schneider, 2026-10-13)"
    url: "https://lists.openwall.net/netdev/2026/10/13/639"
  - title: "netdev — Re: r8169: RTL8126A (XID 64a) TX packets lost with TSO enabled (Jakub Kicinski, 2026-10-20; VLAN regression hypothesis, test c2124f80be4ceb6e)"
    url: "https://lists.openwall.net/netdev/2026/10/21/9"
  - title: "netdev — Re: r8169: RTL8126A (XID 64a) TX packets lost with TSO enabled (Zach Schneider, 2026-11-04; net/main 6baae996ecf6 result)"
    url: "https://lists.openwall.net/netdev/2026/11/04/820"
  - title: "netdev — [BUG] r8169: RTL8126A (XID 64a) TX throughput collapses with TSO enabled (Martin Mollat, 2026-11-26)"
    url: "https://lore.kernel.org/netdev/CAEh2-qxSFdNBCeCn4k-J4ivtZs2hx1SZOv=UiPZtm+KcBiA6nw@mail.gmail.com/"
  - title: "ublue-os/bazzite#4664 — r8169 RTL8126: ~67% TCP retransmission / catastrophic throughput — TSO/GSO bug on kernel 6.17 [WORKAROUND: tso off gso off] (junioma, opened 2026-04-17, stale-closed 2026-10-06)"
    url: "https://github.com/ublue-os/bazzite/issues/4664"
  - title: "netdev — [PATCH net-next] r8169: enable SG/TSO on selected chip versions per default (Heiner Kallweit, applied 2024-10-14 as b8bf38440ba9)"
    url: "https://lists.openwall.net/netdev/2024/10/14/159"
  - title: "netdev — Request for 6.12.y: r8169 RTL8126 ALDPS fix 4af2f60bf737 (Imre Kaloz, 2026-11-16)"
    url: "https://lists.openwall.net/netdev/2026/11/16/625"
  - title: "awesometic/realtek-r8126-dkms — Realtek r8126 DKMS package README (blacklist r8169, update-initramfs, firmware note; latest release 10.018.00-1)"
    url: "https://github.com/awesometic/realtek-r8126-dkms"
draft: false
---

**Short answer:** On Realtek **RTL8126 / RTL8126A** 5GbE (`PCI 10ec:8126`, `XID 64a`), the in-tree `r8169` driver turns **TSO (TCP Segmentation Offload) on by default**, and with TSO enabled, outbound TCP collapses: independent reports measured **25–32%**, **68%** and up to ~**99.9%** retransmitted upload data, `cwnd` falling to 4, and a 100 MB HTTPS upload stalling past 120 seconds — while downloads keep running at line rate and `ethtool -S` TX error counters stay at zero. Turning TSO off on the interface (`sudo ethtool -K <iface> tso off`, and on one report also `gso off`) restores throughput immediately: 45.8 MB/s and 0.0% retransmissions by `ethtool` in the netdev report, 983 Mbps and `cwnd=190` in the Bazzite report, 2357 Mbit/s in a third report. No upstream `r8169` patch was confirmed as of 2026-11-26, so the working fix is turning TSO off and making it persistent.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if <code>lspci -nnk -d 10ec:8126</code> shows <code>Kernel driver in use: r8169</code> and <code>dmesg</code> has <code>r8169 ... RTL8126A, ..., XID 64a</code> or <code>RTL8126, ..., XID 64a</code> (firmware <code>rtl8126a-3_0.0.5 08/30/24</code> in all three reports); <code>ethtool -k &lt;iface&gt;</code> shows <code>tcp-segmentation-offload: on</code>; and uploads (HTTPS upload, iperf3 send) crawl or hang while downloads are normal. On Linux 7.2.9 (Arch), 7.3.4 (Fedora 45), 6.17.7 (Bazzite) and net/main <code>6baae996ecf6</code> this reproduced with no VLAN, no bridge and no NIC error counters; three different boards were named — ASUS ROG STRIX X870E-E GAMING WIFI, MSI PRO X870E-P WIFI (MS-7E70), and an MSI board with subsystem <code>1462:7e47</code>. <strong>Before you change anything:</strong> if this interface is the host's only management port, the <code>ethtool -K</code> call resets the link, so run it from the console or accept a short SSH drop. <strong>Not this problem:</strong> a 2.5GbE RTL8125 (<code>10ec:8125</code>) drop is <a href="/blog/realtek-rtl8125-2-5gbe-r8169-vs-r8125-dkms-proxmox-linux/">the RTL8125 post</a>; <code>NETDEV WATCHDOG ... transmit queue 0 timed out</code> with <code>rtl_rxtx_empty_cond == 0</code> on HAOS 18.3 is <a href="/blog/r8169-netdev-watchdog-rtl-rxtx-empty-cond-vlan-reorder-hdr-fix/">the r8169 VLAN post</a>; the RTL8126A link that comes back at 5000/Full with zero frames passing after a partner outage on <strong>6.12.y</strong> is the separate ALDPS bug (commit <code>4af2f60bf737</code>).</p>
</div>

**Verified against 2026-12-28:** netdev thread <code>r8169: RTL8126A (XID 64a) TX packets lost with TSO enabled</code> — Zach Schneider's report (2026-10-13), Jakub Kicinski's VLAN-regression question (2026-10-20), Schneider's `net/main` `6baae996ecf6` retest (2026-11-04); Martin Mollat's follow-up report (2026-11-26); `ublue-os/bazzite#4664` (junioma, opened 2026-04-17, stale-closed 2026-10-06); Heiner Kallweit's `[PATCH net-next] r8169: enable SG/TSO on selected chip versions per default` (applied 2024-10-14, `b8bf38440ba9`); Imre Kaloz's 6.12.y ALDPS backport request (2026-11-16); `drivers/net/ethernet/realtek/r8169_main.c` at `master`; and the awesometic/realtek-r8126-dkms README and 10.018.00-1 release (2026-07-28).

## Which row is you?

Four faults on RTL8126/RTL8126A hardware look like "5GbE network is broken". Only the first row is this TSO bug; the third is a different kernel branch, and the last two are different chips or drivers.

| What you see | Who this hits | Why it happens | Immediate and permanent fix |
| :--- | :--- | :--- | :--- |
| Uploads crawl or hang (100 MB HTTPS upload > 120 s), `25–32%` retransmitted, `bytes_retrans` ≈ 25% of `bytes_sent`, `cwnd:4` in `ss -ti`; downloads normal; `ethtool -S` TX errors all zero | RTL8126A (`10ec:8126`, `XID 64a`, firmware `rtl8126a-3_0.0.5 08/30/24`) on `r8169`, Linux 7.2.9 (Arch) | `r8169` enables TSO by default for `RTL_GIGA_MAC_VER_70`; segmented TX packets are lost or arrive out of order once TSO is on | `sudo ethtool -K <iface> tso off` → persist via NetworkManager, a systemd oneshot, or `/etc/network/interfaces` `post-up` (Steps 1–3) |
| Every outbound TCP connection retransmits ~67–68%, effective throughput < 1 kbps (10 MB takes hours), `rcv_ooopack` 500–1024+ at the receiver, OOO packets 3–4 MSS apart (`4344–5792` bytes) at the wire | RTL8126 (`10ec:8126` rev 01, MSI subsystem `1462:7e47`) on `r8169`, Bazzite 43.20260415 / kernel `6.17.7-ba29.fc43.x86_64` | TSO/GSO on the TX path; GRO on + `rmem_max=128MB` changed nothing (TX path confirmed), turning `tso off gso off` fixed it instantly | `sudo ethtool -K <iface> tso off gso off` → `nmcli connection modify "<conn>" ethtool.feature-tso off ethtool.feature-gso off` |
| Still failing after `net/main` `6baae996ecf6` (which includes VLAN fix `c2124f80be4c`): TSO on > 120 s stall / 29.0% retransmitted; TSO off 39.4 MB/s / 2.5 s / 0.0% | Any RTL8126/RTL8126A on `r8169`, no VLAN or bridge required (untagged `enp14s0`, not a bridge slave) | Kicinski's VLAN-regression hypothesis was ruled out; the VLAN patch is not a fix for this TSO failure | Same TSO/GSO workaround; do not wait on the VLAN patch |
| Link comes back up at `5000/Full` after the link partner was down 30 or 60 s, but **no frames pass** in either direction until it drops again | RTL8126A on Linux **6.12.y** only | 6.12.y leaves ALDPS enabled; commit `4af2f60bf737` ("r8169: align RTL8125/RTL8126 PHY config with vendor driver") is in 6.13+ but was not backported (requested 2026-11-16, applies cleanly to v6.12.116) | Different bug: move to 6.13+ or a 6.12.y that carries `4af2f60bf737`; TSO settings will not help |
| `NETDEV WATCHDOG ... transmit queue 0 timed out` + `rtl_rxtx_empty_cond == 0` on HAOS 18.3 with a VLAN; or 2.5GbE RTL8125 (`10ec:8125`) drops and ASPM/EEE/IOMMU symptoms | `r8169` VLAN `reorder_hdr off` regression (HAOS 18.3), or the RTL8125 chip family | Separate regression / separate hardware path — not this TSO bug | See <a href="/blog/r8169-netdev-watchdog-rtl-rxtx-empty-cond-vlan-reorder-hdr-fix/">the r8169 VLAN post</a> or <a href="/blog/realtek-rtl8125-2-5gbe-r8169-vs-r8125-dkms-proxmox-linux/">the RTL8125 post</a> |

Read the table as a branch, not a menu. If `lspci` says `10ec:8126` + `r8169`, the probe line says `RTL8126A ... XID 64a`, TSO is `on`, and uploads fail while downloads are fine, that is row 1 (or row 2 if the same hardware is on Bazzite and every connection is at ~67%). If the failure only appears after a link partner outage on a 6.12.y kernel and the link is up with zero traffic, that is row 4, not this guide.

![Isometric illustration of four white plinth dioramas: a silver network chip stalling mint glass cubes at an amber ring, a silver lever valve turning the ring green, an hourglass beside a small network card, and a silver shield with a mint check badge](/images/realtek-rtl8126-r8169-tso-tcp-retransmission-upload-stall-fix-1.jpg)

## What is failing: TSO on the RTL8126A TX path

The RTL8126A is mapped in `r8169_main.c` as `RTL_GIGA_MAC_VER_70` with XID `0x64a` (and `0x649` for the `rtl8126a-2.fw` part), firmware `rtl8126a-3.fw`:

```c
{ 0x7cf, 0x64a, RTL_GIGA_MAC_VER_70, "RTL8126A", FIRMWARE_8126A_3 },
{ 0x7cf, 0x649, RTL_GIGA_MAC_VER_70, "RTL8126A", FIRMWARE_8126A_2 },
```

In `rtl_init_one()`, `r8169` adds `NETIF_F_SG | NETIF_F_TSO | NETIF_F_TSO6` to `hw_features` for chips that support checksum v2, and then enables them by default for newer MAC versions:

```c
if (tp->mac_version >= RTL_GIGA_MAC_VER_46 &&
    tp->mac_version != RTL_GIGA_MAC_VER_61)
	dev->features |= dev->hw_features;
```

That default-date rule comes from Heiner Kallweit's patch `r8169: enable SG/TSO on selected chip versions per default`, applied to net-next on 2024-10-14 (`b8bf38440ba9`). Schneider traced default TSO for this chip to commit `3907f1ffc0ec` ("r8169: add support for RTL8126A"); in current `master` the RTL8126A MAC version (`RTL_GIGA_MAC_VER_70`) falls squarely under the rule above. The consequence is the dmesg shape below — the `jumbo features` line advertises `tx checksumming: ko` and TSO is on unless you turn it off:

```text
r8169 0000:0e:00.0 eth0: RTL8126A, <MAC>, XID 64a, IRQ 200
r8169 0000:0e:00.0 eth0: jumbo features [frames: 16362 bytes, tx checksumming: ko]
Realtek Internal NBASE-T PHY r8169-0-e00:00: attached PHY driver (mii_bus:phy_addr=r8169-0-e00:00, irq=MAC)
r8169 0000:0e:00.0 enp14s0: Link is Up - 2.5Gbps/Full - flow control rx/tx
```

What the failing path looks like in the three reports:

- **Uploads only.** Downloads are unaffected (Schneider: on 7.2.9-zen they were faster than with the vendor driver, `rx_missed` 0). Receive does not go through the TX segmentation path.
- **The NIC does not log errors.** `ethtool -S` TX error counters stay at zero in Schneider's report, and Mollat saw no `NETDEV WATCHDOG`, no `tx_errors` / `tx_aborted` / `tx_underrun`, link stays up. This is a silent failure; measure it at the TCP layer with `ss -ti` or `/proc/net/snmp` `RetransSegs`.
- **Segments arrive out of order at the receiver.** In Bazzite #4664 a wire-level `tcpdump` on the Proxmox physical NIC (before bridge/tap/virtio) showed out-of-order packets from the Bazzite host arriving with an exact 3–4 MSS delta (4344–5792 bytes); `rcv_ooopack` at the receiver was 500–1024+. Mollat saw the receiver's `TCPOFOQueue` counter grow on every TSO-on run, and even a TSO burst of only ~3 segments was mishandled.
- **Shrinking the TSO burst does not help.** Schneider tried `gso_max_size` at `64000`, `32000`, `16000`, `8000`, `4000` and `2896` — same failure at every value; Mollat independently tried `32768`, `16384`, `8192`, `4096` (6 s runs) — 2.4–4.4 Mbit/s with 300–330 retransmissions each. Any segmentation offload is enough to produce the bad packets, not only large bursts.
- **IPv6 TSO6 is affected too.** Mollat turned `tx-tcp-segmentation` off while leaving `tx-tcp6-segmentation` on and got 2.8 Mbit/s with 361 retransmissions over IPv6 link-local. The command that fixed every report is turning TSO off as a whole (and on Bazzite, GSO as well).
- **The VLAN route was tested and ruled out.** After Kicinski suggested the recent VLAN regression and asked Schneider to test `c2124f80be4ceb6e`, Schneider ran `net/main` at `6baae996ecf6` (which includes `c2124f80be4c`, "vlan: restore HW VLAN tag insertion with reorder_hdr off") and reproduced the stall: TSO on > 120 s and 29.0% retransmitted; TSO off 39.4 MB/s, 2.5 s, 0.0%. His interface has no VLAN device, the traffic is untagged on `enp14s0` directly, and it is not enslaved to any bridge.

![Isometric illustration of a brushed silver network chip splitting a queue of mint glass cubes into out-of-order cubes flying apart past an amber glowing ring](/images/realtek-rtl8126-r8169-tso-tcp-retransmission-upload-stall-fix-2.jpg)

## Three independent reports, same signature

| Report | Hardware / kernel | Test | TSO on (default) | TSO off |
| :--- | :--- | :--- | :--- | :--- |
| netdev 2026-10-13 (Zach Schneider) | ASUS ROG STRIX X870E-E GAMING WIFI onboard RTL8126A, `10ec:8126`, XID 64a, `rtl8126a-3_0.0.5 08/30/24`, 2.5Gbps/Full; Arch `7.2.9-arch1-1` (also `7.2.9-zen`) | 100 MB HTTPS IPv4 upload, `RetransSegs` from `/proc/net/snmp` | Stalls > 120 s, **25–32% retransmitted**, `cwnd` collapsing to 4, `bytes_retrans` ≈ 25% of `bytes_sent` | **45.8 MB/s, 2.2 s, 0.0% retransmitted** |
| netdev 2026-11-04 (same reporter, `net/main` `6baae996ecf6`) | Same ASUS board, same chip; includes `c2124f80be4c`; untagged `enp14s0`, no VLAN, no bridge | Same 100 MB HTTPS upload | Stalls > 120 s, **29.0% retransmitted** | **39.4 MB/s, 2.5 s, 0.0% retransmitted** |
| netdev 2026-11-26 (Martin Mollat) | MSI PRO X870E-P WIFI (MS-7E70) onboard RTL8126, `10ec:8126` rev 01, subsystem `1462:7e70`, `RTL8126A XID 64a`, firmware `rtl8126a-3_0.0.5 08/30/24`; Fedora 45 `7.3.4-300.fc45.x86_64`; 2.5Gbps/Full, EEE and ASPM disabled | `iperf3` to another 2.5G Linux host, 10 s runs, IPv4 | Send **2.3 Mbit/s, 593 retrans** (4 parallel streams: 21 Mbit/s, 3164 retrans); receive 2353 Mbit/s, 0 retrans | Send **2357 Mbit/s, 0 retrans**; receive 2353 Mbit/s |
| ublue-os/bazzite#4664 (junioma, opened 2026-04-17, stale-closed 2026-10-06) | MSI onboard RTL8126 `10ec:8126` rev 01, subsystem `1462:7e47`; Bazzite `43.20260415`, kernel `6.17.7-ba29.fc43.x86_64` | Outbound TCP (`ss -ti`, `tcpdump` at Proxmox physical NIC) | `bytes_sent=12MB`, `bytes_retrans=8.2MB` (**68%**), `cwnd=4`, `bw=688bps`, OOO 3–4 MSS | `tso off gso off`: **`cwnd=190`, `bw=983Mbps`, `delivery_rate=694Mbps`** |

The Bazzite issue also tested the receive-path hypothesis first: GRO on with `rmem_max=128MB` had no effect, which is what confirmed a TX-path bug before `ethtool -K enp11s0 tso off gso off` restored throughput immediately. Since the issue was never reported upstream and was auto-closed as stale on 2026-10-06, Mollat noted he found no related change in `r8169_main.c` up to 2026-11-06 and planned a Red Hat Bugzilla entry.

![Isometric illustration of two white plinths linked by a glass pipe of mint cubes: a tall silver tower where cubes jam at an amber ring, and a compact silver motherboard with a clean mint flow](/images/realtek-rtl8126-r8169-tso-tcp-retransmission-upload-stall-fix-4.jpg)

## Version and fix status

| Kernel / driver | Chip in the report | Result | Status and workaround |
| :--- | :--- | :--- | :--- |
| Linux `6.17.7-ba29.fc43.x86_64` (Bazzite `43.20260415`) | RTL8126, `10ec:8126` rev 01, XID 64a | ~68% retransmitted, `cwnd=4`, OOO 3–4 MSS at the wire | Broken; `ethtool -K <if> tso off gso off`, persisted with `ethtool.feature-tso off ethtool.feature-gso off` |
| Linux `7.2.9-arch1-1` (also `7.2.9-zen`) | RTL8126A, XID 64a, firmware `rtl8126a-3_0.0.5 08/30/24` | TSO on: > 120 s stall, 25–32% retransmitted; TSO off: 45.8 MB/s, 2.2 s, 0.0% | Broken; `ethtool -K <if> tso off` |
| Linux `7.3.4-300.fc45.x86_64` (Fedora 45) | RTL8126A, XID 64a, firmware `rtl8126a-3_0.0.5 08/30/24` | TSO on: send 2.3 Mbit/s, 593 retrans; TSO off: send 2357 Mbit/s, 0 retrans | Broken; `ethtool -K <if> tso off` |
| `net/main` `6baae996ecf6` (includes VLAN fix `c2124f80be4c`, tested 2026-11-04) | RTL8126A, untagged `enp14s0`, no VLAN, no bridge | TSO on: > 120 s stall, 29.0% retransmitted; TSO off: 39.4 MB/s, 2.5 s, 0.0% | Still broken; the VLAN patch is not a fix for this failure |
| Linux 6.13 and later | RTL8126A | ALDPS commit `4af2f60bf737` present | Separate bug (post-partner-outage dead link) is fixed here |
| Linux 6.12.y (commit applies cleanly to v6.12.116) | RTL8126A | ALDPS left enabled: partner down 30 or 60 s → link returns `5000/Full` with no frames passing | Commit requested for 6.12.y on 2026-11-16 (30/60/120 s partner outages passed with it applied); unrelated to TSO |
| Out-of-tree `r8126` `10.017.00` (DKMS build) | RTL8126A | TSO on by default: send 2356 Mbit/s, receive 2353 Mbit/s, 0 retrans | Vendor driver path; blacklists `r8169`, DKMS rebuild on every kernel upgrade |
| Out-of-tree `r8126` `10.018.00` (Realtek source) | RTL8126A | TSO dropped by default unless built with `CONFIG_R8126_VLAN` (`rtl8126_fix_features()` clears `NETIF_F_ALL_CSUM`) | Build-configuration dependent; not a universal fix |

Read this table for the version you actually run: every `r8169` row from 6.17 to 7.3 and `net/main` is still broken with TSO on, and the only rows that show a working TX path are TSO off or the vendor `r8126` build.

## Diagnose before you change anything

Run these on the host with the RTL8126 port and keep the output; after turning TSO off the old state is gone. Replace `enp14s0` with your interface name.

```bash
# 1. Confirm the chip, PCI ID and the driver that holds it
lspci -nnk -d 10ec:8126
#   Kernel driver in use: r8169        <- in-tree driver (the one with the TSO bug)
#   Kernel modules: r8169, r8126       <- every module claiming the ID; "in use" is what matters

# 2. Probe line and link: expect RTL8126A, XID 64a
dmesg | grep -E 'r8169.*(RTL8126|XID|Link is Up|jumbo features)'

# 3. Is TSO on (the default on RTL8126/RTL8126A)?
ethtool -k enp14s0 | grep -E 'tcp-segmentation-offload|generic-segmentation-offload'
#   tcp-segmentation-offload: on
#   generic-segmentation-offload: on

# 4. Look at a live socket during the slow upload: cwnd pinned near 4 is the signature
ss -tin dst <remote-ip> | grep -E 'bytes_sent|bytes_retrans|cwnd|retrans'

# 5. Measure the retransmission rate at the kernel level (first line = field names, second = values)
grep -A1 '^Tcp:' /proc/net/snmp | tail -2
#   divide RetransSegs by OutSegs for the period around a test upload (25–68% here)

# 6. Rule out the NIC's own error counters and other faults
ethtool -S enp14s0 | grep -iE 'err|drop|timeout'
#   TX error counters stay at 0 -> the NIC is not logging the lost packets
```

How to read it: check 1 and 2 returning `10ec:8126` + `r8169` + `XID 64a`, check 3 showing TSO `on`, and check 4/5 showing `cwnd` near 4 and a large `RetransSegs` share on an upload while `ethtool -S` stays clean is this TSO bug. If check 3 is already `off` and uploads still fail, this row is not your fault. If the link is up but no frames pass after a partner outage on a 6.12.y kernel (check 2 has `Link is Up - 5000Mbps/Full` and `uname -r` is `6.12.y`), see the ALDPS row instead.

![Isometric illustration of a brushed silver diagnostic console with glass gauge tubes, a large magnifying lens over a small network card, a silver wrench and a blank scroll](/images/realtek-rtl8126-r8169-tso-tcp-retransmission-upload-stall-fix-3.jpg)

## Immediate fix: turn TSO off

```bash
# 1. Save the offload state before touching it
ethtool -k enp14s0 > ~/offloads-before.txt

# 2. Turn TSO off — this is the change that restored throughput in all three reports
sudo ethtool -K enp14s0 tso off

# 3. If throughput is still not right, turn GSO off too (the Bazzite workaround)
sudo ethtool -K enp14s0 tso off gso off

# 4. Confirm the flags flipped
ethtool -k enp14s0 | grep -E 'tcp-segmentation-offload|generic-segmentation-offload'
#   tcp-segmentation-offload: off
#   generic-segmentation-offload: off (when you turned it off in step 3)

# 5. Re-run the same upload and compare RetransSegs / OutSegs and ss -ti cwnd
```

`ethtool -K` applies to the running interface and resets the device (a brief link bounce); it does not survive a reboot. If this is your only management port, run steps 2–3 from a local console or be ready for SSH to pause for a moment. In the four reports `tso off` alone was enough (`45.8 MB/s`, `39.4 MB/s`, `2357 Mbit/s`); the Bazzite reporter turned `tso off gso off`. If you need IPv6 TSO covered as well, do not switch off only one of the segmentation flags — Mollat's IPv6 link-local test with `tx-tcp-segmentation` off and `tx-tcp6-segmentation` still on was still broken at 2.8 Mbit/s.

## Make it survive a reboot

Pick one method matching how the host manages networking.

### NetworkManager (Bazzite, Fedora Workstation and most desktop/NetworkManager hosts)

```bash
# 1. List the active connection name
nmcli -g NAME connection show --active

# 2. Persist TSO and GSO off in that connection profile (command from bazzite#4664)
sudo nmcli connection modify "<connection-name>" ethtool.feature-tso off ethtool.feature-gso off

# 3. Re-apply now, or just reboot
sudo nmcli connection up "<connection-name>"

# 4. Confirm the profile stored it and the live flags are off
nmcli -g ethtool.feature-tso,ethtool.feature-gso connection show "<connection-name>"
ethtool -k enp14s0 | grep -E 'tcp-segmentation-offload|generic-segmentation-offload'
```

### systemd oneshot (any Linux host, including servers)

`/etc/systemd/system/disable-rtl8126-tso.service`:

```ini
[Unit]
Description=Disable TSO/GSO on RTL8126 (r8169 TSO workaround)
After=network-online.target NetworkManager-wait-online.service
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/sbin/ethtool -K enp14s0 tso off gso off
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
```

```bash
# 1. Install and enable the unit
sudo systemctl daemon-reload
sudo systemctl enable --now disable-rtl8126-tso.service

# 2. Verify the unit ran and the flags are off
systemctl status disable-rtl8126-tso.service --no-pager
ethtool -k enp14s0 | grep -E 'tcp-segmentation-offload|generic-segmentation-offload'
```

### Debian / Proxmox `/etc/network/interfaces`

On a Proxmox host, put the command under the **physical slave** (`enp14s0` and similar), never under the bridge `vmbr0` — the same mistake the [Intel e1000e TSO post](/blog/intel-e1000e-detected-hardware-unit-hang-proxmox-tso-offload-fix/) covers for a different chip:

```text
auto enp14s0
iface enp14s0 inet manual
    post-up /usr/sbin/ethtool -K enp14s0 tso off gso off
```

```bash
# 1. Back up the file, add the line, and reload the network config
cp /etc/network/interfaces /etc/network/interfaces.bak
sudo ifreload -a
# 2. Confirm the flag is off
ethtool -k enp14s0 | grep -E 'tcp-segmentation-offload|generic-segmentation-offload'
```

If you also set `ethtool.feature-tso` in NetworkManager, prefer the nmcli route and skip the oneshot — one owner for the setting avoids having two mechanisms apply it in a different order.

![Isometric illustration of three white plinths joined by silver rails: a glass knob and mint valve block, a silver gear with a mint lever, and a clear card slot with an amber indicator](/images/realtek-rtl8126-r8169-tso-tcp-retransmission-upload-stall-fix-5.jpg)

## Verify and roll back

```bash
# 1. After a reboot, the offload flags must still be off
ethtool -k enp14s0 | grep -E 'tcp-segmentation-offload|generic-segmentation-offload'

# 2. Snapshot TCP counters, run the same upload that used to stall, then snapshot again
grep -A1 '^Tcp:' /proc/net/snmp | tail -2
#   RetransSegs should stay a small fraction of OutSegs instead of 25–68%

# 3. Watch the live socket: cwnd should climb well above 4
ss -tin | grep -E 'cwnd|retrans'

# 4. If you used the oneshot, confirm it is still enabled in the boot path
systemctl status disable-rtl8126-tso.service --no-pager
```

A clean ping proves nothing here: the link stays up, `dmesg` logs no watchdog, and `ethtool -S` shows no error in every report. Test an upload of at least 100 MB (or a 10 s `iperf3` send) and compare the retransmission counters before and after.

| Change | How to undo | What it costs while applied |
| :--- | :--- | :--- |
| Live `ethtool -K enp14s0 tso off` (optional `gso off`) | `sudo ethtool -K enp14s0 tso on gso on` | Runtime only, lost at reboot; TSO work moves to the CPU (small at 2.5GbE, but visible on weak CPUs) |
| NetworkManager `ethtool.feature-tso off` / `ethtool.feature-gso off` | `nmcli connection modify "<conn>" ethtool.feature-tso on ethtool.feature-gso on` and `nmcli connection up "<conn>"` | Persists in the profile; TSO stays off on that connection until reverted |
| systemd `disable-rtl8126-tso.service` | `systemctl disable --now disable-rtl8126-tso.service`, remove the unit file, `systemctl daemon-reload` | Persists across reboot; the interface name is hard-coded — if udev renames the NIC, the unit silently misses (check `systemctl status`) |
| `/etc/network/interfaces` `post-up` line | Remove the line and `sudo ifreload -a` (or restore `interfaces.bak`) | Persists across reboot; affects only interfaces brought up by ifupdown |
| `realtek-r8126-dkms` (only if you swap drivers) | `sudo apt remove realtek-r8126-dkms`, delete `/etc/modprobe.d/blacklist-r8169.conf`, `sudo update-initramfs -u`, reboot | Out-of-tree module must rebuild for every kernel upgrade; `r8169` is blacklisted, so a failed DKMS build on a new kernel leaves the port with no driver — console fix on a management NIC |
| 6.12.y ALDPS fix path (separate bug) | Stay on / return to your current 6.12.y kernel; ALDPS only matters after a partner outage on this chip | Not related to TSO; do not apply on a hunch |

Back up what you are about to edit:

```bash
cp /etc/network/interfaces /etc/network/interfaces.bak
cp -a /etc/NetworkManager/system-connections /root/nm-system-connections.bak
```

## Other RTL8126A faults that are not this TSO bug

| Symptom | Layer | Confirm | Fix |
| :--- | :--- | :--- | :--- |
| Upload stalls, 25–68% retransmitted, `cwnd:4`, TSO on; downloads normal; `ethtool -S` clean | `r8169` + RTL8126/RTL8126A TSO (this post) | `ethtool -k` TSO on, `lspci -d 10ec:8126`, XID `64a` | `ethtool -K <iface> tso off` (optionally `gso off`), persist; no confirmed upstream fix as of 2026-11-26 |
| After a link-partner outage of 30–60 s, link comes up `5000/Full` but no frames pass in either direction | RTL8126A on Linux **6.12.y** — ALDPS left enabled | `uname -r` is `6.12.y`; partner outage precedes it | Commit `4af2f60bf737` added `rtl8125_legacy_force_mode()` and `rtl8168g_disable_aldps()` for RTL8126A; 6.13+ contain it, backport requested 2026-11-16 (clean on v6.12.116; tested passing traffic after 30/60/120 s partner down) |
| `r8169 ... NETDEV WATCHDOG: ... transmit queue 0 timed out`, `rtl_rxtx_empty_cond == 0`; HAOS 18.3 with Supervisor VLANs | 802.1Q VLAN `reorder_hdr off` regression in Linux 6.18.51+ (`1517d1996b52`) | `cat /proc/net/vlan/<iface>.<vid>` → `REORDER_HDR: 0`; `nmcli -g vlan.flags` → `0` | Supervisor 2026.10.0, HAOS 18.4, or `nmcli ... vlan.flags 1` — see <a href="/blog/r8169-netdev-watchdog-rtl-rxtx-empty-cond-vlan-reorder-hdr-fix/">the r8169 VLAN post</a> |
| Drops, flapping, `NETDEV WATCHDOG` on the 2.5GbE part (`10ec:8125`) | RTL8125 family — EEE, RTL8125D driver flapping, IOMMU, ASPM | `lspci -nnk` shows `10ec:8125` (XID `0x641`, `0x688`/`0x689`) | See <a href="/blog/realtek-rtl8125-2-5gbe-r8169-vs-r8125-dkms-proxmox-linux/">the RTL8125 r8169 vs r8125-dkms post</a> |
| You would rather run Realtek's out-of-tree `r8126` driver | DKMS package `awesometic/realtek-r8126-dkms` (latest 10.018.00-1, published 2026-07-28) | `ethtool -i <iface>` → `driver: r8126` after install | Follow the README: install headers, `dpkg -i realtek-r8126-dkms_10.018.00-1_amd64.deb` (or the Launchpad PPA), `blacklist r8169`, `update-initramfs -u`, reboot. Trade-off: blacklists the in-tree driver and rebuilds on every kernel upgrade |

On the out-of-tree driver comparison the two reports do not say the same thing, and both are worth knowing: Schneider's `r8126 10.018.00` ended up with TSO off by default because `rtl8126_fix_features()` clears `NETIF_F_ALL_CSUM` unless built with `CONFIG_R8126_VLAN` (and he noted the vendor build sets different TSO descriptor flags — `GiantSendEn_V3` bit 16, `GiantSendv4_V3` bit 29, `GiantSendTCP_V3` bit 30 in `opts[1]`, against `rtl8169_tso_csum_v2()`'s `TD1_GTSENV4` bit 26 in `opts[0]` — without claiming that difference is the root cause). Mollat's DKMS build (`r8126 10.017.00`, TSO on by default) reached 2356 Mbit/s send and 2353 Mbit/s receive with 0 retransmissions on the same cable and switch. So the DKMS outcome depends on how the driver was built; the TSO-off command in `r8169` is the quick, reversible route.

![Isometric illustration of a silver shield with a mint check badge above a white plinth, a glass loop of mint cubes, an amber plug valve on a side branch and a small silver toolbox](/images/realtek-rtl8126-r8169-tso-tcp-retransmission-upload-stall-fix-6.jpg)

## Ten things that waste a week

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Declaring the NIC healthy because `ethtool -S` error counters are zero | No error counters, link up, dmesg quiet | The bug is silent at the NIC layer — every report shows `tx_errors`/`tx_aborted`/`tx_underrun` at zero and no watchdog. Measure TCP: `ss -ti` `cwnd`/`bytes_retrans` and `/proc/net/snmp` `RetransSegs` |
| Testing downloads only | Downloads run at line rate (faster than the vendor driver in one report) | The failing path is TX segmentation only; your upload test has to be the slow direction |
| Lowering `gso_max_size` or TSO burst size | Counters unchanged, upload still stalls | Tested 64000→2896 (Schneider) and 32768→4096 (Mollat): same failure at every value. Even a ~3-segment TSO burst is mishandled — it is segmentation itself, not burst size |
| Chasing the VLAN regression after Kicinski's hint | You patch or update for VLAN fixes and nothing changes | `net/main` `6baae996ecf6` already includes `c2124f80be4c`; Schneider reproduced on it with untagged `enp14s0`, no VLAN, no bridge (2026-11-04) |
| Turning off only IPv4 TSO and leaving TSO6 on | IPv4 uploads recover, IPv6 still crawls | Mollat: `tx-tcp-segmentation` off with `tx-tcp6-segmentation` on gave 2.8 Mbit/s and 361 retransmissions over IPv6 link-local. Turn `tso` off as a whole (or `tso off gso off`) |
| Expecting `ethtool -K` to stick after reboot | Works until the next boot, then uploads stall again | `ethtool -K` is runtime-only; persist with NetworkManager `ethtool.feature-tso off`, a systemd oneshot, or `post-up` |
| Applying the command to `vmbr0` on Proxmox | Command succeeds, uploads unchanged | `vmbr0` is a software bridge; the `r8169` TX path is on the physical slave (`enp14s0`, `eno1`, …). Apply to the slave |
| Waiting for a newer kernel or the VLAN patch to fix it | Update, reboot, still 25–68% retransmissions | Reproduced on Arch 7.2.9, Fedora 45 7.3.4, and `net/main` `6baae996ecf6`; Mollat found no related `r8169_main.c` change up to 2026-11-06. The 6.12.y ALDPS commit is a different bug |
| Testing with jumbo MTU (> 1500) and concluding TSO is fine | Uploads pass | In current `r8169_main.c`, `rtl8169_fix_features()` clears `NETIF_F_CSUM_MASK` and `NETIF_F_ALL_TSO` when `dev->mtu > ETH_DATA_LEN` (for `mac_version > RTL_GIGA_MAC_VER_06`), so a jumbo MTU masks this TSO path. Test at MTU 1500 |
| Swapping to `realtek-r8126-dkms` as an opening move | Extra blacklist, DKMS rebuilds, and TSO may still be off (or on) depending on build config | `r8126 10.018.00` drops TSO unless built with `CONFIG_R8126_VLAN` (Schneider); `r8126 10.017.00` DKMS had TSO on and passed traffic (Mollat). Try `ethtool -K tso off` first; and do not mix this up with the 6.12.y ALDPS dead-link bug |

## FAQ

**Why do uploads stall on RTL8126 with r8169 while downloads are fine?**
Because the in-tree `r8169` driver enables TSO (`tcp-segmentation-offload`) by default for the RTL8126/RTL8126A chip (`RTL_GIGA_MAC_VER_70`, PCI `10ec:8126`, `XID 64a`), and with TSO on the outbound TCP path collapses: three independent reports measured 25–32%, 68% and roughly 99.9% of upload data retransmitted (2.3 Mbit/s send against 2353 Mbit/s receive on one host), with `cwnd` collapsing to 4 and no `NETDEV WATCHDOG` or `ethtool -S` TX error counters. Receive does not use the TSO path, so downloads stay at line rate. The fix is to turn TSO off for that interface with `ethtool -K <if> tso off` (one reporter also turned GSO off) and persist it; the upstream `r8169` code had no fix for this as of 2026-11-26.

**Is `ethtool -K tso off` the permanent fix, or is there a patched kernel for the RTL8126 TSO bug?**
As of 2026-11-26 there is no upstream kernel fix: reporter Zach Schneider reproduced the failure on `net/main` commit `6baae996ecf6` (which includes the VLAN fix `c2124f80be4c`) on 2026-11-04, and Martin Mollat reported no related change in `r8169_main.c` up to 2026-11-06. Turn TSO off and make it persistent with NetworkManager (`ethtool.feature-tso off`, plus `ethtool.feature-gso off` as one reporter used), a systemd oneshot running `ethtool -K`, or `post-up` in `/etc/network/interfaces` on Debian/Proxmox; verify with `ethtool -k` and `ss -ti`, and roll back with `ethtool -K <if> tso on`. Do not confuse this with the 6.12.y RTL8126A ALDPS bug fixed by commit `4af2f60bf737` (present in 6.13+), which leaves the link up with no frames passing after the partner was down 30–60 s.

**Does `realtek-r8126-dkms` fix the RTL8126 TSO retransmission bug?**
Not reliably, and it is a different driver with its own trade-offs. The out-of-tree `r8126` driver is packaged as `realtek-r8126-dkms` (latest release 10.018.00-1, 2026-07-28), and its README requires blacklisting `r8169`, rebuilding initramfs and rebooting; the module must be rebuilt for every kernel upgrade. One reporter (Mollat) found the DKMS `r8126 10.017.00` with TSO on by default reached line rate in both directions, while the netdev reporter (Schneider) noted `rtl8126_fix_features()` in `r8126 10.018.00` clears `NETIF_F_ALL_CSUM` unless built with `CONFIG_R8126_VLAN` — so TSO ends up off in some builds. Turning TSO off in `r8169` is one runtime command and easy to undo; swap drivers only if you also need the vendor build for another reason.

## Sources

- netdev — `r8169: RTL8126A (XID 64a) TX packets lost with TSO enabled` (Zach Schneider, 2026-10-13; ASUS ROG STRIX X870E-E, `rtl8126a-3_0.0.5 08/30/24`, Arch `7.2.9-arch1-1`, 100 MB HTTPS upload numbers, `gso_max_size` 64000–2896, `r8126 10.018.00` descriptor note): https://lists.openwall.net/netdev/2026/10/13/639
- netdev — `Re: r8169: RTL8126A (XID 64a) TX packets lost with TSO enabled` (Jakub Kicinski, 2026-10-20; VLAN regression hypothesis, ask to test `c2124f80be4ceb6e` on `net/main`): https://lists.openwall.net/netdev/2026/10/21/9
- netdev — `Re: r8169: RTL8126A (XID 64a) TX packets lost with TSO enabled` (Zach Schneider, 2026-11-04; `net/main` `6baae996ecf6`, TSO on > 120 s / 29.0%, TSO off 39.4 MB/s / 2.5 s / 0.0%, untagged `enp14s0`, no VLAN/bridge): https://lists.openwall.net/netdev/2026/11/04/820
- netdev — `[BUG] r8169: RTL8126A (XID 64a) TX throughput collapses with TSO enabled (2.5 Gbps -> ~3 Mbps)` (Martin Mollat, 2026-11-26; MSI PRO X870E-P WIFI, Fedora 45 `7.3.4-300.fc45.x86_64`, iperf3 numbers, IPv6 TSO6, `TCPOFOQueue`, `r8126 10.017.00` comparison): https://lore.kernel.org/netdev/CAEh2-qxSFdNBCeCn4k-J4ivtZs2hx1SZOv=UiPZtm+KcBiA6nw@mail.gmail.com/
- `ublue-os/bazzite#4664` — `r8169 RTL8126: ~67% TCP retransmission / catastrophic throughput — TSO/GSO bug on kernel 6.17 [WORKAROUND: tso off gso off]` (junioma, opened 2026-04-17, stale-closed 2026-10-06; MSI `1462:7e47`, Bazzite `43.20260415`, kernel `6.17.7-ba29.fc43.x86_64`; wire-level OOO 3–4 MSS, `ss -ti`, NetworkManager persistent fix): https://github.com/ublue-os/bazzite/issues/4664
- netdev — `[PATCH net-next] r8169: enable SG/TSO on selected chip versions per default` (Heiner Kallweit; applied to net-next/main 2024-10-14 by David S. Miller, commit `b8bf38440ba9`): https://lists.openwall.net/netdev/2024/10/14/159
- netdev — `Request for 6.12.y: r8169 RTL8126 ALDPS fix 4af2f60bf737` (Imre Kaloz, 2026-11-16; commit `4af2f60bf7378bd5c92b15a528d8c6c7d02bed6c` "r8169: align RTL8125/RTL8126 PHY config with vendor driver", clean on v6.12.116, in 6.13+, RTL8126A tested): https://lists.openwall.net/netdev/2026/11/16/625
- `awesometic/realtek-r8126-dkms` — README (blacklist `r8169`, `update-initramfs -u`, `rm -f /lib/firmware/rtl_nic/rtl8126*` workaround when both drivers are needed) and releases (10.018.00-1 published 2026-07-28): https://github.com/awesometic/realtek-r8126-dkms
- Linux kernel — `drivers/net/ethernet/realtek/r8169_main.c` at `master` (XID `0x64a` → `RTL_GIGA_MAC_VER_70` / `rtl8126a-3.fw`; `NETIF_F_SG | NETIF_F_TSO | NETIF_F_TSO6` default rule `mac_version >= RTL_GIGA_MAC_VER_46 && != RTL_GIGA_MAC_VER_61`; `rtl8169_tso_csum_v2()` `TD1_GTSENV4 = (1 << 26)`; `rtl8169_fix_features()` clearing TSO for MTU > `ETH_DATA_LEN`): https://github.com/torvalds/linux/blob/master/drivers/net/ethernet/realtek/r8169_main.c
- Linux kernel — commit `3907f1ffc0ec` ("r8169: add support for RTL8126A", Heiner Kallweit) and the SG/TSO default rule patch `b8bf38440ba9`: https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/commit/?id=b8bf38440ba9

## Related fixes

- [Hardware category](/categories/hardware/) — NIC, mini PC and firmware troubleshooting posts.
- [r8169 NETDEV WATCHDOG & rtl_rxtx_empty_cond == 0: Fix 802.1Q VLAN reorder_hdr off, Not ASPM](/blog/r8169-netdev-watchdog-rtl-rxtx-empty-cond-vlan-reorder-hdr-fix/) — the HAOS 18.3 VLAN regression on the same `r8169` driver; a different failure with its own log signature.
- [Realtek RTL8125 2.5GbE Drops on Linux and Proxmox 9: r8169 vs r8125-dkms, EEE, and IOMMU](/blog/realtek-rtl8125-2-5gbe-r8169-vs-r8125-dkms-proxmox-linux/) — the 2.5GbE Realtek sibling (`10ec:8125`), where EEE, driver choice and IOMMU are the axes.
- [Intel e1000e Detected Hardware Unit Hang on Proxmox VE 9: Fix TSO Offload Drops on I219 and 82579](/blog/intel-e1000e-detected-hardware-unit-hang-proxmox-tso-offload-fix/) — the Intel TSO-offload counterpart, including why the setting must be applied to the physical slave and not `vmbr0`.
- [i226-V on N100/N150 Mini PCs: "can't disable ASPM; OS doesn't have ASPM control" Is a Refused Workaround](/blog/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control/) — the ASPM side of modern mini PC NICs, another fault that is not this one.
- [I225-V / I226-V "PCIe link lost, device now detached": What "igc: Failed to read reg 0xc030!" Proves](/blog/igc-failed-to-read-reg-0xc030-pcie-link-lost/) — the other "network dies but the host is alive" family on 2.5GbE ports.
