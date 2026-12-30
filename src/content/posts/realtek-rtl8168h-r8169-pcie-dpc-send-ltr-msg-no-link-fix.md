---
title: 'Realtek RTL8168h (r8169) No Link & PCIe DPC Error: SEND_LTR_MSG Fix (Proxmox 7.0.14-20 & Ubuntu #2172748)'
description: 'Fix RTL8168h (r8169) no link and PCIe DPC UnsupReq on Proxmox 7.0.14-20/-21 or Ubuntu 7.0.0-42+: rtl_enable_ltr sets SEND_LTR_MSG. Upgrade or pcie_aspm=off.'
pubDate: 2026-12-31
updatedDate: 2026-12-31
category: "Hardware"
tags:
  - realtek
  - r8169
  - rtl8168h
  - pcie-aer
  - proxmox
testedVersion: "Linux kernel 7.0 (Proxmox 7.0.14-19 – 7.0.14-22-pve; Ubuntu 7.0.0-38 – 7.0.0-56-generic)"
heroImage: "/images/realtek-rtl8168h-r8169-pcie-dpc-send-ltr-msg-no-link-fix.jpg"
heroImageAlt: "Isometric illustration of a brushed silver server tower on a white plinth linked by two transparent glass tubes to a brushed silver PCIe network card with an RJ45 port, one clear tube carrying glowing mint cubes over the top and the lower tube passing through a frosted amber ring around an amber cube"
faq:
  - q: "Is pcie_aspm=off the fix for the RTL8168h DPC error, or does it just hide it?"
    a: >-
      It does stop this failure, unlike the i226-V case where pcie_aspm=off only silences a warning. rtl_hw_aspm_clkreq_enable() calls rtl_enable_ltr() only inside if (enable && tp->aspm_manageable), and aspm_manageable is set from !pci_disable_link_state(pdev, PCIE_LINK_STATE_L1). With pcie_aspm=off the PCI core sets aspm_support_enabled = false, builds no link_state for the root port, and pci_disable_link_state() returns -EINVAL, so aspm_manageable is false, rtl_enable_ltr() never runs and SEND_LTR_MSG is never written. It is still a workaround rather than a fix: it does not clear the NIC's LTR enable or firmware ASPM state — on the forum host's working 7.0.14-21-pve + pcie_aspm=off boot, LnkCtl still read ASPM L1 Enabled — and the real fixes are Proxmox 7.0.14-22-pve or later, Ubuntu 7.0.0-38-generic, or the diagnostic patch in Launchpad #2172748.
  - q: "Why does the RTL8168h work on Proxmox 7.0.14-19-pve, fail on -20 and -21, and which version fixes it?"
    a: >-
      7.0.14-20-pve and 7.0.14-21-pve carry the r8169 series Ubuntu imported in Ubuntu-7.0.0-39.39 from linux-next, which includes "r8169: add ltr support for RTL8117 series" (Ubuntu commit cf8a61016b2c). That patch added r8168_mac_ocp_modify(tp, SEND_LTR_MSG, 0x0000, LTR_MSG_EN) at the end of rtl_enable_ltr(), after the switch on tp->mac_version, so it also runs for RTL_GIGA_MAC_VER_46 (RTL8168h/8111h, XID 541) and the NIC sends LTR messages that the root port rejects as Unsupported Request, triggering DPC containment. Proxmox 7.0.14-22-pve reverts the whole eight-patch series (commit 803fe655550733d9b7c36669194fcb8fcd795751, bugzilla #8110); Dennigma confirmed on 2026-10-07 that 7.0.14-22 worked on all three nodes without the workaround, and bug #8110 confirmed 7.0.14-23 too. On 2026-12-31 the pve-no-subscription repository listed proxmox-kernel-7.0.14-37-pve. Do not stop at 7.0.14-21-pve.
  - q: "Is Ubuntu bug #2172748 fixed, and can Kim Emax's r8169 patch be used with Secure Boot?"
    a: >-
      As of 2026-12-31 the Launchpad bug is Confirmed and Unassigned: the reporter (Miguel) saw 7.0.0-42 fail while 7.0.0-38 worked, Kim Emax confirmed 7.0.0-43 and then reported on 2026-12-30 that 7.0.0-44-generic and 7.0.0-56-generic still fail. The attached diagnostic patch r8169-rtl8168h-ltr-tested.patch (attachment 6032561) wraps the SEND_LTR_MSG write in if (tp->mac_version != RTL_GIGA_MAC_VER_46). Kim Emax rebuilt r8169 against the matching 7.0.0-56-generic headers, signed the module with an enrolled MOK, installed it under /lib/modules/7.0.0-56-generic/updates/, ran depmod and update-initramfs, and got 1000Mb/s and Link detected: yes with Secure Boot still enabled. The patch is described as an initial single-machine diagnostic test that is not upstreamed, and it only excludes VER_46; the reporter also asks whether the guard should depend on the root port's LTR capability instead.
sources:
  - title: "Proxmox Support Forum 186785 — [SOLVED] Regression in 7.0.14-20-pve: Realtek RTL8168h/r8169 fails with PCIe AER/DPC error – 7.0.14-19-pve works (Dennigma, Oct 1–7, 2026; Stoiko Ivanov replies)"
    url: "https://forum.proxmox.com/threads/regression-in-7-0-14-20-pve-realtek-rtl8168h-r8169-fails-with-pcie-aer-dpc-error-%E2%80%93-7-0-14-19-pve-works.186785/"
  - title: "Proxmox Bugzilla #8110 — r8169: RTL8125B no link on 7.0.14-20-pve (rtl_ocp_gphy_cond timeout), regression from 7.0.14-19-pve (RESOLVED FIXED; comment 2 by Thomas Lamprecht on the new LTR change, 2026-10-02)"
    url: "https://bugzilla.proxmox.com/show_bug.cgi?id=8110"
  - title: "pve-kernel commit 803fe655550733d9b7c36669194fcb8fcd795751 — revert Ubuntu's r8169 phylink series to fix RTL8125B link regression (Thomas Lamprecht, 2026-10-02; patches 0202–0209, including the revert of the RTL8117 LTR patch cf8a61016b2c)"
    url: "https://git.proxmox.com/?p=pve-kernel.git;a=commitdiff;h=803fe655550733d9b7c36669194fcb8fcd795751"
  - title: "Ubuntu Launchpad Bug #2172748 — Regression in 7.0.0-42: RTL8168h (r8169) gets no link, LTR message to non-LTR root port triggers DPC (Miguel, 2026-11-02; Confirmed; comments 4–5 by Kim Emax)"
    url: "https://bugs.launchpad.net/ubuntu/+source/linux/+bug/2172748"
  - title: "Launchpad attachment 6032561 — r8169-rtl8168h-ltr-tested.patch (Kim Lundberg Stegenborg Madsen, 2026-12-30; skips SEND_LTR_MSG for RTL_GIGA_MAC_VER_46)"
    url: "https://bugs.launchpad.net/ubuntu/+source/linux/+bug/2172748/+attachment/6032561/+files/r8169-rtl8168h-ltr-tested.patch"
  - title: "Proxmox VE Wiki — Host Bootloader (proxmox-boot-tool kernel pin/unpin, /etc/kernel/cmdline and proxmox-boot-tool refresh for systemd-boot hosts)"
    url: "https://pve.proxmox.com/wiki/Host_Bootloader"
  - title: "Linux mainline drivers/net/ethernet/realtek/r8169_main.c — rtl_enable_ltr(), rtl_hw_aspm_clkreq_enable(), aspm_manageable in rtl_init_one() (checked 2026-12-31)"
    url: "https://github.com/torvalds/linux/blob/master/drivers/net/ethernet/realtek/r8169_main.c"
  - title: "Linux mainline drivers/pci/pcie/aspm.c — pcie_aspm=off disables aspm_support_enabled; pci_disable_link_state() returns -EINVAL when no link_state exists (checked 2026-12-31)"
    url: "https://github.com/torvalds/linux/blob/master/drivers/pci/pcie/aspm.c"
  - title: "Proxmox Support Forum 186749 — BCM57412 bnxt_en network failure after upgrade to kernel 7.0.14-20-pve (separate -20 regression; pci=notph belongs to this thread)"
    url: "https://forum.proxmox.com/threads/proxmox-ve-9-2-21-bcm57412-bnxt_en-network-failure-after-upgrade-to-kernel-7-0-14-20-pve.186749/"
draft: false
---

**Short answer:** On **Proxmox kernel 7.0.14-20-pve and 7.0.14-21-pve** and on **Ubuntu 26.04 kernels 7.0.0-42 through 7.0.0-56-generic**, the in-tree `r8169` driver enables PCIe LTR (Latency Tolerance Reporting) messages on the Realtek **RTL8168h/8111h** (`10ec:8168`, XID `541`, `RTL_GIGA_MAC_VER_46`): the linux-next series Ubuntu imported in `Ubuntu-7.0.0-39.39` added `r8168_mac_ocp_modify(tp, SEND_LTR_MSG, 0x0000, LTR_MSG_EN);` to the end of `rtl_enable_ltr()`, after the `switch (tp->mac_version)`, so it runs for the RTL8168h too. The NIC's LTR message reaches a root port (`0000:00:1c.0`) that does not accept it, is logged as `[20] UnsupReq`, and DPC contains the link: `pcieport ... DPC: containment event, status:0x1f01`, `r8169 ... AER: can't recover (no error_detected callback)`, `rtl_ocp_gphy_cond == 1 (loop: 10, delay: 25)`, and `enp2s0` stays `NO-CARRIER`. **Proxmox fixed it in 7.0.14-22-pve** by reverting the eight-patch r8169 series (commit `803fe6555507`, bugzilla #8110); **Ubuntu bug #2172748 is still Confirmed and Unassigned as of 2026-12-31** — boot `7.0.0-38-generic`, pass `pcie_aspm=off`, or test Kim Emax's MOK-signed diagnostic patch.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are on this page</strong> if your boot log on <strong>Proxmox 7.0.14-20-pve or 7.0.14-21-pve</strong> or on <strong>Ubuntu 7.0.0-42 to 7.0.0-56-generic</strong> shows the DPC/UnsupReq block from root port <code>0000:00:1c.0</code> together with <code>rtl_ocp_gphy_cond == 1 (loop: 10, delay: 25).</code> and <code>AER: can't recover (no error_detected callback)</code>, and the NIC is an RTL8168h/8111h (<code>10ec:8168</code>, XID <code>541</code>) bound to <code>r8169</code> — the interface stays <code>&lt;NO-CARRIER,BROADCAST,MULTICAST,UP&gt;</code> with <code>Speed: Unknown! Duplex: Unknown! (255)</code> and <code>vmbr0</code> never leaves DOWN. <strong>Not affected:</strong> Proxmox 7.0.14-19-pve, which is the last release before the series; Proxmox 7.0.14-22-pve and later, where the series is reverted; Ubuntu 7.0.0-38-generic, the last working Ubuntu kernel in #2172748. <strong>Also on a 7.0.14-20/21 kernel but a different fault:</strong> an RTL8125B (<code>10ec:8125</code>, XID <code>641</code>) that gets no link on a UEFI boot is the phylink regression of bugzilla #8110 (same fix, no LTR message); a Broadcom <code>bnxt_en</code> NIC failing on 7.0.14-20 is forum thread 186749 (where <code>pci=notph</code> belongs — it does not help the RTL8168h); an r8169 <code>NETDEV WATCHDOG</code> on HAOS 18.3 with a VLAN is the 802.1Q <code>reorder_hdr</code> bug; RTL8126 upload stalls are the TSO bug. <strong>Related:</strong> if <code>pcie_aspm=off</code> is what gets you a link, read the ASPM contrast below — here the flag does gate the faulting driver write, unlike the i226-V warning case.</p>
</div>

**Verified against 2026-12-31:** Proxmox forum thread 186785 (Dennigma, 2026-10-01 to 10-07; Stoiko Ivanov replies); Proxmox Bugzilla #8110 (RESOLVED FIXED; Thomas Lamprecht comment 2026-10-02); pve-kernel commit `803fe655550733d9b7c36669194fcb8fcd795751` and its patches `0202`–`0209`; Ubuntu Launchpad bug #2172748 (Miguel, 2026-11-02, Confirmed, Unassigned; Kim Emax comments 2026-11-06 and 2026-12-30) and attachment 6032561 `r8169-rtl8168h-ltr-tested.patch`; the pve-no-subscription `trixie` Packages file (latest `proxmox-kernel-7.0.14-37-pve`); `drivers/net/ethernet/realtek/r8169_main.c` and `drivers/pci/pcie/aspm.c` on mainline `master`; the Proxmox VE Host Bootloader wiki.

## Which RTL8168h / r8169 failure is yours?

Match the kernel, the NIC PCI ID and the exact log tokens before changing anything. The Proxmox host in thread 186785 is `proxmox-ve 9.2.0`, `pve-manager 9.2.21`, NIC `02:00.0` `[10ec:8168]` rev 15, subsystem `[10ec:0123]`, firmware `rtl8168h-2_0.0.2 02/26/15`, `RTL8168h/8111h`, XID `541`, root port `0000:00:1c.0` `[8086:a33d]`. The Ubuntu machine in #2172748 is an HP OMEN 30L Desktop GT13-0xxx (reporter Miguel) and an HP OMEN 25L Desktop GT11-0xxx (Kim Emax), NIC `[10ec:8168]` rev 16 at `03:00.0` / `02:00.0`, root port `00:1c.0` `[8086:06bc]`.

| Your kernel and NIC | Exact symptom | Cause | What to do |
| :--- | :--- | :--- | :--- |
| Proxmox **7.0.14-19-pve** + RTL8168h/8111h (`10ec:8168`, XID `541`) | `r8169 ... Link is Up - 1Gbps/Full - flow control off`; `vmbr0` enters forwarding; `ethtool`: `Speed: 1000Mb/s`, `Link detected: yes` | Last Proxmox release before the Ubuntu-7.0.0-39.39 r8169 series | Baseline. Nothing to change; this is the kernel to pin if you must stay below 7.0.14-22-pve |
| Proxmox **7.0.14-20-pve** or **7.0.14-21-pve** + RTL8168h/8111h | `DPC: containment event, status:0x1f01: unmasked uncorrectable error detected` · `[20] UnsupReq (First)` · `AER: TLP Header: 0x34000000 0x02000010 0x00000000 0x00000000` · `AER: can't recover (no error_detected callback)` · `rtl_ocp_gphy_cond == 1 (loop: 10, delay: 25).` · `AER: device recovery failed`; `enp2s0` `<NO-CARRIER,...>`, `Speed: Unknown! (255)`, `Link detected: no`; `vmbr0` stays DOWN | `rtl_enable_ltr()` writes `SEND_LTR_MSG` (`0xe038`, `LTR_MSG_EN` bit 0) after its switch, so it runs for `RTL_GIGA_MAC_VER_46` too | Upgrade to **7.0.14-22-pve or later** (Path B). Temporary: `pcie_aspm=off` (Path C, command 12) or pin `7.0.14-19-pve` (command 14). `pci=notph` does not work |
| Proxmox **7.0.14-22-pve** and later (**7.0.14-37-pve** listed in pve-no-subscription on 2026-12-31) | No DPC/AER lines; link at 1 Gbps | Commit `803fe6555507` reverts all eight patches `0202`–`0209`, including the RTL8117 LTR patch | Fixed. Remove any `pcie_aspm=off` or kernel pin you added while diagnosing |
| Proxmox **7.0.14-20-pve** + RTL8125B (`10ec:8125`, XID `641`) on a UEFI boot | `enabling device (0000 -> 0003)`, then `rtl_ocp_gphy_cond == 1 (loop: 10, delay: 25).` and `NO-CARRIER` on every boot; the legacy/CSM node works | The same series' phylink conversion — the actual reason for the revert in bugzilla #8110 | Same fix: 7.0.14-22-pve or later. There is no LTR message and no DPC block on this row |
| Proxmox **7.0.14-20-pve** + Broadcom BCM57412/BCM57414 `bnxt_en` | `bnxt_init_nic err: fffffff3 nic open fail`, `NETDEV WATCHDOG: transmit queue timed out`, management network unreachable | Separate 7.0.14-20 regression tracked in forum thread 186749 (a Dell NIC firmware update fixed one reporter's host) | Not this bug. `pci=notph` was suggested in that bnxt_en thread and was tested without success on the RTL8168h in thread 186785 |
| Ubuntu **26.04, 7.0.0-38-generic** + RTL8168h/8111h | Working 1 Gbps/Full link on every boot | Last Ubuntu kernel before the SAUCE series | Baseline. Boot or pin this kernel while #2172748 is open (Path D, command 15) |
| Ubuntu **7.0.0-42, -43, -44, -56-generic** + RTL8168h/8111h | Same DPC / `[20] UnsupReq` / `rtl_ocp_gphy_cond` sequence; on the HP OMEN the `AER: TLP Header: 0x34000000 0x03000010 0x00000000 0x00000000` decodes as message code `0x10` (LTR) from requester `03:00.0`; `NO-CARRIER` on every boot and after `modprobe -r r8169; modprobe r8169` | Root port `00:1c.0` `[8086:06bc]` reports `DevCap2 LTR-` and the NIC `DevCtl2 LTR-`, yet the driver sets `LTR_MSG_EN` | Boot `7.0.0-38-generic`, try `pcie_aspm=off`, or build the MOK-signed diagnostic patch (Path D). Bug #2172748 is open |
| Home Assistant OS 18.3 + r8169 VLAN, or RTL8126 `r8169` upload stall | `NETDEV WATCHDOG: ... (enp1s0.100)` with `rtl_rxtx_empty_cond == 0 (loop: 42, delay: 100)`; or 25–67% TCP retransmissions with TSO on | 802.1Q `reorder_hdr` off regression; TSO enabled on RTL8126 | Not this bug — see the [VLAN post](/blog/r8169-netdev-watchdog-rtl-rxtx-empty-cond-vlan-reorder-hdr-fix/) and the [RTL8126 TSO post](/blog/realtek-rtl8126-r8169-tso-tcp-retransmission-upload-stall-fix/) |

![Isometric illustration of a brushed silver PCIe network card on a white slab sending an amber cube into a short transparent glass tube that ends at a frosted amber ring on a brushed silver gateway block, while a clear glass bypass tube arcs above and carries glowing mint cubes around the block](/images/realtek-rtl8168h-r8169-pcie-dpc-send-ltr-msg-no-link-fix-1.jpg)

## Why an LTR message ends in a PCIe DPC containment event

The failing boot in thread 186785 starts normally — PHY discovery and the phylink message — and then the root port reports an Unsupported Request:

```text
r8169 0000:02:00.0 enp2s0: PHY [r8169-0-200:00] driver [Generic FE-GE Realtek PHY] (irq=MAC)
r8169 0000:02:00.0 enp2s0: configuring for phy/gmii link mode
pcieport 0000:00:1c.0: DPC: containment event, status:0x1f01: unmasked uncorrectable error detected
pcieport 0000:00:1c.0: PCIe Bus Error: severity=Uncorrectable (Non-Fatal), type=Transaction Layer, (Receiver ID)
r8169 0000:02:00.0 enp2s0: rtl_ocp_gphy_cond == 1 (loop: 10, delay: 25).
pcieport 0000:00:1c.0: device [8086:a33d] error status/mask=00100000/00010000
pcieport 0000:00:1c.0: [20] UnsupReq (First)
pcieport 0000:00:1c.0: AER: TLP Header: 0x34000000 0x02000010 0x00000000 0x00000000
r8169 0000:02:00.0: AER: can't recover (no error_detected callback)
pcieport 0000:00:1c.0: AER: device recovery failed
```

The reporter of Ubuntu bug #2172748 decoded the same TLP header word on his machine (`0x34000000 0x03000010 ...`): it is a message routed "terminate at receiver" from requester `03:00.0` with message code `0x10` — Latency Tolerance Reporting. His `lspci -vvnn` shows the upstream root port `00:1c.0` `[8086:06bc]` with `DevCap2 LTR-` (no LTR support), and the NIC itself with `DevCtl2 LTR-`, so as he puts it, "the NIC should not be sending LTR messages". It happens on every boot and on every driver reload (`modprobe -r r8169; modprobe r8169`).

After the containment event the link never comes back: `[20] UnsupReq` is an uncorrectable error, DPC contains the link, `r8169` has no `error_detected` callback so AER cannot recover the device, and the driver's PHY register polling then fails with `rtl_ocp_gphy_cond == 1 (loop: 10, delay: 25).` (`rtl_loop_wait_high(tp, &rtl_ocp_gphy_cond, 25, 10)` gave up after 10 loops of 25 µs). `ethtool enp2s0` then reports `Speed: Unknown! Duplex: Unknown! (255)`, `Link detected: no`, the interface sits in `<NO-CARRIER,BROADCAST,MULTICAST,UP>`, and `vmbr0` stays DOWN. On the Proxmox host this is reproducible by simply switching kernels between 7.0.14-19-pve (works) and 7.0.14-20-pve (fails).

## The exact code path: `rtl_enable_ltr()` and `aspm_manageable`

XID `541` maps to `RTL_GIGA_MAC_VER_46` in `r8169_main.c` (`{ 0x7cf, 0x541, RTL_GIGA_MAC_VER_46, "RTL8168h/8111h" }`). The series Ubuntu imported in `Ubuntu-7.0.0-39.39` added `SEND_LTR_MSG = 0xe038` and `LTR_MSG_EN = BIT(0)`, a `case RTL_GIGA_MAC_VER_52` block for the RTL8117, and one line at the end of `rtl_enable_ltr()` — after the `switch`, so every chip that falls out of the switch executes it:

```c
/* drivers/net/ethernet/realtek/r8169_main.c — the series as carried in Ubuntu-7.0.0-39.39 … 7.0.0-56 */
static void rtl_enable_ltr(struct rtl8169_private *tp)
{
	switch (tp->mac_version) {
	...
	case RTL_GIGA_MAC_VER_52:                        /* RTL8168fp/RTL8117 — added by the LTR patch */
		...
		break;
	case RTL_GIGA_MAC_VER_46 ... RTL_GIGA_MAC_VER_48:  /* RTL8168h/8111h — XID 541 is VER_46 */
		r8168_mac_ocp_modify(tp, ALDPS_LTR, 0x0000, ALDPS_LTR_EN);
		RTL_W8(tp, COMBO_LTR_EXTEND, RTL_R8(tp, COMBO_LTR_EXTEND) | COMBO_LTR_EXTEND_EN);
		fallthrough;
	case RTL_GIGA_MAC_VER_51:
		...
		break;
	default:
		return;
	}
	/* chip can trigger LTR */
	r8168_mac_ocp_modify(tp, LTR_OBFF_LOCK, 0x0003, LTR_OBFF_LOCK_EN);
	r8168_mac_ocp_modify(tp, SEND_LTR_MSG, 0x0000, LTR_MSG_EN);  /* the added line: also runs for VER_46 */
}
```

The `LTR_OBFF_LOCK` line and the `VER_46 ... VER_48` case existed before the series; the new write is the `SEND_LTR_MSG` one. It is reachable because `rtl_hw_aspm_clkreq_enable()` (called on interface up/down) invokes `rtl_enable_ltr()` only inside the OS-controls-ASPM branch:

```c
static void rtl_hw_aspm_clkreq_enable(struct rtl8169_private *tp, bool enable)
{
	...
	/* Don't enable ASPM in the chip if OS can't control ASPM */
	if (enable && tp->aspm_manageable) {
		...
		rtl_enable_ltr(tp);
		...
	} else {
		switch (tp->mac_version) {
		case RTL_GIGA_MAC_VER_46 ... RTL_GIGA_MAC_VER_48:
		...
			r8168_mac_ocp_modify(tp, 0xe092, 0x00ff, 0);
			break;
		}
	}
}
```

and `aspm_manageable` is set at probe from the return value of `pci_disable_link_state()`:

```c
	/* rtl_init_one() */
	if (rtl_aspm_is_safe(tp)) {
		dev_info(&pdev->dev, "System vendor flags ASPM as safe\n");
		rc = 0;
	} else {
		rc = pci_disable_link_state(pdev, PCIE_LINK_STATE_L1);
	}
	tp->aspm_manageable = !rc;
```

Thomas Lamprecht described exactly this reachability in Proxmox Bugzilla #8110 on 2026-10-02, the day after thread 186785 opened: *"There is a new r8169 change in 7.0.14-20 that enables PCIe LTR messages, which only runs if the OS controls ASPM, might be related here but we would need more info. That would also explain why PVE3 works, as its NIC shows 'ASPM L1 Enabled', so the firmware keeps ASPM control there."* The host in thread 186785 has `LnkCtl: ASPM Disabled`, so the OS does control ASPM, `aspm_manageable` is true, and `SEND_LTR_MSG` gets written.

### Why `pcie_aspm=off` happens to stop this one — and how it differs from the i226-V case

On the i226-V mini PCs the same boot parameter was a non-fix: `Documentation/admin-guide/kernel-parameters.txt` documents `pcie_aspm=off` as "Don't touch ASPM configuration at all", and in `drivers/pci/pcie/aspm.c` it sets `aspm_support_enabled = false`, which makes `pcie_aspm_init_link_state()` return before a `link_state` is ever built for the root port. For the RTL8168h that side effect lands on the exact gate above: `pcie_aspm_get_link()` finds no `link_state`, `__pci_disable_link_state()` returns `-EINVAL`, `rc` is non-zero, `tp->aspm_manageable` becomes `false`, the `if (enable && tp->aspm_manageable)` block — and with it `rtl_enable_ltr()` — is skipped, and `SEND_LTR_MSG` is never written. That is why `7.0.14-21-pve + pcie_aspm=off` boots cleanly in the forum thread while `7.0.14-21-pve + pci=notph` still fails: `pci=notph` only disables TPH (the log confirms `PCIe TPH is disabled`) and has nothing to do with the LTR write.

One branch can defeat the workaround: `rtl_aspm_is_safe(tp)` returns true when `mac_version >= RTL_GIGA_MAC_VER_46` and the low nibble of MAC OCP register `0xc0b2` is set (the vendor flags the platform as safe for ASPM), and in that case `rtl_init_one()` forces `rc = 0`, so `aspm_manageable` stays true even with `pcie_aspm=off`. The forum host took the `pci_disable_link_state()` path (its failing boot shows `LnkCtl: ASPM Disabled`), which is why the flag worked there; if `pcie_aspm=off` changes nothing on your board, use the kernel upgrade or the kernel pin instead.

It is still a workaround, not a fix. `pcie_aspm=off` does not clear firmware ASPM state — in Dennigma's working `7.0.14-21-pve + pcie_aspm=off` boot, `lspci` still showed `LnkCtl: ASPM L1 Enabled`, and he also noted `MaxReadReq 4096 bytes` in the working boot against `512 bytes` in the failing 7.0.14-20 state (he explicitly did not know whether that is related). And the parameter affects every PCIe device on the machine, which is why the persistent answer is the kernel upgrade or the pinned previous kernel.

![Isometric illustration of two brushed silver microchip blocks on white plinths, the left one with a glass lever on and an amber cube blocked at a frosted amber ring, the right one with the lever off and glowing mint cubes passing freely through a clear glass ring](/images/realtek-rtl8168h-r8169-pcie-dpc-send-ltr-msg-no-link-fix-3.jpg)

## What Ubuntu imported, and how Proxmox undid it

The Proxmox revert commit gives the scope in one paragraph: `Ubuntu-7.0.0-39.39` added a series from linux-next that converts the r8169 driver to phylink and adds support for the RTL8116af and RTL8127atf fiber variants; it was the only change to the driver since 7.0.14-19. One of those patches is `UBUNTU: SAUCE: r8169: add ltr support for RTL8117 series` (Ubuntu commit `cf8a61016b2c3a4a1d3e939d05d9023e013fe65c`), the source of the `SEND_LTR_MSG` line.

- **2026-09-29 / 10-01** — Bugzilla #8110 (RTL8125B on UEFI-booted Lenovo ThinkCentre Tiny nodes, XID `641`) and forum thread 186785 (RTL8168h, XID `541`) both open against 7.0.14-20-pve; both work on 7.0.14-19-pve.
- **2026-10-02** — Thomas Lamprecht commits `803fe655550733d9b7c36669194fcb8fcd795751` ("revert Ubuntu's r8169 phylink series to fix RTL8125B link regression"), eight patches `0202`–`0209` that restore r8169, the Realtek PHY driver and phylink exactly as shipped with 7.0.14-19. Patch `0203` is the revert of the LTR patch; it deletes `SEND_LTR_MSG`, `LTR_MSG_EN`, the `RTL_GIGA_MAC_VER_52` case and the trailing `r8168_mac_ocp_modify(tp, SEND_LTR_MSG, 0x0000, LTR_MSG_EN);` line.
- **2026-10-05** — Dennigma tests the 7.0.14-22 test kernel (`7.0.14-22~bnxt-test1`) without `pcie_aspm=off` or `pci=notph`: `Speed: 1000Mb/s`, `Link detected: yes`, no DPC/AER/`rtl_ocp_gphy_cond` lines, stable over 4 hours.
- **2026-10-07** — Dennigma updates all three nodes to the released 7.0.14-22 kernel and removes the workaround: "they all booted as they should and nics working as intended. my problem is solved." Bugzilla #8110 comment 3 confirms 7.0.14-23-pve on 2026-10-14; the bug is RESOLVED FIXED.
- **2026-11-02** — Ubuntu Launchpad #2172748 is filed for 7.0.0-42.42 (after upgrading from 7.0.0-38.38 on Ubuntu 26.04.1 "resolute"), status Confirmed. The reporter names the r8169 SAUCE series added in `7.0.0-39.39` for LP #2160475 as the likely cause.
- **2026-11-06** — Kim Emax confirms the bug also exists on 7.0.0-43-generic.
- **2026-12-30** — Kim Emax reports 7.0.0-44-generic and 7.0.0-56-generic still fail on an HP OMEN 25L, and attaches the diagnostic patch that restores the link on 7.0.0-56-generic. As of 2026-12-31 the bug is still Confirmed and Unassigned, with no Ubuntu kernel fix listed.

On the Proxmox side, 7.0.14-22-pve is the first fixed kernel. The `trixie` `pve-no-subscription` package index fetched on 2026-12-31 lists `proxmox-kernel-7.0.14-37-pve`, so any current update path is well past the fix.

## Path A — Identify your kernel, NIC and root port

These are read-only checks. Run them on a host that still has a working network path or a secondary NIC, as in the forum report.

```bash
# 1. Which kernel is running, and is an ASPM/PCI workaround already on the command line?
uname -r
tr ' ' '\n' < /proc/cmdline | grep -E 'pcie_aspm|pci=' || echo 'no pcie_aspm / pci= parameter'
# Failing side: 7.0.14-20-pve, 7.0.14-21-pve, or Ubuntu 7.0.0-42 … 7.0.0-56-generic. Working baseline: 7.0.14-19-pve, 7.0.0-38-generic.

# 2. Identify the NIC and the driver bound to it.
lspci -nnk -d 10ec:8168
# Expect the [10ec:8168] device (rev 15 or 16) and "Kernel driver in use: r8169".

# 3. Read the XID and firmware line of the NIC from this boot's log.
sudo dmesg | grep -E 'r8169 .*(RTL8168h/8111h|XID 541)'
# XID 541 is RTL_GIGA_MAC_VER_46; the forum host printed "RTL8168h/8111h ... XID 541" and firmware rtl8168h-2_0.0.2 02/26/15.

# 4. Confirm the DPC/AER signature in the kernel journal for this boot.
sudo journalctl -k -b --no-pager | grep -E "DPC: containment|\[20\] UnsupReq|AER: TLP Header|AER: can't recover|rtl_ocp_gphy_cond|AER: device recovery failed"
# A root-port DPC + UnsupReq pair with TLP Header 0x34000000 0x...0010 and the rtl_ocp_gphy_cond line = this bug.

# 5. Check whether the upstream root port advertises LTR (use the port from your own DPC line).
sudo lspci -vv -s 00:1c.0 | grep -E 'LnkCap:|DevCap2:|LnkCtl:|LnkSta:'
# On the Ubuntu reporter's HP OMEN, DevCap2 showed LTR- and the NIC's DevCtl2 showed LTR-; LnkSta was 2.5GT/s x1.
```

If step 4 prints nothing on a 7.0.14-22-pve or later kernel, you are already on the fixed side. If step 2 shows `10ec:8125` (RTL8125B) or the driver is `bnxt_en`, you are in another row of the decision table; if the symptom is `NETDEV WATCHDOG` with `rtl_rxtx_empty_cond`, it is the VLAN post.

![Isometric illustration of a brushed silver diagnostic console on a white plinth holding two glass test tubes, one full of glowing mint cubes and one with a single amber cube, beside a silver magnifying glass and probe](/images/realtek-rtl8168h-r8169-pcie-dpc-send-ltr-msg-no-link-fix-2.jpg)

## Path B — Proxmox: move to 7.0.14-22-pve or later

The revert is in 7.0.14-22-pve and every release after it. If you are pinned, have held kernel packages, or booted an old kernel from the menu, update the packages and check that the new kernel actually reached the ESP before rebooting.

```bash
# 6. See what is installed and what the configured repository offers now.
apt list --installed 'proxmox-kernel-7.0.14*' 2>/dev/null
apt-cache policy proxmox-kernel-7.0.14-22-pve
# 7.0.14-22 or later is fixed; as of 2026-12-31 pve-no-subscription lists 7.0.14-37-pve.

# 7. Update the host and install the current 7.0 kernel (or name the fixed version explicitly).
apt update
apt full-upgrade
# Explicit alternative: apt install proxmox-kernel-7.0.14-22-pve proxmox-kernel-7.0.14-22-pve-signed

# 8. On a proxmox-boot-tool host, confirm the fixed kernel is synchronized to the ESP before rebooting.
proxmox-boot-tool kernel list
proxmox-boot-tool status
# The fixed version must appear in the kernel list and in the ESP's "versions:". If it is only in /boot, fix the ESP first (see Related fixes).

# 9. Remove any temporary workaround (Path C shows where it lives), reboot, and confirm the running kernel.
uname -r                                   # expect 7.0.14-22-pve or later
tr ' ' '\n' < /proc/cmdline | grep pcie_aspm=off || echo 'workaround removed'

# 10. Verify the link and a clean boot log.
ethtool enp2s0 | grep -E 'Speed:|Duplex:|Link detected:'
sudo journalctl -k -b --no-pager | grep -E 'DPC: containment|\[20\] UnsupReq|rtl_ocp_gphy_cond' || echo 'clean boot'
# Expect Speed: 1000Mb/s, Duplex: Full, Link detected: yes, and no DPC/AER lines.
```

Dennigma's final check on 7.0.14-22 was exactly this: all three nodes upgraded, workaround removed, NICs working. The revert also restores the 7.0.14-19 r8169 behavior for the RTL8125B row of bug #8110, so nothing is lost by taking the upgrade.

![Isometric illustration of a stack of brushed silver kernel slabs on a white plinth with one amber slab sliding out and a clean silver slab sliding in, beside a transparent glass tube carrying glowing mint cubes up to a softly glowing silver server tower](/images/realtek-rtl8168h-r8169-pcie-dpc-send-ltr-msg-no-link-fix-4.jpg)

## Path C — Proxmox: stay working until you can upgrade (`pcie_aspm=off` or kernel pin)

Two temporary routes, both reported working in thread 186785: add `pcie_aspm=off` on the failing 7.0.14-20/21 kernel, or pin 7.0.14-19-pve. Pick the flag if you want to keep the newer kernel's other fixes; pick the pin if you do not want to touch PCIe power behavior device-wide.

```bash
# 11. Determine which bootloader owns the kernel command line before editing any file.
test -s /etc/kernel/proxmox-boot-uuids && echo 'proxmox-boot-tool manages the ESP' || echo 'no proxmox-boot-uuids'
ls -l /boot/grub/grub.cfg 2>/dev/null

# 12a. GRUB host: add pcie_aspm=off to GRUB_CMDLINE_LINUX_DEFAULT in /etc/default/grub, then regenerate grub.cfg.
cp -a /etc/default/grub /root/grub.bak-$(date +%F)
sed -i 's/^GRUB_CMDLINE_LINUX_DEFAULT="\([^"]*\)"/GRUB_CMDLINE_LINUX_DEFAULT="\1 pcie_aspm=off"/' /etc/default/grub
update-grub
# 12b. systemd-boot (proxmox-boot-tool) host: /etc/default/grub is NOT read. Append pcie_aspm=off to the single
#      line in /etc/kernel/cmdline (everything on line one), then synchronize the ESPs:
#      proxmox-boot-tool refresh

# 13. Reboot and verify the parameter is live, the NIC has a link, and the DPC block is gone.
tr ' ' '\n' < /proc/cmdline | grep pcie_aspm=off && echo 'pcie_aspm=off active'
ethtool enp2s0 | grep -E 'Speed:|Link detected:'
sudo journalctl -k -b --no-pager | grep -E 'DPC: containment|\[20\] UnsupReq|rtl_ocp_gphy_cond' || echo 'clean boot'

# 14. Alternative: pin the last working kernel (works on every Proxmox host; add --next-boot for a one-boot test only).
proxmox-boot-tool kernel list
proxmox-boot-tool kernel pin 7.0.14-19-pve
proxmox-boot-tool refresh
# Undo the pin once you are on 7.0.14-22-pve or later:
# proxmox-boot-tool kernel unpin && proxmox-boot-tool refresh
```

Two cautions. A kernel pin persists across `apt` upgrades with no reminder, so the host stops taking kernel security updates until you clear it — the Proxmox wiki says to remove a pin as soon as possible. And on the working `7.0.14-21-pve + pcie_aspm=off` boot, `lspci` still showed `LnkCtl: ASPM L1 Enabled`: the flag stopped the driver from touching LTR, it did not reset the firmware's ASPM configuration.

![Isometric illustration of a brushed silver server tower linked by a glass tube to a silver network card, with a frosted amber valve wheel turned closed on the direct path and a clear glass bypass tube routing glowing mint cubes around the valve into the card](/images/realtek-rtl8168h-r8169-pcie-dpc-send-ltr-msg-no-link-fix-5.jpg)

## Path D — Ubuntu 26.04: pin 7.0.0-38-generic, try `pcie_aspm=off`, or build the MOK-signed patch

Ubuntu has no released fix in bug #2172748 as of 2026-12-31 (Confirmed, Unassigned; 7.0.0-44 and 7.0.0-56 still fail, 7.0.0-38 works). Three routes, in order of least to most effort.

**D1 — Boot or pin 7.0.0-38-generic.** If the working kernel is still installed under `/boot`, select it once from the GRUB "Advanced options for Ubuntu" submenu, or set it as a one-shot default:

```bash
# 15. List the installed kernels and the GRUB menu IDs, then boot 7.0.0-38 once.
ls -1 /boot/vmlinuz-7.0.0-*
awk -F\' '$1=="menuentry " || $1=="submenu " {print $2}' /boot/grub/grub.cfg | head -20
sudo grub-reboot 'Advanced options for Ubuntu>Ubuntu, with Linux 7.0.0-38-generic'
sudo reboot
# Use the exact ID your grub.cfg prints (the typical Ubuntu ID is the string above).
# To make it permanent instead, set GRUB_DEFAULT to that same ID in /etc/default/grub and run update-grub.
```

**D2 — `pcie_aspm=off` through GRUB.** The same driver gate exists in 7.0.0-42 through 7.0.0-56, so the parameter should reach the same `aspm_manageable == false` path as on Proxmox. The Launchpad thread does not report an Ubuntu test of it, so verify the result with `ethtool` rather than assuming.

```bash
# 16. Add the boot parameter on Ubuntu (GRUB), reboot, and check.
sudo cp -a /etc/default/grub /root/grub.bak-$(date +%F)
sudo sed -i 's/^GRUB_CMDLINE_LINUX_DEFAULT="\([^"]*\)"/GRUB_CMDLINE_LINUX_DEFAULT="\1 pcie_aspm=off"/' /etc/default/grub
sudo update-grub
# After reboot: tr ' ' '\n' < /proc/cmdline | grep pcie_aspm=off ; ethtool enp2s0 | grep -E 'Speed:|Link detected:'
```

**D3 — Kim Emax's diagnostic patch.** The Launchpad attachment `6032561` is a two-line change to the 7.0.0-56 `r8169_main.c`:

```diff
--- a/drivers/net/ethernet/realtek/r8169_main.c
+++ b/drivers/net/ethernet/realtek/r8169_main.c
@@ -3229,7 +3229,8 @@ static void rtl_enable_ltr(struct rtl8169_private *tp)
 	}
 	/* chip can trigger LTR */
 	r8168_mac_ocp_modify(tp, LTR_OBFF_LOCK, 0x0003, LTR_OBFF_LOCK_EN);
-	r8168_mac_ocp_modify(tp, SEND_LTR_MSG, 0x0000, LTR_MSG_EN);
+	if (tp->mac_version != RTL_GIGA_MAC_VER_46)
+		r8168_mac_ocp_modify(tp, SEND_LTR_MSG, 0x0000, LTR_MSG_EN);
 }
```

The reporter's procedure, as described in comment 5: rebuild `r8169` against the matching `7.0.0-56-generic` headers, sign the module with an enrolled MOK, install it under `/lib/modules/7.0.0-56-generic/updates/`, update the module dependencies and initramfs, and boot with Secure Boot still enabled — result `Speed: 1000Mb/s`, `Link detected: yes`, `Link is Up - 1Gbps/Full - flow control rx/tx`, with `r8169: loading out-of-tree module taints kernel.` in the log. The steps below are the skeleton of that procedure; the reporter did not publish build logs beyond that summary.

```bash
# 17. Fetch the patch, and install the headers and source matching the kernel you are patching (7.0.0-56 here).
wget -O ~/r8169-rtl8168h-ltr-tested.patch \
  'https://bugs.launchpad.net/ubuntu/+source/linux/+bug/2172748/+attachment/6032561/+files/r8169-rtl8168h-ltr-tested.patch'
sudo apt install build-essential linux-headers-$(uname -r) linux-source-7.0.0

# 18. Unpack the matching linux-source-7.0.0 tree, apply the patch (patch -p1 < ~/r8169-rtl8168h-ltr-tested.patch),
#     and build only drivers/net/ethernet/realtek/r8169.ko against /lib/modules/$(uname -r)/build.

# 19. Sign that r8169.ko with the MOK enrolled for Secure Boot (paths used by Ubuntu's mokutil/update-secureboot-policy).
sudo /usr/src/linux-headers-$(uname -r)/scripts/sign-file sha256 \
  /var/lib/shim-signed/mok/MOK.priv /var/lib/shim-signed/mok/MOK.der r8169.ko

# 20. Install the signed module into updates/, rebuild dependencies and initramfs, and reboot.
sudo install -m 644 r8169.ko /lib/modules/$(uname -r)/updates/
sudo depmod -a
sudo update-initramfs -u -k $(uname -r)
sudo reboot
# Verify: modinfo -n r8169 (should resolve inside /lib/modules/$(uname -r)/updates/),
#         ethtool enp2s0 | grep -E 'Speed:|Link detected:', journalctl -k -b | grep -i 'link is up'
```

Read the limitations before relying on it: the reporter calls it "an initial successful test on this machine" whose long-term stability and behavior on other RTL8168h systems are unverified; the guard excludes only `RTL_GIGA_MAC_VER_46`; it is not upstreamed; and the reporter asks whether the change should instead depend on the upstream port's LTR capability (`DevCap2`). The module lives under `updates/` for one kernel version only and does not survive an Ubuntu kernel upgrade.

One more workaround appears in the original report (comment 0, on 7.0.0-42): masking Unsupported Request on the root port before the interface comes up, `sudo setpci -s 00:1c.0 ECAP_AER+0x08.l=00100000:00100000`, gave the reporter a working 1 Gbps link. It is a live register write to the root port's uncorrectable error mask: it is lost on reboot, hides real Unsupported Request errors on that port, and does not stop the NIC from sending LTR. Treat it as a diagnostic that confirms the TLP decode, not as a fix.

![Isometric illustration of a brushed silver cubic console block with a mint cube glowing behind its glass window and a frosted amber ring resting on a silver tray beside it, fed by a clear glass tube of glowing mint cubes](/images/realtek-rtl8168h-r8169-pcie-dpc-send-ltr-msg-no-link-fix-6.jpg)

## Rollback and cleanup

| Change | How to undo | What to watch |
| :--- | :--- | :--- |
| `pcie_aspm=off` in `/etc/default/grub` (Proxmox GRUB or Ubuntu) | Restore the backup (`cp -a /root/grub.bak-YYYY-MM-DD /etc/default/grub`), run `update-grub`, reboot; confirm with `tr ' ' '\n' < /proc/cmdline \| grep pcie_aspm` | Removing the flag on a still-broken kernel (7.0.14-20/21, Ubuntu 7.0.0-42…56) brings the DPC failure straight back — only remove it after moving to 7.0.14-22-pve+ or 7.0.0-38 |
| `pcie_aspm=off` in `/etc/kernel/cmdline` (Proxmox systemd-boot) | Remove the token from the single line, then `proxmox-boot-tool refresh`, reboot | `/etc/default/grub` edits do nothing on this host; check `/proc/cmdline` after reboot |
| `proxmox-boot-tool kernel pin 7.0.14-19-pve` | `proxmox-boot-tool kernel unpin && proxmox-boot-tool refresh`, reboot | The pin survives `apt full-upgrade` and silently keeps you off fixed kernels; clear it after upgrading |
| Proxmox kernel upgrade to 7.0.14-22-pve+ | No rollback needed; to go back deliberately, pin `7.0.14-19-pve` or pick an older entry at the boot menu | 7.0.14-19 lacks the fixes that -20+ carried; the revert only restores r8169/PHY/phylink |
| MOK-signed `r8169.ko` under `/lib/modules/<ver>/updates/` (Ubuntu) | `sudo rm /lib/modules/<ver>/updates/r8169.ko*`, `sudo depmod -a`, `sudo update-initramfs -u -k <ver>`, reboot | The module is version-specific; an Ubuntu kernel upgrade starts using the stock driver again (and the bug returns on 7.0.0-42+) |
| One-shot `grub-reboot` into 7.0.0-38-generic (Ubuntu) | Nothing to undo — it applies to one boot; a permanent `GRUB_DEFAULT` change is reverted by restoring the `/etc/default/grub` backup and running `update-grub` | `ls -1 /boot/vmlinuz-7.0.0-*` first: if 7.0.0-38 was autoremoved, the menu entry no longer exists |
| `setpci -s 00:1c.0 ECAP_AER+0x08.l=00100000:00100000` | Reboot (the register write is not persistent) | Masking AER on the root port hides other PCIe errors until the next boot |
| Patch `r8169-rtl8168h-ltr-tested.patch` source tree | Rebuild from the unpatched source, or just delete the installed module (row 5) | Not upstreamed; re-check Launchpad #2172748 before re-applying on a newer kernel |

## Ten pitfalls that waste an evening

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Blaming the NIC, cable, slot or BIOS first | The same NIC and cable work when you boot 7.0.14-19-pve or 7.0.0-38; switching back and forth reproduces the failure | `[20] UnsupReq` is a Transaction Layer error caused by an LTR message the driver itself enabled, not a hardware fault |
| Reading `DPC: containment event` as a bad PCIe link | You reseat the card, swap the riser, update BIOS | The containment is DPC's response to an Unsupported Request; the same root port link (`LnkSta: Speed 2.5GT/s, Width x1`) is fine on the working kernel |
| Stopping at Proxmox 7.0.14-21-pve | You upgrade one release past -20 and assume the fix is in | 7.0.14-21 still reproduces the failure without a workaround (Dennigma tested it 2026-10-02); 7.0.14-22 is the first fixed kernel |
| Assuming the revert is "only for RTL8125B" | The commit title says "fix RTL8125B link regression" | The same eight-patch series carries the RTL8117 LTR patch (`0203`), which is what breaks the RTL8168h |
| Trying `pci=notph` | It comes up in the Proxmox -20 kernel threads and in the bnxt_en forum thread | It belongs to the bnxt_en/TPH problem; on the RTL8168h the boot log shows `PCIe TPH is disabled` and the DPC failure persists |
| Editing `/etc/default/grub` on a systemd-boot Proxmox host | ZFS on root, UEFI, Secure Boot off: you add `pcie_aspm=off`, run `update-grub`, reboot, and nothing changes | On these hosts the command line is the single line in `/etc/kernel/cmdline` and is applied by `proxmox-boot-tool refresh`; `cat /proc/cmdline` proves which file was actually read |
| Treating `pcie_aspm=off` as a no-op because of the i226-V story | "The parameter only silences a warning and changes nothing" | For the RTL8168h it gates `rtl_enable_ltr()` through `aspm_manageable == false` and does stop the crash — but it is still a workaround that affects all PCIe devices and leaves firmware ASPM state alone |
| Assuming Ubuntu fixed it because the report is old | The bug was filed 2026-11-02 and says "Regression in 7.0.0-42" | On 2026-12-30 Kim Emax confirmed 7.0.0-44 and 7.0.0-56 still fail; the status is Confirmed, Unassigned |
| Expecting `ip link set enp2s0 up`, `ethtool`, or a driver reload to recover the interface | The interface shows `<...,UP>` but `NO-CARRIER`, `Speed: Unknown! (255)` | The link is contained and AER recovery failed; the Ubuntu reporter notes the fault repeats on every boot and every `modprobe` reload |
| Installing `r8168-dkms` or masking the root port AER bit as a permanent fix | Vendor driver swap, or `setpci ... ECAP_AER+0x08.l=00100000:00100000` | `r8168-dkms` is outside the in-tree path and its own README limits it to NICs r8169 does not support; the `setpci` mask is lost on reboot and hides other errors. Use 7.0.14-22-pve+, a kernel pin, or the tested diagnostic patch |

## Verification checklist

| Check | Command / where | Pass condition |
| :--- | :--- | :--- |
| Kernel is on the fixed side | `uname -r` (command 1/9) | Proxmox `7.0.14-22-pve` or later; Ubuntu `7.0.0-38-generic` or the patched `7.0.0-56-generic` |
| NIC is the RTL8168h/r8169 | `lspci -nnk -d 10ec:8168` and `dmesg` XID line (commands 2–3) | `[10ec:8168]`, `Kernel driver in use: r8169`, XID `541` (`RTL_GIGA_MAC_VER_46`) |
| DPC/AER failure is absent | `journalctl -k -b --no-pager` grep (commands 4/10/13) | No `DPC: containment`, `[20] UnsupReq`, `AER: can't recover`, `rtl_ocp_gphy_cond == 1`, or `AER: device recovery failed` |
| Link is up at line rate | `ethtool enp2s0 \| grep -E 'Speed:\|Duplex:\|Link detected:'` | `Speed: 1000Mb/s`, `Duplex: Full`, `Link detected: yes`; `ip -s link show enp2s0` shows `LOWER_UP` |
| Workaround is gone after the upgrade | `tr ' ' '\n' < /proc/cmdline \| grep pcie_aspm` (command 9) | No `pcie_aspm=off` once you are on 7.0.14-22-pve or later |
| Kernel reached the ESP (Proxmox systemd-boot) | `proxmox-boot-tool kernel list` and `proxmox-boot-tool status` (command 8) | The fixed version is listed in both |
| Kernel pin is cleared | `proxmox-boot-tool kernel list` | `Pinned kernel:` is `None.` after `kernel unpin` + `refresh` |
| Patched module is the one loaded (Ubuntu D3) | `modinfo -n r8169` and `journalctl -k -b \| grep -i 'loading out-of-tree'` | Path resolves under `/lib/modules/$(uname -r)/updates/`; log shows `link is Up - 1Gbps/Full` |
| Bug is still the same on your date | Re-read Launchpad #2172748 and Proxmox #8110 | If a newer kernel or comment changed the status after 2026-12-31, re-check before applying workarounds |

## FAQ

**Is `pcie_aspm=off` the fix for the RTL8168h DPC error, or does it just hide it?**
It does stop this failure, unlike the i226-V case where `pcie_aspm=off` only silences a warning. `rtl_hw_aspm_clkreq_enable()` calls `rtl_enable_ltr()` only inside `if (enable && tp->aspm_manageable)`, and `aspm_manageable` is set from `!pci_disable_link_state(pdev, PCIE_LINK_STATE_L1)`. With `pcie_aspm=off` the PCI core sets `aspm_support_enabled = false`, builds no `link_state` for the root port, and `pci_disable_link_state()` returns `-EINVAL`, so `aspm_manageable` is false, `rtl_enable_ltr()` never runs and `SEND_LTR_MSG` is never written. It is still a workaround rather than a fix: it does not clear the NIC's LTR enable or firmware ASPM state — on the forum host's working `7.0.14-21-pve + pcie_aspm=off` boot, `LnkCtl` still read `ASPM L1 Enabled` — and the real fixes are Proxmox 7.0.14-22-pve or later, Ubuntu 7.0.0-38-generic, or the diagnostic patch in Launchpad #2172748.

**Why does the RTL8168h work on Proxmox 7.0.14-19-pve, fail on -20 and -21, and which version fixes it?**
7.0.14-20-pve and 7.0.14-21-pve carry the r8169 series Ubuntu imported in Ubuntu-7.0.0-39.39 from linux-next, which includes "r8169: add ltr support for RTL8117 series" (Ubuntu commit `cf8a61016b2c`). That patch added `r8168_mac_ocp_modify(tp, SEND_LTR_MSG, 0x0000, LTR_MSG_EN)` at the end of `rtl_enable_ltr()`, after the switch on `tp->mac_version`, so it also runs for `RTL_GIGA_MAC_VER_46` (RTL8168h/8111h, XID 541) and the NIC sends LTR messages that the root port rejects as Unsupported Request, triggering DPC containment. Proxmox 7.0.14-22-pve reverts the whole eight-patch series (commit `803fe655550733d9b7c36669194fcb8fcd795751`, bugzilla #8110); Dennigma confirmed on 2026-10-07 that 7.0.14-22 worked on all three nodes without the workaround, and bug #8110 confirmed 7.0.14-23 too. On 2026-12-31 the pve-no-subscription repository listed `proxmox-kernel-7.0.14-37-pve`. Do not stop at 7.0.14-21-pve.

**Is Ubuntu bug #2172748 fixed, and can Kim Emax's r8169 patch be used with Secure Boot?**
As of 2026-12-31 the Launchpad bug is Confirmed and Unassigned: the reporter (Miguel) saw 7.0.0-42 fail while 7.0.0-38 worked, Kim Emax confirmed 7.0.0-43 and then reported on 2026-12-30 that 7.0.0-44-generic and 7.0.0-56-generic still fail. The attached diagnostic patch `r8169-rtl8168h-ltr-tested.patch` (attachment 6032561) wraps the `SEND_LTR_MSG` write in `if (tp->mac_version != RTL_GIGA_MAC_VER_46)`. Kim Emax rebuilt r8169 against the matching 7.0.0-56-generic headers, signed the module with an enrolled MOK, installed it under `/lib/modules/7.0.0-56-generic/updates/`, ran `depmod` and `update-initramfs`, and got `1000Mb/s` and `Link detected: yes` with Secure Boot still enabled. The patch is described as an initial single-machine diagnostic test that is not upstreamed, and it only excludes VER_46; the reporter also asks whether the guard should depend on the root port's LTR capability instead.

## Sources

- Proxmox Support Forum 186785 — [SOLVED] Regression in 7.0.14-20-pve: Realtek RTL8168h/r8169 fails with PCIe AER/DPC error – 7.0.14-19-pve works (Dennigma, Oct 1–7, 2026; Stoiko Ivanov replies): https://forum.proxmox.com/threads/regression-in-7-0-14-20-pve-realtek-rtl8168h-r8169-fails-with-pcie-aer-dpc-error-%E2%80%93-7-0-14-19-pve-works.186785/
- Proxmox Bugzilla #8110 — r8169: RTL8125B no link on 7.0.14-20-pve (rtl_ocp_gphy_cond timeout), regression from 7.0.14-19-pve (RESOLVED FIXED; comment 2 by Thomas Lamprecht, 2026-10-02): https://bugzilla.proxmox.com/show_bug.cgi?id=8110
- pve-kernel commit `803fe655550733d9b7c36669194fcb8fcd795751` — revert Ubuntu's r8169 phylink series to fix RTL8125B link regression (Thomas Lamprecht, 2026-10-02): https://git.proxmox.com/?p=pve-kernel.git;a=commitdiff;h=803fe655550733d9b7c36669194fcb8fcd795751
- Ubuntu Launchpad Bug #2172748 — Regression in 7.0.0-42: RTL8168h (r8169) gets no link, LTR message to non-LTR root port triggers DPC (Miguel, 2026-11-02; Confirmed): https://bugs.launchpad.net/ubuntu/+source/linux/+bug/2172748
- Launchpad attachment 6032561 — r8169-rtl8168h-ltr-tested.patch (Kim Lundberg Stegenborg Madsen, 2026-12-30): https://bugs.launchpad.net/ubuntu/+source/linux/+bug/2172748/+attachment/6032561/+files/r8169-rtl8168h-ltr-tested.patch
- Proxmox VE Wiki — Host Bootloader (proxmox-boot-tool kernel pin/unpin, `/etc/kernel/cmdline`, `proxmox-boot-tool refresh`): https://pve.proxmox.com/wiki/Host_Bootloader
- Linux mainline `drivers/net/ethernet/realtek/r8169_main.c` — `rtl_enable_ltr()`, `rtl_hw_aspm_clkreq_enable()`, `aspm_manageable`: https://github.com/torvalds/linux/blob/master/drivers/net/ethernet/realtek/r8169_main.c
- Linux mainline `drivers/pci/pcie/aspm.c` — `pcie_aspm=off`, `pci_disable_link_state()`: https://github.com/torvalds/linux/blob/master/drivers/pci/pcie/aspm.c
- Proxmox Support Forum 186749 — BCM57412 bnxt_en network failure after upgrade to kernel 7.0.14-20-pve: https://forum.proxmox.com/threads/proxmox-ve-9-2-21-bcm57412-bnxt_en-network-failure-after-upgrade-to-kernel-7-0-14-20-pve.186749/

## Related fixes

- [Hardware category](/categories/hardware/) — every Hardware troubleshooting post on this site.
- [r8169 NETDEV WATCHDOG & rtl_rxtx_empty_cond == 0: Fix 802.1Q VLAN reorder_hdr off, Not ASPM](/blog/r8169-netdev-watchdog-rtl-rxtx-empty-cond-vlan-reorder-hdr-fix/) — the other r8169 fault that shares the `rtl_rxtx_empty_cond` / `rtl_ocp_gphy_cond` log family and is often misattributed to ASPM.
- [Realtek RTL8125 2.5GbE Drops on Linux and Proxmox 9: r8169 vs r8125-dkms, EEE, and IOMMU](/blog/realtek-rtl8125-2-5gbe-r8169-vs-r8125-dkms-proxmox-linux/) — the RTL8125B regression from the same 7.0.14-20 kernel and why r8169 disables ASPM L1 at probe (`pci_disable_link_state`).
- [i226-V on N100/N150 Mini PCs: "can't disable ASPM; OS doesn't have ASPM control" Is a Refused Workaround](/blog/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control/) — the case where `pcie_aspm=off` is a no-op for hardware state, in contrast to the gate it trips in r8169 here.
- [Realtek RTL8126 / RTL8126A r8169 TSO Bug: 25–67% TCP Retransmissions Fix](/blog/realtek-rtl8126-r8169-tso-tcp-retransmission-upload-stall-fix/) — another r8169-only fault where the driver's feature enable, not the hardware, is the cause.
- [Proxmox VE 8 to 9 "systemd-boot meta-package installed": Remove It, Then Fix the ESP Still Booting 6.8](/blog/proxmox-8-to-9-systemd-boot-meta-package-old-kernel/) — how to verify the ESP synced a new kernel on a `proxmox-boot-tool` host (command 8).
