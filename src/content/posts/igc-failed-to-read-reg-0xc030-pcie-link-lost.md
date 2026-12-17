---
title: 'I225-V / I226-V "PCIe link lost, device now detached": What "igc: Failed to read reg 0xc030!" Proves'
description: '"PCIe link lost, device now detached" is igc giving up on dead MMIO. What 0xc030 means, why AER is silent, and how to bring the NIC back without a reboot.'
pubDate: 2026-12-17
updatedDate: 2026-12-17
category: "Hardware"
tags:
  - intel-i225-v
  - intel-i226-v
  - igc
  - pcie-aspm
  - networking
testedVersion: "Linux 6.12.y – 7.4-rc7 (igc_main.c, drivers/pci/pcie/aspm.c); kernel bug 221048 (open); Proxmox VE 7.3 – 9.3"
heroImage: "/images/igc-failed-to-read-reg-0xc030-pcie-link-lost.jpg"
heroImageAlt: "Isometric illustration of a network controller chip on a board whose glowing data lane turns into a dead grey segment before it reaches the port"
faq:
  - q: "Does a newer kernel fix \"igc: Failed to read reg 0xc030!\" and the PCIe link loss?"
    a: >-
      Not through 7.4-rc7. The detector in igc_rd32() is byte-for-byte the same function in v6.12.y, v6.17, v7.3 and v7.4-rc7: one read, a second read of register 0 to confirm, then netif_device_detach(). There is no retry and no re-attach path outside system resume and the PCI error-recovery callbacks. A February 2026 patch that added 100–200 µs retries and a link retrain inside igc_rd32() was withdrawn after Intel's reviewer pointed out that the function runs in atomic context, so usleep_range() there would produce scheduling-while-atomic splats. Bug 221048, which tracks this exact failure, is still NEW.
  - q: "Is pcie_aspm.policy=performance pcie_port_pm=off the fix?"
    a: >-
      It is the workaround written into kernel bug 221048, and the reporter calls it \"a workaround, though not really a solution\". The two parameters change different things: pcie_port_pm=off sets pci_bridge_d3_disable, so no PCIe port is put into D3, and pcie_aspm.policy=performance programs every link the kernel owns with no ASPM states. HexOS measured about 7,400 of its own servers in November 2026 and found the cards dropping about ten times more often with ASPM on (6.5%) than off (0.6%) — note the 0.6%, and note the December 2026 report where pcie_aspm.policy=performance, pcie_port_pm=off, power/control=on and d3cold_allowed=0 were all in force and the NIC still detached. Treat the pair as a large reduction in probability, not as a cure.
  - q: "How do I get the interface back without rebooting the host?"
    a: >-
      Remove the PCI endpoint and rescan the bus, not the module. A reporter on kernel 7.1.3 with an I225-V at 0000:0a:00.0 recovered exactly that way, and documented that rmmod igc + modprobe igc does not work: the reprobe hits the same dead MMIO and detaches again with \"Failed to read reg 0x10!\" instead of 0xc030. The commands are echo 1 > /sys/bus/pci/devices/0000:0a:00.0/remove, then echo 1 > /sys/bus/pci/rescan. If the endpoint does not reappear, the host is without that NIC until a reboot, so on a headless box schedule a reboot first.
draft: false
---

**Short answer:** Those two lines are one event, and neither one names the cause. The controller stopped answering memory-mapped reads — every read returned `0xFFFFFFFF` — so `igc_rd32()` read register 0 as a second opinion, then set `hw->hw_addr = NULL`, called `netif_device_detach()` and printed `PCIe link lost, device now detached`. The register in the warning, `0xc030`, is `IGC_RQDPC(0)`, the receive-queue drop counter for queue 0, and it appears only because it is the first register the stats walk touches; reporters who lose the link in a different code path get `0x5b50` or `0x10` from the same bug. What the WARN actually proves is that PCI configuration space still answers while MMIO does not — a device that is present and dead, not one that was unplugged — and nothing in the driver re-attaches it afterwards.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if an onboard Intel <code>i225-V</code> (<code>8086:15F3</code>) or <code>i226-V</code> (<code>8086:125C</code>) drops after hours or days of uptime and the box then shows an interface that is administratively UP with its address still configured but passes no traffic; if you run Proxmox VE, TrueNAS, OPNsense or plain Debian on a mini PC or an AM5/LGA1700 board and have already pasted <code>pcie_aspm.policy=performance pcie_port_pm=off</code> into the command line, because those reporters kept failing; or if your NIC dies <em>at every link re-initialization</em> — resume, <code>ip link down/up</code>, driver reload — which is a different family with a different lever. <strong>Also exposed, silently:</strong> anyone who saw <code>pcie_aspm=off</code> stop the line and called it fixed — that parameter stops the kernel touching ASPM, so it also stops any later policy from applying. <strong>Not this problem:</strong> the boot-time line <a href="/blog/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control/">"can't disable ASPM; OS doesn't have ASPM control"</a> (a refused L1.2 request, not a link loss); a <code>NETDEV WATCHDOG</code> reset loop (the TX ring stalled, the link is fine); a Realtek <code>r8169</code> or I219 <code>e1000e</code> board; and a link that dies right after a cable or switch change. Each is a different row below.</p>
</div>

