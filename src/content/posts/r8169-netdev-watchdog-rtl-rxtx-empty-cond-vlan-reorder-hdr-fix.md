---
title: 'r8169 NETDEV WATCHDOG & rtl_rxtx_empty_cond == 0: Fix 802.1Q VLAN reorder_hdr off, Not ASPM'
description: 'r8169 NETDEV WATCHDOG on HAOS 18.3 is a 802.1Q VLAN reorder_hdr off regression, not ASPM: diagnose REORDER_HDR: 0, fix with Supervisor 2026.10.0 or HAOS 18.4.'
pubDate: 2026-12-24
updatedDate: 2026-12-24
category: "Hardware"
tags:
  - r8169
  - realtek
  - netdev-watchdog
  - vlan
  - hardware
testedVersion: "Linux 6.18.52 / HAOS 18.3 – 18.4, Supervisor 2026.10.0, Proxmox VE 8–9"
heroImage: "/images/r8169-netdev-watchdog-rtl-rxtx-empty-cond-vlan-reorder-hdr-fix.jpg"
heroImageAlt: "Isometric illustration of a brushed silver server tower and a glowing mint network chip on a white plinth, feeding mint glass cubes down a translucent glass VLAN channel that is jammed at an amber glowing ring around a small frosted tag plate, with a slim silver lever beside the channel"
faq:
  - q: "Is r8169 NETDEV WATCHDOG on HAOS 18.3 caused by ASPM, and does pcie_aspm=off fix it?"
    a: >-
      No. The line "can't disable ASPM; OS doesn't have ASPM control" is a separate probe-time message from r8169 asking the PCI core to disable ASPM when firmware withheld ASPM control, and it still appears on working 18.3 systems after the TX timeout is gone. In Home Assistant OS issue #5019 the reporter added pcie_aspm=off pcie_port_pm=off with no success, and another reporter showed that pcie_aspm=off does not even grant ASPM control (aspm_disabled is set and pci_disable_link_state() returns -EPERM); with pcie_aspm=force the driver did log "ASPM disabled on Tx timeout" at 12.9 s and the transmit timeouts continued at 29, 45, 51, 56 and 61 s. The failure is the 802.1Q VLAN regression from commit 447cbe95ebb9 (backported as 1517d1996b52 in Linux 6.18.51): a VLAN with reorder_hdr off gets its in-band tag inserted in software, and r8169 stalls its TX queue when asked to checksum-offload those frames. Supervisor-created VLANs had reorder_hdr off because Supervisor omitted vlan.flags over D-Bus, which NetworkManager treats as 0.
  - q: "I am on HAOS 18.3 with a Supervisor-created VLAN. Which fix do I need: Supervisor 2026.10.0, HAOS 18.4, or nmcli?"
    a: >-
      Any one of the three closes this failure, and they stack. Supervisor 2026.10.0 (PR #7249, merged 2026-10-05, commit 5e948a2) now sends vlan.flags as D-Bus uint32 value 1 when it generates a VLAN connection, and existing Supervisor-created VLAN connections are updated on the next Supervisor start through HostNetwork.load() re-apply and the NetworkManager re-activation fallback; confirm with nmcli -g vlan.flags connection show "Supervisor enp1s0.100" returning 1 and cat /proc/net/vlan/enp1s0.100 showing REORDER_HDR: 1. HAOS 18.4 (released 2026-10-27, kernel 6.18.58) includes PR #5105, which cherry-picks upstream commit c2124f80be4c so the kernel inserts the tag in hardware even with reorder_hdr off. On 18.3 right now, nmcli connection modify <vlan-connection-uuid> vlan.flags 1 followed by ha host reboot is the persistent one-line repair; ip link set <iface>.<vid> type vlan reorder_hdr on changes the live link but may not unwedge a transmit queue that is already stuck. ethtool.feature-tx off in the NetworkManager profile is the temporary workaround confirmed on several boards.
  - q: "Does the VLAN reorder_hdr fix apply to Proxmox VE or a non-VLAN r8169 timeout, and should I install r8168-dkms?"
    a: >-
      No, and usually not. The failure in HAOS issue #5019 needs three things together: a Linux 6.18.51-and-later kernel with commit 1517d1996b52, a VLAN link running with reorder_hdr off, and an r8169 NIC that stalls on in-band-tagged frames with TX checksum offload — reported on RTL8168h/8111h (XID 541) and also on r8152 USB adapters. VLANs created with iproute2, nmcli or keyfiles carry reorder_hdr on by default (NetworkManager's vlan.flags default is REORDER_HEADERS, 0x1), so a Proxmox VE 8/9 host that never created its VLAN over D-Bus without flags is not on this row. A non-VLAN r8169 watchdog timeout is a separate fault: check for missing rtl_nic/rtl8168h-2.fw and install firmware-realtek from Debian non-free-firmware, try ethtool -K <iface> tx off as a test, and remember that r8168-dkms is limited by its own package README to NICs r8169 does not support — Pulsed Media reports hosts on r8168-dkms stalling the same way and prefers the in-tree r8169. On Proxmox VE, do not install the Debian watchdog package because watchdog-mux holds /dev/watchdog for HA fencing; run a systemd-timer network check instead.
sources:
  - title: "home-assistant/operating-system#5019 — r8169: NETDEV WATCHDOG tx timeouts on HAOS 18.3 (kernel 6.18.52) with 802.1Q VLAN interfaces (opened 2026-09-18, closed 2026-10-10)"
    url: "https://github.com/home-assistant/operating-system/issues/5019"
  - title: "home-assistant/supervisor#7249 — Fix missing VLAN reorder headers flag (merged 2026-10-05, merge commit 5e948a2545319e7031400666c6910fc172ebc954; in Supervisor 2026.10.0)"
    url: "https://github.com/home-assistant/supervisor/pull/7249"
  - title: "home-assistant/supervisor#7248 — Supervisor-created VLAN connections omit NetworkManager reorder-headers flag"
    url: "https://github.com/home-assistant/supervisor/issues/7248"
  - title: "lore.kernel.org netdev — [PATCH v2 net] vlan: do not insert the vlan header in vlan_dev_hard_header() (Eric Dumazet, 2026-10-08; final v4 is commit c2124f80be4c \"vlan: restore HW VLAN tag insertion with reorder_hdr off\")"
    url: "https://lore.kernel.org/netdev/20261008123812.554729-1-edumazet@kernel.org/"
  - title: "NetworkManager Reference Manual — vlan settings (vlan.flags: default NM_VLAN_FLAG_REORDER_HEADERS, but a missing property on D-Bus is still considered 0)"
    url: "https://networkmanager.dev/docs/api/latest/settings-vlan.html"
  - title: "Pulsed Media Wiki — Network Watchdog (r8169 RTL8111H watchdog signature, r8168-dkms and firmware-realtek notes, Proxmox watchdog-mux, systemd timer check)"
    url: "https://wiki.pulsedmedia.com/wiki/Network_Watchdog"
  - title: "home-assistant/operating-system#5105 — Apply kernel patch restoring HW VLAN tag insertion with reorder_hdr off (merged 2026-10-19; shipped in HAOS 18.4)"
    url: "https://github.com/home-assistant/operating-system/pull/5105"
draft: false
---

**Short answer:** On Home Assistant OS 18.3 (kernel `6.18.52-haos`), `r8169 ... NETDEV WATCHDOG: ... transmit queue 0 timed out` followed by `rtl_rxtx_empty_cond == 0 (loop: 42, delay: 100)` is not an ASPM fault and not a failing NIC. Linux 6.18.51 brought commit `1517d1996b52` (mainline `447cbe95ebb9`, "vlan: fix skb_under_panic and races when toggling HW VLAN offload"), after which a VLAN link with `reorder_hdr off` has its 802.1Q tag pushed into the frame in software, and `r8169` stalls its transmit queue when asked to checksum-offload those in-band-tagged frames. Supervisor-created VLANs were the only ones on HAOS with `reorder_hdr off`, because Supervisor omitted `vlan.flags` in its D-Bus payload and NetworkManager deliberately treats a missing D-Bus property as `0`. The fix is Supervisor **2026.10.0** (PR #7249, sends `flags=1`) or HAOS **18.4** (kernel 6.18.58 with PR #5105, the upstream VLAN patch); on 18.3 the persistent one-liner is `nmcli connection modify <vlan-connection-uuid> vlan.flags 1` followed by `ha host reboot`.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if you upgraded Home Assistant OS 18.2 → 18.3 (kernel 6.18.52) on a machine with a Realtek NIC driven by <code>r8169</code> (every report in issue #5019 that named a chip had <strong>RTL8168h/8111h, XID 541</strong>; a <code>r8152</code> USB adapter with a VLAN was reported too), at least one 802.1Q VLAN created by Supervisor (connection names like <code>Supervisor enp1s0.100</code> or <code>Supervisor enp3s0</code>), and the host drops off the network seconds to a minute after boot; if the journal repeats <code>NETDEV WATCHDOG: CPU: …: transmit queue 0 timed out … ms</code> and <code>rtl_rxtx_empty_cond == 0 (loop: 42, delay: 100)</code> while <code>carrier=1</code>, <code>speed=1000</code>, <code>operstate=up</code> still read healthy and RX keeps receiving; or if <code>nmcli -g vlan.flags connection show "Supervisor &lt;iface&gt;.&lt;vid&gt;"</code> returns <code>0</code> or <code>cat /proc/net/vlan/&lt;iface&gt;.&lt;vid&gt;</code> prints <code>REORDER_HDR: 0</code>. <strong>Also exposed, silently:</strong> anyone who added <code>pcie_aspm=off pcie_port_pm=off</code> because of the <code>can't disable ASPM; OS doesn't have ASPM control</code> line and saw no change — that line is a red herring here and stays on working systems; anyone who rolled back to 18.2 and will hit the same wall on the next 18.3 boot; anyone who applied <code>ethtool.feature-tx off</code> as a permanent fix — it masks the failure by turning TX checksumming and TSO off, and the proper fix is the VLAN flag or the kernel. <strong>Not this problem:</strong> a non-VLAN r8169 TX timeout (no VLAN, or <code>REORDER_HDR: 1</code>) is row 2 below — check missing <code>rtl_nic/rtl8168h-2.fw</code> firmware and offloads; the silent non-VLAN RX stall on 18.3 that was tied to EEE is a separate issue (#5042); "can't disable ASPM" on Intel I226-V is <a href="/blog/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control/">the i226-V ASPM post</a>; 2.5GbE RTL8125 drops are <a href="/blog/realtek-rtl8125-2-5gbe-r8169-vs-r8125-dkms-proxmox-linux/">the RTL8125 post</a>; and <code>Detected Hardware Unit Hang</code> on Intel I219 is <a href="/blog/intel-e1000e-detected-hardware-unit-hang-proxmox-tso-offload-fix/">the e1000e TSO post</a>.</p>
</div>

**Verified against 2026-12-24:** `home-assistant/operating-system#5019` (opened 2026-09-18 by bwarden on a KAMRUI Essenx E1 Mini PC with Intel N150, renamed by sairon on 2026-09-19, closed by frenck on 2026-10-10), including the bisect and test comments by sairon, agners, hitchin999, cslipaco, jpgimenez, liviugi, piechade and mt4nerd; `home-assistant/supervisor#7248` and PR `#7249` (merged 2026-10-05T15:38:22Z, merge commit `5e948a2545319e7031400666c6910fc172ebc954`, +15/-0 in 5 files), listed under Supervisor `2026.10.0`; HAOS PR `#5105` (merged 2026-10-19T13:33:11Z, merge commit `81210a1d8c855ea3e3ea886c58294a904add8f01`) and the HAOS `18.4` release notes (published 2026-10-27, kernel 6.18.58); Eric Dumazet's `[PATCH v2 net] vlan: do not insert the vlan header in vlan_dev_hard_header()` (2026-10-08, Message-ID `20261008123812.554729-1-edumazet@kernel.org`) and the final v4 commit `c2124f80be4ceb6ec566ca3b5fc87f84ea9c36e0` ("vlan: restore HW VLAN tag insertion with reorder_hdr off", in v7.4-rc1; queued to 7.3.y, 6.18.y, 6.12.y and 6.6.y, with 6.1.191 already carrying the backport `d0f957ca2afa`); the NetworkManager Reference Manual page for `vlan` settings; and the Pulsed Media wiki page on the Network Watchdog.

## Which row is you?

Four different failures produce "the network died after the upgrade". Find your exact string or check first, then use only that row's fix.

| What you see | Who it hits | Why it happens | Fix |
| :--- | :--- | :--- | :--- |
| `r8169 ... NETDEV WATCHDOG: CPU: N: transmit queue 0 timed out … ms` and `rtl_rxtx_empty_cond == 0 (loop: 42, delay: 100).` repeating every ~5 s; link stays `carrier=1`, `speed=1000`, `operstate=up`; RX keeps receiving, TX counters freeze; `nmcli -g vlan.flags connection show "Supervisor <iface>.<vid>"` = `0`, `cat /proc/net/vlan/<iface>.<vid>` shows `REORDER_HDR: 0` | HAOS 18.3 (kernel 6.18.52) with a **Supervisor-created** 802.1Q VLAN on a Realtek `r8169` NIC — RTL8168h/8111h XID 541 in every named report; also a `r8152` USB adapter with a VLAN | Kernel commit `447cbe95ebb9` (backport `1517d1996b52`, 6.18.51) switched all VLANs to `vlan_header_ops`, so a `reorder_hdr off` VLAN inserts the 802.1Q tag in software; `r8169` stalls its TX queue when asked to offload checksum/TSO for in-band-tagged frames. Supervisor omitted `vlan.flags` over D-Bus → NetworkManager read it as `0` | Supervisor **2026.10.0+** (sends `flags=1`; existing Supervisor VLANs updated on next start) or HAOS **18.4** (kernel patch PR #5105); on 18.3: `nmcli connection modify <uuid> vlan.flags 1` then `ha host reboot`; temporary: `ethtool.feature-tx off` in the NM profile |
| `NETDEV WATCHDOG: transmit queue 0 timed out` on `r8169` with **no VLAN**, or `cat /proc/net/vlan/<iface>.<vid>` shows `REORDER_HDR: 1`; or `firmware: failed to load rtl_nic/rtl8168h-2.fw (-2)` at boot | Any Linux with `r8169` (Proxmox VE 8/9 host, Debian, Ubuntu, HAOS), RTL8111/RTL8168 boards including ASRock DeskMini A300/X300; also after physical link/UDP-load stalls | A general `r8169` TX stall, not the 6.18.51 VLAN regression. Pulsed Media saw the same watchdog + `rtl_rxtx_empty_cond` pair on RTL8111H with `r8169` and on `r8168-dkms`; missing firmware is only a candidate cause, seen on the same boot as a stall | Diagnose with <code>journalctl -k &#124; grep -c &quot;NETDEV WATCHDOG&quot;</code>; `apt install firmware-realtek` (Debian `non-free-firmware`, takes effect next boot); test `ethtool -K <iface> tx off` and persist with a unit or NM `ethtool.feature-tx off`; on Proxmox apply to the physical slave, not `vmbr0`; add a timer-driven network watchdog (see below) |
| `r8169 0000:03:00.0: can't disable ASPM; OS doesn't have ASPM control` at boot — and you suspect ASPM because it is the only error line you can find | `r8169` (and `igc` on Intel I226-V) at probe time on boards whose firmware withheld PCIe ASPM control; the line appears on **both** broken and working 18.3 systems | The driver calls `pci_disable_link_state()`; the PCI core refuses and prints the warning. `pcie_aspm=off` sets `aspm_disabled` and makes that call return `-EPERM` — it does not grant control (`pcie_aspm=force` does). The TX timeouts continued after `ASPM disabled on Tx timeout` was logged with `force` | Ignore it for this failure; do not add `pcie_aspm=off pcie_port_pm=off` on account of it. For real ASPM-link faults on Intel I225/I226 see the <a href="/blog/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control/">I226-V ASPM post</a> and the <a href="/blog/igc-failed-to-read-reg-0xc030-pcie-link-lost/">igc PCIe link lost post</a> |
| The watchdog stops after updating, and you want to confirm which layer fixed it | HAOS 18.4 (6.18.58) / Supervisor 2026.10.0+ / a kernel carrying upstream `c2124f80be4c` | Supervisor sends `vlan.flags = uint32(1)` (`VlanFlags.REORDER_HEADERS = 0x1`); the kernel patch keeps the in-band header for taps/tc/netfilter but moves the tag to `skb->vlan_tci` via `__skb_vlan_pop()` in `vlan_dev_hard_start_xmit()` so the NIC inserts it in hardware | Verify `nmcli -g vlan.flags …` = `1`, `cat /proc/net/vlan/<iface>.<vid>` → `REORDER_HDR: 1`, `ha supervisor info` ≥ `2026.10.0`, `uname -r` → `6.18.58-haos` (or a kernel with `c2124f80be4c`), and <code>journalctl -k -b &#124; grep -c &quot;NETDEV WATCHDOG&quot;</code> = `0` after a real reboot |

Read the table as a branch, not a menu: if the host is on HAOS 18.3, the watchdog targets the physical `r8169` interface while a VLAN exists, and `/proc/net/vlan/` says `REORDER_HDR: 0`, that is row 1 and nothing else. If there is no VLAN, or the flag is already `1`, it is row 2. If the only "evidence" you have is the ASPM line, you are on row 3 and have not found the cause yet. Row 4 is the verification pass after either fix.

![Isometric illustration of four white plinth dioramas: a silver mini PC feeding a glass VLAN pipe blocked by an amber gate, a silver plate with one empty amber slot and a mint flag block hovering above it, a glass packet capsule with an amber tag jammed on a silver conveyor, and the amber tag floating into a small silver slot while mint cubes flow through a clear channel](/images/r8169-netdev-watchdog-rtl-rxtx-empty-cond-vlan-reorder-hdr-fix-1.jpg)

## What is actually failing: an 802.1Q tag pushed in software on a reorder_hdr-off VLAN

The two log lines are the end of one chain, and neither one mentions VLANs. This is the exact pair from the original report in issue #5019 (KAMRUI Essenx E1, Intel N150, upgraded 18.2 → 18.3):

```text
r8169 0000:03:00.0 enp3s0: NETDEV WATCHDOG: CPU: 7: transmit queue 0 timed out 6125 ms
r8169 0000:03:00.0 enp3s0: rtl_rxtx_empty_cond == 0 (loop: 42, delay: 100).
```

What each line means:

- The first line comes from the kernel's network scheduler (`net/sched/sch_generic.c`): the transmit queue made no progress for about five seconds, so the kernel calls the driver's timeout handler. Nothing is wrong with the cable or the PHY — the same reporter showed `carrier=1`, `speed=1000`, `operstate=up`, and the box kept its static addresses and **kept receiving** while TX was dead and ping loss to a host on the same L2 segment was 100%.
- `r8169`'s timeout handler schedules a chip reset, and the reset waits up to 42 × 100 microseconds for the transmit and receive FIFOs to drain. `rtl_rxtx_empty_cond == 0 (loop: 42, delay: 100)` says they never drained. The card is stuck; the kernel carries on normally.
- One reporter (cslipaco, RTL8168h/8111h, PCI `10ec:8168`, XID 541, VLANs `enp3s0.99` and `enp3s0.299` on an 802.1Q trunk) measured the difference in the interface counters: failing on 18.3, RX `54429` / TX `11011` (ratio 0.20 — the TX figure is packets queued to the driver that never completed); with the workaround applied on the same 18.3 build, RX `148273` / TX `138363` (ratio 0.93) sustained over 505 s of uptime, roughly 17× past the ~29 s mark where every previous boot had died. He reproduced the failure identically across three boots.
- sairon, who maintained the tracking issue, noted that **all reports so far had 802.1Q VLAN interfaces on a Realtek port**, and renamed the issue accordingly.

The cause chain, assembled from agners' 2026-10-05 comment, the supervisor PRs and Dumazet's patch message:

1. **The kernel change was a legitimate fix.** Mainline commit `447cbe95ebb9` ("vlan: fix skb_under_panic and races when toggling HW VLAN offload", Eric Dumazet) removed a data race on `hard_header_len` by using `vlan_header_ops` unconditionally. Stable kernels took it as `1517d1996b52` in **Linux 6.18.51**; Home Assistant OS 18.3 ships **6.18.52**.
2. **Before the commit**, a VLAN device on top of a NIC capable of hardware VLAN TX offload used `vlan_passthru_header_ops`, which never wrote the 802.1Q tag into the frame. The tag travelled as skb metadata and the NIC inserted it in hardware.
3. **After the commit**, `vlan_dev_hard_header()` pushes an in-band 802.1Q header in software whenever the VLAN link does not have `VLAN_FLAG_REORDER_HDR` set, and `vlan_dev_hard_start_xmit()` skips the hardware-tag path because the frame already carries a tag. `r8169` then receives frames with an inline VLAN header and `skb->protocol == 0x8100` while the driver still requests IPv4/IPv6 checksum offload for them — the combination that stalls the transmit queue. This also explains why `ethtool.feature-tx off` works around it: without TX checksum offload, the inline-tagged frame is just a plain frame to the chip.
4. **Why only Supervisor VLANs.** Supervisor omitted `vlan.flags` when it created a NetworkManager VLAN connection over D-Bus. The NetworkManager manual says the default for `vlan.flags` is `NM_VLAN_FLAG_REORDER_HEADERS` (`0x1`), matching the kernel default for new VLAN links, **but "the default-value in the D-Bus API continues to be 0 and a missing property on D-Bus is still considered as 0"** for API compatibility. Connections created through `nmcli`, libnm or keyfiles always carry `flags=1`. Every report in the thread names a `Supervisor …` VLAN, which fits. Under HAOS 18.2 the missing flag was a latent discrepancy; 6.18.52 turned it into a dead network.

**Why the ASPM line is not the cause.** The original reporter added `pcie_aspm=off pcie_port_pm=off` to the boot command line with no success. cslipaco then showed two things: the line `can't disable ASPM; OS doesn't have ASPM control` is still present, unchanged, on his working 18.3 system after the TX timeout was gone; and `pcie_aspm=off` does not actually test the ASPM hypothesis — it sets `aspm_disabled = 1`, leaves the firmware's ASPM configuration untouched and makes `pci_disable_link_state()` return `-EPERM`, so the driver's own disable call still fails. The parameter that grants the kernel control is `pcie_aspm=force`; with it, the driver logged `ASPM disabled on Tx timeout` at 12.9 s and the TX timeouts then continued at 29, 45, 51, 56 and 61 s — all after ASPM had been disabled. That `pcie_aspm=off` semantics question is the same one behind the <a href="/blog/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control/">i226-V ASPM post</a>; the difference is that on I226-V the refusal itself was the story, while here it is a bystander.

![Isometric illustration of a glass packet capsule carried on a white plinth, a silver gate arm pushing an amber tag plate inside it, then the capsule jamming at an amber glowing ring on a brushed silver network chip while mint cubes pile up behind; a small glass VLAN card with a dark amber empty notch and a stack of two silver cubes sit in the background](/images/r8169-netdev-watchdog-rtl-rxtx-empty-cond-vlan-reorder-hdr-fix-2.jpg)

## Four checks that tell you which row you are

Run these on the HAOS host (open the local console, or an SSH session) before changing anything, and keep the output. `ethtool` is not shipped on HAOS, which is why the checks below use `nmcli`, `/proc/net/vlan` and the journal.

```bash
# 1. Which OS, kernel and Supervisor build are you on?
ha os info                 # expect 18.3 and 6.18.52-haos (or: uname -r)
ha supervisor info         # 2026.09.x or older = before PR #7249; 2026.10.0+ = sends vlan.flags=1

# 2. List the connections and read the stored VLAN flag
nmcli -f NAME,UUID,TYPE connection show
nmcli -g vlan.flags connection show "Supervisor enp1s0.100"   # 0 = affected; 1 = fixed / not this row

# 3. Read what the kernel actually programmed on the live VLAN link
cat /proc/net/vlan/enp1s0.100      # REORDER_HDR: 0 = affected; REORDER_HDR: 1 = not this row

# 4. Confirm the watchdog is firing while the link still looks "up"
journalctl -k -b | grep -E "NETDEV WATCHDOG|rtl_rxtx_empty_cond|ASPM disabled"
ip -s link show enp1s0.100         # TX packets frozen while RX keeps climbing
```

How to read the output:

- Check 2 returns `0` or check 3 prints `REORDER_HDR: 0` on an HAOS 18.3 host with `r8169` and the watchdog pair → **row 1**, the Supervisor VLAN flag regression. Use the interface and VLAN ID from your own `nmcli` output; `enp1s0.100` here is the example from the issue.
- Check 3 prints `REORDER_HDR: 1`, or the host has no VLAN at all → **row 2**, a general `r8169` TX stall or missing firmware.
- Check 4 shows an `ASPM disabled on Tx timeout` or the boot line `can't disable ASPM` but nothing else → not diagnostic. That line is present on healthy links too; go back to checks 2 and 3.
- If the interface is on HAOS 18.3 without VLANs, has no watchdog lines, and just stops answering after minutes with `carrier` still up, that is the separate EEE-related RX stall tracked in issue #5042, not this regression.

![Isometric illustration of a large mint-tinted glass magnifying lens over a white plinth holding a brushed silver network card with a small dark amber socket, a transparent glass VLAN capsule in cross-section with a silver lever pointing down in an amber glow, and a partly unrolled silver paper scroll](/images/r8169-netdev-watchdog-rtl-rxtx-empty-cond-vlan-reorder-hdr-fix-3.jpg)

## Fix it now: three layers, and you can stack them

### 1. Supervisor 2026.10.0 or newer — fixes the flag at the source

PR `home-assistant/supervisor#7249` ("Fix missing VLAN reorder headers flag", author samboneym, merged 2026-10-05, merge commit `5e948a2545319e7031400666c6910fc172ebc954`, +15/-0 lines in 5 files) adds the missing property to the generated D-Bus VLAN settings:

- `supervisor/dbus/const.py` defines `VlanFlags.REORDER_HEADERS = 0x1`.
- `supervisor/dbus/network/setting/generate.py` writes `CONF_ATTR_VLAN_FLAGS: Variant("u", VlanFlags.REORDER_HEADERS.value)` into `conn["vlan"]` — a D-Bus `uint32` value of `1`.
- Existing Supervisor-created VLAN connections are updated on the next Supervisor start: `HostNetwork.load()` re-applies the settings, NetworkManager rejects the changed `vlan` section for an in-place `Reapply`, and the fallback re-activation applies the flag to the live link. agners added: "Supervisor does update the VLAN profile if there are valid IPv4 settings on the VLAN interface (`IP4_READY` on the active connection). So for most users Supervisor will set the flag automatically on startup."
- The release notes for **Supervisor 2026.10.0** (2026-10-05) list `#7249 Fix missing VLAN reorder headers flag` under bug fixes.

```bash
# 1. Confirm Supervisor is 2026.10.0 or newer
ha supervisor info | grep -i version
# 2. After the restarted Supervisor has re-applied the profile, the flag must be 1
nmcli -g vlan.flags connection show "Supervisor enp1s0.100"
# 3. And the kernel link itself must show REORDER_HDR: 1 (reboot first if it still reads 0)
cat /proc/net/vlan/enp1s0.100
```

If `nmcli` already shows `1` but `/proc/net/vlan/…` still shows `0`, reboot once (`ha host reboot`) so the VLAN device is created with the new flag.

### 2. HAOS 18.4 — fixes the kernel for every VLAN, Supervisor-created or not

HAOS **18.4** (published 2026-10-27) updates the kernel to **6.18.58** and includes PR `#5105` ("Apply kernel patch restoring HW VLAN tag insertion with reorder_hdr off", merged 2026-10-19, merge commit `81210a1d8c855ea3e3ea886c58294a904add8f01`), which cherry-picks the upstream fix into every board image — generic-x86-64, Raspberry Pi, Yellow, Green, Open Virtual Appliance, ODROID, Khadas and generic-aarch64 all list `Apply kernel patch restoring HW VLAN tag insertion with reorder_hdr off (#5105)` in the release notes. The release summary states plainly that 18.4 "fixes VLAN networking on Realtek adapters". As sairon wrote in the PR, Supervisor already addresses the issue by enabling `reorder_hdr`, but the kernel patch covers VLAN interfaces configured outside Supervisor and avoids relying on that setting for correct operation.

```bash
# 1. Back up first, then move to 18.4
ha backups new --name pre-haos-18.4
ha os update --version 18.4
# 2. After the reboot, confirm the kernel and the absence of the watchdog
uname -r                                   # -> 6.18.58-haos
journalctl -k -b | grep -c "NETDEV WATCHDOG"   # -> 0
```

The fixed kernel was first tested in the 18.4 development build. With `ha os update --version 18.4.dev1790774437` (a build with the suspect VLAN commit reverted, plus an EEE change) an affected RTL8168h/8111h XID 541 host ran ~65 minutes with zero watchdog events, and the same reporter then isolated the trigger to the flag: on the EEE-only build that still failed within seconds of boot, `nmcli con mod vlan.flags 1` plus `ha host reboot` was the only change, and the watchdog disappeared (`10 packets transmitted, 10 received, 0% packet loss`). After sairon posted the upstream patch, the test build `ha os update --version 18.4.dev1791466976` was tested with the failing condition **forced back on** (`ip link set enp1s0.2 type vlan reorder_hdr off`, `REORDER_HDR: 0`): `total frames transmitted 14701`, `20 packets transmitted, 20 packets received, 0% packet loss`, tx counters climbing, no `NETDEV WATCHDOG` at all.

### 3. Manual fix on HAOS 18.3 — if you cannot update today

```bash
# 1. Back up the whole install before touching networking
ha backups new --name pre-vlan-reorder-fix

# 2. Record the broken state for comparison (names/UUIDs from your own host)
nmcli -f NAME,UUID,TYPE connection show
nmcli -g vlan.flags connection show "Supervisor enp1s0.100"
cat /proc/net/vlan/enp1s0.100

# 3. Persistent repair: store flags=1 in the profile, then reboot so the
#    VLAN device comes up with the flag already set
nmcli connection modify <vlan-connection-uuid> vlan.flags 1
ha host reboot

# 4. Verify after the reboot: both must read 1 / REORDER_HDR: 1
nmcli -g vlan.flags connection show "Supervisor enp1s0.100"
cat /proc/net/vlan/enp1s0.100

# 5. Prove traffic flows over the VLAN for more than the old failure window
ping -I enp1s0.100 -c 20 <gateway-ip>
journalctl -k -b | grep -c "NETDEV WATCHDOG"

# 6. Rollback if you need to reproduce the failure (see the rollback table)
nmcli connection modify <vlan-connection-uuid> vlan.flags 0
ha host reboot
```

Notes that matter on 18.3:

- **`ip link set <iface>.<vid> type vlan reorder_hdr on` changes the live link, but may not recover an interface that is already wedged.** The reporter who isolated the flag tried it on a stuck `enp1s0.2`: the TX queue stayed stuck and the watchdog kept firing. It only works when the driver comes up with the flag already set, which is why the persistent `nmcli` change followed by a reboot is the reliable path. The command is also runtime-only and is lost on reboot.
- **Temporary workaround while you decide: `ethtool.feature-tx off` in the NetworkManager profile.** This is what several reporters used on 18.3 before the root cause was known, and it was confirmed on three boards (a Beelink/Supervisor test by liviugi, an Intel NUC5CPYB RTL8168h by jpgimenez, and cslipaco's RTL8168h). On HAOS there is no `ethtool` binary, so the setting lives in the connection profile:

```bash
# 1. Disable TX checksum offload (TSO goes with it) on the PHYSICAL connection, not the VLAN
nmcli connection modify "Supervisor enp1s0" ethtool.feature-tx off
nmcli connection up "Supervisor enp1s0"
# 2. Confirm it took: without ethtool on HAOS, check the profile and the counters
nmcli -g ethtool.feature-tx connection show "Supervisor enp1s0"   # -> off
ip -s link show enp1s0                                           # TX must now be climbing with RX
# 3. Undo when the real fix is in place
nmcli connection modify "Supervisor enp1s0" ethtool.feature-tx on
nmcli connection up "Supervisor enp1s0"
```

The workaround persists across an HAOS RAUC slot switch because the NetworkManager profiles are bind mounts from the `hassos-overlay` partition, and NetworkManager re-applies the profile at boot. Its cost is real: TX checksumming and TSO are off for that NIC (one reporter verified `eno1 tx-checksumming: off | tso: off` via the `ETHTOOL_GTXCSUM` / `ETHTOOL_GTSO` ioctls), which moves checksum work onto the CPU at 1 GbE. It is also the reason a VLAN link with `reorder_hdr off` survives — without checksum offload, the inline-tagged frame is a plain frame to the chip.

![Isometric illustration of a tall white plinth with three miniature repair scenes: a silver cube dropping a glowing mint flag block into a glass VLAN card, a silver server tower sliding a mint patch tile into its side slot inside a mint ring, and a silver hand lever turning beside a glass capsule](/images/r8169-netdev-watchdog-rtl-rxtx-empty-cond-vlan-reorder-hdr-fix-4.jpg)

## Version, kernel and fix status

| Component / version | What it contains | Effect on this failure | Verify with |
| :--- | :--- | :--- | :--- |
| HAOS 18.2 (kernel 6.18.39-haos) | Before the VLAN commit was backported | Clean; the missing `vlan.flags` is still latent | `uname -r` |
| HAOS 18.3 (kernel 6.18.52-haos) | Carries `1517d1996b52` (from Linux 6.18.51) | Broken for `r8169` / `r8152` VLANs running with `reorder_hdr off` | `uname -r` → `6.18.52-haos` |
| Supervisor 2026.09.x and earlier | Omits `vlan.flags` in the D-Bus VLAN payload (issue #7248) | Creates Supervisor VLANs with `flags=0` → `REORDER_HDR: 0` | `nmcli -g vlan.flags connection show "Supervisor …"` → `0` |
| Supervisor 2026.10.0 (PR #7249, commit `5e948a2`, merged 2026-10-05) | Sends `vlan.flags` as `uint32(1)`; existing Supervisor VLANs updated on next Supervisor start | Fixes the trigger at the source, no kernel change needed | `ha supervisor info`; `nmcli -g vlan.flags …` → `1` |
| HAOS 18.4 (published 2026-10-27, kernel 6.18.58) | PR #5105 cherry-picks upstream `c2124f80be4c` on every board image | Kernel inserts the tag in hardware even with `reorder_hdr off` | HAOS 18.4 release notes; `uname -r` → `6.18.58-haos` |
| HAOS 18.4.dev1791466976 (test build, 2026-10-08) | sairon's build with the upstream patch | Reporter forced `reorder_hdr off` at runtime → no watchdog, 0% packet loss, tx counters climbing | Issue #5019 comment (2026-10-08) |
| Upstream kernel `c2124f80be4c` | "vlan: restore HW VLAN tag insertion with reorder_hdr off" (Eric Dumazet, v4), in v7.4-rc1; queued to 7.3.y, 6.18.y, 6.12.y, 6.6.y; 6.1.191 has `d0f957ca2afa` | Final kernel-side fix; also covers `r8152` | `git log --oneline -- net/8021q/vlan_dev.c` |
| `r8152` USB Realtek adapters | Same regression reported by mt4nerd (Dell DA300 USB-C hub, `enp0s20f0u1u.40`) and reproduced by sairon with `reorder_hdr off` | Same workarounds apply (flag on, or patched kernel) | `ethtool -i <iface>` / `lsusb` |

## Why the kernel fix works, and what the October patch changed

The mailing-list patch changed shape between revisions, which is worth knowing when you read the thread:

- **v1/v2 (2026-10-07 and 2026-10-08, the URL in Sources)** took the direct route: `[PATCH v2 net] vlan: do not insert the vlan header in vlan_dev_hard_header()` removed the in-band insertion entirely, and made `vlan_dev_hard_start_xmit()` always set the hardware-acceleration tag. The v2 note records one reason it was reworked: with the old `(veth->h_vlan_proto != vlan->vlan_proto)` test kept, the outer tag was lost for Q-in-Q and `AF_PACKET SOCK_DGRAM` frames using `ETH_P_8021Q` when `reorder_hdr off`.
- **v4, merged as `c2124f80be4c`** ("vlan: restore HW VLAN tag insertion with reorder_hdr off"), keeps `vlan_dev_hard_header()` exactly as it is — the in-band header keeps the frame layout seen at the VLAN device egress (taps, tc, netfilter) unchanged, and is relied on by stacked VLANs and `AF_PACKET SOCK_DGRAM` users. Instead, when `vlan_dev_hard_start_xmit()` gets a frame that carries an in-band tag with our protocol and the real device can insert tags, it moves that tag to `skb->vlan_tci` with `__skb_vlan_pop()` so the real device inserts it. Frames on the wire are unchanged, except that frames shorter than 64 bytes with their tag now get up to 4 bytes of extra padding, as before `447cbe95ebb9`.
- Frames that are **not** moved keep their old handling: frames whose linear part is shorter than `VLAN_ETH_HLEN + 2` (`vlan_set_encap_proto()` may read two bytes after the header), shared skbs such as pktgen, skbs already carrying a hardware-acceleration tag (for example from generic XDP redirect), skbs carrying XDP metadata, and `CHECKSUM_PARTIAL` skbs whose `csum_start` lies within the first `VLAN_ETH_HLEN` bytes. If popping the header fails, the frame is dropped and counted in `tx_dropped` rather than handed to the device with an in-band tag.
- With the patch, `VLAN_FLAG_REORDER_HDR` only controls whether `vlan_do_receive()` reinserts the tag on RX; the TX path behaves as it always did with `reorder_hdr on` (the default). That is why the workaround `reorder_hdr on` was equivalent for this failure, and why the patched kernel is safe for the VLANs that still have `flags=0` (for instance, VLANs created outside Supervisor).

The regression touched more than one Realtek part. A follow-up report on the stable thread described an **RTL8168f/8111f (XID 480)** on Fedora 43, kernel 7.2.14, with `eth0.10`, TX checksum offload on, TSO off: `NETDEV WATCHDOG: CPU: 5: transmit queue 0 timed out 5003 ms` and `5395 ms` appeared only with `reorder_hdr off` and stopped with it on. The commit message itself names `r8169` users (Realtek RTL8168h) and `r8152` USB adapter users.

![Isometric illustration of a transparent glass packet capsule carrying an amber tag plate toward a brushed silver network chip while a slim glowing mint robotic arm lifts the amber plate into a small silver cradle on top of the chip, and a smooth stream of mint glass cubes leaves through a clear channel](/images/r8169-netdev-watchdog-rtl-rxtx-empty-cond-vlan-reorder-hdr-fix-5.jpg)

## When it is not the VLAN regression: offloads, firmware, r8168-dkms and a watchdog

**Row 2, step by step (any Linux host, Proxmox VE 8/9, non-VLAN `r8169`):**

```bash
# 1. Count and read the watchdog events from the previous boot
journalctl -b -1 -k | grep -c "NETDEV WATCHDOG"
journalctl -b -1 -k | grep -m1 "rtl_rxtx_empty_cond"

# 2. Check whether r8169 asked for firmware that is not installed
journalctl -b -k | grep -i "rtl_nic"          # "failed to load rtl_nic/rtl8168h-2.fw (-2)" = missing
apt install firmware-realtek                   # Debian: firmware-realtek is in non-free-firmware
# (the driver requests it when the interface comes up, so it takes effect at the next boot)

# 3. Test with TX checksum offload disabled (on the PHYSICAL port, not a bridge)
ethtool -K eno1 tx off
ethtool -k eno1 | grep -E "tx-checksumming|tcp-segmentation-offload"

# 4. Persist across reboots with a oneshot template unit
cat >/etc/systemd/system/disable-offloads@.service <<'EOF'
[Unit]
Description=Disable TX checksum offload on %i
After=network.target

[Service]
Type=oneshot
ExecStart=/usr/sbin/ethtool -K %i tx off
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now disable-offloads@eno1.service
```

On Proxmox VE 8/9 with a Linux bridge, put the interface name of the **physical slave** (`eno1`, `enp1s0`, …) in every command, never `vmbr0` — the bridge is a software device and its slave still carries the `r8169` TX path. A `post-up /usr/sbin/ethtool -K eno1 tx off` line under `iface eno1 inet manual` in `/etc/network/interfaces` works too; apply it with `ifreload -a`. The e1000e post explains the same mistake for Intel ports — applying the command to the bridge instead of the physical slave: <a href="/blog/intel-e1000e-detected-hardware-unit-hang-proxmox-tso-offload-fix/">Detected Hardware Unit Hang on Proxmox VE 9</a>.

**Firmware is a candidate, not a proven cause.** `r8169` requests `rtl_nic/rtl8168h-2.fw` for RTL8168h/8111h chips and carries on if the file is missing. Pulsed Media saw the missing-firmware message together with a stall on the same boot but is explicit that nothing more is established; installing `firmware-realtek` from `non-free-firmware` is cheap and easy to undo. It is worth doing before you swap drivers.

**Do not reach for `r8168-dkms` first.** Debian's own package description limits it to "devices not yet supported by the in-kernel driver r8169", and installing it blacklists the in-tree module (removing it requires a purge to undo the blacklist). Pulsed Media reports that hosts on `r8168-dkms` stall the same way, that one host moved to `r8169` with a 6.12 kernel and showed no stalls in their logs, and that no driver or kernel change has proven to end these general stalls; they prefer `r8169` because a kernel upgrade never waits on a DKMS rebuild. A 2026 answer on Ask Ubuntu adds a recent data point: on kernel 6.17.0 the `r8168-dkms` module loaded but passed no traffic, and switching back to in-tree `r8169` resolved it. (RTL8125 2.5GbE boards, a different chip, are covered in <a href="/blog/realtek-rtl8125-2-5gbe-r8169-vs-r8125-dkms-proxmox-linux/">the RTL8125 r8169 vs r8125-dkms post</a>.)

**A network watchdog bounds the outage — with the right mechanism.** On a Proxmox VE node, do **not** install the Debian `watchdog` package: Proxmox's `watchdog-mux` service, used for HA fencing, keeps `/dev/watchdog` open for its entire lifetime even when no HA client is connected, and a second watchdog daemon would compete for the same device. The check does not need a watchdog device. Pulsed Media publishes a systemd-timer version: a shell check pings the default gateway, `1.1.1.1` and `8.8.8.8` (two packets, five-second timeout each), exits `0` and clears its timer as soon as any target answers, exits `245` on the first failed run, and exits `1` only when all targets have been unreachable for 1800 seconds; a wrapper runs `systemctl reboot` on `1`, and a timer (`OnBootSec=5min`, `OnUnitActiveSec=1min`) runs it every minute. That reboots about 30 minutes after the last successful ping. Know its limits: a dead uplink reboots the host every ~35 minutes until it returns; a card that still answers an occasional ping resets the timer and stretches recovery; and a userspace check cannot rescue a kernel hang. The watchdog limits the outage; it does not fix the card, so read the previous boot's kernel log after every watchdog reboot.

**One more Realtek fault that looks similar on 18.3.** A separate report (piechade, Intel NUC11ATKPE, RTL8168h/8111h XID 541, **no VLANs**, `eno1`) had no `NETDEV WATCHDOG` lines at all: traffic stopped ~7–10 minutes after boot, carrier stayed up, only a physical cable re-plug recovered it, and `ethtool.feature-tx off` (even with MTU pinned to 1500) did not help. He traced it to an **RX stall** triggered by EEE, which became active on 18.3 after a Realtek PHY driver fix, and reported it as issue #5042; with EEE disabled at runtime, 18.3 was stable for 60+ minutes on that board. That is not the VLAN regression and has different workarounds — match the row before applying any command from this post.

![Isometric illustration of a brushed silver server tower on a tall white plinth with a translucent glass VLAN channel full of glowing mint glass cubes flowing freely past it, a glass VLAN card with a small mint flag block docked, and a small silver domed bell with a mint ring in the foreground](/images/r8169-netdev-watchdog-rtl-rxtx-empty-cond-vlan-reorder-hdr-fix-6.jpg)

## Rollback, backups and what each change costs

| Change | How to undo | What it costs while applied |
| :--- | :--- | :--- |
| Supervisor 2026.10.0 or newer (sends `vlan.flags=1`) | Nothing to undo: `flags=1` (`REORDER_HEADERS`) is NetworkManager's documented default for `vlan.flags`. To return to `reorder_hdr off` you would have to set `vlan.flags 0` explicitly | None — it restores the intended default that nmcli and keyfiles always wrote |
| Manual `nmcli connection modify <uuid> vlan.flags 1` + `ha host reboot` | `nmcli connection modify <uuid> vlan.flags 0` and `ha host reboot` | On HAOS 18.3 it re-breaks the TX path; on HAOS 18.4 the kernel patch (#5105) makes `reorder_hdr off` harmless again |
| HAOS 18.4 upgrade (kernel 6.18.58, PR #5105) | `ha os boot-slot other` and reboot returns to the previous slot (18.3 is kept), or `ha os update --version 18.3` | Losing 18.4 drops the kernel VLAN patch and the 18.4 security fixes; the Supervisor 2026.10.0 fix still covers Supervisor-created VLANs |
| `ethtool.feature-tx off` in the NetworkManager profile | `nmcli connection modify "Supervisor enp1s0" ethtool.feature-tx on` and `nmcli connection up "Supervisor enp1s0"` | TX checksumming and TSO off → more CPU per packet at 1 GbE; it survives reboots and RAUC slot switches, so it is easy to forget |
| `pcie_aspm=off pcie_port_pm=off` in boot arguments | Remove them from the boot command line | No effect on this regression; on this failure it changes what the kernel does with PCIe power management on every device for no gain |
| `r8168-dkms` install | `apt purge r8168-dkms` (purge removes the module blacklist), then regenerate initramfs and reboot | Out-of-tree module must be rebuilt for every kernel; README restricts it to NICs `r8169` does not support; a 6.17.0 report had it loading with no traffic |

Back up before you change networking. On HAOS the CLI backup is enough; on a normal Linux host keep the files you edit:

```bash
# HAOS: full backup first
ha backups new --name pre-vlan-reorder-fix
ha backups list

# Normal Linux host: keep copies of what you are about to edit
cp /etc/network/interfaces /etc/network/interfaces.bak
cp -a /etc/NetworkManager/system-connections /root/nm-system-connections.bak
```

## Ten things that waste a week

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Blaming ASPM because `can't disable ASPM; OS doesn't have ASPM control` is the only error in the log | Hours spent on GRUB boot arguments, no change | That line still appears on a working 18.3 system after the TX timeout is gone; the failure is VLAN tag insertion on a `reorder_hdr off` VLAN, not the PCIe power state |
| Using `pcie_aspm=off` to "test" the ASPM hypothesis | The warning disappears or stays; timeouts continue | `pcie_aspm=off` sets `aspm_disabled` and makes `pci_disable_link_state()` return `-EPERM`, leaving firmware ASPM untouched — the driver's disable still fails. `pcie_aspm=force` is the parameter that grants control; with it the timeouts continued after `ASPM disabled on Tx timeout` |
| Reading `carrier=1`, `speed=1000`, `operstate=up` as "the link is fine, so it must be software" | The link really is up | RX keeps receiving while TX is dead; check `ip -s link` counters and the watchdog pair. On cslipaco's failing boot, RX/TX ratio was 0.20 vs 0.93 after the fix |
| Running `ip link set <iface>.<vid> type vlan reorder_hdr on` on an already-wedged interface and expecting instant recovery | Command returns without error, watchdog keeps firing | On a stuck TX queue the reporter saw the watchdog persist; the flag only takes effect cleanly when the driver comes up with it set. Make it persistent with `nmcli` and reboot |
| Looking for `ethtool` on HAOS | "command not found" in the SSH addon | HAOS does not ship `ethtool`; use the NetworkManager option `ethtool.feature-tx off` (or a small `ETHTOOL_GTXCSUM` ioctl probe) |
| Rolling back to 18.2 and calling it fixed | Clean boot, no watchdog | The Supervisor profile still has `vlan.flags 0`; the next 18.3 boot breaks again. Fix the flag or move to 18.4 |
| Installing `r8168-dkms` as the first move | Blacklists `r8169`, needs rebuilds | Pulsed Media reports stalls on `r8168-dkms` too; README limits it to unsupported NICs; a 6.17.0 report had it passing no traffic. Try `firmware-realtek` and offloads first |
| Installing the Debian `watchdog` package on a Proxmox VE host | Competing `/dev/watchdog` users | Proxmox `watchdog-mux` holds `/dev/watchdog` for HA fencing; use a systemd-timer network check with `systemctl reboot` instead |
| Expecting the VLAN fix to cure every `r8169` watchdog | Watchdog continues after `REORDER_HDR: 1` or on a host with no VLAN | Non-VLAN stalls exist (missing firmware is a candidate, and the EEE-related RX stall of issue #5042 has no watchdog lines); match the decision-table row first |
| Applying the HAOS `ethtool.feature-tx off` workaround to the no-VLAN EEE RX stall | No change after 7–10 minutes, cable re-plug required | piechade tested `feature-tx off` plus MTU 1500 on his non-VLAN NUC11ATKPE and it still hung; that is issue #5042, not this regression |

## FAQ

**Is r8169 NETDEV WATCHDOG on HAOS 18.3 caused by ASPM, and does pcie_aspm=off fix it?**
No. The line `can't disable ASPM; OS doesn't have ASPM control` is a separate probe-time message from r8169 asking the PCI core to disable ASPM when firmware withheld ASPM control, and it still appears on working 18.3 systems after the TX timeout is gone. In Home Assistant OS issue #5019 the reporter added `pcie_aspm=off pcie_port_pm=off` with no success, and another reporter showed that `pcie_aspm=off` does not even grant ASPM control (`aspm_disabled` is set and `pci_disable_link_state()` returns `-EPERM`); with `pcie_aspm=force` the driver did log `ASPM disabled on Tx timeout` at 12.9 s and the transmit timeouts continued at 29, 45, 51, 56 and 61 s. The failure is the 802.1Q VLAN regression from commit `447cbe95ebb9` (backported as `1517d1996b52` in Linux 6.18.51): a VLAN with `reorder_hdr off` gets its in-band tag inserted in software, and r8169 stalls its TX queue when asked to checksum-offload those frames. Supervisor-created VLANs had `reorder_hdr off` because Supervisor omitted `vlan.flags` over D-Bus, which NetworkManager treats as `0`.

**I am on HAOS 18.3 with a Supervisor-created VLAN. Which fix do I need: Supervisor 2026.10.0, HAOS 18.4, or nmcli?**
Any one of the three closes this failure, and they stack. Supervisor 2026.10.0 (PR #7249, merged 2026-10-05, commit `5e948a2`) now sends `vlan.flags` as D-Bus `uint32` value `1` when it generates a VLAN connection, and existing Supervisor-created VLAN connections are updated on the next Supervisor start through `HostNetwork.load()` re-apply and the NetworkManager re-activation fallback; confirm with `nmcli -g vlan.flags connection show "Supervisor enp1s0.100"` returning `1` and `cat /proc/net/vlan/enp1s0.100` showing `REORDER_HDR: 1`. HAOS 18.4 (released 2026-10-27, kernel 6.18.58) includes PR #5105, which cherry-picks upstream commit `c2124f80be4c` so the kernel inserts the tag in hardware even with `reorder_hdr off`. On 18.3 right now, `nmcli connection modify <vlan-connection-uuid> vlan.flags 1` followed by `ha host reboot` is the persistent one-line repair; `ip link set <iface>.<vid> type vlan reorder_hdr on` changes the live link but may not unwedge a transmit queue that is already stuck. `ethtool.feature-tx off` in the NetworkManager profile is the temporary workaround confirmed on several boards.

**Does the VLAN reorder_hdr fix apply to Proxmox VE or a non-VLAN r8169 timeout, and should I install r8168-dkms?**
No, and usually not. The failure in HAOS issue #5019 needs three things together: a Linux 6.18.51-and-later kernel with commit `1517d1996b52`, a VLAN link running with `reorder_hdr off`, and an `r8169` NIC that stalls on in-band-tagged frames with TX checksum offload — reported on RTL8168h/8111h (XID 541) and also on `r8152` USB adapters. VLANs created with iproute2, nmcli or keyfiles carry `reorder_hdr on` by default (NetworkManager's `vlan.flags` default is `REORDER_HEADERS`, `0x1`), so a Proxmox VE 8/9 host that never created its VLAN over D-Bus without flags is not on this row. A non-VLAN `r8169` watchdog timeout is a separate fault: check for missing `rtl_nic/rtl8168h-2.fw` and install `firmware-realtek` from Debian `non-free-firmware`, try `ethtool -K <iface> tx off` as a test, and remember that `r8168-dkms` is limited by its own package README to NICs `r8169` does not support — Pulsed Media reports hosts on `r8168-dkms` stalling the same way and prefers the in-tree `r8169`. On Proxmox VE, do not install the Debian `watchdog` package because `watchdog-mux` holds `/dev/watchdog` for HA fencing; run a systemd-timer network check instead.

## Sources

- home-assistant/operating-system#5019 — r8169: NETDEV WATCHDOG tx timeouts on HAOS 18.3 (kernel 6.18.52) with 802.1Q VLAN interfaces (bwarden, opened 2026-09-18 on KAMRUI Essenx E1 / Intel N150; renamed and tracked by sairon 2026-09-19; closed by frenck 2026-10-10): https://github.com/home-assistant/operating-system/issues/5019
- home-assistant/supervisor#7249 — Fix missing VLAN reorder headers flag (merged 2026-10-05T15:38:22Z, merge commit `5e948a2545319e7031400666c6910fc172ebc954`, +15/-0 in 5 files; in Supervisor 2026.10.0): https://github.com/home-assistant/supervisor/pull/7249
- home-assistant/supervisor#7248 — Supervisor-created VLAN connections omit NetworkManager reorder-headers flag (samboneym, 2026-09-23; HAOS 18.3, Core 2026.9.3, Supervisor 2026.09.2, Beelink EQi12 with 2× RTL8111H): https://github.com/home-assistant/supervisor/issues/7248
- netdev — `[PATCH v2 net] vlan: do not insert the vlan header in vlan_dev_hard_header()` (Eric Dumazet, 2026-10-08, Message-ID `20261008123812.554729-1-edumazet@kernel.org`; final v4 `vlan: restore HW VLAN tag insertion with reorder_hdr off` is commit `c2124f80be4ceb6ec566ca3b5fc87f84ea9c36e0`, in v7.4-rc1): https://lore.kernel.org/netdev/20261008123812.554729-1-edumazet@kernel.org/
- NetworkManager Reference Manual — vlan settings (`flags` `NMVlanFlags (uint32)`: default `NM_VLAN_FLAG_REORDER_HEADERS`, `0x1 (reorder-headers)`; "the default-value in the D-Bus API continues to be 0 and a missing property on D-Bus is still considered as 0"): https://networkmanager.dev/docs/api/latest/settings-vlan.html
- Pulsed Media Wiki — Network Watchdog (r8169 RTL8111H `NETDEV WATCHDOG` + `rtl_rxtx_empty_cond == 0` signature, `r8168-dkms` and `firmware-realtek` notes, Proxmox `watchdog-mux`, systemd timer check): https://wiki.pulsedmedia.com/wiki/Network_Watchdog
- home-assistant/operating-system#5105 — Apply kernel patch restoring HW VLAN tag insertion with reorder_hdr off (sairon, merged 2026-10-19T13:33:11Z, merge commit `81210a1d8c855ea3e3ea886c58294a904add8f01`; listed in HAOS 18.4, published 2026-10-27 with kernel 6.18.58): https://github.com/home-assistant/operating-system/pull/5105

## Related fixes

- [Hardware category](/categories/hardware/) — mini PC, NIC and firmware troubleshooting posts.
- [i226-V on N100/N150 Mini PCs: "can't disable ASPM; OS doesn't have ASPM control" Is a Refused Workaround](/blog/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control/) — the same `pcie_aspm=off` semantics, on an Intel `igc` port where the refusal really is the fault.
- [Realtek RTL8125 2.5GbE Drops on Linux and Proxmox 9: r8169 vs r8125-dkms, EEE, and IOMMU](/blog/realtek-rtl8125-2-5gbe-r8169-vs-r8125-dkms-proxmox-linux/) — the 2.5GbE Realtek sibling, where EEE, driver choice and IOMMU are the axes, and `rtl_rxtx_empty_cond == 0` has its own explanation.
- [Intel e1000e Detected Hardware Unit Hang on Proxmox VE 9: Fix TSO Offload Drops on I219 and 82579](/blog/intel-e1000e-detected-hardware-unit-hang-proxmox-tso-offload-fix/) — the Intel counterpart: `ethtool -K` against a bridged physical slave, and why `offload-tso off` in `/etc/network/interfaces` does nothing.
- [I225-V / I226-V "PCIe link lost, device now detached": What "igc: Failed to read reg 0xc030!" Proves](/blog/igc-failed-to-read-reg-0xc030-pcie-link-lost/) — the other "network dies but the host is alive" family on modern mini PCs.
