---
title: 'i226-V on N100/N150 Mini PCs: "can''t disable ASPM; OS doesn''t have ASPM control" Is a Refused Workaround'
description: 'On i226-V mini PCs igc asks the PCI core to disable ASPM L1.2 and is refused when firmware withholds ASPM control. What the line proves and what fixes it.'
pubDate: 2026-12-16
updatedDate: 2026-12-16
category: "Hardware"
tags:
  - mini-pc
  - intel-i226-v
  - proxmox
  - aspm
  - networking
testedVersion: "Linux 6.12.y – 7.3 (igc, drivers/pci/pcie/aspm.c); Proxmox VE 9.0 – 9.3 (6.14.8-2 – 7.0 default, 7.3 optional)"
heroImage: "/images/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control.jpg"
heroImageAlt: "Isometric illustration of a small fanless mini PC with two 2.5 GbE ports, a glowing lane rising from one port to a gate that stays shut"
faq:
  - q: "Does adding pcie_aspm=off remove the 'can't disable ASPM; OS doesn't have ASPM control' warning, and does that mean it is fixed?"
    a: >-
      It removes the warning, but not by fixing anything. The kernel documentation for pcie_aspm=off says "Don't touch ASPM configuration at all. Leave any configuration done by firmware unchanged", and in aspm.c the parameter clears aspm_support_enabled, so pcie_aspm_init_link_state() returns before it ever builds a link_state for the root port. The igc call then fails with -EINVAL before reaching the warning, and the sysfs link attributes disappear because aspm_disabled hides them. The firmware's LnkCtl and L1SubCtl1 bits are exactly what they were. Judge the result from lspci -vv before and after, not from the warning.
  - q: "My board has an i225-V (8086:15F3) and the same freeze. Is the igc L1.2 fix going to cover it?"
    a: >-
      No. The call is guarded by igc_is_device_id_i226(), which in igc_base.c matches only I226-LM (0x125B), I226-V (0x125C), I226-K (0x3102) and I226-IT (0x125D). I225-V is 0x15F3 and never reaches it, and I226-LMvP (0x5503) and I226-BLANK_NVM (0x125F) are outside the switch as well. On i225-V boards the ASPM state is whatever the firmware programmed, so the only lever that changes the hardware is the BIOS setting, unless your board's firmware hands ASPM control to the OS, in which case pcie_aspm.policy=performance can program the link off.
  - q: "Will a newer kernel fix the i226-V hang, or do I have to update the NVM firmware?"
    a: >-
      These are separate axes and neither one covers the other. The kernel change that matters is not the igc L1.2 patch that ships in 6.16 and later — that request is refused on firmware-withheld-control boards in every release up to 7.3. It is the PCI core change "PCI/ASPM: Disable ASPM when driver requests it", committed in October 2026 for a release after 7.3, which honours pci_disable_link_state() even without ASPM control and logs "OS doesn't have ASPM control, disabling ASPM anyway". Updating NVM firmware does not clear ASPM either: Intel states that the NVM image for an onboard I226 is customised and distributed by the board vendor, and that it does not generally provide standalone packages for OEM-integrated I226-V parts.
draft: false
---

**Short answer:** That line is not cosmetic. The `igc` driver asks the PCI core to clear the I226's ASPM L1.2 substate at probe time, the platform never handed ASPM control to the OS, so the PCI core refuses the request and prints the warning. Every kernel up to 7.3 refuses it, which means the driver's mitigation is inert on exactly the boards that print the line, and the link keeps whatever ASPM state the firmware set. Before you paste `pcie_aspm=off` anywhere, know that the parameter is documented as "don't touch ASPM configuration at all" — it silences the warning without changing one bit of the hardware state.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if an onboard Intel <code>i226-V</code> (<code>8086:125C</code>) or <code>i226-IT</code>/<code>i226-LM</code> prints this warning at boot and the box carries sustained traffic — VM backups, an <code>iperf3</code> soak, a multi-gigabyte copy — and either hangs with the journal stopping mid-line or drops the link; if you run an <code>i225-V</code> (<code>8086:15F3</code>), because the I226 workaround never applies to it at all; or if you installed Proxmox VE with ZFS on root and edited <code>/etc/default/grub</code>, because that file is not read on a systemd-boot host. <strong>Also exposed, silently:</strong> anyone who added <code>pcie_aspm=off</code>, saw the warning disappear and called it fixed — the parameter stops the kernel from touching ASPM, it does not clear firmware state. <strong>Not this problem:</strong> a Realtek RTL8125/RTL8126 (<code>r8169</code>) or an I219 (<code>e1000e</code>) dropping out, a link that dies only when the box is idle (<code>igc: Failed to read reg 0xc030!</code>), and a 7.0-series kernel that resets the adapter on i225-V from the first minute. Each is a different row in the table below.</p>
</div>