**Verified against 2026-12-17:** `drivers/net/ethernet/intel/igc/igc_main.c` at tags `v6.12`, `v6.17`, `v7.3` and `v7.4-rc7`, plus `igc_regs.h`, `igc_ethtool.c` and the `igc_rd32` callers; `net/core/dev.c` (`netif_device_detach`/`netif_device_attach`); `drivers/pci/pcie/aspm.c` and `drivers/pci/pci.c` at `v6.17`; `Documentation/admin-guide/kernel-parameters.txt` and `Documentation/ABI/testing/sysfs-bus-pci`; the commits `c9a11c23ceb6` and `94bc1e522b32`; kernel.org release list (7.4-rc7, 2026-12-13); kernel bug 221048 (opened 2026-02-04); the February 2026 igc recovery patch and its review thread; the December 2026 intel-wired-lan report for I225-LMvP; Avizard's June 2026 I225-V investigation; Intel Community thread 116508; Proxmox forum thread 121295; Arch forum threads 288371 and 293278; ublue-os/bazzite issue #5337; HexOS documentation.

## The register is a timestamp, not the cause

Everything starts in one function. This is `igc_rd32()` from `v7.4-rc7`, and the body is identical in `v6.12`, `v6.17` and `v7.3`:

```c
u32 igc_rd32(struct igc_hw *hw, u32 reg)
{
	struct igc_adapter *igc = container_of(hw, struct igc_adapter, hw);
	u8 __iomem *hw_addr = READ_ONCE(hw->hw_addr);
	u32 value = 0;

	if (IGC_REMOVED(hw_addr))
		return ~value;

	value = readl(&hw_addr[reg]);

	/* reads should not return all F's */
	if (!(~value) && (!reg || !(~readl(hw_addr)))) {
		struct net_device *netdev = igc->netdev;

		hw->hw_addr = NULL;
		netif_device_detach(netdev);
		netdev_err(netdev, "PCIe link lost, device now detached\n");
		WARN(pci_device_is_present(igc->pdev),
		     "igc: Failed to read reg 0x%x!\n", reg);
	}

	return value;
}
```

Four details in those fifteen lines explain almost every report on the internet.

**The second read is a sanity check.** `reg` is `0xc030`, which is not zero, so the condition also reads `hw_addr[0]` — `IGC_CTRL` — and requires *that* to be all ones too. A single flaky read does not detach a working NIC. The device has to be consistently unreachable at two unrelated addresses.

**`hw->hw_addr = NULL` is the point of no return.** Every later `igc_rd32()` returns `~0` at the first `IGC_REMOVED()` test without touching the bus. That is why the message appears once per detach instead of every two seconds, and why `ethtool -S` afterwards shows frozen counters rather than another trace.

**`netif_device_detach()` is not a device removal.** It clears `__LINK_STATE_PRESENT` and stops the TX queues:

```c
void netif_device_detach(struct net_device *dev)
{
	if (test_and_clear_bit(__LINK_STATE_PRESENT, &dev->state) &&
	    netif_running(dev)) {
		netif_tx_stop_all_queues(dev);
	}
}
```

The interface keeps `IFF_UP`, keeps its address and keeps its routes, because `dev_close()` is never called. Packets go into stopped queues and disappear. That is the "`ip link` says UP but nothing works" symptom, and it is why the failure looks like a routing or switch problem to anyone reading only `ip addr`.

**The register number is whatever got read first.** `IGC_RQDPC` is defined as a queue stride:

```c
#define IGC_RQDPC(_n)		(0x0C030 + ((_n) * 0x40))
```

so queue 0 is exactly `0xc030`. Why queue 0 is usually first: `igc_update_stats()` opens its receive loop with `u32 rqdpc = rd32(IGC_RQDPC(i));`, and that function runs from three places — the watchdog, every `ndo_get_stats64` call, and `ethtool -S`. The watchdog re-arms itself with `round_jiffies(jiffies + 2 * HZ)`, so on an idle box the very next MMIO read after the link dies is almost always this one, two seconds later:

```c
/* Reset the timer */
if (!test_bit(__IGC_DOWN, &adapter->state)) {
	if (adapter->flags & IGC_FLAG_NEED_LINK_UPDATE)
		mod_timer(&adapter->watchdog_timer,
			  round_jiffies(jiffies +  HZ));
	else
		mod_timer(&adapter->watchdog_timer,
			  round_jiffies(jiffies + 2 * HZ));
}
```

Change the trigger and the number changes with it. In Intel Community thread 116508, an N200 box with five I226-V ports and a VFIO passthrough died during a configuration change and the first read happened inside the hardware-semaphore path: the log says `igc: Failed to read reg 0x5b50!`, and `0x05B50` is `IGC_SWSM`, the software semaphore register. In ublue-os/bazzite issue #5337 the reporter reloaded the module and the fresh `igc_probe()` failed with `Failed to read reg 0x10!`, which is `IGC_EECD`, the EEPROM/flash control register. Same defect, three different numbers, three different functions.

![Isometric illustration of a row of identical register blocks on a rail, with a single probe arm touching the first block that has gone dark](/images/igc-failed-to-read-reg-0xc030-pcie-link-lost-1.jpg)

So the useful question is never "why register 0xc030". It is "which function was reading, and what does that tell me about the state the device was in".

