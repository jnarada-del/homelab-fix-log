---
title: 'NVMe "controller is down; will reset: CSTS=0xffffffff" on Linux 6.12–7.4: APST, ASPM, or Dead Slot?'
description: 'NVMe "controller is down; will reset: CSTS=0xffffffff" means the BAR read returned all ones. How to tell APST, thermal, ASPM and dead-slot drops apart.'
pubDate: 2026-12-18
updatedDate: 2026-12-18
category: "Hardware"
tags:
  - nvme
  - proxmox
  - linux-kernel
  - apst
  - mini-pc
testedVersion: "Linux 6.1 – 7.4-rc7 (drivers/nvme/host/pci.c, drivers/nvme/host/core.c; drivers/pci/pcie/aspm.c; drivers/base/power/sysfs.c); Proxmox VE 8.3 – 9.3 (reports from kernel 5.19.17-1-pve to 7.0.12-1-pve, pve-manager 9.2.3); nvme-cli get-feature 0x0c / id-ctrl"
heroImage: "/images/nvme-controller-is-down-csts-0xffffffff-apst-vs-link.jpg"
heroImageAlt: "Isometric illustration of an M.2 NVMe drive in a slot beside a stepped tower of power-state slabs, with the deepest slab sealed behind an amber barrier while a mint glow marks the shallower states"
faq:
  - q: "Does nvme_core.default_ps_max_latency_us=0 actually fix \"controller is down; will reset: CSTS=0xffffffff\"?"
    a: >-
      Only when the drop was an APST wakeup failure. The flag does one thing: nvme_add_ctrl() stores min(default_ps_max_latency_us, S32_MAX) as the controller's PM QoS latency tolerance, and 0 makes nvme_configure_apst() send Set Features 0x0C with APSTE=0, so the controller stops making autonomous power-state transitions. It does not touch PCIe ASPM, port D3 or firmware, and the kernel prints the "faulty power saving mode" hint for every all-ones CSTS read, not only for APST failures. A Proxmox reporter with two servers and six Seagate FireCuda 530 drives confirmed APSTE: Disabled after adding the flag and the drives kept dropping, now with "Admin Cmd(0x6), I/O Error (sct 0x3 / sc 0x71)"; a four-drive Intel DC-P4510 ZFS server on Proxmox VE 8.3 kept dropping with the flag and "Unable to change power state from D3cold to D0". If APSTE is already Disabled and the line repeats, look at thermals, AER, port power and the drive itself.
  - q: "How do I tell whether heat caused the drop instead of APST?"
    a: >-
      Read smartctl -a /dev/nvme0 for the current temperature and the "Thermal Management T1 Trans Count" / "T2" lines. A drive that was throttling shows a non-zero T1 or T2 count; a drive that was only sitting in an APST state shows zeros. In Proxmox forum thread 163503, the Seagate FireCuda 520 that dropped during a backup on pve-manager 9.2.3 and kernel 7.0.12-1-pve showed Thermal Management T1 Trans Count 11 and T1 Total Time 713 while its healthy mirror twin showed 0, ran about 57 °C idle against 50 °C in a 29 °C room, and adding heatsinks cut the backup temperature rise from 5–10 °C to 1–2 °C. Also check what was running: drops during fio, zpool scrub or backup point at thermal or rail brownout, while an APST drop needs an idle gap long enough for the controller to enter a non-operational state (100 ms or 2000 ms in the kernel's table) before the next I/O arrives.
  - q: "Is setting pm_qos_latency_tolerance_us to 15000 the same as cutting the deepest power state?"
    a: >-
      Not necessarily. nvme_configure_apst() compares the tolerance (ps_max_latency_us) only against each state's exit latency (exlat); it then compares enlat + exlat against the separate tiers apst_primary_latency_tol_us = 15000 and apst_secondary_latency_tol_us = 100000 to pick the 100 ms or 2000 ms idle timeout. A state whose exlat is exactly 15000 still passes the "exit_latency_us > ps_max_latency_us" test at a tolerance of 15000 — the Kingston A2000 commit shows ps 3 with enlat 2000 / exlat 2000 and ps 4 with enlat 15000 / exlat 15000. To remove that deepest state, read nvme id-ctrl -H and set the tolerance to one microsecond below its exlat (14999 for that example), then confirm with nvme get-feature -f 0x0c -H that no APST entry targets it (ITPS). On kernel 7.0 or newer, options nvme quirks=VID:DID:no_deepest_ps makes the same cut inside the driver.
sources:
  - title: "Linux kernel drivers/nvme/host/pci.c — nvme_warn_reset(), nvme_should_reset(), nvme_timeout(), nvme_reset_work()"
    url: "https://github.com/torvalds/linux/blob/master/drivers/nvme/host/pci.c"
  - title: "Linux kernel drivers/nvme/host/core.c — APST defaults, nvme_configure_apst(), nvme_set_latency_tolerance()"
    url: "https://github.com/torvalds/linux/blob/master/drivers/nvme/host/core.c"
  - title: "PM Quality Of Service Interface — Linux kernel documentation"
    url: "https://docs.kernel.org/power/pm_qos_interface.html"
  - title: "sysfs-devices-power ABI — power/pm_qos_latency_tolerance_us"
    url: "https://www.kernel.org/doc/Documentation/ABI/testing/sysfs-devices-power"
  - title: "Linux commit 538e4a8c571e — nvme-pci: avoid the deepest sleep state on Kingston A2000 SSDs"
    url: "https://github.com/torvalds/linux/commit/538e4a8c571efdf131834431e0c14808bcfb1004"
  - title: "Proxmox forum thread 163503 — Are SSD NVMe issues resurfacing with the latest PVE kernel upgrade? (page 4)"
    url: "https://forum.proxmox.com/threads/are-ssd-nvme-issues-resurfacing-with-the-latest-pve-kernel-upgrade.163503/page-4"
draft: false
---

**Short answer:** `nvme nvme0: controller is down; will reset: CSTS=0xffffffff, PCI_STATUS=0x10` is the NVMe driver reporting that a 32-bit read of the controller's status register came back all ones — the memory-mapped BAR answered nothing — after an I/O timed out, while PCI config space still answered (`0x10` is simply the capability-list bit of `PCI_STATUS`). The next two lines, `Does your device have a faulty power saving mode enabled?` and `Try "nvme_core.default_ps_max_latency_us=0 pcie_aspm=off pcie_port_pm=off" and report a bug`, are printed for every all-ones `CSTS` read, so they are a hint and not a diagnosis: the three flags switch three different layers (NVMe APST, PCIe ASPM, PCIe port D3), and only the first one is the drive's own idle power state. Read the lines around it — AER errors, `Thermal Management T1` count, and whether it dropped at idle or under load — and if APST is the cause, cap only the deepest state per drive instead of turning APST off for everything.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if a Proxmox VE, TrueNAS, Unraid or Debian host drops an NVMe drive after hours or days of uptime and logs <code>controller is down; will reset: CSTS=0xffffffff, PCI_STATUS=0x10</code> followed within the same second by <code>Disabling device after reset failure: -19</code> (or, on kernels up to 6.1, <code>Removing after probe failure status: -19</code>); if <code>nvme get-feature /dev/nvme0 -f 0x0c -H</code> shows <code>APSTE: Enabled</code> and the drive has a non-operational power state with a long exit latency; or if the drive is on a mini PC M.2 slot, an adapter card or a passively cooled case where idle temperatures already sit in the 50s. <strong>Also exposed, silently:</strong> anyone who pasted <code>nvme_core.default_ps_max_latency_us=0</code> from the log and called it fixed — if the drop was thermal, port D3 or a link error, <code>APSTE</code> is now <code>Disabled</code> in <code>get-feature</code> and the line still comes back; and anyone on kernel 6.6 or older whose log only suggests two of the three parameters, because <code>pcie_port_pm=off</code> joined the hint only around v6.11. <strong>Not this problem:</strong> the boot-time <a href="/blog/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control/">"can't disable ASPM; OS doesn't have ASPM control"</a> line (a refused L1.2 request, NIC not NVMe); <code>PCIe link lost, device now detached</code> on an Intel NIC (<a href="/blog/igc-failed-to-read-reg-0xc030-pcie-link-lost/">the igc 0xc030 story</a>); a drive that does not enumerate at boot or is missing from BIOS; and a drive that logs <code>Unable to change power state from D3cold to D0, device inaccessible</code> (the PCIe port power family). Each is a different row below.</p>
</div>

**Verified against 2026-12-18:** `drivers/nvme/host/pci.c` and `drivers/nvme/host/core.c` and `drivers/nvme/host/nvme.h` at `master` and at tags `v6.1`, `v6.2`, `v6.6`, `v6.11`, `v6.12`, `v7.3` and `v7.4-rc7`; `drivers/pci/pcie/aspm.c`, `drivers/pci/pci.c`, `drivers/base/power/sysfs.c`, `include/linux/pm_qos.h` and `include/uapi/linux/pci_regs.h` at `master`; `Documentation/admin-guide/kernel-parameters.txt`, `Documentation/ABI/testing/sysfs-devices-power` and the PM QoS interface documentation; commits `c7c16c5b1967`, `538e4a8c571e` and `7bb8c40f5ad8` plus `b2e0423d6438`; kernel.org release list (7.4-rc7, 2026-12-13; 7.3.9, 2026-12-14; 6.12.122); Proxmox forum threads 163503 (page 4), 139072 (page 4), 88604 and 158316; unix.stackexchange question 736179; the linux-nvme list thread from May 2022 and the 2018 AER report; the nvme-cli `get-feature 0x0c -H` output format.

## Five failures that print the same line

Each row is a different cause. Only the first row is helped by turning APST off, and even there the cheaper move is to cut one power state rather than the whole table.

| What you see / when it drops | What the hardware did | Does `default_ps_max_latency_us=0` help? | Next move |
| :--- | :--- | :--- | :--- |
| Drop after an idle or light-load period; `smartctl` clean; no `AER` lines before it; `nvme get-feature -f 0x0c -H` shows `APSTE: Enabled` | The controller followed the kernel's APST table into a non-operational state (usually the deepest one) and did not come back when the next command arrived; the BAR then read all ones | **Yes** — or better, cap `pm_qos_latency_tolerance_us` just below that state's `exlat` so only the deepest state is removed (Option A) | Per-drive tolerance + udev, or the global kernel argument (Option B); verify the `ITPS` table |
| Drop during `fio`, `zpool scrub`, backup or migration; `Thermal Management T1 Trans Count` > 0; idle temperature in the 50s | Thermal throttling or a power-rail brownout on the slot or M.2 adapter card; the controller reset itself and did not recover | **No** — turning APST off raises idle temperature and moves the failure closer | Read `smartctl -a`; add a heatsink and airflow; reseat the drive or adapter; check slot power |
| `pcieport ...: AER: Corrected error received` / `[ 0] RxErr` (Physical Layer) about 30 s before the `CSTS` line | PCIe link signal integrity or ASPM L1/L1.2 exit; a TLP failed, and after the 30 s `io_timeout` the driver read `CSTS` as all ones | **No** — `nvme_core` alone will not fix a link; check ASPM (`pcie_aspm.policy=performance`, `link/l1_aspm=0`) | Treat it as a link problem: BIOS ASPM setting, `l1_aspm`, slot and riser quality, adapter card |
| The same `CSTS=0xffffffff` line repeats even with `APSTE: Disabled`, often with `nvme nvme0: Admin Cmd(0x6), I/O Error (sct 0x3 / sc 0x71)` | Controller or firmware fault, or the device is dead; APST is no longer part of the path | **No** — APST is already off in the controller | Firmware update, reseat, another slot; `Admin Cmd(0x6)` is an Identify command failing |
| Drive absent after reboot or not listed in BIOS; `Removing after probe failure status: -19` / `Disabling device after reset failure: -19` repeats on rescan | Dead M.2 slot, adapter, or SSD controller: re-enabling the PCI function and reading `CSTS` still fails with `-ENODEV` (−19) | **No** | Hardware: reseat, clean contacts, cold power cycle (unplug power), second slot; RMA |

![Isometric illustration of five small dioramas on a white board: a sleeping drive, a heatsink with amber heat glow, a noisy PCIe lane, a dark controller chip and an empty M.2 slot](/images/nvme-controller-is-down-csts-0xffffffff-apst-vs-link-1.jpg)

## What the kernel prints, line by line

The message comes from one small function in `drivers/nvme/host/pci.c`. It is byte-for-byte the same in `v6.1` through `master` except for the hint line, which gained `pcie_port_pm=off` between `v6.6` and `v6.11`:

```c
static void nvme_warn_reset(struct nvme_dev *dev, u32 csts)
{
	/* Read a config register to help see what died. */
	u16 pci_status;
	int result;

	result = pci_read_config_word(to_pci_dev(dev->dev), PCI_STATUS,
				      &pci_status);
	if (result == PCIBIOS_SUCCESSFUL)
		dev_warn(dev->ctrl.device,
			 "controller is down; will reset: CSTS=0x%x, PCI_STATUS=0x%hx\n",
			 csts, pci_status);
	else
		dev_warn(dev->ctrl.device,
			 "controller is down; will reset: CSTS=0x%x, PCI_STATUS read failed (%d)\n",
			 csts, result);

	if (csts != ~0)
		return;

	dev_warn(dev->ctrl.device,
		 "Does your device have a faulty power saving mode enabled?\n");
	dev_warn(dev->ctrl.device,
		 "Try \"nvme_core.default_ps_max_latency_us=0 pcie_aspm=off pcie_port_pm=off\" and report a bug\n");
}
```

Four details in those lines decide how much the message is worth.

**It is called from the timeout handler, not from a health check.** `nvme_timeout()` reads the register straight from the BAR after a request has been outstanding for `nvme_core.io_timeout`, which defaults to 30 seconds:

```c
static enum blk_eh_timer_return nvme_timeout(struct request *req)
{
	...
	u32 csts = readl(dev->bar + NVME_REG_CSTS);
	...
	if (nvme_should_reset(dev, csts)) {
		nvme_warn_reset(dev, csts);
		goto disable;
	}
	...
disable:
	if (!nvme_change_ctrl_state(&dev->ctrl, NVME_CTRL_RESETTING)) {
		...
	}
	nvme_dev_disable(dev, false);
	if (nvme_try_sched_reset(&dev->ctrl))
		nvme_unquiesce_io_queues(&dev->ctrl);
	return BLK_EH_DONE;
}
```

That 30-second offset is visible in real logs: in the unix.stackexchange report (two BIOSTAR GTA690 servers, Proxmox kernel 5.19.17-1-pve, six Seagate FireCuda 530 2 TB), the corrected `RxErr` arrives at 10:42:58 and the `CSTS` line at 10:43:29 — 31 seconds later. When the drive hangs during a raw `fio` run, the timeout is what prints the message; the hang itself started 30 seconds earlier.

**The warning needs `CSTS.CFS` or `NSSRO` — and then checks whether the value is all ones.** `nvme_should_reset()` returns true when the Controller Fatal Status bit (`NVME_CSTS_CFS = 1 << 1`) is set, or, on a subsystem with NSSRC, when `NVME_CSTS_NSSRO` (`1 << 4`) is set. `0xffffffff` has both bits set, so the path is entered; then `if (csts != ~0) return;` decides whether the two power-saving lines are printed. A controller that reports a real internal fatal error with `CSTS=0x00000002` gets only the first line and no power-saving hint at all. **The presence of the hint is not evidence of APST; it only means the 32-bit read returned `0xFFFFFFFF`.**

**`PCI_STATUS=0x10` means config space is alive.** The driver reads `PCI_STATUS` over PCI configuration space right next to the failing MMIO read. On success it prints the raw value. `0x10` is `PCI_STATUS_CAP_LIST` — "Support Capability List", a static bit present on essentially every modern endpoint, not an error code. So the typical line means: configuration space answered, the capability list bit is set, and the memory-mapped register read did not answer at all (reads from an unmapped, powered-off or link-down device return all ones). Reports with `PCI_STATUS=0xffff` exist too — for example Proxmox thread 158316, where four Intel DC-P4510 drives in a ZFS RAIDZ2 went down together — and there even the config-space read came back all ones, meaning the function itself was gone from the bus.

**Then the reset fails with `-19` and the device is marked dead.** The timeout handler schedules `nvme_reset_work()`, which calls `nvme_pci_enable()`. The first thing that function does after enabling the PCI device is read `CSTS`; if it is still all ones, it returns `-ENODEV`:

```c
static int nvme_pci_enable(struct nvme_dev *dev)
{
	int result = -ENOMEM;
	...
	if (pci_enable_device_mem(pdev))
		return result;

	pci_set_master(pdev);

	if (!nvme_pci_csts_readable(dev)) {
		dev_dbg(dev->ctrl.device, "reading CSTS register failed\n");
		result = -ENODEV;
		goto disable;
	}
```

and the reset worker gives up:

```c
 out:
	/*
	 * Set state to deleting now to avoid blocking nvme_wait_reset(), which
	 * may be holding this pci_dev's device lock.
	 */
	dev_warn(dev->ctrl.device, "Disabling device after reset failure: %d\n",
		 result);
	nvme_change_ctrl_state(&dev->ctrl, NVME_CTRL_DELETING);
	nvme_dev_disable(dev, true);
	nvme_sync_queues(&dev->ctrl);
	nvme_mark_namespaces_dead(&dev->ctrl);
	nvme_unquiesce_io_queues(&dev->ctrl);
	nvme_change_ctrl_state(&dev->ctrl, NVME_CTRL_DEAD);
}
```

`-19` is simply `-ENODEV`. The wording changed in 6.2: commit `c7c16c5b1967` ("nvme-pci: don't unbind the driver on reset failure", November 2022) replaced the older `Removing after probe failure status: %d` message, so a pre-6.2 log (the Proxmox 88604 thread from 2021, the 5.19 report above) shows `Removing after probe failure status: -19`, while 6.2 and later — including the 2026 Proxmox 9.2.3 log — show `Disabling device after reset failure: -19`. Same failure, same `-ENODEV`.

What follows in the log is the block layer taking the namespaces away: `nvme0n1: detected capacity change from 1953525168 to 0`, thousands of `I/O error, dev nvme0n1`, then `EXT4-fs (dm-1): Remounting filesystem read-only` or ZFS `zio pool=... error=5`. A trailing `nvme nvme0: failed to set APST feature (-19)` is the driver trying to program the APST table on a controller that is already gone — it is a symptom of the dead device, not the cause.

One nuance for kernel 7.4: commit `b2e0423d6438` (November 2026) added `nvme_pci_csts_readable()`, which — only when the reset came after a system suspend — polls `CSTS` for up to 10 seconds (every 100 ms) and prints `CSTS read all-ones after resume, controller ready after %u ms` instead of failing at the first read. It does not exist in 6.12 or 7.3. For a drive that drops while the host is running, nothing changes.

![Isometric illustration of three layers on separate plinths: an NVMe controller chip, a PCIe lane with gates, and a bridge tower, linked by a thin silver line](/images/nvme-controller-is-down-csts-0xffffffff-apst-vs-link-2.jpg)

## The three flags the kernel suggests: three different layers

The hint line names three parameters. They do not overlap, and reading them as three tries at the same fix is the most common mistake in forum threads.

| Flag | Layer it touches | What the code does | What it does not do | What it costs |
| :--- | :--- | :--- | :--- | :--- |
| `nvme_core.default_ps_max_latency_us=0` | The NVMe controller's own power states (APST, Feature 0x0C) | At `nvme_add_ctrl()` the module param is stored as the controller's PM QoS latency tolerance; 0 makes `nvme_configure_apst()` send `Set Features 0x0C` with `APSTE=0` | Does not touch PCIe ASPM, PCIe port D3, runtime PM or firmware. Applies to every NVMe controller probed after the module loads; writing the module parameter later does not re-run `nvme_add_ctrl()` for existing drives | Idle power up and drives hotter; all drives lose all APST states, not only the faulty one |
| `pcie_aspm=off` | PCIe link ASPM (L0s/L1/L1.1/L1.2 substates) | Documented as "Don't touch ASPM configuration at all. Leave any configuration done by firmware unchanged." Sets `aspm_disabled`; `pcie_aspm_set_policy()` then returns `-EPERM` and the `link/` sysfs attributes disappear | Does not change the link state the firmware configured, and does not disable APST | Removes the OS's ability to change ASPM later (`policy=performance` stops working, sysfs evidence is hidden) |
| `pcie_port_pm=off` | PCIe ports (root ports, upstream and downstream switch ports) | Sets `pci_bridge_d3_disable = true`; `pci_bridge_d3_possible()` returns false, so no port enters D3/D3cold | Does not touch link-level ASPM states or NVMe APST | Every PCIe port machine-wide stays in D0: a few watts idle, some Thunderbolt docks behave differently |

The practical reading:

- **APST** is the drive deciding, on its own, to go to sleep after an idle timeout the kernel programmed. The sleep state and its wake latency are in the drive's Identify data. This is the only layer `nvme_core.default_ps_max_latency_us` touches.
- **ASPM** is the PCIe link between the drive and the root port entering L1 or its L1.2 sub-states. The 14th article on this site covered the NIC version of this family, ["can't disable ASPM; OS doesn't have ASPM control"](/blog/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control/), and the [igc "PCIe link lost" article](/blog/igc-failed-to-read-reg-0xc030-pcie-link-lost/) covered what happens when a link loss is invisible to AER. When the drop is a link problem, the correct lever is the runtime policy — `echo performance > /sys/module/pcie_aspm/parameters/policy` or `pcie_aspm.policy=performance` — not `pcie_aspm=off`, because `off` freezes the firmware's configuration and refuses later policy writes with `-EPERM`.
- **Port D3** is the root port or switch port powering its slot down. A failed wake from that appears as `pcieport ...: Unable to change power state from D3cold to D0, device inaccessible` (the 139072 thread title, and the 158316 log above, where the reporter's workaround was to write `on` to `power/control` and `0` to `d3cold_allowed` for the PCI devices). `pcie_port_pm=off` addresses this layer only.

The 16th article's host parameter `pcie_port_pm=off` and the 15th article's bootloader note are worth remembering here too: on a Proxmox host with ZFS on root using systemd-boot, `/etc/default/grub` is not read at all — the command line lives in `/etc/kernel/cmdline` and is applied with `proxmox-boot-tool refresh` (see ["Proxmox VE 8 to 9 systemd-boot meta-package installed"](/blog/proxmox-8-to-9-systemd-boot-meta-package-old-kernel/)). And `pcie_aspm=off` is not the same as disabling ASPM: if firmware enabled L1.1/L1.2, `off` leaves it in place.

## APST as the kernel builds it: latency thresholds, not a state list

`drivers/nvme/host/core.c` holds five numbers that decide everything about how aggressively a Linux NVMe drive sleeps:

```c
static unsigned long default_ps_max_latency_us = 100000;
static unsigned long apst_primary_timeout_ms = 100;
static unsigned long apst_secondary_timeout_ms = 2000;
static unsigned long apst_primary_latency_tol_us = 15000;
static unsigned long apst_secondary_latency_tol_us = 100000;
```

They are identical in `v6.1`, `v6.12`, `v7.3`, `v7.4-rc7` and `master`. The table builder walks the drive's states from the lowest-power one (`npss`) up to active, and only non-operational states are candidates:

```c
	if (!ctrl->apst_enabled || ctrl->ps_max_latency_us == 0) {
		/* Turn off APST. */
		dev_dbg(ctrl->device, "APST disabled\n");
		goto done;
	}

	for (state = (int)ctrl->npss; state >= 0; state--) {
		...
		/*
		 * Don't allow transitions to the deepest state if it's quirked
		 * off.
		 */
		if (state == ctrl->npss &&
		    (ctrl->quirks & NVME_QUIRK_NO_DEEPEST_PS))
			continue;

		if (!(ctrl->psd[state].flags & NVME_PS_FLAGS_NON_OP_STATE))
			continue;

		exit_latency_us = (u64)le32_to_cpu(ctrl->psd[state].exit_lat);
		if (exit_latency_us > ctrl->ps_max_latency_us)
			continue;

		total_latency_us = exit_latency_us +
			le32_to_cpu(ctrl->psd[state].entry_lat);

		if (apst_primary_timeout_ms && apst_primary_latency_tol_us) {
			if (!nvme_apst_get_transition_time(total_latency_us,
					&transition_ms, &last_lt_index))
				continue;
		} else {
			transition_ms = total_latency_us + 19;
			do_div(transition_ms, 20);
			...
		}
		target = cpu_to_le64((state << 3) | (transition_ms << 8));
		...
	}
done:
	ret = nvme_set_features(ctrl, NVME_FEAT_AUTO_PST, apste,
				table, len, NULL);
	if (ret)
		dev_err(ctrl->device, "failed to set APST feature (%d)\n", ret);
```

and the tier function that picks the idle timeout:

```c
static bool nvme_apst_get_transition_time(u64 total_latency,
		u64 *transition_time, unsigned *last_index)
{
	if (total_latency <= apst_primary_latency_tol_us) {
		if (*last_index == 1)
			return false;
		*last_index = 1;
		*transition_time = apst_primary_timeout_ms;
		return true;
	}
	if (apst_secondary_timeout_ms &&
		total_latency <= apst_secondary_latency_tol_us) {
		if (*last_index <= 2)
			return false;
		*last_index = 2;
		*transition_time = apst_secondary_timeout_ms;
		return true;
	}
	return false;
}
```

Four consequences that the usual "set `default_ps_max_latency_us=0`" advice misses:

**1. The knob is compared against `exit_lat`, not `enlat + exlat`.** The gate is `exit_latency_us > ctrl->ps_max_latency_us` (exit latency alone). Then `enlat + exlat` is compared against the two fixed tiers — 15000 µs gets the 100 ms idle timeout, 100000 µs gets the 2000 ms timeout — regardless of what tolerance you set. So a state can pass the tolerance test on its exit latency and still be used on the 2-second tier because its total is under 100 ms. The Kingston A2000 commit is the clean example: `ps 3 : ... non-operational enlat:2000 exlat:2000` (total 4000 → 100 ms tier) and `ps 4 : ... non-operational enlat:15000 exlat:15000` (total 30000 → 2000 ms tier). Setting the tolerance to **15000 still allows ps 4** (`15000 > 15000` is false); `14999` excludes it and keeps ps 3. Set the value from the drive's own table, not from a round number in a blog.

**2. The heuristic mode only applies when the tier parameters are zeroed.** If `apst_primary_timeout_ms` or `apst_primary_latency_tol_us` is 0 (module parameter), the kernel falls back to `transition_ms = (total_latency_us + 19) / 20`, which is the source comment's "waiting 50 * (enlat + exlat) microseconds" — 2% of the time in transition. With the stock parameters, that path is not taken.

**3. `NVME_QUIRK_NO_DEEPEST_PS` skips only `state == npss`.** It removes the single lowest-power state regardless of its latency; the states above it still follow the tolerance and tier rules. And the kernel quirks only a short list of drives: the Kingston A2000 commit `538e4a8c571e` added `{ PCI_DEVICE(0x2646, 0x2263), /* KINGSTON A2000 NVMe SSD */ .driver_data = NVME_QUIRK_NO_DEEPEST_PS }` because, as the commit says, "Some Kingston A2000 NVMe SSDs sooner or later get confused and stop working when they use the deepest APST sleep while running Linux", and the core quirk table carries `NVME_QUIRK_NO_APST` for a Toshiba THNSF5256GPUK and a Kioxia KCD6XVUL6T40, `NVME_QUIRK_NO_DEEPEST_PS` for the external Samsung X5, and `check_vendor_combination_bug()` has a few Samsung/Dell pairs. The commit itself notes "there are many reports about the issue scattered around the web; most of the users disabled APST completely … some just made Linux avoid the deepest sleep state". Every other affected model is your job.

**4. Since 7.0 there is a runtime quirk parameter.** Commit `7bb8c40f5ad8` (February 2026, present in `v7.0` and later but not `v6.12`) added `nvme.quirks`, whose module-parameter description is "Enable/disable NVMe quirks by specifying quirks=VID:DID:quirk_names". The accepted names come from `nvme_quirk_name()`, including `no_apst` and `no_deepest_ps`, and an entry looks like `2646:2263:no_deepest_ps` (entries separated by `-`, a `^` prefix disables a built-in quirk). That lets a reader apply the same cut the kernel would have applied, without recompiling.

![Isometric illustration of a staircase of power-state slabs rising from dark to mint, with a thin measuring caliper resting on one step and an amber marker on the step above it](/images/nvme-controller-is-down-csts-0xffffffff-apst-vs-link-3.jpg)

And the file behind the per-device route is one sysfs attribute, created on the `nvme0` class device (`dev_pm_qos_expose_latency_tolerance(ctrl->device)`, and only while APST is enabled):

```bash
cat /sys/class/nvme/nvme0/power/pm_qos_latency_tolerance_us
# 100000   <- the kernel default, applied at nvme_add_ctrl() from default_ps_max_latency_us
```

The path is `/sys/class/nvme/nvme0/power/…`, **not** `/sys/class/nvme/nvme0/device/power/…`. In the sysfs hierarchy `nvme0` is the controller device with `ctrl->device->parent = ctrl->dev`, the PCI function — so `device/` resolves to the PCI device's power directory, where NVMe never creates this attribute. The ABI document describes the attribute as the maximum memory access latency the device can suffer, accepts a number in microseconds, `"any"` (no requirement, and hardware may not set it automatically) or `"auto"` (let hardware decide), and says explicitly: "This attribute has no effect on runtime suspend and resume of devices and on system-wide suspend/resume and hibernation." In the NVMe driver both `"auto"` and `"any"` land in the same branch of `nvme_set_latency_tolerance()` and become `U64_MAX`, i.e. no cap:

```c
static void nvme_set_latency_tolerance(struct device *dev, s32 val)
{
	struct nvme_ctrl *ctrl = dev_get_drvdata(dev);
	u64 latency;

	switch (val) {
	case PM_QOS_LATENCY_TOLERANCE_NO_CONSTRAINT:
	case PM_QOS_LATENCY_ANY:
		latency = U64_MAX;
		break;

	default:
		latency = val;
	}

	if (ctrl->ps_max_latency_us != latency) {
		ctrl->ps_max_latency_us = latency;
		if (nvme_ctrl_state(ctrl) == NVME_CTRL_LIVE)
			nvme_configure_apst(ctrl);
	}
}
```

Writing the file while the controller is `LIVE` re-runs `nvme_configure_apst()` immediately, which is why the live test below needs no reboot. At `nvme_add_ctrl()` the value is seeded from the module parameter with `dev_pm_qos_update_user_latency_tolerance(ctrl->device, min(default_ps_max_latency_us, (unsigned long)S32_MAX))` — so the module parameter's description "max power saving latency for new devices; use PM QOS to change per device" is literal.

## Diagnostic: three commands and what each tells you

```bash
# 1. The log around the drop: which row of the table above, and did config space answer?
sudo dmesg -T | grep -E "nvme|CSTS|AER|Thermal"
# "CSTS=0xffffffff, PCI_STATUS=0x10" alone + no AER lines -> suspects APST or thermal;
# an "AER: Corrected error ... RxErr" line ~30 s earlier -> link family;
# "PCI_STATUS=0xffff" or "Unable to change power state from D3cold to D0" -> port power family.

# 2. What the drive advertises and what the kernel actually programmed
sudo nvme id-ctrl /dev/nvme0 -H | grep -E "apsta|npss|^ *ps +[0-9]"
sudo nvme get-feature /dev/nvme0 -f 0x0c -H | head -24
# APSTE: Enabled -> APST is active; each non-operational "ps N" line gives enlat/exlat;
# ITPS is the power state an idle entry targets, ITPT is the idle time (100 ms or 2000 ms).

# 3. Temperature and throttling counters from the drive itself
sudo smartctl -a /dev/nvme0 | grep -E "Temperature|Thermal Management|Percentage Used|Media and Data"
# T1/T2 Trans Count above 0 means the drive has been throttling -> heat, not APST.
```

Read step 2 like this: the `ps` lines come from the Identify Controller data and are what `nvme_configure_apst()` reads. A drive with `apsta : 0` has APST disabled by firmware and no sysfs tolerance file at all. `apsta : 1` with `APSTE: Enabled` and an `ITPS: 4` entry means the deepest state is currently the idle target — that is the configuration that a per-drive tolerance can trim without losing the shallower state. The `get-feature 0x0c -H` output looks like this (format from the nvme-cli reports; values from the kernel tiers):

```text
get-feature:0x0c (Autonomous Power State Transition), Current value:0x000001
        Autonomous Power State Transition Enable (APSTE): Enabled
        Auto PST Entries        .................
        Entry[ 0]
        .................
        Idle Time Prior to Transition (ITPT): 100 ms
        Idle Transition Power State   (ITPS): 3
        ...
        Entry[ 3]
        .................
        Idle Time Prior to Transition (ITPT): 2000 ms
        Idle Transition Power State   (ITPS): 4
```

`Entry[0]`–`Entry[2]` (the operational states) point at state 3 after 100 ms; `Entry[3]` points at state 4 after 2000 ms. That 100 ms / 2000 ms pair is the 15000 / 100000 tier split, straight from `nvme_apst_get_transition_time()`.

Step 3 in practice: the Proxmox 163503 drive that dropped during a backup on `pve-manager/9.2.3` and kernel `7.0.12-1-pve` reported `Thermal Management T1 Trans Count : 11`, `Thermal Management T1 Total Time : 713`, `T2 Trans Count : 0`, about 57 °C idle against the mirror drive's 50 °C with ambient 29 °C, SMART healthy and 4% wear; its twin had 0 transitions. After heat sinks, the backup temperature rise fell from 5–10 °C to 1–2 °C.

## Option A — one drive, cut only the deepest state

The per-device route is the smallest lever: one drive, one power state removed, APST still working for the others. Use the drive's own `exlat` to pick the number.

```bash
# 1. Read the power-state table. Note enlat/exlat (microseconds) of each non-operational state.
sudo nvme id-ctrl /dev/nvme0 -H | grep -E "apsta|npss|^ *ps +[0-9]"
# ps 3 : ... non-operational enlat:2000  exlat:2000    -> total 4000  -> 100 ms tier
# ps 4 : ... non-operational enlat:15000 exlat:15000   -> total 30000 -> 2000 ms tier

# 2. Live cap just under the deepest state's exit latency: exlat - 1
echo 14999 | sudo tee /sys/class/nvme/nvme0/power/pm_qos_latency_tolerance_us

# 3. Confirm the APST table no longer targets that state (kernel re-runs nvme_configure_apst() on write)
sudo nvme get-feature /dev/nvme0 -f 0x0c -H | grep -E "APSTE|ITPT|ITPS"
# the populated entries show ITPS: 3 (ITPT 100 ms) and no entry shows ITPS: 4 -> ps 4 is out
```

The number `14999` is an example for a drive like the Kingston A2000 table above. For your drive it is `exlat − 1` of the state you want to exclude — and it must be at or above the `exlat` of the state you want to keep (here 2000). If the deepest state is the only non-operational state (some drives have just one), the tolerance cut leaves APST enabled with no target; the kernel logs `APST enabled but no non-operational states are available` at debug level and the drive simply stays in its operational state, which is fine but equivalent to turning APST off. Compare the two states' `enlat + exlat` as well: if you cut a state that was in the 100 ms tier, the next one may sit in the 2000 ms tier and the drive stays awake longer after each idle period.

To make it survive reboots, a udev rule on the controller device. Guarding on the default `100000` means a kernel parameter that already changed the value (for example a global `=0`) is never overridden:

```bash
# /etc/udev/rules.d/60-nvme-apst-cap.rules
# Match the nvme controller device (subsystem nvme), only while it still holds the kernel default.
ACTION=="add|change", SUBSYSTEM=="nvme", KERNEL=="nvme[0-9]*", ATTR{model}=="KINGSTON SA2000M81000G", ATTR{power/pm_qos_latency_tolerance_us}=="100000", ATTR{power/pm_qos_latency_tolerance_us}="14999"

sudo udevadm control --reload
sudo udevadm trigger --action=change --subsystem-match=nvme
cat /sys/class/nvme/nvme0/power/pm_qos_latency_tolerance_us   # 14999
```

Use your drive's exact `model` string from `nvme id-ctrl` (`mn` line / sysfs `model`) or drop the `ATTR{model}` test to apply the cap to every NVMe controller on the box. The `TEST`/`ATTR` names are relative to the `nvme0` device, which is why the rule says `power/pm_qos_latency_tolerance_us` rather than an absolute path. This is the same subsystem-and-KERNEL match a distribution-level NVMe tuning rule uses (for example the omarchy rule that caps `100000` to `15000` when it equals the default).

**Option A2 — kernel 7.0+ quirk parameter.** If your kernel is 7.0 or newer you can skip the sysfs route and let the driver drop the deepest state itself:

```bash
# /etc/modprobe.d/nvme-quirks.conf
options nvme quirks=2646:2263:no_deepest_ps

# The nvme module loads from the initramfs on NVMe-rooted hosts
sudo update-initramfs -u
# reboot, then:
cat /sys/module/nvme/parameters/quirks     # 2646:2263:no_deepest_ps
```

Replace `2646:2263` with your drive's `VID:DID` from `lspci -nn`. `no_deepest_ps` skips `state == npss` only; `no_apst` disables APST for that device entirely and is the more blunt choice.

## Option B — one global kernel argument (and the bootloader trap)

If several drives on the host drop and per-device rules are too much bookkeeping, the global parameter is `nvme_core.default_ps_max_latency_us=0`. It is read once per controller at `nvme_add_ctrl()`, so it must be on the kernel command line; writing `/sys/module/nvme_core/parameters/default_ps_max_latency_us` at runtime changes the value only for controllers probed afterwards.

On GRUB (Debian, Ubuntu, most Proxmox hosts that use GRUB):

```bash
# 1. Back up the file you are editing
sudo cp /etc/default/grub /etc/default/grub.bak

# 2. Append the parameter to the default command line
sudo sed -i 's/^GRUB_CMDLINE_LINUX_DEFAULT="\(.*\)"/GRUB_CMDLINE_LINUX_DEFAULT="\1 nvme_core.default_ps_max_latency_us=0"/' /etc/default/grub

# 3. Regenerate the bootloader config
sudo update-grub
```

On Proxmox VE with ZFS on root (systemd-boot via proxmox-boot-tool), `/etc/default/grub` is not read — the command line is `/etc/kernel/cmdline` and you refresh the ESP with `proxmox-boot-tool`:

```bash
# 1. Which bootloader is this host actually using?
proxmox-boot-tool status          # "... configured with: ... (systemd-boot)" or "(grub)"

# 2. Back up /etc/kernel/cmdline and append the argument (single line file)
sudo cp /etc/kernel/cmdline /etc/kernel/cmdline.bak
sudo sed -i 's/$/ nvme_core.default_ps_max_latency_us=0/' /etc/kernel/cmdline

# 3. Copy the new command line into every kernel entry on the ESP
sudo proxmox-boot-tool refresh
```

If the problem row is the link family rather than APST, do not reach for `pcie_aspm=off` first. `pcie_aspm=off` means "leave any configuration done by firmware unchanged" and makes the ASPM policy read-only (`-EPERM`); the runtime lever that keeps the sysfs control is `pcie_aspm.policy=performance` (or `echo performance > /sys/module/pcie_aspm/parameters/policy`), which programs every link the kernel owns with no ASPM states. `pcie_port_pm=off` is the third-layer lever for ports entering D3 — the 16th article covers it in detail for the NIC case. Adding all three at once, as the log hint invites, leaves you unable to tell which layer changed anything and unable to use the ASPM policy later.

![Isometric illustration of a silver gateway arch with a row of blank command-line tiles and a mint calibration knob beside a small server cube](/images/nvme-controller-is-down-csts-0xffffffff-apst-vs-link-4.jpg)

## Verify after reboot

```bash
# 1. Did the APST table lose the deepest state (Option A) or turn off (Option B)?
sudo nvme get-feature /dev/nvme0 -f 0x0c -H | grep -E "APSTE|ITPT|ITPS"
# APSTE: Disabled                              -> global default_ps_max_latency_us=0 or no_apst quirk in effect
# APSTE: Enabled, ITPS only 3, no ITPS 4       -> per-drive taught cap in effect

# 2. What per-device cap is the kernel holding?
cat /sys/class/nvme/nvme0/power/pm_qos_latency_tolerance_us
# 14999 (your udev rule) | 100000 (kernel default) | 0 (global parameter copied to the device)

# 3. Did the kernel command line actually receive the parameters? (GRUB and systemd-boot alike)
cat /proc/cmdline | tr ' ' '\n' | grep -E "nvme_core|pcie_aspm|pcie_port_pm"
```

A clean boot is not proof of a fix. These drops happen after hours or days — the 2026 Proxmox 9.2.3 case was a drive that had run for about four years without an issue before its first drop. Judge by the line staying absent over at least the interval that used to fail (the Kingston commit's reporters saw it "sooner or later", the N250-style reports often a day or two), and by `get-feature` showing the configuration you intended.

![Isometric illustration of an open white mini PC case with a silver M.2 NVMe drive seated in its slot glowing mint green beside a small heatsink and a row of four power-state slabs with the bottom one dimmed grey](/images/nvme-controller-is-down-csts-0xffffffff-apst-vs-link-6.jpg)

## Rollback, cost, and the filesystem that went read-only

| Change | How to undo | What it costs while applied |
| :--- | :--- | :--- |
| `nvme_core.default_ps_max_latency_us=0` | Restore `/etc/kernel/cmdline.bak` + `proxmox-boot-tool refresh` or `/etc/default/grub.bak` + `update-grub`, reboot; check `/proc/cmdline` | APST off on every NVMe drive; idle power up and drives "a bit hotter (by about 10-15 degrees)" per a Proxmox forum report (139072) — with weak cooling, more thermal throttling under heavy I/O |
| `pcie_aspm=off` | Remove it from the command line, reboot; or `echo default > /sys/module/pcie_aspm/parameters/policy` does **not** work while it is set | Kernel never touches ASPM again; `link/` attributes gone; later `policy=` writes return `-EPERM`. Remove it before trying `pcie_aspm.policy=performance` |
| `pcie_port_pm=off` | Remove it, reboot; check `/proc/cmdline` | Every PCIe port stays in D0: a few watts, some Thunderbolt docks behave differently |
| `pm_qos_latency_tolerance_us` (live or udev) | `echo 100000 > /sys/class/nvme/nvme0/power/pm_qos_latency_tolerance_us` (kernel default) or `echo auto` (no cap); delete the rule and `udevadm control --reload` | Only that controller; APST timeout tiers unchanged; the excluded state never returns until the file value or rule is removed |
| `nvme.quirks=...:no_deepest_ps` | Delete `/etc/modprobe.d/nvme-quirks.conf`, `update-initramfs -u`, reboot | That model always loses `state == npss`; other states stay |
| Firmware update / reseat (hardware rows) | Nothing to undo in software | — |

What to do with the aftermath of a `-19` drop:

- **EXT4 that was remounted read-only** (`EXT4-fs (dm-1): Remounting filesystem read-only` in the 88604 log): check `mount | grep ' ro,'`, reboot, then run `e2fsck -f` on the unmounted device or `fsck.ext4 -n` first for a read-only pass. Data written in the last seconds before the reset was lost or went to the journal; the journal replay on mount is normally enough, but a full check is the honest step after `lost sync page write` lines.
- **ZFS**: after the drive is back, `zpool status` shows whether any vdev is `DEGRADED` or `FAULTED` and lists checksum errors; `zpool clear <pool>` resets the counters once you have read them, then `zpool scrub <pool>` to verify. A mirror or RAIDZ that lost one drive during the drop is fine; a single-disk pool with I/O errors is a restore-from-backup conversation.
- **If the drive never comes back** (`Disabling device after reset failure: -19` on every reset, absent in BIOS): stop rebooting the host and try a cold power cycle — unplug the power cable for 30 seconds so the M.2 slot's rail genuinely drops — then reseat the drive and try another slot. A controller that does not answer `CSTS` even when freshly powered is hardware.
- **Do not "fix" it with `nvme set-feature -f 0x0c -v 0`.** The driver re-programs Feature 0x0C on every reset and resume from `ps_max_latency_us`, and a raw `set-feature` leaves the kernel's cached value out of sync. The supported levers are the tolerance file, the module parameters and the quirk parameter.

![Isometric illustration of a thin silver arrow looping back around a stack of server blocks toward a backup case, with one amber block being lifted out](/images/nvme-controller-is-down-csts-0xffffffff-apst-vs-link-5.jpg)

## Ten things that waste a week

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Treating the `Try "..."` line as a diagnosis | Pasting all three parameters at once | The hint prints for **any** all-ones `CSTS`; it is a checklist of three layers, not the cause |
| Reading `PCI_STATUS=0x10` as an error code | "PCI status 0x10 means a dead link" | `0x10` is `PCI_STATUS_CAP_LIST`, a static capability-list bit; it proves config space answered while MMIO did not. `0xffff` is the one where config space is also gone |
| Going by the `-19` line alone | `Removing after probe failure status: -19` (≤6.1) vs `Disabling device after reset failure: -19` (6.2+) | Same `-ENODEV` from the same failed reset; the wording changed in commit `c7c16c5b1967`. Not a filesystem or driver bug |
| Reading the drop as APST because the log says "faulty power saving mode" | `APSTE: Disabled` in `get-feature`, drops continue | If APST was already off, the hint was noise; the cause is row 2, 3, 4 or 5 — check AER, T1/T2 and D3cold lines |
| Setting the tolerance to a round 15000 | Deepest state still targeted (`ITPS: 4` still appears) | The gate is `exlat > tolerance`; a state with exlat 15000 passes "greater than 15000" being false. Use `exlat − 1` from `nvme id-ctrl -H` |
| Setting a tolerance below every non-operational state | Drive never sleeps; `APST enabled but no non-operational states are available` in debug log | APST still "enabled" but with no target — functionally the same as turning APST off, without the log line you expected |
| Writing `/sys/class/nvme/nvme0/device/power/pm_qos_latency_tolerance_us` | `No such file or directory` or a PCI device power dir | `device` is the parent PCI function; the NVMe attribute is on the `nvme0` controller device (`/sys/class/nvme/nvme0/power/…`) |
| Using `pcie_aspm=off` and then expecting `pcie_aspm.policy=performance` to work | `-EPERM` on write; `link/` attributes missing | `off` disables OS management and leaves firmware's configuration untouched; use the policy parameter instead |
| Editing `/etc/default/grub` on a ZFS-on-root Proxmox host | `update-grub` succeeds, nothing changes | The command line is `/etc/kernel/cmdline` and `proxmox-boot-tool refresh` |
| Calling it fixed after one clean day | `journalctl` clean since the reboot | The failure interval is days to years; check the APST table and the counters instead of uptime |

## FAQ

**Does `nvme_core.default_ps_max_latency_us=0` actually fix `controller is down; will reset: CSTS=0xffffffff`?**
Only when the drop was an APST wakeup failure. The flag sets each controller's PM QoS latency tolerance to 0 at `nvme_add_ctrl()`, which makes `nvme_configure_apst()` send Set Features 0x0C with `APSTE=0`. It does not touch PCIe ASPM, port D3 or firmware, and the hint is printed for every all-ones `CSTS` read. The unix.stackexchange 736179 reporter put it on two Proxmox servers with six Seagate FireCuda 530 drives, confirmed `APSTE: Disabled`, and the drives still dropped — now with `nvme0: Admin Cmd(0x6), I/O Error (sct 0x3 / sc 0x71)`. Proxmox thread 158316 added the flag plus `pcie_aspm=off`, disabled ASPM in BIOS and moved to kernel 6.11, and four Intel DC-P4510 drives still dropped until `power/control=on` and `d3cold_allowed=0` were set. If `APSTE` is already `Disabled` and the line returns, the cause is elsewhere in the decision table.

**How do I tell whether heat caused the drop instead of APST?**
`smartctl -a /dev/nvme0` shows the temperature and the optional `Thermal Management T1 Trans Count` and `T2` lines. A drive that throttled has a non-zero count; a drive that only slept shows zeros. In Proxmox thread 163503 the FireCuda 520 that dropped during a backup on `pve-manager/9.2.3` / kernel `7.0.12-1-pve` reported `Thermal Management T1 Trans Count : 11` and `T1 Total Time : 713` with `T2 : 0`, ran ~57 °C idle against its twin's 50 °C at 29 °C ambient, and heat sinks reduced the backup temperature rise from 5–10 °C to 1–2 °C. Also look at what was running: drops during `fio`, `zpool scrub` or backup point to heat or a power rail; an APST failure needs an idle gap long enough to enter a non-operational state (100 ms or 2000 ms idle timeout in the kernel table) before the next I/O arrives.

**Is setting `pm_qos_latency_tolerance_us` to 15000 the same as cutting the deepest power state?**
Not necessarily. `nvme_configure_apst()` compares the tolerance only against each state's `exlat`, and compares `enlat + exlat` against the fixed 15000 / 100000 µs tiers to choose the 100 ms or 2000 ms idle timeout. A state with `exlat 15000` still passes at a tolerance of 15000 — the Kingston A2000 commit lists ps 3 (`enlat:2000 exlat:2000`) and ps 4 (`enlat:15000 exlat:15000`). Set the tolerance to one microsecond below the deepest state's `exlat` (14999 there) and confirm with `nvme get-feature -f 0x0c -H` that no entry targets it. On kernel 7.0+, `options nvme quirks=VID:DID:no_deepest_ps` does the same inside the driver.

## Sources

- Linux kernel, `drivers/nvme/host/pci.c` at `master` (and the same `nvme_warn_reset()` / `nvme_should_reset()` / `nvme_timeout()` in `v6.1`–`v7.4-rc7`): https://github.com/torvalds/linux/blob/master/drivers/nvme/host/pci.c
- Linux kernel, `drivers/nvme/host/core.c` (`default_ps_max_latency_us`, `apst_*` parameters, `nvme_configure_apst()`, `nvme_set_latency_tolerance()`, `nvme_add_ctrl()`): https://github.com/torvalds/linux/blob/master/drivers/nvme/host/core.c
- Linux kernel, `drivers/pci/pcie/aspm.c` (`aspm_disabled`, `pcie_aspm_set_policy()`, `pcie_no_aspm()`) and `drivers/pci/pci.c` (`pci_bridge_d3_disable`, `pci_bridge_d3_possible()`): https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/tree/drivers/pci/pcie/aspm.c and https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/tree/drivers/pci/pci.c
- Kernel parameters reference (`pcie_aspm=`, `pcie_port_pm=`): https://docs.kernel.org/admin-guide/kernel-parameters.html
- PM Quality Of Service Interface documentation (active state latency tolerance, per-device requests): https://docs.kernel.org/power/pm_qos_interface.html
- sysfs ABI, `power/pm_qos_latency_tolerance_us` (`"any"`, `"auto"`, no effect on runtime suspend): https://www.kernel.org/doc/Documentation/ABI/testing/sysfs-devices-power
- Linux kernel, `drivers/base/power/sysfs.c` (`pm_qos_latency_tolerance_us_store`, `"auto"`/`"any"`) and `include/linux/pm_qos.h`: https://github.com/torvalds/linux/blob/master/drivers/base/power/sysfs.c
- Linux kernel, `include/linux/nvme.h` (`NVME_CSTS_CFS = 1 << 1`, `NVME_CSTS_NSSRO = 1 << 4`) and `include/uapi/linux/pci_regs.h` (`PCI_STATUS_CAP_LIST 0x10`): https://github.com/torvalds/linux/blob/master/include/linux/nvme.h
- Commit `c7c16c5b1967` — "nvme-pci: don't unbind the driver on reset failure" (November 2022; `Removing after probe failure` → `Disabling device after reset failure`): https://github.com/torvalds/linux/commit/c7c16c5b196772aba1d99c4c0b505fe99a6fbba8
- Commit `538e4a8c571e` — "nvme-pci: avoid the deepest sleep state on Kingston A2000 SSDs" (2021; A2000 power-state table, `NVME_QUIRK_NO_DEEPEST_PS`): https://github.com/torvalds/linux/commit/538e4a8c571efdf131834431e0c14808bcfb1004
- Commit `7bb8c40f5ad8` — "nvme: add support for dynamic quirk configuration via module parameter" (`nvme.quirks=VID:DID:quirk_names`, in v7.0+): https://github.com/torvalds/linux/commit/7bb8c40f5ad8
- Commit `b2e0423d6438` — "nvme-pci: wait for MMIO to come back after resume from suspend" (`nvme_pci_csts_readable()`, 7.4): https://github.com/torvalds/linux/commit/b2e0423d6438
- Proxmox forum thread 163503, page 4 — Seagate FireCuda 520 drop on `pve-manager/9.2.3` / kernel `7.0.12-1-pve`, `Thermal Management T1 Trans Count : 11`: https://forum.proxmox.com/threads/are-ssd-nvme-issues-resurfacing-with-the-latest-pve-kernel-upgrade.163503/page-4
- Proxmox forum thread 139072, page 4 — `APSTE: Disabled` check, `nvme_core.default_ps_max_latency_us=0 pcie_aspm=off`, Samsung vs WD ASPM behaviour, idle heat warning: https://forum.proxmox.com/threads/nvme-issue-unable-to-change-power-state-from-d3cold-to-d0-device-inaccessible.139072/page-4
- Proxmox forum thread 88604 — `Removing after probe failure status: -19`, `detected capacity change … to 0`, `EXT4-fs (dm-1): Remounting filesystem read-only`, `failed to set APST feature (-19)`: https://forum.proxmox.com/threads/proxmox-just-died-with-nvme-nvme0-controller-is-down-will-reset-csts-0xffffffff-pci_status-0x10.88604/
- Proxmox forum thread 158316 — four Intel DC-P4510 drives, `PCI_STATUS=0xffff`, `Unable to change power state from D3cold to D0`, flags did not help: https://forum.proxmox.com/threads/updating-proxmox-led-to-nvme-bug.158316/
- unix.stackexchange question 736179 — six Seagate FireCuda 530 drives on Proxmox kernel 5.19.17-1-pve; `RxErr` then `CSTS=0xffffffff` 31 s later; `APSTE: Disabled` but drops continued with `Admin Cmd(0x6), I/O Error (sct 0x3 / sc 0x71)`: https://unix.stackexchange.com/questions/736179/conflict-between-linux-kernel-and-nvme-drives-faulty-power-saving-mode-enabled
- linux-nvme, May 2022 — "[BUG][5.18rc5] nvme nvme0: controller is down; will reset: CSTS=0xffffffff" (Keith Busch: the max latency sets the deepest APST state the driver will request): http://lists.infradead.org/pipermail/linux-nvme/2022-May/031924.html
- linux-nvme, May 2018 — "Another NVMe failure, this time with AER info" (corrected errors ~30 s before the timeout at 12750.28 with `nvme_io_timeout` 30 s): https://lists.infradead.org/pipermail/linux-nvme/2018-May/017406.html
- nvme-cli `get-feature -f 0x0c -H` output format (`ITPT` / `ITPS` entries, `APSTE` line): https://github.com/damige/linux-nvme/issues/11