**Verified against 2026-12-16:** `drivers/pci/pcie/aspm.c`, `drivers/acpi/pci_root.c` and `drivers/net/ethernet/intel/igc/{igc_main.c,igc_base.c,igc_ethtool.c}` at tags `v6.12.y`, `v6.15.y`, `v6.16`, `v6.17`, `v6.18`, `v6.19`, `v7.0`, `v7.1`, `v7.3` and `master`; the igc commits `0325143b59c6` and `1468c1f97cf3`; the PCI commit "PCI/ASPM: Disable ASPM when driver requests it"; `Documentation/admin-guide/kernel-parameters.txt`; pci.ids; the Proxmox VE Host Bootloader wiki and Roadmap; the netdev thread on the I226-V idle drop; IceWhale ZimaOS issue #635; Intel community replies on I226 NVM distribution; Proxmox forum threads 135266 and 185410.

## Read the line first: two different refusals look identical

The message is written in one place, `__pci_disable_link_state()` in `drivers/pci/pcie/aspm.c`, and only when `aspm_disabled` is set:

```c
/* kernels up to 7.3 */
static int __pci_disable_link_state(struct pci_dev *pdev, int state, bool locked)
{
	struct pcie_link_state *link = pcie_aspm_get_link(pdev);

	if (!link)
		return -EINVAL;
	...
	if (aspm_disabled) {
		pci_warn(pdev, "can't disable ASPM; OS doesn't have ASPM control\n");
		return -EPERM;
	}
```

So the line is the exact evidence of a refused request, not a hint. `aspm_disabled` is set by `pcie_no_aspm()`, and that function is reached from ACPI in two situations — both mean the platform, not Linux, owns this setting:

```text
acpi PNP0A08:00: _OSC: OS supports [ExtendedConfig ASPM ClockPM Segments MSI EDR HPX-Type3]
acpi PNP0A08:00: FADT indicates ASPM is unsupported, using BIOS configuration
igc 0000:03:00.0: can't disable ASPM; OS doesn't have ASPM control
igc 0000:04:00.0: can't disable ASPM; OS doesn't have ASPM control
```

That block is from IceWhale's ZimaOS issue #635, a ZimaCube with an N100: four hard freezes in 4.5 days on kernel 6.18.9, a pstore dump showing a hard lockup inside `pci_pme_list_scan` → `pci_check_pme_status` → `pci_conf1_read` spinning on the PCI config-space lock, and this boot log. `drivers/acpi/pci_root.c` writes the middle line when `_OSC` succeeds but the FADT carries `ACPI_FADT_NO_ASPM` — "We have ASPM control, but the FADT indicates that it's unsupported. Leave existing configuration intact and prevent the OS from touching it" — and it sets the same no-ASPM flag when `_OSC` itself fails. Either way the OS ends up with read-only knowledge of a link state it does not manage.

What the driver asked for is narrow and specific. In `igc_probe()`:

```c
/* Disable ASPM L1.2 on I226 devices to avoid packet loss */
if (igc_is_device_id_i226(hw))
	pci_disable_link_state(pdev, PCIE_LINK_STATE_L1_2);
```