| What you see | Which read produced it | What it proves | What to do |
| :--- | :--- | :--- | :--- |
| `igc: Failed to read reg 0xc030!` + `PCIe link lost, device now detached` | `igc_update_stats()` → `IGC_RQDPC(0)`, from the 2 s watchdog, `ndo_get_stats64` or `ethtool -S` | MMIO dead, config space alive; nothing else touched the device first | Sort the host into a family below, then revive with remove + rescan |
| The same pair but with `0x5b50` | `IGC_SWSM`, first read in a reset or hardware-control path | Same event, earlier in a heavier code path; a passthrough or reset was in flight | Look at AER on the upstream port and at port power state (thread 116508) |
| `Failed to read reg 0x10!` after `rmmod igc; modprobe igc` | `IGC_EECD` during `igc_probe()` | The device is still stuck; a driver reload cannot clear it | Stop reloading the module; remove the endpoint and rescan |
| `PCIe link lost, device now detached` **without** a `cut here` WARN | Any read, but `pci_device_is_present()` false | The device really left the bus: unplugged dock, riser, slot power lost | Solve presence first — slot, cable, port D3, BIOS |
| `ieee80211`-style silence, then `pcieport ...: Unable to change power state from D3cold to D0, device inaccessible` | A port power transition, not a register read | The upstream port cannot wake its slot; this is the D3/D3cold family | `pcie_port_pm=off` or the BIOS slot power setting |
| `NETDEV WATCHDOG: enp4s0 (igc): transmit queue 0 timed out` then `Reset adapter` | TX completion stall, no all-ones read | The PCIe link is fine; the ring stopped draining | `ethtool -S` for `tx_timeout_count`, then the L1.2/thermal story (not this article) |
| Dies at every re-init (resume, `ip link down/up`, reload), survives at 1 Gb/s | PHY/link-speed training, not MMIO | 2.5G advertisement is the trigger, PM knobs are irrelevant | `ethtool -s <if> advertise 0x02f` or a systemd `.link` file |

## What the WARN proves, and what it does not

The line that gets read as "the driver broke" is the one that carries the most information. Split the block in two:

```text
igc 0000:0a:00.0 eno1: PCIe link lost, device now detached
------------[ cut here ]------------
igc: Failed to read reg 0xc030!
WARNING: CPU: 15 PID: 9903 at drivers/net/ethernet/intel/igc/igc_main.c:7009 igc_rd32+0x9d/0xb0 [igc]
CPU: 15 UID: 1000 PID: 9903 Comm: btop  Tainted: G OE  6.18.24-1-lts
...
 igc_update_stats+0x8a/0x6d0 [igc]
 igc_get_stats64+0xa2/0xb0 [igc]
 dev_get_stats+0x62/0x1b0
 rtnl_fill_stats+0x3b/0x130
```

That trace is from the June 2026 write-up at Avizard, and it is worth reading twice for two reasons. First, the `Comm:` line and the netlink frames (`netlink_sendmsg → rtnetlink → rtnl_dump_ifinfo`) say the process that "caused" the failure was `btop` polling `RTM_GETLINK` — an observer, not a trigger. Second, the WARN is conditional: `WARN(pci_device_is_present(igc->pdev), ...)`. If the device had actually been unplugged, the condition would be false and no `cut here` block would appear at all. The `netdev_err` before it prints unconditionally.

That condition was added deliberately. Commit `94bc1e522b32`, "igb/igc: Don't warn on fatal read failures when the device is removed", from 2019:

> Fatal read errors are worth warning about, unless of course the device was just unplugged from the machine - something that's a rather normal occurrence when the igb/igc adapter is located on a Thunderbolt dock. So, let's only WARN() if there's a fatal read error while the device is still present.

Read that as a diagnostic rule handed down by the person who wrote it: **a WARN block means present but dead.** A missing WARN block on the same `netdev_err` means genuinely absent. They are different bugs with different owners.

The detach itself is even older — the `netdev_err` plus `netif_device_detach()` pair arrived with the driver's first netdev in commit `c9a11c23ceb6` (October 2018), and has not changed since.

What the pair does **not** prove:

- **Not an AER event by itself.** In the idle-hang family AER stays silent. Avizard read `aer_dev_correctable`, `aer_dev_nonfatal` and `aer_dev_fatal` on the NIC and on every upstream port across 36 hours of uptime and found zeros. The link died in a power-state handshake, not in a transaction, so there is nothing for AER to report. Grepping for PCIe errors finds nothing and proves nothing.
- **But AER is not always silent.** In Intel thread 116508 the detach came immediately after `pcieport 0000:00:1c.3: AER: Multiple Corrected error received` with `[ 0] RxErr (First)`, i.e. a corrected physical-layer receive error at the port. If you *do* see corrected RxErr storms just before the detach, that host is in the port-power/D3 family, not the L1-exit family.
- **Not a cable, switch or duplex problem.** The PHY negotiated fine; the endpoint stopped answering the CPU. Nothing on the wire can produce an all-ones MMIO read.
- **Not the stats function's fault.** `igc_update_stats()` is the messenger; the same read would fail from `ip -s link`, from a monitoring agent, or from the watchdog two seconds earlier.

![Isometric illustration of two parallel channels to one chip: a thin silver rail still lit and a wide lane broken with a gap](/images/igc-failed-to-read-reg-0xc030-pcie-link-lost-2.jpg)

## Four families behind one pair of lines

Everything below produces the same two lines. The differences are what you can observe *before* the detach and which lever actually changes something.