The commit behind it, `0325143b59c6` ("igc: disable L1.2 PCI-E link substate to avoid performance issue"), explains the hardware reason in plain words: I226 parts advertise L1.2, "due to a hardware limitation, the exit latency from this low-power state is longer than the packet buffer can tolerate under high traffic conditions", and disabling the substate costs little because "the increased power draw between L1.1 and L1.2 is insignificant". The same call is repeated on resume and after an error recovery reset, because config space can be restored with the bit set again.

Put the two halves together and the line means: firmware kept the L1.2 enable bit and the OS's attempt to clear it was rejected.

![Isometric illustration of a small NIC chip connected by a glowing lane to a root port, with three concentric power rings around the lane and a closed gate at the far end](/images/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control-1.jpg)

## Match the string to the layer that owns it

Every row below is a different owner: firmware, PCI core, driver, or board design. The PCI IDs and message prefixes are what you sort on, because "network dropped" covers all six.

| What you see | Driver / PCI ID | What actually happened | What to do |
| :--- | :--- | :--- | :--- |
| `igc 0000:0X:00.0: can't disable ASPM; OS doesn't have ASPM control`, once per port per boot | `igc`, `8086:125C` (i226-V), `125B`, `125D`, `3102` | `_OSC`/FADT withheld ASPM control, so the PCI core refused `pci_disable_link_state(L1_2)`; firmware's L1/L1.2 state is unchanged | Change the firmware-owned state (BIOS ASPM + L1 substates), or run a kernel that honours the request. Do not read `pcie_aspm=off` as a fix |
| `NETDEV WATCHDOG: enp4s0 (igc): transmit queue 0 timed out` then `igc 0000:04:00.0 enp4s0: Reset adapter` | `igc`, any 2.5G part | TX ring stopped completing; the watchdog resets the adapter. Proxmox forum thread 135266 reported this on i226-V with no user-visible symptom | Read `ethtool -S` (`tx_timeout_count`, `tx_queue_N_restart`), then check L1SubCtl1 before blaming ASPM. The same thread's owner later reported the timeouts stopped after adding case cooling |
| `igc: Failed to read reg 0xc030!` and `igc 0000:09:00.0 eno1: PCIe link lost, device now detached` after idle | `igc`, i226-V on ASUS boards, several i225 too | A surprise link-state change the OS treats as device removal. The netdev reply from Intel's igc maintainer: "there's not much we can do within the driver to work around this issue" | Board firmware problem. The reporter states `pcie_aspm=off` did **not** solve this variant; `pcie_port_pm=off` and `pcie_aspm.policy=performance` were being tested |
| Adapter resets in a loop from the first minutes after boot, on any 7.0-series Proxmox kernel, `LnkCtl: ASPM Disabled` already | `igc`, `8086:15F3` (i225-V) | A driver-side regression in the 7.0 series, not ASPM. Proxmox forum 185410: broken on `7.0.2-4-pve` and `7.0.14-8-pve`, stable on `6.17.13-21-pve` | Pin `6.17.13-21-pve` with `proxmox-boot-tool kernel pin`, or move to a kernel where the reset loop is gone |
| Link flaps up/down under load with EEE negotiated | `igc`, old NVM | Energy-Efficient Ethernet interaction inside the NIC firmware; `igc` disables EEE for internal PHY parts but leaves it configurable | `ethtool --show-eee`, then `--set-eee <if> eee off`; a firmware fix needs the board vendor |
| Same freeze, warning, and reset counters on a Realtek `r8169` or an I219 `e1000e` board | `r8169` / `e1000e`, `10EC:8125`, `8086:15BC` etc. | A different driver with its own power-management bugs; nothing in this article applies | Sort with `lspci -nnk` first — this whole path is `igc` only |

The middle column matters more than the symptom column. A watchdog reset and a hard freeze can both end with "the box lost its network", but only the second and third rows above are PCIe link-management stories, and only the third is documented by the driver's own maintainer as unfixable inside the driver.

## The five commands that settle it

Run these on the affected host before changing anything. Each block ends with what its output actually proves.