| Family | Fingerprint on that host | Lever that changes it | Evidence, and its cost |
| :--- | :--- | :--- | :--- |
| **Plain L1 exit hang** on a deep or re-timed path | `LnkCtl: ASPM L1 Enabled` on every hop; `L1SubCap` may advertise `ASPM_L1.1+ ASPM_L1.2-`; zero AER; failure after a long quiet period | `link/l1_aspm` = 0 on the endpoint (runtime, no reboot) | Avizard: 5-hop path, 36 h uptime, all links L1; workaround applied but the author states the fix is unproven at 2.5G |
| **Port or bridge D3 / slot power** | `Unable to change power state from D3cold to D0`; corrected RxErr at the port; `Data Link Layer Link Active not set in 1000 msec`; TB docks and passthrough | `pcie_port_pm=off` (sets `pci_bridge_d3_disable`) or the BIOS slot power option | Intel 116508 (N200, 5× I226-V, VFIO); the workaround in bug 221048 |
| **Link-speed / PHY advertisement** (2.5G) | Dies at re-init only (resume, ifdown/ifup, reload); 1 Gb/s survives; `PHPM` bit 0x0800 set | `ethtool -s <if> advertise 0x02f`, or a `.link` file with `Advertise=` | Dec 2026 intel-wired-lan report: 7/7 re-inits failed with defaults, 12/12 survived with 2.5G removed, with all PM knobs already off |
| **Board circuit, firmware or thermals** | No PM correlation at all; sometimes a specific board model repeats across reporters; or it starts after months and stops after a fan | BIOS/NVM from the board vendor; cooling; different NIC | igc maintainer reply on the 2022 thread: "contact your board vendor (ASUS). Why PCIe link drop? Circuit problem on board, the system performs power management flows and does not stop the driver"; Proxmox forum 135266 (timeouts stopped after case cooling) |

The distribution matters for expectations. HexOS documented in November 2026 that of about 7,400 of its servers, 1,249 carried one of these chips, and on servers with the card's power saving on, the card dropped roughly ten times as often as with it off — 6.5% against 0.6%. That is the strongest number available for family one and two: the power saving is a large factor, and roughly one in 170 servers with it disabled still dropped. Bug 221048's reporter, who runs every distribution he can, says the same thing in one line: the parameters are "a workaround, though not really a solution".

## The knobs, and exactly what each one changes

### `pcie_port_pm=off`

The documentation line is short — `pcie_port_pm= [PCIE] PCIe port power management handling: off Disable power management of all PCIe ports` — but the implementation is the interesting part. In `drivers/pci/pci.c`:

```c
static int __init pcie_port_pm_setup(char *str)
{
	if (!strcmp(str, "off"))
		pci_bridge_d3_disable = true;
	else if (!strcmp(str, "force"))
		pci_bridge_d3_force = true;
	return 1;
}
__setup("pcie_port_pm=", pcie_port_pm_setup);
```

and `pci_bridge_d3_possible()` returns false for every root port, upstream and downstream port when that flag is set. In other words this parameter does not touch ASPM at all: it keeps the *port* out of D3, so the link below it is never put through a port-level power-down. That is why it shows up in every thread about a NIC that dies on a Thunderbolt dock or behind a switch — and why it costs idle watts on every port in the machine, not just the NIC's.

### `pcie_aspm.policy=performance`

`policy_to_aspm_state()` maps `performance` to `0`, i.e. "Disable ASPM and Clock PM", and then `pcie_config_aspm_link()` programs the link that way. It is a real write to `LnkCtl` and, through `pcie_config_aspm_l1ss()`, to the substates the kernel manages. Two constraints:

```c
static int pcie_aspm_set_policy(const char *val,
				const struct kernel_param *kp)
{
	...
	if (aspm_disabled)
		return -EPERM;
```

First, it needs the OS to own ASPM; on a board where firmware withheld control it returns `-EPERM`. Second, it is a *policy*, so it only clears states the link was configured with — it is not a per-device override.

### `link/l1_aspm` — narrower than the policy, and runtime

This is the one lever that targets plain L1 alone, and the ABI documents it plainly:

```text
What:		/sys/bus/pci/devices/.../link/l1_aspm
Date:		October 2019
Description:	If ASPM is supported for an endpoint, these files can be
		used to disable or enable the individual power management
		states. Write y/1/on to enable, n/0/off to disable.
```

Writing `0` is not merely cosmetic; in `aspm.c` it disables L1 *and* everything under it:

```c
} else {
	link->aspm_disable |= state;
	if (state & PCIE_LINK_STATE_L1)
		link->aspm_disable |= PCIE_LINK_STATE_L1SS;
}

pcie_config_aspm_link(link, policy_to_aspm_state(link));
```

The write takes effect immediately, which is why it can be tested on a live host and why it needs `systemd-tmpfiles` or a udev rule to survive a reboot. Two things to check, both verifiable: `ls /sys/bus/pci/devices/<bdf>/link/` must exist at all (the attributes are hidden when `aspm_disabled` is set or the state is not `aspm_capable`), and `lspci -vv` must afterwards show `LnkCtl: ASPM Disabled` where it showed `ASPM L1 Enabled`. Firmware that keeps ASPM control can silently ignore the write, and the file simply will not be there.

Note the file lives under the *endpoint*, but controls the link *upstream* of it — `pcie_aspm_get_link()` walks to `pci_upstream_bridge()`.

### `pcie_aspm=off` — the one that looks like a fix

The documentation is unambiguous, and it is worth quoting exactly because a thousand forum posts get it wrong:

```text
pcie_aspm=	[PCIE] Forcibly enable or ignore PCIe Active State Power
		Management.
	off	Don't touch ASPM configuration at all.  Leave any
		configuration done by firmware unchanged.
```

`off` sets `aspm_disabled`. Three consequences follow from the code, all of them bad for diagnosis:

- `pcie_aspm_set_policy()` then returns `-EPERM`, so `pcie_aspm.policy=performance` does nothing. HexOS states the same operational rule: leave out any existing setting that starts with `pcie_aspm`, "it stops the new one from working".
- The `link/` attributes disappear, because `aspm_ctrl_attrs_are_visible()` returns 0 when `aspm_disabled` is set — you lose the per-state view.
- The hardware keeps whatever the firmware set. If the BIOS turned L1 on, L1 is still on.

So on a board that owns its ASPM configuration through firmware, `pcie_aspm=off` converts a diagnosable problem into an undiagnosable one without changing the link. The Arch thread 288371 is the same lesson with dates: `pcie_aspm=off` first ("Seems to be working"), then the identical pair of lines four days later, then `pcie_port_pm=off` added, and the pair again — this time with both parameters visible in the boot log's `Command line:`.

### `ethtool -s <if> advertise 0x02f` — the family nobody checks

In December 2026 an I225-LMvP inside a Lenovo ThinkVision P32p-30 Thunderbolt monitor was reported to intel-wired-lan: it dropped off the bus a few seconds after *every* link re-initialization, and the reporter had already ruled out the usual suspects — "all failures above happened with `pcie_aspm.policy=performance`, `pcie_port_pm=off`, `power/control=on` and `d3cold_allowed=0`". The cause was the 2.5G advertisement: the chip had the "disable 2.5G" bit (`0x0800` in `PHPM`, named `IGC_I225_PHPM_DIS_2500` in FreeBSD's header) set, Linux `igc` never reads that bit, and the link training that followed killed the device. With the advertisement limited to 1G and below, 12 of 12 re-initializations survived.

`0x02f` is the ethtool link-mode mask for 10BASE-T half/full, 100BASE-TX half/full and 1000BASE-T full — the same list as a `.link` file with `Advertise=10baset-half 10baset-full 100baset-half 100baset-full 1000baset-full`. If your NIC only dies at re-init, try this before touching any PCIe parameter.

### EEE, for I226-V specifically

Intel's own answer in thread 116508 (August 2023) for I226-V drops: "there's a known issue with the Intel I226-V, and it's recommended to disable the Energy Efficient Ethernet (EEE) mode or power management for both Windows and Linux advanced driver settings. By doing so, it might mitigate the issue", adding that results vary by motherboard. `ethtool --show-eee` / `--set-eee <if> eee off` is the Linux side. This is a mitigation, not a fix, and it is a different axis from the L1.2 work in the [previous i226-V article](/blog/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control/).

![Isometric illustration of four separate mechanisms on one floor: a gate, a power pylon switch, a speed dial and a chip under a heat coil](/images/igc-failed-to-read-reg-0xc030-pcie-link-lost-3.jpg)

## Five checks that sort the host into a family

Run these on the affected host before changing anything. Each block ends with what its output actually settles.

```bash
# 1. Which controller, which driver, and how many detaches so far
lspci -nnk | grep -A3 -i ethernet
journalctl -k --list-boots | tail -3
journalctl -k -b -1 | grep -nE "PCIe link lost|Failed to read reg|AER:"
sudo zgrep -h "PCIe link lost" /var/log/kern.log* 2>/dev/null | tail -5
# "I226-V [8086:125c]" + "Kernel driver in use: igc" -> this article applies
# Several boots with one detach each, days apart -> idle-hang family
# e1000e or r8169 in the driver line -> stop, different driver
```

```bash
# 2. Is the device gone, or present and dead? Read config space directly
BDF=0000:0a:00.0
lspci -nns "$BDF"
setpci -s "$BDF" 0x00.l
# "Unknown header type 7f" or all f's -> the device left the bus (family: presence/port power)
# A normal vendor:device -> present and dead: this is the MMIO hang, keep going
```

```bash
# 3. The state that decides the ASPM question
lspci -vv -s "$BDF" | grep -E "LnkCap:|LnkCtl:|L1SubCap:|L1SubCtl1:"
ls /sys/bus/pci/devices/"$BDF"/link/ 2>/dev/null
cat /sys/bus/pci/devices/"$BDF"/link/l1_aspm 2>/dev/null
# "LnkCtl: ASPM L1 Enabled" on the path -> family one is plausible
# "LnkCtl: ASPM Disabled" and still detaching -> not an L1 story: look at the port's D3 state
# No link/ directory at all -> aspm_disabled (pcie_aspm=off or FADT/_OSC refused)
```

```bash
# 4. Which knobs are actually in force, and whether the port may sleep
cat /proc/cmdline
cat /sys/module/pcie_aspm/parameters/policy
cat /sys/bus/pci/devices/"$BDF"/d3cold_allowed
cat /sys/bus/pci/devices/"$BDF"/power/control
# Parameters present and the NIC still dropped -> already falsified, do not re-test it
# d3cold_allowed=1 with a bridge above it -> the port-power family is open
```

```bash
# 5. Link speed history and whether this only happens at re-init
sudo ethtool enp1s0 | sed -n '1,20p'
sudo ethtool -S enp1s0 | grep -E "tx_timeout|tx_queue_[0-9]+_restart"
ip -br link show enp1s0
# Advertised 2500baseT/Full with failures right after up/reload -> family three
# Non-zero tx_timeout_count -> you are looking at the watchdog bug, not the link loss
```

Step 2 is the one people skip, and it is the one that separates "the link died" from "the device left". Step 4 is the one people skip *after* the first failure, which is how a falsified workaround gets recommended for another year.

![Isometric illustration of an inspection bench with five small stations in a row, one magnifying a chip and one holding a thin probe](/images/igc-failed-to-read-reg-0xc030-pcie-link-lost-4.jpg)

## Bringing the interface back without a reboot

The interface is detached, not closed, so `ifdown`/`ifup`, `systemctl restart networking` and `ip link set down/up` all do nothing useful: they operate on a device whose driver has already thrown the handle away. The only re-attach points in the driver are `__igc_resume()` (system or runtime resume, after `pci_device_is_present()` and `pci_enable_device_mem()`) and `igc_io_resume()`, which is reached only when the PCI error-recovery core has run `error_detected → slot_reset → resume` for this device. In the idle-hang family there is no AER event, so the second path never fires on its own.

That leaves exactly one thing to try from userspace, and it is the one a reporter verified on kernel 7.1.3 with an I225-V: pull the endpoint and let the bus rescan it.

```bash
# 0. Capture state first - after this the BDF can change and the name is your only link
BDF=0000:0a:00.0                 # from lspci -nnk
ip -br addr show enp1s0
sudo lspci -nns "$BDF"

# 1. On a headless host, buy yourself a way back before you pull the device
sudo systemd-run --on-active=180 --unit=igc-fallback /sbin/reboot

# 2. Remove the endpoint only (not the whole slot, not the module)
echo 1 | sudo tee /sys/bus/pci/devices/"$BDF"/remove

# 3. Rescan the parent bus so the kernel re-enumerates and igc probes again
sleep 2
echo 1 | sudo tee /sys/bus/pci/rescan

# 4. Confirm it came back with the same name and a live link
sleep 5
ip -br addr show enp1s0
sudo ethtool enp1s0 | grep -E "Speed|Link detected"
sudo dmesg | tail -20
# "igc 0000:0a:00.0: 4.000 Gb/s available PCIe bandwidth" + "NIC Link is Up 1000 Mbps"
#   -> the device re-enumerated and is passing traffic: cancel the fallback reboot
# "igc 0000:0a:00.0: PCIe link lost" again during probe -> the endpoint is still dead:
#   it will not come back without a power cycle
```

Then cancel the fallback with `sudo systemctl stop igc-fallback.timer` if you scheduled one (or let it fire). Two honest notes about this ladder:

- **A module reload is not the same thing and does not work.** The bazzite reporter tried `rmmod igc` + `modprobe igc` and got `Failed to read reg 0x10!` from the fresh probe, because the endpoint's MMIO is still dead — reloading the driver does not reset the device. `remove` + `rescan` does, because removal puts the endpoint through a link-down/link-up sequence and probe then starts from a clean configuration space.
- **`remove` is one-way from userspace if the rescan finds nothing.** If the endpoint does not re-enumerate — the December 2026 Thunderbolt case, where a warm reboot did not help either and only re-plugging the dock did — you have no NIC until a reboot or a physical reconnect. Hence step 1. On a bonded or VLAN-tagged interface, also expect the configuration to be reapplied by your network manager, not by you.

If you want this automated, keep it small and serialized — a loop that removes and rescans on a healthy device is far worse than the bug:

```bash
#!/bin/sh
# /usr/local/sbin/igc-relink.sh - revive a detached igc NIC once per detach
BDF=0000:0a:00.0
LOG=/var/log/igc-relink.log
exec 9>/run/igc-relink.lock          # 1. one instance at a time
flock -n 9 || exit 0
journalctl -k --since "-5 min" | grep -q "PCIe link lost, device now detached" || exit 0
grep -q "$(date +%Y-%m-%dT%H)" "$LOG" 2>/dev/null && exit 0   # 2. once per hour, not per timer tick
lspci -nns "$BDF" | grep -q ffff && { echo "$(date -Is) endpoint absent" >> "$LOG"; exit 0; }
echo "$(date -Is) relinking $BDF" >> "$LOG"
echo 1 > "/sys/bus/pci/devices/$BDF/remove" || exit 1
sleep 2
echo 1 > /sys/bus/pci/rescan
```

Point a `systemd` timer at it with a one-minute interval. It turns a permanent outage into a few seconds of packet loss, which is what most people actually want from this bug — and it is not a fix.

![Isometric illustration of a robot arm lifting a small card out of a slot and a second arm seating it back into an identical slot](/images/igc-failed-to-read-reg-0xc030-pcie-link-lost-5.jpg)

## Why there is no in-tree fix to wait for

The detector has been unchanged for eight years, and it is still unchanged in the current mainline:

| Kernel | `igc_rd32()` on an all-ones read | Anything new for a lost link |
| :--- | :--- | :--- |
| 6.12.y (longterm) | read, confirm read of reg 0, detach, WARN if present | — |
| 6.17 | identical | — |
| 7.3 (current stable line, 7.3.9 on 2026-12-14) | identical | — |
| 7.4-rc7 (mainline, 2026-12-13) | identical | no retry, no re-attach, no PHPM handling |

A patch did try. In February 2026, Harshank Matkar sent "[PATCH] igc: Add PCIe link recovery for I225/I226", which added three register-read retries at 100–200 µs, then a link retrain by setting `LNKCTL.RL`, and detach only as a last resort. Intel's reviewer, Dima Ruinskiy, rejected the shape of it:

> The use of usleep_range() means you will get a "scheduling while atomic" bug each time a register is read in an atomic context. … I can understand the read-retry mechanism as a way to cope with transient failures. We've implemented something similar for PHY accesses in the e1000e driver. However, full PCIe link retraining feels like too heavy a tool inside a register read routine.

The author agreed and withdrew it: "I agree that this version of the patch should be dropped… I currently do not have I225/I226 hardware available". The upstream position, in other words, is that this is not something to fix inside a register read — which matches what the maintainer said on the 2022 thread: "'failed to read reg 0xc030' (just symptom) happen after PCIe link lost", and the link loss itself is the board's business.

Meanwhile the bug tracking the failure, 221048 "igc: PCIe link lost, device detached until reboot", was opened 2026-02-04 and is still **NEW**. Its description is the cleanest summary anyone has written:

> After some indeterminate time, mostly a day or two, network connection will be lost with the error message: `igc 0000:08:00.0 eno1: PCIe link lost, device now detached`. Rebooting resolves the issue temporarily until it happens again. The following kernel parameters is a workaround, though not really a solution to the problem: `pcie_aspm.policy=performance pcie_port_pm=off`. This happens on every distribution I've tried (Fedora, Debian, Arch Linux and NixOS), on kernels from at least 6.12 and upwards, and documentation of this problem can be found on the internet from as early as 2023.

Plan accordingly: a parameter change and a relink watcher, not a kernel upgrade. If you are buying hardware for a box that must not lose its network, this is also the moment to price a second NIC — an i226 add-in card or a USB 2.5G adapter — as the boring answer.

![Isometric illustration of a stack of thin layered version slabs with one small block being pushed out at the bottom](/images/igc-failed-to-read-reg-0xc030-pcie-link-lost-6.jpg)

## Rolling back, and what each change costs

Nothing here is destructive if you take the backup first, but each lever has a price and one of them can leave a host without a NIC.

| Change | How to undo | What it costs while applied |
| :--- | :--- | :--- |
| `pcie_port_pm=off` in the kernel command line | Restore the backup of `/etc/kernel/cmdline` and `proxmox-boot-tool refresh`, or of `/etc/default/grub` and `update-grub`, then reboot and check `/proc/cmdline` | Every PCIe port stays in D0: a few watts of idle power, and some Thunderbolt docks behave differently |
| `pcie_aspm.policy=performance` | Remove the parameter the same way, or `echo default > /sys/module/pcie_aspm/parameters/policy` at runtime | ASPM off on every link the kernel owns, machine-wide, not just the NIC |
| `pcie_aspm=off` | Remove it from the command line and reboot | Kernel never touches ASPM again; `link/` attributes vanish and later policy writes return `-EPERM`. If you already have it, remove it *before* adding the policy parameter |
| `link/l1_aspm` = 0 via tmpfiles or udev | Delete the rule, `udevadm control --reload`, then re-enable with `echo 1 > …/link/l1_aspm` or reload the driver | L1 only, scoped to that link; lost on resume or driver reload unless the rule uses the device-add trigger |
| `ethtool -s <if> advertise 0x02f` | `ethtool -s <if> autoneg on` (or delete the `.link` file and reload the device) | The port drops off 2.5G permanently; on a 2.5G switch port you lose the speed you paid for |
| `remove` + `rescan` | Nothing to undo — but schedule a fallback reboot first | Seconds of outage on a working host; an unrecoverable outage if the endpoint does not come back |

The one rule that saves a machine: on a systemd-boot Proxmox host (ZFS on root, UEFI, no Secure Boot) `/etc/default/grub` is not read at all. `proxmox-boot-tool status` tells you which bootloader you have, and the [systemd-boot meta-package walkthrough](/blog/proxmox-8-to-9-systemd-boot-meta-package-old-kernel/) covers why editing the wrong file produces an `update-grub` that succeeds and changes nothing.

## Ten things that waste a week

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Diagnosing from the register number | "0xc030 is broken", "0x5b50 is different" | It is `IGC_RQDPC(0)`, the first read of the stats walk; other code paths print other registers for the same defect |
| Treating the detach as an unplug | Hunting cables and switch ports | `hw->hw_addr = NULL` and a WARN that only fires when `pci_device_is_present()` is true |
| `rmmod igc; modprobe igc` | Probe fails with `Failed to read reg 0x10!` | The device is still in the bad state; only a real re-enumeration resets it |
| Grepping for AER and concluding "no PCIe error" | `aer_dev_*` all zero | In the idle-hang family the failure is in a power-state handshake, invisible to AER — but check anyway, because RxErr storms mean the *other* family |
| Setting `pcie_aspm=off` to quiet the line | Line gone, drops continue | It stops the kernel touching ASPM *and* blocks `pcie_aspm.policy`, and hides the sysfs evidence |
| Believing the policy parameter is a fix | Clean for a week, dead in two | Bug 221048 calls it a workaround; HexOS still measured 0.6% drops with ASPM off |
| Chasing 2.5G on a host that dies at re-init | Every resume, every `ip link down/up` | That is the PHY/advertisement family; `advertise 0x02f` is the test, not another PCIe parameter |
| Editing `/etc/default/grub` on a ZFS-on-root PVE host | `update-grub` succeeds, nothing changes | The command line lives in `/etc/kernel/cmdline` there |
| `echo 1 > …/remove` on a remote box with no fallback | Host disappears | If the rescan finds nothing the NIC is gone until reboot or a physical reconnect |
| Proving a fix with two hours of uptime | `journalctl` clean since the change | The failure rate is roughly one event per tens of thousands of stats reads — days, not hours, per the reporters who measured it |

## FAQ

**Do I need to update the NVM firmware to stop this?**
No, and it will not address the power-state or L1 side at all. NVM images for onboard I225/I226 parts are customised and shipped by the board vendor, and the February 2026 review thread did not point at firmware either — it pointed at the fact that a register read is not the place to recover a link. Update the BIOS when the vendor publishes a fix for "LAN dropout" or "PCIe link", because the FADT and `_OSC` handshake and slot power live there, and take the board vendor's release notes as the evidence, not a generic NVM file from a forum.

**The NIC came back after a suspend/resume cycle. Does that mean suspend is the fix?**
It means you used one of the only two attach paths in the driver: `__igc_resume()` re-enables the device and calls `netif_device_attach()`. It is a one-shot recovery, not a fix, and it does not work when the endpoint is genuinely gone (the December 2026 Thunderbolt case where only re-plugging helped). `remove` + `rescan` is the cheaper version of the same trick, and it does not depend on resume support in your firmware.

**Both lines repeat on two different ports of the same card at the same second. Is that normal?**
Yes, and it is a useful signal. On a multi-port I226 board the ports share one die and often one power state; a single link-state change upstream of both ports detaches both in the same tick. If the ports die at different times, treat each one as its own endpoint (`remove` by BDF, one at a time) and check whether the shared upstream bridge is entering D3. For the shared-board case the third family — board-level power management — is the one to read, and the useful next step is with the board vendor, not with a kernel parameter.

## Sources

- Linux kernel, `drivers/net/ethernet/intel/igc/igc_main.c` at `v7.4-rc7` (and the identical `igc_rd32()` in `v6.12`, `v6.17`, `v7.3`): https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/tree/drivers/net/ethernet/intel/igc/igc_main.c?h=v7.4-rc7
- Linux kernel, `IGC_RQDPC` and the queue register map: https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/tree/drivers/net/ethernet/intel/igc/igc_regs.h?h=v7.4-rc7
- Linux kernel, `drivers/pci/pcie/aspm.c` (policy, latency check, `link/` attributes) and `drivers/pci/pci.c` (`pcie_port_pm=`): https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/tree/drivers/pci/pcie/aspm.c?h=v7.4-rc7 and https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/tree/drivers/pci/pci.c?h=v7.4-rc7
- Kernel parameters reference (`pcie_aspm=`, `pcie_port_pm=`): https://docs.kernel.org/admin-guide/kernel-parameters.html
- sysfs ABI for `link/l1_aspm` and the other per-state ASPM attributes: https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/tree/Documentation/ABI/testing/sysfs-bus-pci?h=v7.4-rc7
- Commits `c9a11c23ceb6` ("igc: Add netdev", 2018) and `94bc1e522b32` ("igb/igc: Don't warn on fatal read failures when the device is removed", 2019): https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/commit/?id=94bc1e522b32
- Kernel bug 221048, "igc: PCIe link lost, device detached until reboot" (NEW, opened 2026-02-04): https://bugzilla.kernel.org/show_bug.cgi?id=221048
- netdev thread, "[PATCH] igc: Add PCIe link recovery for I225/I226" and the review that ended it (February 2026): https://lore-kernel.gnuweeb.org/ and https://lkml.iu.edu/2602.1/06084.html
- intel-wired-lan, "[BUG] igc: I225-LMvP (8086:5502) lost from PCIe bus on every link re-init unless 2.5G advertising is removed" (2026-12-10): https://lore-kernel.gnuweeb.org/intel-wired-lan/DS0PR19MB626521297EFEA6FB9D227057389B542@DS0PR19MB626521.namprd19.prod.outlook.com/t/
- "PCIe link lost, device now detached: chasing an invisible I225 ASPM L1 hang" (2026-06-05): https://avizard.blogspot.com/2026/06/pcie-link-lost-device-now-detached.html
- Intel Community, "Intel I226-V unable to change power state from D3cold to D0" (thread 116508, 2023): https://community.intel.com/t/intel-i226-v-unable-to-change-power-state-from-d3cold-to-d0/116508
- intel-wired-lan, Sasha Neftin reply on the I225-V link drop ("contact your board vendor"): https://lists.osuosl.org/pipermail/intel-wired-lan/Week-of-Mon-20221114/030815.html
- Proxmox forum thread 121295 (`igc ... PCIE link lost`, ASUS X670E-E, parameters already applied): https://forum.proxmox.com/threads/network-card-drop-igc-0000-09-00-0-eno1-pcie-link-lost.121295/
- Arch forum thread 288371 (`pcie_aspm=off` then `pcie_port_pm=off`, detach returns) and 293278 (same board class): https://bbs.archlinux.org/viewtopic.php?id=288371 and https://bbs.archlinux.org/viewtopic.php?id=293278
- ublue-os/bazzite issue #5337 (I225-V, `remove` + `rescan` recovery, module reload fails with 0x10): https://github.com/ublue-os/bazzite/issues/5337
- HexOS documentation, Intel I225/I226 link loss (November 2026 telemetry: 6.5% vs 0.6%): https://docs.hexos.com/troubleshooting/intel-i225-i226-link-loss