```bash
# 1. Which controller, which driver, which PCI ID
lspci -nnk | grep -A3 -i "ethernet"
# Expect: "Intel Corporation Ethernet Controller I226-V [8086:125c]" + "Kernel driver in use: igc"
# If the driver line says e1000e or r8169, stop: different driver, different fix.
```

```bash
# 2. Who withheld ASPM, and did the driver ask anyway
dmesg | grep -iE "aspm|_OSC|FADT"
# "FADT indicates ASPM is unsupported, using BIOS configuration" -> firmware path
# "can't disable ASPM; OS doesn't have ASPM control"            -> the request was refused
# No igc line at all on 6.14: the driver had no L1.2 call in that kernel
```

```bash
# 3. The state that actually matters: what is enabled in the link right now
sudo lspci -vv -s 01:00.0 | grep -E "LnkCap|LnkCtl|L1SubCap|L1SubCtl1"
# LnkCtl "ASPM Disabled" + L1SubCtl1 "PCI-PM_L1.2- PCI-PM_L1.1- ASPM_L1.2- ASPM_L1.1-"
#   -> nothing to fix on the ASPM axis, look elsewhere (thermal, offloads, kernel)
# L1SubCtl1 with "ASPM_L1.2+" -> the substate the driver wanted to clear is still enabled
```

```bash
# 4. Did the OS ever have control? These attributes exist only if it did
ls /sys/bus/pci/devices/0000:01:00.0/link/ 2>/dev/null
cat /sys/module/pcie_aspm/parameters/policy
# Empty directory + policy write refused (-EPERM) = aspm_disabled, exactly the boards
# that print the warning. There is no runtime knob here to turn.
```

```bash
# 5. Is the NIC's own firmware old, and has the queue been timing out
sudo ethtool -i enp1s0
sudo ethtool -S enp1s0 | grep -E "tx_timeout|tx_queue_[0-9]+_restart"
# driver: igc / bus-info / firmware-version: 2017:888d  (first field = NVM version word)
# tx_timeout_count and a growing tx_queue_N_restart are the watchdog's own receipts
```

Step 3 is the one people skip. `LnkCap` tells you what the part supports, `LnkCtl` tells you what is enabled in the link control register, and `L1SubCtl1` tells you whether the L1.2 substate is on. If `L1SubCtl1` shows all four dashes, ASPM is not causing that particular hang no matter what the boot line says — a conclusion reached in ZimaOS #635 the same way, and the reason the maintainer's thread points at firmware rather than at a kernel parameter.

![Isometric illustration of three inspection stations on a clean floor: a chip being magnified, a card of tiny sliders, and a stack of thin status plates](/images/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control-2.jpg)

## Which kernel actually carries the mitigation

"Update your kernel" is not a fix here, because the code that would fix it exists in three different states depending on the version. The left column is what the source tree contains; the right column is what happens when firmware has withheld control.

| Kernel | igc calls `pci_disable_link_state(L1_2)` | Works at probe? | PCI core honours it without ASPM control? |
| :--- | :--- | :--- | :--- |
| 6.8 – 6.15 mainline tags | No call at all | — | — (nothing to refuse) |
| 6.12.y / 6.15.y stable | Yes (3 call sites, backported) | Yes | **No** — `-EPERM`, warning printed |
| 6.16 | Yes | **No** — ID check runs before `hw->device_id` is set, so it fails on init and only works after a suspend/resume | No |
| 6.17 – 7.3 | Yes | Yes (`1468c1f97cf3` moved the check after the ID is read) | **No** — same refusal, same warning |
| After 7.3 (`master`) | Yes | Yes | **Yes** — request honoured, log changes to `OS doesn't have ASPM control, disabling ASPM anyway` |

Two details in that table are the ones worth keeping. The first is the 6.16 ordering bug, described by its own commit message: "Device ID comparison in igc_is_device_id_i226 is performed before the ID is set, resulting in always failing check on init" — before the fix, L1.2 "is not disabled on init" but "is properly disabled after suspend-resume cycle". The commit's test note also gives the scale of the problem on a 1G link: without L1.2 disabled the throughput "would be no more than ~200 mbit/s", with it disabled "the speed would reach 1 gbit/s".

The second is that the refusal survived every release through 7.3. The change that ends it is a PCI core commit, not an igc commit, committed on 2026-10-15: "PCI/ASPM: Disable ASPM when driver requests it". Its own comment states the reasoning and the trade-off:

```text
Therefore, honor ASPM disable requests even when OS does not have
ASPM control. Plain disable for ASPM is assumed to be slightly
safer than fully managing it.
```

On that kernel the boot line becomes `OS doesn't have ASPM control, disabling ASPM anyway`, and the I226's L1.2 bit is cleared even though the FADT said the OS is not in charge. As of this check no tagged release contains it, so treat it as "the next kernel series", and verify with the message text rather than with a version number someone quoted.

Proxmox VE users get one more column, because the kernel behind each point release is fixed by Proxmox, not by Debian:

| Proxmox VE | Released | Default kernel | What that means for this warning |
| :--- | :--- | :--- | :--- |
| 9.0 | 2025-08-05 | 6.14.8-2 | No igc L1.2 call: no warning, and no mitigation either |
| 9.1 | 2025-11-19 | 6.17.2-1 | Warning appears where firmware withholds control; mitigation present but refused |
| 9.2 | 2026-05-21 | 7.0 series | Same refusal; separately, i225-V reset loops are reported on 7.0 kernels with ASPM already off |
| 9.3 | 2026-11-25 | 7.0 default, 7.3 optional | Same refusal on both; 7.3 is the newest igc the distribution ships |

![Isometric illustration of four rising stone platforms of increasing height, each holding a small gate in a different position, with one lane running across them](/images/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control-3.jpg)

## The three levers, and what each one really changes

### BIOS: the only lever that changes firmware-owned state

If the FADT or `_OSC` says the OS is not in charge, then by definition only the firmware can change the L1/L1.2 configuration. On boards that expose it, the setting hides under names like `PCIe ASPM`, `DMI ASPM`, `PEG ASPM`, `ASPM L1 Substates` on the root port that carries the NIC, or a global `L1 Substates` switch. The verification is not the absence of a warning in `dmesg` — it is `LnkCtl` and `L1SubCtl1` in `lspci -vv`, before and after.

Intel's own maintainer reply on the netdev thread is the honest end of this road for the idle-drop variant: the behaviour "appears to stem from an unexpected PCIe link state change, which the OS interprets as a surprise removal of the device", and the recommendation is to reach out to the board vendor. That is also why "disable ASPM in the BIOS" is not a universal answer — on boards built without the option, or built with the substate held inside the device's own L1 PM capability, the visible switch may not exist.

### `pcie_aspm.policy=performance`: a real write, but only where the OS is in charge

The policy module parameter has four values (`default`, `performance`, `powersave`, `powersupersave`), and `performance` is not cosmetic:

```c
case POLICY_PERFORMANCE:
	/* Disable ASPM and Clock PM */
	return 0;
```

Returning 0 means the kernel programs the link with no ASPM states enabled, which clears L1 and, through `pcie_config_aspm_l1ss()`, the L1 substates it manages. It only exists where the kernel manages the link. `pcie_aspm_set_policy()` starts with `if (aspm_disabled) return -EPERM;`, so on the boards that print our warning the knob is dead, and the sysfs `link/` attributes are hidden for the same reason. If your board's BIOS hands ASPM control to the OS, this is the cleanest lever: it scopes the change to links the kernel owns and survives without a reboot.

### `pcie_aspm=off`: "don't touch", not "turn off"

This is where most guides and the kernel documentation disagree. The documentation is unambiguous:

```text
pcie_aspm=  [PCIE] Forcibly enable or ignore PCIe Active State Power Management.
	off	Don't touch ASPM configuration at all.  Leave any
		configuration done by firmware unchanged.
```

The code matches the documentation. The parameter sets `aspm_disabled` and clears `aspm_support_enabled`; `pcie_aspm_init_link_state()` then returns immediately, no `link_state` is allocated for the root port, and `pci_disable_link_state()` fails with `-EINVAL` at the first check — silently, before the warning. So on a board that printed the warning five seconds ago, adding this parameter produces two effects: the warning vanishes, and the sysfs `link/` directory vanishes with it. The hardware state is untouched. The function that clears the flag carries the same admission in its own comment: "Disabling ASPM is intended to prevent the kernel from modifying existing hardware state, not to clear existing state."

`pcie_aspm=off` is still the right call in one situation: a board where the kernel *does* manage ASPM and enabled L1 or L1.2 itself, which is precisely the case where the driver's own request would have succeeded. It is the wrong call as a confirmation step, because it removes the evidence you would use to check.

### `intel_idle.max_cstate=1`: not a network fix

It appears in almost every recipe next to `pcie_aspm=off`. The documentation describes it as exactly what it is: `0` disables `intel_idle` and falls back to `acpi_idle`, `1 to 9` "specify maximum depth of C-state". It caps CPU idle depth. It has nothing to do with the NIC, and it costs idle power on a box that exists to sit idle. Keep it only if you have separately diagnosed a CPU idle-state hang, and test removal under load.

![Isometric illustration of three separate control panels on a wall, one with a sealed cover, one with a dial, and one switched off, each with a different lane behind it](/images/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control-4.jpg)

## Applying it on Proxmox VE, on both bootloaders

Proxmox installs one of two bootloaders depending on the disk layout, and the wrong file costs an hour of confusion: "For EFI Systems installed with ZFS as the root filesystem systemd-boot is used, unless Secure Boot is enabled. All other deployments use the standard GRUB bootloader." A ZFS-on-root mini PC, which is the common homelab default, therefore reads neither `/etc/default/grub` nor `update-grub`.

```bash
# 0. Which one is this host actually using
proxmox-boot-tool status          # lists ESPs and the bootloader in use
[ -d /sys/firmware/efi ] && echo UEFI || echo legacy
```

```bash
# 1a. systemd-boot host: append to the existing single line, do not replace it
cat /etc/kernel/cmdline           # keep root=ZFS=... boot=zfs
cp /etc/kernel/cmdline /root/cmdline.bak
# add the parameters you chose at the end of the same line, then:
proxmox-boot-tool refresh
```

```bash
# 1b. GRUB host: add to GRUB_CMDLINE_LINUX_DEFAULT
cp /etc/default/grub /root/grub.bak
# e.g. GRUB_CMDLINE_LINUX_DEFAULT="quiet pcie_aspm.policy=performance"
update-grub
```

```bash
# 2. Verify after reboot: the parameters, and the link state that matters
cat /proc/cmdline
dmesg | grep -iE "aspm|_OSC|FADT"
sudo lspci -vv -s 01:00.0 | grep -E "LnkCtl|L1SubCtl1"
# "PCIe ASPM is disabled" in dmesg means pcie_aspm=off took effect - read step 3 of
# the diagnostic section again before treating that as a fix.
```

Rollback is the same edit in reverse: restore `/root/cmdline.bak` and `proxmox-boot-tool refresh`, or `/root/grub.bak` and `update-grub`, then reboot and confirm `/proc/cmdline` no longer carries the parameter. Nothing here is destructive, but a malformed `/etc/kernel/cmdline` is: it is copied verbatim into every `loader/entries/proxmox-*.conf`, so a missing `root=` line turns the next boot into a rescue session. Keeping the backup file next to the original is cheaper than rebuilding the ESP.

If you need to test a different kernel rather than a different parameter, pin it instead of removing packages — `proxmox-boot-tool kernel pin 6.17.13-21-pve` is the documented equivalent on systems using `proxmox-boot-tool`, and it is reversible with `proxmox-boot-tool kernel unpin`. For the bootloader mechanics beyond the command line, the [zpool upgrade / GRUB rescue walkthrough](/blog/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue/) covers why a GRUB-booted rpool behaves differently from a systemd-boot one, and the [LXC permission-denied post](/blog/proxmox-lxc-docker-permission-denied/) shows the same discipline applied to a container problem: identify the string, then pick the layer.

![Isometric illustration of two parallel paths from a single motherboard to one kernel block, one path over a wide grey slab and one over a small chip with a glowing edge](/images/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control-5.jpg)

## The firmware axis: what an NVM update does and does not fix

The NIC's own firmware is a real axis with real fixes, and it is also where the "just update the firmware" advice collapses for onboard parts.

```bash
# What is actually on the controller
sudo ethtool -i enp1s0
# firmware-version: 2017:888d   <- two hex fields
# The driver formats them as "%x:%x" from the NVM version word and the PHY firmware,
# so the first field is the NVM version with the decimal dropped: 2017 = 2.17, 2032 = 2.32.
```

Intel's support replies describe a target and a distribution problem at the same time. On constant I226-V disconnects: "Its recommended for all affected users to work with motherboard vendors to update NVM version to 2.22 (and beyond)". On where the image comes from: "The NVM (firmware) can only be obtained from the respective OEM as they will have certain customization that works with their product", and as recently as August 2026: "for onboard (LOM) Intel Ethernet controllers integrated into a motherboard, the NVM image is typically customized, validated, and distributed by the motherboard or system manufacturer rather than by Intel directly. As a result, Intel does not generally provide standalone NVM update packages for OEM-integrated I226-V implementations."

| | NVM update | BIOS ASPM / L1 substates | Kernel parameter | Kernel fix after 7.3 |
| :--- | :--- | :--- | :--- | :--- |
| Fixes the ASPM refusual at boot | No | Yes | Only by hiding it | Yes |
| Clears firmware-set L1.2 | No | Yes, if the board exposes it | No (`off` = don't touch) | Yes, per device |
| Fixes enumeration after power cycle, EEE link flaps | Yes, where a newer image exists | No | No | No |
| Available to a homelab owner | Usually not: OEM only | Depends on the BIOS | Yes | Yes, when released |

Two practical notes before anyone flashes anything. First, the images that circulate (i225-V 1.89, i226-V 2.32 and the FreeBSD port's variants) come from vendor packages or unofficial mirrors; FreeBSD's own packaging of them says the combined configuration "is not supplied, approved, or supported by Intel", which is a fair description of the whole situation. Second, an interrupted or mismatched flash can leave the controller unusable, so it needs stable power and physical access — and it will not clear the ASPM state, because ASPM is not stored in the NVM image.

![Isometric illustration of a small square firmware chip and a separate lane with a gate, connected by a dashed line that stops before the gate](/images/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control-6.jpg)

## Ten things that waste a week

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Reading "warning gone" as "fixed" after `pcie_aspm=off` | `dmesg` clean, freeze returns days later | The parameter stops the kernel touching ASPM; it does not clear firmware state |
| Adding `pcie_aspm=off` to a board where the OS had control | Link state changes, so it may genuinely help | Same parameter, opposite meaning; check `link/` existence first |
| Editing `/etc/default/grub` on a ZFS-on-root UEFI host | `update-grub` runs without error, nothing changes | systemd-boot hosts read `/etc/kernel/cmdline`; `proxmox-boot-tool status` says which |
| Replacing `/etc/kernel/cmdline` instead of appending | Next boot fails to find root | The whole file becomes the `options` line for every entry |
| Expecting the igc fix to cover i225-V | Warning or hang on `8086:15F3` | `igc_is_device_id_i226()` matches four I226 IDs only |
| Testing on 6.16 and concluding the fix is broken | L1.2 only cleared after a suspend/resume | ID check ran before the ID was set; fixed in 6.17 |
| Treating `intel_idle.max_cstate=1` as the network fix | Stable for a while, then not | It caps CPU C-state depth, which is unrelated to the link |
| Blaming ASPM when `L1SubCtl1` shows all dashes | Watchdog resets with ASPM already off | Then it is a driver or board issue — the 7.0-series i225-V thread is exactly this |
| Assuming a hard freeze must be the NIC | Journal stops mid-line, no panic | ZimaOS #635 traced its lockup to PCI config-space access, and a Proxmox thread's i226-V timeouts stopped after a fan was added |
| Quoting 40 hours of uptime as proof | `journalctl` clean for two days | The failure mode is described in days, not hours; verify `tx_timeout_count` stays at zero for a week |

## FAQ

**Does `pcie_aspm.policy=performance` work at runtime, or does it need a reboot?**
It applies at runtime, without a reboot, because `pcie_aspm_set_policy()` walks every known link and reprograms it. It needs the OS to own ASPM control: when `aspm_disabled` is set, the write fails with `-EPERM`, and the sysfs `link/` attributes are not even published. Set it with `echo performance > /sys/module/pcie_aspm/parameters/policy` to test, then make it persistent through the bootloader path for your host.

**Can I set the L1.2 bit by hand if the driver's request is refused?**
The bit lives in the device's own PCIe L1 PM Substates capability, which is why the kernel-side attempt is a config-space write and why a refused request leaves it set. Hand-editing config space with `setpci` is not a supported path: the offsets differ between capability layouts, the write is not tracked by the ASPM service driver, and it is lost on resume or reset — which is exactly the failure mode `1468c1f97cf3` had to fix in the driver. Prefer the BIOS setting or a kernel that honours the request.

**The warning disappeared after a kernel upgrade but the freezes continue. What changed?**
Check `uname -r` against the table above. If you moved from 6.14 to something newer, the line can appear for the first time because the driver only gained the call in 6.16 and in the stable backports; if you moved to a kernel where the request is honoured, the message becomes `OS doesn't have ASPM control, disabling ASPM anyway`. In both cases the deciding evidence is `L1SubCtl1` in `lspci -vv`, not the wording of the warning.

## Sources

- Linux kernel, `drivers/pci/pcie/aspm.c` at `v7.3`: https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/tree/drivers/pci/pcie/aspm.c?h=v7.3
- Linux kernel, `drivers/acpi/pci_root.c` at `v7.3`: https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/tree/drivers/acpi/pci_root.c?h=v7.3
- Linux kernel, `drivers/net/ethernet/intel/igc/igc_main.c` and `igc_base.c` at `v7.3`: https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/tree/drivers/net/ethernet/intel/igc?h=v7.3
- Kernel parameters reference (`pcie_aspm=`, `intel_idle.max_cstate=`): https://docs.kernel.org/admin-guide/kernel-parameters.html
- netdev thread, "igc: ASPM causes I226-V NIC to drop after idle" (September 2025): https://lists.openwall.net/netdev/2025/09/07/41
- IceWhale ZimaOS issue #635, N100 hard lockups with `pci_pme_list_scan` pstore dump: https://github.com/IceWhaleTech/ZimaOS/issues/635
- Proxmox VE Host Bootloader (GRUB vs systemd-boot, kernel command line): https://pve.proxmox.com/wiki/Host_Bootloader
- Proxmox VE Roadmap (kernel per release): https://pve.proxmox.com/wiki/Roadmap
- Intel Community, I226-V NVM distribution and NVM 2.22 guidance: https://community.intel.com/t/intel-i226-v-constant-id27-disconnects/124146 and https://community.intel.com/t/where-can-i-download-i226-v-nvm-and-flash-update-tool-and-image/131785
- Proxmox forum, i226-V `NETDEV WATCHDOG` resets (thread 135266) and i225-V reset loop on 7.0 kernels (thread 185410): https://forum.proxmox.com/threads/netdev-watchdog-enp4s0-igc-transmit-queue-0-timed-out-intel-i226-v.135266/ and https://forum.proxmox.com/threads/intel-i225-v-igc-netdev-watchdog-reset-loop-on-7-0-kernels-stable-on-6-17.185410/
