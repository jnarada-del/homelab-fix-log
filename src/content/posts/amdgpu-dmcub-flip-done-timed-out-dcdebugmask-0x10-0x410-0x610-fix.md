---
title: 'AMDGPU DMCUB Error & flip_done timed out: Why dcdebugmask=0x10 Fails (Use 0x410 or 0x610)'
description: 'amdgpu.dcdebugmask=0x10 leaves Panel Replay enabled, so DMCUB errors and flip_done timeouts return. Set 0x410 or 0x610 and check the decimal value in sysfs.'
pubDate: 2026-12-26
updatedDate: 2026-12-26
category: "Hardware"
tags:
  - amdgpu
  - ryzen
  - linux-kernel
  - dmcub
  - panel-replay
testedVersion: "Linux 6.12 – 7.0 (DCN 3.1 / 3.1.4 / 3.5; Radeon 760M/780M, Ryzen 7040/8040/AI)"
heroImage: "/images/amdgpu-dmcub-flip-done-timed-out-dcdebugmask-0x10-0x410-0x610-fix.jpg"
heroImageAlt: "Isometric illustration of a brushed silver laptop on a white plinth with a translucent glass display, where a glass pipe carrying mint cubes from the APU is blocked by a frosted amber ring while a second glass pipe stays open"
faq:
  - q: "Why does amdgpu.dcdebugmask=0x10 not stop DMCUB errors and flip_done timed out?"
    a: >-
      Because 0x10 is DC_DISABLE_PSR, and in drivers/gpu/drm/amd/include/amd_shared.h it disables Panel Self Refresh v1 and PSR-SU only. Panel Replay is a separate bit, DC_DISABLE_REPLAY = 0x400, and amdgpu enables it independently in amdgpu_dm.c (amdgpu_dc_debug_mask & DC_DISABLE_REPLAY). The same function then disables PSR again whenever Panel Replay can be enabled for the panel: "Disable PSR if Replay can be enabled" sets psr_feature_enabled = false when amdgpu_dm_set_replay_caps() succeeds. On a laptop whose eDP panel negotiates Panel Replay, 0x10 changes nothing on the active path, so the DMCUB error and flip_done timeout continue. Use one combined value: 0x410 (1024 + 16 = 1040) or 0x610 (1024 + 512 + 16 = 1552).
  - q: "Should I use amdgpu.dcdebugmask=0x410, 0x610, or 0x400, and does amdgpu.psr=0 work?"
    a: >-
      amdgpu.psr does not exist: amdgpu_drv.c registers dcdebugmask, dcfeaturemask and abmlevel and no psr parameter, so amdgpu.psr=0 is ignored and changes nothing. 0x400 disables Panel Replay only and lets the panel fall back to classic PSR, which is the smallest change and is what Framework, omarchy and CachyOS reporters confirmed on 7.2.15 and 7.3.x in November 2026. 0x410 adds PSR v1 and PSR-SU off and is the value Framework's knowledge base and Arch-based guides recommend; 0x610 sets 0x400 | 0x200 | 0x10 explicitly, is the value that eliminated freezes over two weeks on a ThinkBook 16 G8 AHP (Ubuntu Discourse 92036) and is what Framework's Ryzen AI 300 Linux guide sets with grubby. Start at 0x400 if you want PSR kept; move to 0x410, then 0x610, if flicker or a stuck panel remains. Verify with cat /sys/module/amdgpu/parameters/dcdebugmask: 1024, 1040 or 1552.
  - q: "Does upgrading the kernel fix it, and is the dcdebugmask workaround still needed in 2026?"
    a: >-
      Partly. The most common cause of flip_done timed out was fixed by commit 8382cd234981 ("drm/amd/display: consolidate DCN vblank/flip handling onto vupdate_no_lock"), which routes vblank and page-flip completion onto the unmaskable VUPDATE_NO_LOCK interrupt on DCN instead of VSTARTUP/GRPH_PFLIP that Dynamic Power Gating, Global Sync Lock or MALL can mask. AMD's note quoted on the Manjaro forum says the fix landed in 6.18.44, 7.1.8 and 7.2-rc7 (August 2026), and drm/amd#4141 was closed on 2026-08-12. But Panel Replay entry/exit stalls are a separate failure: reporters still hit a frozen eDP panel with replay_state 48 on linux-omarchy 7.2.15 and on 7.3.1/7.3.4/7.3.5 in November 2026, fixed by dcdebugmask=0x400. Update the kernel first, then apply the mask if replay_capability shows Driver support: yes and the freeze persists.
sources:
  - title: "torvalds/linux — drivers/gpu/drm/amd/include/amd_shared.h (master a79543c10b20, fetched 2026-12-26; enum DC_DEBUG_MASK at line 300: DC_DISABLE_PSR = 0x10 line 324, DC_DISABLE_PSR_SU = 0x200 line 351, DC_DISABLE_REPLAY = 0x400 line 356, DC_DISABLE_IPS = 0x800 line 365)"
    url: "https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/amd/include/amd_shared.h"
  - title: "torvalds/linux — drivers/gpu/drm/amd/amdgpu/amdgpu_drv.c (DOC: dcdebugmask, lines 882–886: module_param_named(dcdebugmask, amdgpu_dc_debug_mask, uint, 0444); no psr parameter)"
    url: "https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/amd/amdgpu/amdgpu_drv.c"
  - title: "torvalds/linux — drivers/gpu/drm/amd/display/amdgpu_dm/amdgpu_dm.c (PSR gate line 2609, Replay gate line 2634, \"Disable PSR if Replay can be enabled\" lines 2728–2731)"
    url: "https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/amd/display/amdgpu_dm/amdgpu_dm.c"
  - title: "torvalds/linux — amdgpu_dm_debugfs.c (replay_capability lines 964–1014, psr_capability lines 1016–1055, debugfs entries lines 3792–3799, disallow_edp_enter_replay lines 3310–3360)"
    url: "https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/amd/display/amdgpu_dm/amdgpu_dm_debugfs.c"
  - title: "Linux kernel documentation — amdgpu module parameters (dcfeaturemask, dcdebugmask, abmlevel listed; no psr parameter)"
    url: "https://docs.kernel.org/gpu/amdgpu/module-parameters.html"
  - title: "torvalds/linux — kernel/params.c (parse_args walks the command line left to right and calls parse_one for every assignment, so the last amdgpu.dcdebugmask wins)"
    url: "https://github.com/torvalds/linux/blob/master/kernel/params.c"
  - title: "torvalds/linux commit 8382cd234981 — drm/amd/display: consolidate DCN vblank/flip handling onto vupdate_no_lock (Leo Li, 2026-06-12; Fixes 9b47278cec98; Link work_items/3787 and 4141; cherry-picked from c87e6635d2db; in 6.18.44, 7.1.8, 7.2-rc7)"
    url: "https://github.com/torvalds/linux/commit/8382cd234981ae36299bb66a10bac2cd8ff1b99d"
  - title: "Red Hat Bugzilla #2359116 — wayland freeze with amdgpu crash on journald (7840U/780M, opened 2025-04-11, closed EOL 2026-06-08; comment 27 dated 2026-02-06 reports recurrence on 6.18.8-200.fc43 with 0x10 re-enabled)"
    url: "https://bugzilla.redhat.com/show_bug.cgi?id=2359116"
  - title: "Ubuntu Discourse 92036 — Random freezes on AMD Radeon 780M (DCN 3.14) resolved by disabling PSR/Panel Replay (amdgpu.dcdebugmask=0x610), ThinkBook 16 G8 AHP, 2026-11-15 to 2026-11-26"
    url: "https://discourse.ubuntu.com/t/random-freezes-on-amd-radeon-780m-dcn-3-14-resolved-by-disabling-psr-panel-replay-amdgpu-dcdebugmask-0x610/92036"
  - title: "pop-os/pop#3987 — AMD Phoenix3 DMUB firmware 0x08004D00 crash on COSMIC (kernel 6.17.9 and 6.18.7; dc_dmub_srv_log_diagnostic_data and flip_done timed out)"
    url: "https://github.com/pop-os/pop/issues/3987"
  - title: "Launchpad #2174441 — [Rembrandt/Radeon 660M] Hard freeze with DMCUB errors and flip_done timeouts, triggered by GNOME Night Light transition with PSR enabled (opened 2026-11-13; DCN 3.1.2 on kernel 7.0.0-43; 0x10 workaround)"
    url: "https://bugs.launchpad.net/bugs/2174441"
  - title: "Linux-Kernel Archive amd-gfx — [REGRESSION] Black screen after splash with Linux 7.0 on MSI Creator A16 AI+ (Tylor Pater, 2026-11-20; ProArt P16 Strix Point: replay_state 48 on 7.3.4/7.3.5, 0x400 fixes and falls back to PSR)"
    url: "https://lists.freedesktop.org/archives/amd-gfx/2026-November/158294.html"
  - title: "omacom/omarchy#20631 — ASUS Zenbook S16 UM5606GA (Ryzen AI 9 465 / 880M, DCN 3.5): eDP Panel Replay freezes the internal panel; replay_state 48; disallow_edp_enter_replay hot test; dcdebugmask=0x400 fixes it (2026-11-28)"
    url: "https://github.com/omacom/omarchy/issues/20631"
  - title: "CachyOS Forum — ASUS Zenbook S16 freezes since October 23 (kernel 7.3.1; replay_state 48; disallow_edp_enter_replay + chvt 1 recovers; options amdgpu dcdebugmask=0x400 in /etc/modprobe.d; 2026-11-04 to 2026-11-10)"
    url: "https://discuss.cachyos.org/t/asus-zenbook-s16-freezes-since-october-23/38688"
  - title: "Manjaro Forum — System freeze (amdgpu - flip_done timed out) after switch to kernel 6.12 (post 22, 2026-08-13, quotes AMD: \"The most common cause for page flip timeouts has been fixed in kernel 6.18.44, 7.1.8, and 7.2-rc7\")"
    url: "https://forum.manjaro.org/t/system-freeze-amdgpu-flip-done-timed-out-after-switch-to-kernel-6-12/176608"
  - title: "CachyOS/linux-cachyos#959 — Plasma login screen freezes on 7.1.6 due to amdgpu pageflip timeouts, LTS works (closed, fixed in 7.1.8)"
    url: "https://github.com/CachyOS/linux-cachyos/issues/959"
  - title: "Framework Knowledge Base — PSR Display Flicker Workaround for Linux (2026-07-14; dcdebugmask=0x410; trade-off: slightly higher idle power draw)"
    url: "https://knowledgebase.frame.work/en_us/psr-display-flicker-workaround-for-linux-SJTKb7VMl"
  - title: "Framework Community — Framework Laptop 16 primary monitor stops working after a while, post 8 by Mario Limonciello (AMD), 2025-09-24: 0x400 falls back to PSR, 0x610 turns off both"
    url: "https://community.frame.work/t/framework-laptop-16-primary-monitor-stops-working-after-a-while/75417/8"
  - title: "FrameworkComputer/linux-docs — framework13/Ryzen-AI-300-Series.md (grubby --update-kernel=ALL --args=\"amdgpu.dcdebugmask=0x610\")"
    url: "https://github.com/FrameworkComputer/linux-docs/blob/main/framework13/Ryzen-AI-300-Series.md"
  - title: "ArchWiki — AMDGPU, section \"Frozen or unresponsive display (flip_done timed out)\" (recommends amdgpu.dcdebugmask=0x10 or 0x12)"
    url: "https://wiki.archlinux.org/title/AMDGPU"
  - title: "Opinionated Omarchy (audited record) — Stop AMD laptop panel flicker or a frozen internal screen caused by Panel Replay (checked 2026-10-05; references drm/amd #5519, #5772, #3912, #5561 and #3344)"
    url: "https://techluddite.github.io/opinionated-omarchy/records/amdgpu-panel-replay-flicker-or-frozen-edp.html"
  - title: "Opinionated Omarchy (audited record) — Fix a frozen AMD display with 'flip_done timed out' in the log (re-audited 2026-09-11; notes drm/amd#4141 was closed 2026-08-12)"
    url: "https://techluddite.github.io/opinionated-omarchy/records/amdgpu-flip-done-timed-out.html"
  - title: "Proxmox VE Wiki — Host Bootloader (GRUB /etc/default/grub + update-grub; systemd-boot /etc/kernel/cmdline + proxmox-boot-tool refresh)"
    url: "https://pve.proxmox.com/wiki/Host_Bootloader"
draft: false
---

**Short answer:** On an AMD APU whose internal eDP panel negotiates Panel Replay, `amdgpu.dcdebugmask=0x10` cannot fix the freeze. `0x10` is `DC_DISABLE_PSR`, which disables PSR v1 and PSR-SU only; Panel Replay is a separate bit (`DC_DISABLE_REPLAY = 0x400`) in the same `enum DC_DEBUG_MASK`, and `amdgpu_dm.c` turns PSR off again whenever Replay can be enabled — so the panel keeps replaying its last frame and you keep getting `dc_dmub_srv_log_diagnostic_data: DMCUB error - collecting diagnostic data` and `flip_done timed out`. Set one combined value instead, `amdgpu.dcdebugmask=0x410` (PSR v1/PSR-SU + Panel Replay off) or `0x610` (PSR v1 + PSR-SU + Panel Replay off), and confirm that `/sys/module/amdgpu/parameters/dcdebugmask` reads **1040** or **1552** after the reboot. Check the kernel first, though: the most common cause of `flip_done timed out` — masked vblank/page-flip interrupts on DCN — was fixed by commit `8382cd234981` in **6.18.44, 7.1.8 and 7.2-rc7** (August 2026), while Panel Replay stalls were still being reported on 7.2.15 and 7.3.x in November 2026.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are on this page</strong> if the internal eDP panel of a Ryzen 7040/8040/AI 300 laptop (Radeon 760M/780M/880M; DCN 3.1.4 or 3.5, or any DCN in amdgpu's Replay list) freezes on the last frame at the greeter, after resume or while the screen sits idle; if <code>/sys/kernel/debug/dri/*/eDP-*/replay_capability</code> prints <code>Sink support: yes</code>, <code>Driver support: yes</code> and <code>Config support: yes</code> while <code>replay_state</code> reads <code>48</code> and <code>psr_state</code> reads <code>0</code>; if the journal shows <code>DMCUB error - collecting diagnostic data</code> and <code>[CRTC:80:crtc-0] flip_done timed out</code> (also seen as <code>crtc-0</code> at <code>CRTC:79</code> and as <code>[CRTC:83:crtc-1]</code>); or if you already carry <code>amdgpu.dcdebugmask=0x10</code> (or were told <code>amdgpu.psr=0</code>) and nothing changed. <strong>Not this problem:</strong> Rembrandt-era Radeon 660M/680M (DCN 3.1.2/3.1.3) and DCN 4.0.1, where <code>amdgpu_dm.c</code> does not enable Panel Replay by default — there <code>0x10</code> is the correct bit (Launchpad #2174441, November 2026); Intel iGPUs and AMD dGPUs; and any freeze that continues with <code>replay_state</code> at <code>0</code>. An external DP/HDMI monitor that keeps refreshing while the laptop panel is stuck is the usual sign that the panel, not the GPU, stopped receiving frames.</p>
</div>

**Verified against 2026-12-26:** `torvalds/linux` master `a79543c10b20` (file `amd_shared.h` last changed by commit `5092fbd745ae`, 2026-11-24): `enum DC_DEBUG_MASK` at line 300, `DC_DISABLE_PSR = 0x10` (line 324), `DC_DISABLE_PSR_SU = 0x200` (line 351), `DC_DISABLE_REPLAY = 0x400` (line 356), `DC_DISABLE_IPS = 0x800` (line 365); `amdgpu_drv.c` lines 874–886 (`module_param_named(dcdebugmask, amdgpu_dc_debug_mask, uint, 0444)`, no `psr` parameter); `amdgpu_dm.c` lines 2505–2733 (PSR and Replay gates and "Disable PSR if Replay can be enabled"); `amdgpu_dm_psr.c`, `amdgpu_dm_replay.c`, `amdgpu_dm_debugfs.c` (debugfs handlers and entries); `kernel/params.c` `parse_args()`; Linux kernel documentation for amdgpu module parameters; commit `8382cd234981ae36299bb66a10bac2cd8ff1b99d`; Red Hat Bugzilla #2359116 (all 30 comments) and #2362696; Ubuntu Discourse 92036; pop-os/pop #3987; Launchpad #2174441; CachyOS/linux-cachyos #959; omacom/omarchy #20631; CachyOS Forum thread 38688; amd-gfx November 2026 threads; ArchWiki AMDGPU; Framework Knowledge Base and Framework Community post by Mario Limonciello (AMD); Proxmox VE Host Bootloader wiki; and two audited Opinionated Omarchy records. GitLab served a bot-verification page to this review, so drm/amd issues #4141, #5519, #5772, #3912, #5561 and #3344 were **not** opened directly here: their details come from the audited Omarchy records, Framework Community threads and Bugzilla comments that quote them, and are labelled as such below.

## Which row is you?

Five different situations produce "the screen dies on AMD". Match the exact string or the debugfs output first, then use only that row's value.

| What you see / parameter | Debugfs capability | Why the current flag fails | What to set (decimal verify) |
| :--- | :--- | :--- | :--- |
| Panel frozen on the last frame while SSH, audio and an external monitor keep working; or panel never repaints at the greeter / after undock / after resume; flicker on white content; `journalctl -k` may be **clean** or show `DMCUB error - collecting diagnostic data` + `flip_done timed out` | `replay_capability`: `Sink support: yes`, `Driver support: yes`, `Config support: yes`; `replay_state` = `48`; `psr_state` = `0`; `psr_capability`: `Driver support: no` | `amdgpu.dcdebugmask=0x10` only sets `DC_DISABLE_PSR`. `replay_feature_enabled` still becomes true at `amdgpu_dm.c:2634`, and lines 2728–2731 disable PSR whenever Replay works, so `0x10` never touches the path that is stalling | `amdgpu.dcdebugmask=0x410` → sysfs **1040** (Panel Replay + PSR v1/PSR-SU off), or `amdgpu.dcdebugmask=0x610` → sysfs **1552** (adds the explicit PSR-SU bit) |
| `DMCUB error - collecting diagnostic data` → `[CRTC:79:crtc-0] flip_done timed out` → `commit wait timed out` → `REG_WAIT timeout 1us * 100000 tries - mpc2_assert_idle_mpcc line:481`; sometimes then `No response msg_reg: 1a resp_reg: 0` / `Failed to disable gfxoff!` → `MES failed to respond to msg=RESET` → `AE_AML_LOOP_TIMEOUT` and a hard lock | `replay_capability`: `Sink support: no`, `Driver support: no`; `psr_capability`: `Sink support: yes [0x01]` (or `[0x03]`), `Driver support: yes` | `0x10` is the right bit on a classic-PSR panel; nothing is wrong with the flag itself. It fails when the value was never applied (`amdgpu.psr=0`, a duplicate entry, or a stale boot entry) | `amdgpu.dcdebugmask=0x10` → sysfs **16**; `0x410` → **1040** is equally fine here because `0x400` only blocks a Replay engine this panel does not use |
| `amdgpu.psr=0` on the kernel command line, debugfs unchanged, freezes continue | Replay still `Driver support: yes`; PSR still `Driver support: yes` | `amdgpu` registers no `psr` parameter — `amdgpu_drv.c` has only `dcfeaturemask`, `dcdebugmask`, `abmlevel` (plus unrelated parameters); `modinfo -p amdgpu` prints no `psr` line, so the kernel ignores the option | Remove `amdgpu.psr=0`; set one of `0x410` → **1040** or `0x610` → **1552** |
| Old `amdgpu.dcdebugmask=0x10` still in `/etc/default/grub` (or `/etc/kernel/cmdline`, a loader entry, or a Limine drop-in) and a second `amdgpu.dcdebugmask=0x400` appended after it | `replay_capability` still shows Replay active/`Config support: yes` | Both assignments write the same `uint` variable, and `parse_args()` in `kernel/params.c` walks the command line left to right, so the **last** occurrence wins. `cat /sys/module/amdgpu/parameters/dcdebugmask` shows `16` or `1024` instead of `1040` | Delete every old `amdgpu.dcdebugmask=…` and keep exactly one combined value: `0x410` → **1040** (or `0x610` → **1552**) |
| Kernel is already 6.18.44+ / 7.1.8+ / 7.2+, the generic `flip_done timed out` storm is gone, but the internal panel still freezes or flickers with `replay_state` = `48` | `replay_capability`: `Driver support: yes`, `Config support: yes`; `replay_state` = `48`; `psr_state` = `0` | The August 2026 `vupdate_no_lock` fix closed the masked-interrupt cause of flip timeouts; the Panel Replay entry/exit stall is a separate failure that reporters still hit on 7.2.15, 7.3.1, 7.3.4 and 7.3.5 in November 2026 | Start at `amdgpu.dcdebugmask=0x400` → sysfs **1024** (Panel Replay off only, PSR kept); if flicker remains, `0x410` → **1040**, then `0x610` → **1552** |

![Isometric illustration of two white plinths: the left shows one frosted amber plug closing a thin glass pipe while a wider pipe still carries mint cubes to a silver laptop; the right shows two amber plugs closing both pipes with mint cubes rerouted along a clear mint channel](/images/amdgpu-dmcub-flip-done-timed-out-dcdebugmask-0x10-0x410-0x610-fix-1.jpg)

## Why 0x10 fails: Panel Replay is a second, separate switch

Panel Self Refresh (PSR v1 and its selective-update variant, PSR-SU) and Panel Replay are different eDP power-saving engines, and amdgpu gates them with different bits of the same integer. On current mainline (`amdgpu_dm.c`, master 2026-12-26), the two decisions are made side by side during display-manager init:

```c
/* drivers/gpu/drm/amd/display/amdgpu_dm/amdgpu_dm.c — master a79543c10b20 */
/* line 2609 */  if (!(amdgpu_dc_debug_mask & DC_DISABLE_PSR)) {
/* 2610-2628 */     switch (amdgpu_ip_version(adev, DCE_HWIP, 0)) {
/* ...        */         case IP_VERSION(3, 1, 4): ... case IP_VERSION(6, 0, 0):
/* 2625 */                  psr_feature_enabled = true; break;
/* ...        */         default: psr_feature_enabled = amdgpu_dc_feature_mask & DC_PSR_MASK;
                    }
                }

/* line 2634 */  if (!(amdgpu_dc_debug_mask & DC_DISABLE_REPLAY)) {
/* 2635-2645 */     switch (amdgpu_ip_version(adev, DCE_HWIP, 0)) {
/* ...        */         case IP_VERSION(3, 1, 4): ... case IP_VERSION(6, 0, 0):
/* 2645 */                  replay_feature_enabled = true; break;
/* ...        */         default: replay_feature_enabled = amdgpu_dc_feature_mask & DC_REPLAY_MASK;
                    }
                }
/* ... */
/* line 2728 */  /* Disable PSR if Replay can be enabled */
                if (replay_feature_enabled)
                    if (amdgpu_dm_set_replay_caps(link, aconnector))
                        psr_feature_enabled = false;
/* line 2732 */  if (psr_feature_enabled)
                    amdgpu_dm_set_psr_caps(link, aconnector);
```

Three consequences follow directly from those lines:

- **`0x10` clears `psr_feature_enabled` and nothing else.** The Replay block at line 2634 checks `DC_DISABLE_REPLAY` (0x400) only. If that bit is absent, `replay_feature_enabled` becomes true for the DCN IP versions in the switch list (3.1.4, 3.1.5, 3.1.6, 3.2.0, 3.2.1, 3.5.0, 3.5.1, 3.6.0, 4.2.0, 4.2.1 and 6.0.0 — the PSR list also contains 3.1.2, 3.1.3 and 4.0.1).
- **On a Replay-capable panel, PSR is off anyway.** Lines 2728–2731 set `psr_feature_enabled = false` as soon as `amdgpu_dm_set_replay_caps()` succeeds. So the exact machines where the "disable PSR" advice is repeated are machines where PSR is not the engine that is running — Panel Replay is.
- **Not every panel takes the Replay path.** `amdgpu_dm_set_replay_caps()` (`amdgpu_dm_replay.c`) returns false unless the link is embedded (eDP), the panel's VSDB advertises replay mode, the eDP revision is 1.3 or newer, the panel supports `AUX_WAKE_ALPM_CAP` and adaptive-sync SDP, it reports non-zero pixel-deviation data, and the DMUB firmware exposes `feature_caps.replay_supported`. That is why `replay_capability` is the first thing to read, not the SoC name.

Two more source facts worth knowing before editing a command line:

- `dcdebugmask` is a `uint` module parameter registered with mode `0444` (`amdgpu_drv.c:886`). It is readable at `/sys/module/amdgpu/parameters/dcdebugmask` but **not writable at runtime**: `echo 0x410 | sudo tee /sys/module/amdgpu/parameters/dcdebugmask` fails with a permission error, and a reboot is always required.
- The kernel prints it in **decimal**. `0x400` is 1024, `0x410` is 1040 and `0x610` is 1552. A sysfs read of `16` means you are still booting with the old `0x10` from somewhere.

![Isometric illustration of four transparent glass toggle cubes in a row on a white plinth, three frosted amber and switched off, one glowing mint, with small brushed silver levers and a brushed silver chip with a glass window behind them](/images/amdgpu-dmcub-flip-done-timed-out-dcdebugmask-0x10-0x410-0x610-fix-2.jpg)

## The mask, bit by bit

Every value below is from `enum DC_DEBUG_MASK` in `drivers/gpu/drm/amd/include/amd_shared.h` (master, fetched 2026-12-26). The comment column quotes the header text that documents each bit.

| Bit | Decimal | Enum member | Header comment | In `0x410` | In `0x610` |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `0x10` | 16 | `DC_DISABLE_PSR` (line 324) | "If set, disable Panel self refresh v1 and PSR-SU" | yes | yes |
| `0x200` | 512 | `DC_DISABLE_PSR_SU` (line 351) | "If set, disable PSR SU" | — | yes |
| `0x400` | 1024 | `DC_DISABLE_REPLAY` (line 356) | "If set, disable Panel Replay" | yes | yes |
| `0x800` | 2048 | `DC_DISABLE_IPS` (line 365) | "If set, disable all Idle Power States, all the time" | — | — |

Combined values and what reporters actually used:

| Mask | sysfs decimal | Bits set | Turns off | Where it is reported |
| :--- | :--- | :--- | :--- | :--- |
| `0x10` | 16 | `0x10` | PSR v1 + PSR-SU only; **Panel Replay stays on** | The old `flip_done timed out` advice (ArchWiki, Bugzilla #2359116 comment 27). Correct only where Replay is not used: Launchpad #2174441 (Radeon 660M, DCN 3.1.2, 7.0.0-43, `0x10` since 2026-11-12) |
| `0x12` | 18 | `0x10` + `0x2` | PSR v1/PSR-SU + memory stutter mode (`DC_DISABLE_STUTTER = 0x2`); still no Replay bit | ArchWiki's second flip_done value. Not a Panel Replay fix |
| `0x400` | 1024 | `0x400` | Panel Replay only; the panel falls back to PSR | omarchy #20631 (Zenbook S16, 7.2.15), CachyOS Forum 38688 (7.3.1), amd-gfx Nov 2026 (ProArt P16, 7.3.4/7.3.5), Mario Limonciello's first suggestion on the Framework forum |
| `0x410` | 1040 | `0x400` + `0x10` | Panel Replay + PSR v1 + PSR-SU | Framework Knowledge Base ("this is the fix"); the fallback step after `0x400` if flicker remains; the value recommended by the audited Omarchy record |
| `0x610` | 1552 | `0x400` + `0x200` + `0x10` | Panel Replay + PSR-SU + PSR v1 set explicitly | Ubuntu Discourse 92036 (ThinkBook 16 G8 AHP, 780M, 2+ weeks no freeze); Framework `linux-docs` Ryzen AI 300 guide (`grubby --args="amdgpu.dcdebugmask=0x610"`); Mario Limonciello's "turn off both" value; the TUXEDO vendor kernel default cited in the Omarchy record (drm/amd #5561) |
| `0xC10` | 3088 | `0x800` + `0x410` | Also all Idle Power States off | Documented combination (`DC_DISABLE_IPS`); use only if `0x410`/`0x610` leave a residual stall and you accept the power cost |
| `0xE52` | 3666 | `0x800`+`0x400`+`0x200`+`0x40`+`0x10`+`0x2` | Adds MPO (`0x40`) and memory stutter (`0x2`) off too | Seen on the CachyOS forum ("works but drains battery"). Not a minimal mask; `0x400` or `0x410` covers Replay with fewer side effects |

Two notes on the bits:

- **PSR-SU (`0x200`) is currently latent in mainline.** `link_supports_psrsu()` in `amdgpu_dm_psr.c` checks `amdgpu_dc_debug_mask & DC_DISABLE_PSR_SU` at line 57, then falls through to an unconditional `return false;` at line 60 with the comment "Temporarily disable PSR-SU to avoid glitches". Including `0x200` in `0x610` therefore costs nothing on such a kernel and covers kernels where PSR-SU is negotiated. (Framework's knowledge base says `0x410` does not include `0x200` and suggests `0x210` as a separate test if PSR-SU turns out to be the active mode on your panel.)
- **`0x10` already disables PSR-SU in the header's definition** ("Panel self refresh v1 and PSR-SU"), because the gate at `amdgpu_dm.c:2609` is the whole PSR feature. `0x610` is the belt-and-braces spelling of the same intent.

## Check the kernel first: the August 2026 flip fix

Before editing a boot loader, check whether the kernel you are on already contains the fix for the most common `flip_done timed out` cause.

Commit `8382cd234981ae36299bb66a10bac2cd8ff1b99d` ("drm/amd/display: consolidate DCN vblank/flip handling onto vupdate_no_lock", Leo Li, co-developed by Matthew Schwartz, tested and reviewed by Mario Limonciello of AMD, cherry-picked from `c87e6635d2db02c88ae8d09529362da672d34770`, `Fixes: 9b47278cec98`, links work items 3787 and 4141) explains the mechanism in its own commit message: on DCN, vblank events were delivered from VSTARTUP/VUPDATE and page-flip completion from GRPH_PFLIP, and hardware can mask those signals in three ways —

- **DPG** (Dynamic Power Gating): with a self-refresh-capable eDP panel connected and enough static frames, the display pipe is gated and VSTARTUP and GRPH_FLIP are masked even though the OTG keeps running;
- **GSL** (Global Sync Lock): masks VSTARTUP, GRPH_FLIP and VUPDATE while double-buffered registers are programmed;
- **MALL** (DCN32+ DGPUs): VSTARTUP is masked while scanning out from MALL.

Masked events are never delivered, "which can show up as flip_done timeouts in the wild". The fix routes both vblank and flip completion onto `VUPDATE_NO_LOCK`, an unmaskable variant of VUPDATE that fires while the OTG is active, for DCN1 and newer. AMD's closing note to reporters, quoted on the Manjaro forum on 2026-08-13, states: "The most common cause for page flip timeouts has been fixed in kernel 6.18.44, 7.1.8, and 7.2-rc7." The audited Omarchy record notes that drm/amd#4141 (filed 2025-04-11 against a Ryzen 7840U with Radeon 780M) was closed on 2026-08-12; a follow-up patch by Leo Li, "drm/amd/display: Fix flip-done timeouts on mode1 reset" (2026-07-23), repaired a reset-path regression that the consolidation exposed. CachyOS/linux-cachyos#959, a 7.1.6 login-screen freeze, was closed as "Fixed in 7.1.8".

What that fix does **not** cover is a Panel Replay stall, where the pipe is alive but the panel never takes a new frame. Those reports continue after August 2026:

| Report | Hardware / display IP | Kernel | Result |
| :--- | :--- | :--- | :--- |
| Ubuntu Discourse 92036 (2026-11-15 to 11-26) | Lenovo ThinkBook 16 G8 AHP, Ryzen 7 255H, Radeon 780M (DCN 3.14) | Ubuntu 26.04 `7.0.0-43-generic`, Ubuntu 25.10 `6.17.0-41-generic` | `dcdebugmask=0x610`; 8+ hours static 165 Hz overnight, then 2+ weeks of daily use and two-night reproductions on Niri and KDE: zero lock-ups |
| Launchpad #2174441 (2026-11-13) | Lenovo Yoga 7 14ARB7, Ryzen 5 6600U, Radeon 660M (DCN 3.1.2) | Ubuntu 26.04 `7.0.0-43-generic` (also `-42`) | DMCUB error → `flip_done timed out` → `mpc2_assert_idle_mpcc line:481` → `dcn31_wait_for_det_apply line:118` → `optc31_disable_crtc line:145`, triggered by GNOME Night Light ramps; `dcdebugmask=0x10` active since 2026-11-12, no freeze the following day |
| omacom/omarchy #20631 (2026-11-28) | ASUS Zenbook S16 UM5606GA, Ryzen AI 9 465 / Radeon 880M (DCN 3.5), Samsung ATNA60HR07-0 | linux-omarchy `7.2.15-1-omarchy` | `replay_state` 48, `psr_state` 0; `dcdebugmask=0x400` fixed it, sysfs reads 1024 |
| CachyOS Forum 38688 (2026-11-04 to 11-10) | ASUS Zenbook S16, Ryzen AI 9 / Radeon 880M | CachyOS `7.3.1-1` | `echo 1 > disallow_edp_enter_replay` plus `chvt 1` recovered the panel instantly (`replay_state` went to 0); `options amdgpu dcdebugmask=0x400` in `/etc/modprobe.d` plus initramfs rebuild fixed it permanently; `0x10` continued to freeze |
| amd-gfx / LKML (2026-11-19 to 11-20) | ASUS ProArt P16 (Strix Point 890M, same ATNA60HR07-0 panel); MSI Creator A16 AI+ | `7.3.4` / `7.3.5` vs working `6.18.60` | On the failing kernel `replay_state` 48, `psr_state` 0; on 6.18 `replay_state` 0, `psr_state` 6; booting 7.3.5 with `dcdebugmask=0x400` fixed it and the driver fell back to PSR |
| pop-os/pop #3987 (opened 2026-05-17) | Acer Nitro V17 AI, Phoenix3 iGPU (DMUB `0x08004D00`); a Cezanne IdeaPad reporter added `[CRTC:90:crtc-1] flip_done timed out` with audio still playing | Pop!_OS 24.04, `6.17.9` and `6.18.7` | `dc_dmub_srv_log_diagnostic_data: DMCUB error` → `[CRTC:80:crtc-0] flip_done timed out`; a commenter suggested `sudo kernelstub -a "amdgpu.dcdebugmask=0x10"` on 2026-08-08 with no confirmation in the thread |
| Red Hat Bugzilla #2359116 (2025-04-11 to 2026-06-08) | Lenovo P16s Gen2 AMD, 7840U / 780M | `6.13.10` → `6.14.x` → `6.18.8-200.fc43` | Closed EOL (Fedora 42); comment 27 (2026-02-06) reports the freeze back on 6.18.8 and `dcdebugmask=0x10` re-enabled as "the only thing that could be done" |
| Framework KB (updated 2026-07-14) and `linux-docs` | Ryzen AI 300 (Strix Point) and Ryzen 7040 | mixed | `0x410` "is the fix"; Framework's Ryzen AI 300 guide sets `0x610` with `grubby` |

## Five checks that tell you which row you are

Run these before changing anything, and keep the output. Commands 1–2 need no root; 3–4 read debugfs and need root (debugfs is normally mounted at `/sys/kernel/debug`; if the directory is empty, `sudo mount -t debugfs none /sys/kernel/debug`).

```bash
# 1. Previous boot: the DMCUB -> flip_done cascade. Use -b -1 right after a freeze.
journalctl -k -b -1 | grep -E "dc_dmub_srv_log_diagnostic_data|flip_done timed out|commit wait timed out|mpc2_assert_idle_mpcc|MES failed to respond|Ring gfx|AE_AML_LOOP_TIMEOUT"

# 2. How often it fired, and on which CRTC (crtc-0 at CRTC:80 vs CRTC:79 vs crtc-1 at CRTC:83 are all seen)
journalctl -k --since "2 days ago" | grep -c "flip_done timed out"
journalctl -k --since "2 days ago" | grep "flip_done timed out" | sed -E 's/.*(CRTC:[0-9]+:crtc-[0-9]+).*/\1/' | sort | uniq -c

# 3. Kernel, DMUB firmware and the driver's own idea of the panel
uname -r
journalctl -k -b -1 | grep -m2 "DMUB hardware initialized"     # e.g. version=0x08004D00, 0x09005300
cat /proc/cmdline | tr ' ' '\n' | grep -E "^amdgpu\."          # what is actually applied at boot

# 4. The parameters amdgpu really accepts: no "psr" exists
modinfo -p amdgpu | grep -E "^(dcdebugmask|dcfeaturemask|abmlevel|runpm):"
modinfo -p amdgpu | grep -c -w psr                              # expect 0
```

Check 5 is the one that separates the rows: read the panel's self-refresh engines in debugfs.

```bash
# 5. eDP capability and live state, per connector (root). One directory per eDP output.
for d in /sys/kernel/debug/dri/*/eDP-*; do
  echo "== $d"
  cat "$d/replay_capability"     # Sink support / Driver support / Config support
  cat "$d/psr_capability"        # Sink support: yes [0x01|0x03] / Driver support: yes|no
  echo "replay_state=$(cat "$d/replay_state") psr_state=$(cat "$d/psr_state")"
done
```

How to read it:

- `replay_capability` prints `Sink support: yes`, `Driver support: yes`, `Config support: yes` and `replay_state` reads `48` while `psr_state` is `0` → **row 1** (or row 5 on a fixed kernel): Panel Replay is the engine running. Note that `replay_capability` reports `Driver support: no` once `DC_DISABLE_REPLAY` is active — a quick way to confirm the mask took effect.
- `Sink support: no` / `Driver support: no` on `replay_capability` and `Driver support: yes` on `psr_capability` → **row 2**: classic PSR; `0x10` (or `0x410`) is the right value.
- `modinfo -p amdgpu` shows no `psr` line → any `amdgpu.psr=0` you typed did nothing (**row 3**).
- `/proc/cmdline` shows two `amdgpu.dcdebugmask=` entries → **row 4**; the sysfs read tells you which one won.

A runtime test lets you confirm the diagnosis without rebooting. The debugfs file `disallow_edp_enter_replay` (mode 0644) sets `replay_settings.config.replay_supported = false` until the next boot, and reporters recovered a stuck panel within seconds:

```bash
# Root. Block Panel Replay for this boot only, then force a modeset (switch VT or toggle the output)
echo 1 | sudo tee /sys/kernel/debug/dri/0/eDP-1/disallow_edp_enter_replay
sudo chvt 1 && sudo chvt 2          # on the desktop: switch away and back, or disable/enable the display
cat /sys/kernel/debug/dri/0/eDP-1/replay_state   # expect 0, and the panel drawing again
```

Use the path your check 5 printed (some systems number the card `/sys/kernel/debug/dri/1/…`, or use the PCI address like `0000:c4:00.0`). A plain output disable/enable **without** `disallow_edp_enter_replay` is not enough on some panels: Panel Replay re-engages immediately (omarchy #20631). This toggle is per-boot; the persistent fix is the boot parameter below. There is a matching `disallow_edp_enter_psr` file for PSR.

![Isometric illustration of a large round glass magnifying lens over a brushed silver circuit board on a white plinth, revealing mint green and frosted amber glowing capsules with fine silver probe wires](/images/amdgpu-dmcub-flip-done-timed-out-dcdebugmask-0x10-0x410-0x610-fix-3.jpg)

## Apply the fix: one value, one place

Whichever boot loader you use, the rule is the same: **one** `amdgpu.dcdebugmask=` assignment, with the combined value (`0x400`, `0x410` or `0x610`), applied by regenerating the boot configuration and rebooting. Pick the section for your system.

```bash
# Backup first — always, before touching boot configuration
sudo cp -a /etc/default/grub /root/grub.bak."$(date +%F)" 2>/dev/null
sudo cp -a /etc/kernel/cmdline /root/cmdline.bak."$(date +%F)" 2>/dev/null
```

### GRUB (Ubuntu, Debian, Linux Mint, Proxmox VE with GRUB, Fedora with GRUB)

```bash
# 1. Remove any old amdgpu.dcdebugmask=... value, then append the combined one to GRUB_CMDLINE_LINUX_DEFAULT
sudo sed -i -E 's/ ?amdgpu\.dcdebugmask=[0-9a-fA-Fx]+//g' /etc/default/grub
sudo sed -i 's/^GRUB_CMDLINE_LINUX_DEFAULT="/&amdgpu.dcdebugmask=0x410 /' /etc/default/grub
grep -n 'GRUB_CMDLINE_LINUX_DEFAULT' /etc/default/grub     # exactly one dcdebugmask, value 0x410

# 2. Regenerate the GRUB config and reboot
sudo update-grub                                           # Debian / Ubuntu / Proxmox VE with GRUB
# Fedora / RHEL: sudo grub2-mkconfig -o /boot/grub2/grub.cfg (BIOS) or /boot/efi/EFI/fedora/grub.cfg (UEFI)
sudo reboot
```

On Fedora and RHEL there is a shorter tool that edits every kernel's `args` for you. Framework's Ryzen AI 300 Linux guide uses it with `0x610`:

```bash
# Fedora / RHEL: add to all installed kernels, remove the old value first if present
sudo grubby --update-kernel=ALL --remove-args="amdgpu.dcdebugmask=0x10"
sudo grubby --update-kernel=ALL --args="amdgpu.dcdebugmask=0x410"      # or 0x610
sudo grubby --info=ALL | grep -F args                                   # confirm one value per kernel
sudo reboot
```

### systemd-boot (Arch, Omarchy 4, Fedora systemd-boot, Pop!_OS)

```bash
# 1. Find the entry you actually boot and read its options line
ls /boot/loader/entries/
grep -n '^options' /boot/loader/entries/*.conf

# 2. Append the parameter to that entry's single options line (edit the file; keep one dcdebugmask)
sudo sed -i -E 's/ ?amdgpu\.dcdebugmask=[0-9a-fA-Fx]+//g; s/^(options .*)$/\1 amdgpu.dcdebugmask=0x410/' /boot/loader/entries/arch.conf

# 3. Reboot and verify
sudo reboot
```

- **Pop!_OS** (systemd-boot managed by `kernelstub`): `sudo kernelstub -a "amdgpu.dcdebugmask=0x410"`, then reboot. The pop-os/pop #3987 thread shows the same command with `0x10`.
- **Omarchy 4 / Limine with UKI**: `/boot/limine.conf` is regenerated and the command line is baked into the `.efi` image, so use a drop-in whose filename sorts after `omarchy-defaults.conf` and always append with `+=`. A bare `=` wipes Omarchy's own defaults (`initramfs_async=0` among them), which the audited record flags as the real risk on UKI systems.

```bash
# Omarchy 4 / limine-entry-tool drop-in: += appends, = would replace the whole command line
sudo tee /etc/limine-entry-tool.d/zz-amdgpu-replay.conf >/dev/null <<'EOF'
KERNEL_CMDLINE[default]+=" amdgpu.dcdebugmask=0x410"
EOF
sudo limine-mkinitcpio && sudo limine-update && sudo reboot
```

### Proxmox VE

Proxmox hosts use one of two boot loaders, and the Proxmox wiki spells out both: with GRUB, edit `/etc/default/grub` and run `update-grub`; with systemd-boot, the kernel command line is one line in `/etc/kernel/cmdline` and is pushed to every ESP listed in `/etc/kernel/proxmox-boot-uuids` by `proxmox-boot-tool refresh`.

```bash
# Proxmox VE, systemd-boot (the default on new UEFI installs): one line in /etc/kernel/cmdline
sudo cp -a /etc/kernel/cmdline /root/cmdline.bak."$(date +%F)"
sudo sed -i -E 's/ ?amdgpu\.dcdebugmask=[0-9a-fA-Fx]+//g; s/$/ amdgpu.dcdebugmask=0x410/' /etc/kernel/cmdline
cat /etc/kernel/cmdline
sudo proxmox-boot-tool refresh
sudo reboot
# Proxmox VE, GRUB: the GRUB block above (/etc/default/grub + update-grub); proxmox-boot-tool refresh is called automatically.
```

### modprobe.d alternative

Some distros' kernels load `amdgpu` from the initramfs, in which case a `modprobe.d` option only takes effect if it is copied into the initramfs — that is how the CachyOS reporter applied `0x400` (`options amdgpu dcdebugmask=0x400` in `/etc/modprobe.d/`, then `limine-mkinitcpio`). Treat it as a second route, not a shortcut: the boot-loader parameter is visible in `/proc/cmdline` and easier to verify.

```bash
# Only if you prefer modprobe.d: the file must be in initramfs because amdgpu usually loads early
echo 'options amdgpu dcdebugmask=0x410' | sudo tee /etc/modprobe.d/amdgpu-no-panel-replay.conf
sudo update-initramfs -u      # Debian/Ubuntu; mkinitcpio -P on Arch; limine-mkinitcpio on Omarchy
sudo reboot
```

![Isometric illustration of a brushed silver boot gate machine with a mint lever, a translucent glass command plate of blank glass tiles, and a glass ribbon flowing into an open silver laptop with a mint glowing panel](/images/amdgpu-dmcub-flip-done-timed-out-dcdebugmask-0x10-0x410-0x610-fix-4.jpg)

## Verify it took effect

Run all of these after the reboot. The decimal value is the fastest signal; the debugfs state is the proof that the engine is actually off.

| Check | Command | Pass condition |
| :--- | :--- | :--- |
| Command line carries one value | `cat /proc/cmdline \| tr ' ' '\n' \| grep dcdebugmask` | Exactly one line, e.g. `amdgpu.dcdebugmask=0x410` (not two entries, not `psr=0`) |
| Module parameter was parsed | `cat /sys/module/amdgpu/parameters/dcdebugmask` | `1024` (`0x400`), `1040` (`0x410`) or `1552` (`0x610`); `16` or `18` means the old value is still winning |
| Replay engine is off in the driver | `cat /sys/kernel/debug/dri/*/eDP-*/replay_capability` | `Driver support: no`; `Config support: no` (the sink may still say `Sink support: yes` — that is the panel's hardware capability, not the driver's choice) |
| PSR engine is off in the driver | `cat /sys/kernel/debug/dri/*/eDP-*/psr_capability` | `Driver support: no` (for `0x410`/`0x610`; with `0x400` this stays `yes` on purpose) |
| Live state is idle, not replaying | `cat /sys/kernel/debug/dri/*/eDP-*/replay_state` and `psr_state` | Both `0` after the screen has been static for a minute |
| No new timeouts | `journalctl -k -b \| grep -cE 'dc_dmub_srv_log_diagnostic_data\|flip_done timed out'` | `0` after a full idle day — including the greeter, resume from suspend and unplugging an external display, the usual triggers |
| Kernel branch includes the flip fix | `uname -r` compared with `6.18.44`, `7.1.8`, `7.2-rc7` | On or above one of those lines means the masked-interrupt cause is fixed too; applied together they cover both failure modes |

## Trade-offs, rollback and what changes on battery

Turning self-refresh off means the GPU scans out every frame to the internal panel again, so idle power draw rises while the screen is static. The reports on how much disagree, and it is worth knowing both sides:

- The Ubuntu Discourse 92036 reporter, after two weeks on `0x610`, wrote "Be aware that disabling PSR comes with the trade-off of higher idle power consumption." Framework's knowledge base calls it "Slightly higher idle power draw … In practice the difference is minor and is the accepted trade-off for eliminating the flicker/freeze."
- In Red Hat Bugzilla #2359116, the reporter said disabling PSR "costs up to 30% in more power use from the GPU", and Red Hat's Mark Pearson replied that "disabling PSR should be a good workaround and I don't think will cost you 30% battery. At least guidance I was given is that the savings from PSR are quite small."
- Mario Limonciello (AMD) on the Framework forum, 2025-09-24: disabling Panel Replay "is going to have negative implications for your power consumption … When panel replay is turned off, the panel will fall back to panel self refresh, which could have its own set of issues. If you still have problems you can try to turn off both like this: `amdgpu.dcdebugmask=0x610`."

| What you applied | How to undo | What it costs while applied |
| :--- | :--- | :--- |
| `0x400` (1024) | Remove `amdgpu.dcdebugmask=0x400` from the same file, regenerate the boot config, reboot; confirm sysfs reads `0` | Panel Replay off, PSR v1/PSR-SU stay on — the smallest power cost of the three; some panels still flicker in PSR |
| `0x410` (1040) | Same: delete the parameter, regenerate, reboot | Panel Replay and all PSR off; the state most laptops run in after the fix is accepted |
| `0x610` (1552) | Same: delete the parameter, regenerate, reboot | Same engines off as `0x410`, spelled with the explicit PSR-SU bit; no extra power cost over `0x410` |
| `0xC10` / `0xE52` | Same; remove the whole value rather than editing bits | Adds Idle Power States off (`0x800`) and, for `0xE52`, MPO (`0x40`) and memory stutter (`0x2`) — measurable idle drain for no diagnostic gain |

The parameter itself cannot stop a system from booting (it is only a bitmask read by amdgpu at init), but the boot loader edit can — a typo on the `options`/`GRUB_CMDLINE_LINUX_DEFAULT` line or a UKI drop-in that replaces instead of appending can leave a system unbootable or without its defaults. Keep the backup you made in the previous section. To roll back:

```bash
# Example: GRUB rollback from the backup
sudo cp -a /root/grub.bak."$(date +%F)" /etc/default/grub
sudo update-grub       # or grub2-mkconfig; Proxmox systemd-boot: proxmox-boot-tool refresh after restoring /etc/kernel/cmdline
sudo reboot
cat /sys/module/amdgpu/parameters/dcdebugmask    # 0 (or absent value) means the parameter is gone
```

![Isometric illustration of a white plinth with a round mint glowing check shield badge, a tall glass gauge pillar filled with mint liquid, a brushed silver laptop with a bright mint glass screen and a translucent glass capsule](/images/amdgpu-dmcub-flip-done-timed-out-dcdebugmask-0x10-0x410-0x610-fix-5.jpg)

## Ten pitfalls that waste an evening

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Adding `amdgpu.psr=0` because a forum answer says "disable PSR" | Reboots cleanly, freeze returns | `amdgpu` has no `psr` parameter (`amdgpu_drv.c`, `modinfo -p amdgpu`); the kernel ignores the unknown option, so it is a silent no-op |
| Keeping `amdgpu.dcdebugmask=0x10` and appending `amdgpu.dcdebugmask=0x400` | `/proc/cmdline` has both; sysfs reads `16` or `1024`, never `1040` | Both write the same variable; `parse_args()` applies the command line left to right, so the last occurrence wins. Replace, do not append |
| Assuming `0x10` turns Panel Replay off | "PSR is disabled, so this cannot be PSR" | `DC_DISABLE_PSR` (0x10) and `DC_DISABLE_REPLAY` (0x400) are different bits, and amdgpu turns PSR off by itself when Replay works |
| Trying the ArchWiki's `0x12` next | Still freezes | `0x12` is `0x10` plus `0x2` (PSR + memory stutter, `DC_DISABLE_STUTTER`); it never includes `0x400` |
| Writing to `/sys/module/amdgpu/parameters/dcdebugmask` at runtime | `Permission denied` even as root | Registered `0444`; boot-time only. Use the debugfs `disallow_edp_enter_replay` for a live test |
| Debugging only `journalctl -k` | Log is clean during the freeze, so "nothing is wrong" | The Panel Replay stall often leaves no DMCUB error at the moment of the freeze; `replay_state` = 48 is the evidence. And a log with `dc_dmub_srv_log_diagnostic_data` can be the classic page-flip timeout instead |
| Reaching for `amdgpu.runpm=0`, `amdgpu.dpm=0` or disabling the iGPU first | Slower, hotter, or the wrong device disabled | `runpm` is documented as runtime power management for dGPUs; the failing engine is the iGPU's eDP link under amdgpu's display core. None of them clears `DC_DISABLE_REPLAY` |
| Flashing a newer BIOS expecting it to fix the panel | Firmware update, problem unchanged | The stall is in the amdgpu/DMUB self-refresh negotiation. On the Ubuntu thread, the reporter answered the BIOS question with "a BIOS fix is technically possible, but Lenovo is unlikely to prioritize this niche Linux issue" |
| Copying `0xE52` from a forum because "it works" | Stable, but the laptop drains battery | `0xE52` (3666) also sets `DC_DISABLE_IPS` (0x800), `DC_DISABLE_MPO` (0x40) and `DC_DISABLE_STUTTER` (0x2); `0x400` or `0x410` is enough to switch Panel Replay off |
| Skipping the kernel update, or conversely updating and assuming the workaround is obsolete | Freeze stays, or returns after cleanup | 6.18.44 / 7.1.8 / 7.2-rc7 contain the `vupdate_no_lock` fix for masked flip interrupts; Panel Replay stalls were still reported on 7.2.15 and 7.3.x in November 2026. Do both, and confirm with check 5 |

![Isometric illustration of a brushed silver laptop on a white plinth with its glass display glowing evenly mint, a closed loop of translucent glass pipe circulating mint cubes between the laptop and a brushed silver chip, a broken frosted amber ring resting beside the plinth and a mint check shield badge](/images/amdgpu-dmcub-flip-done-timed-out-dcdebugmask-0x10-0x410-0x610-fix-6.jpg)

## FAQ

**Why does amdgpu.dcdebugmask=0x10 not stop DMCUB errors and flip_done timed out?**
Because `0x10` is `DC_DISABLE_PSR`, and in `drivers/gpu/drm/amd/include/amd_shared.h` it disables Panel Self Refresh v1 and PSR-SU only. Panel Replay is a separate bit, `DC_DISABLE_REPLAY = 0x400`, and amdgpu enables it independently in `amdgpu_dm.c` (`amdgpu_dc_debug_mask & DC_DISABLE_REPLAY`). The same function then disables PSR again whenever Panel Replay can be enabled for the panel: "Disable PSR if Replay can be enabled" sets `psr_feature_enabled = false` when `amdgpu_dm_set_replay_caps()` succeeds. On a laptop whose eDP panel negotiates Panel Replay, `0x10` changes nothing on the active path, so the DMCUB error and flip_done timeout continue. Use one combined value: `0x410` (1024 + 16 = 1040) or `0x610` (1024 + 512 + 16 = 1552).

**Should I use amdgpu.dcdebugmask=0x410, 0x610, or 0x400, and does amdgpu.psr=0 work?**
`amdgpu.psr` does not exist: `amdgpu_drv.c` registers `dcdebugmask`, `dcfeaturemask` and `abmlevel` and no `psr` parameter, so `amdgpu.psr=0` is ignored and changes nothing. `0x400` disables Panel Replay only and lets the panel fall back to classic PSR, which is the smallest change and is what Framework, omarchy and CachyOS reporters confirmed on 7.2.15 and 7.3.x in November 2026. `0x410` adds PSR v1 and PSR-SU off and is the value Framework's knowledge base and Arch-based guides recommend; `0x610` sets `0x400 | 0x200 | 0x10` explicitly, is the value that eliminated freezes over two weeks on a ThinkBook 16 G8 AHP (Ubuntu Discourse 92036) and is what Framework's Ryzen AI 300 Linux guide sets with grubby. Start at `0x400` if you want PSR kept; move to `0x410`, then `0x610`, if flicker or a stuck panel remains. Verify with `cat /sys/module/amdgpu/parameters/dcdebugmask`: 1024, 1040 or 1552.

**Does upgrading the kernel fix it, and is the dcdebugmask workaround still needed in 2026?**
Partly. The most common cause of `flip_done timed out` was fixed by commit `8382cd234981` ("drm/amd/display: consolidate DCN vblank/flip handling onto vupdate_no_lock"), which routes vblank and page-flip completion onto the unmaskable `VUPDATE_NO_LOCK` interrupt on DCN instead of VSTARTUP/GRPH_PFLIP that Dynamic Power Gating, Global Sync Lock or MALL can mask. AMD's note quoted on the Manjaro forum says the fix landed in 6.18.44, 7.1.8 and 7.2-rc7 (August 2026), and drm/amd#4141 was closed on 2026-08-12. But Panel Replay entry/exit stalls are a separate failure: reporters still hit a frozen eDP panel with `replay_state` 48 on linux-omarchy 7.2.15 and on 7.3.1/7.3.4/7.3.5 in November 2026, fixed by `dcdebugmask=0x400`. Update the kernel first, then apply the mask if `replay_capability` shows `Driver support: yes` and the freeze persists.

## Sources

- torvalds/linux master `a79543c10b20` — `drivers/gpu/drm/amd/include/amd_shared.h`, `enum DC_DEBUG_MASK` line 300 (`DC_DISABLE_PSR = 0x10` line 324, `DC_DISABLE_PSR_SU = 0x200` line 351, `DC_DISABLE_REPLAY = 0x400` line 356, `DC_DISABLE_IPS = 0x800` line 365): https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/amd/include/amd_shared.h
- torvalds/linux — `drivers/gpu/drm/amd/amdgpu/amdgpu_drv.c` (`dcdebugmask` at lines 882–886, `module_param_named(..., uint, 0444)`, no `psr` parameter): https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/amd/amdgpu/amdgpu_drv.c
- torvalds/linux — `drivers/gpu/drm/amd/display/amdgpu_dm/amdgpu_dm.c` (PSR gate line 2609, Replay gate line 2634, "Disable PSR if Replay can be enabled" lines 2728–2731): https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/amd/display/amdgpu_dm/amdgpu_dm.c
- torvalds/linux — `amdgpu_dm_psr.c` (`link_supports_psrsu()` line 57 checks `DC_DISABLE_PSR_SU`, line 60 `return false;` "Temporarily disable PSR-SU to avoid glitches"), `amdgpu_dm_replay.c` (`amdgpu_dm_link_supports_replay()`, `amdgpu_dm_set_replay_caps()`), `amdgpu_dm_debugfs.c` (`replay_capability` lines 964–1014, `psr_capability` lines 1016–1055, debugfs entries lines 3792–3799, `disallow_edp_enter_replay` lines 3310–3360): https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/amd/display/amdgpu_dm/amdgpu_dm_debugfs.c
- Linux kernel documentation — amdgpu module parameters (dcfeaturemask, dcdebugmask, abmlevel listed, no `psr`): https://docs.kernel.org/gpu/amdgpu/module-parameters.html
- torvalds/linux — `kernel/params.c`, `parse_args()` (walks the arguments and calls `parse_one()` for each, so a repeated parameter is applied in order): https://github.com/torvalds/linux/blob/master/kernel/params.c
- Commit `8382cd234981ae36299bb66a10bac2cd8ff1b99d` — "drm/amd/display: consolidate DCN vblank/flip handling onto vupdate_no_lock" (Leo Li, 2026-06-12; `Fixes: 9b47278cec98`; Link work items 3787 and 4141; cherry-picked from `c87e6635d2db02c88ae8d09529362da672d34770`): https://github.com/torvalds/linux/commit/8382cd234981ae36299bb66a10bac2cd8ff1b99d
- Red Hat Bugzilla #2359116 — wayland freeze with amdgpu crash on journald (Lenovo P16s Gen2 AMD, 7840U/780M; opened 2025-04-11, closed EOL 2026-06-08; comment 17 by Mark Pearson on PSR power savings; comment 27 dated 2026-02-06 reporting recurrence on 6.18.8-200.fc43): https://bugzilla.redhat.com/show_bug.cgi?id=2359116
- Red Hat Bugzilla #2362696 — DMCUB error and `REG_WAIT timeout … mpc2_assert_idle_mpcc line:481` before `[CRTC:79:crtc-0] flip_done timed out` (Radeon 780M, Fedora 41): https://bugzilla.redhat.com/show_bug.cgi?id=2362696
- Ubuntu Discourse 92036 — "Random freezes on AMD Radeon 780M (DCN 3.14) resolved by disabling PSR/Panel Replay (amdgpu.dcdebugmask=0x610)" (ThinkBook 16 G8 AHP, Ryzen 7 255H, Ubuntu 26.04 kernel 7.0.0-43 / 25.10 kernel 6.17.0-41, 2026-11-15 to 2026-11-26, including the DMCUB → SMU → MES → ACPI cascade): https://discourse.ubuntu.com/t/random-freezes-on-amd-radeon-780m-dcn-3-14-resolved-by-disabling-psr-panel-replay-amdgpu-dcdebugmask-0x610/92036
- pop-os/pop #3987 — AMD Phoenix3 DMUB firmware `0x08004D00` crash on COSMIC, kernel 6.17.9 and 6.18.7, `DMCUB error - collecting diagnostic data` and `[CRTC:80:crtc-0] flip_done timed out`; comment with `kernelstub -a "amdgpu.dcdebugmask=0x10"` (2026-08-08): https://github.com/pop-os/pop/issues/3987
- Launchpad #2174441 — [Rembrandt/Radeon 660M] Hard freeze with DMCUB errors and flip_done timeouts, triggered by GNOME Night Light transition with PSR enabled (opened 2026-11-13, DCN 3.1.2, kernel 7.0.0-43, `0x10` workaround): https://bugs.launchpad.net/bugs/2174441
- amd-gfx, November 2026 — "[REGRESSION] Black screen after splash with Linux 7.0 on MSI Creator A16 AI+ (AMD Strix Point + NVIDIA)" (Tylor Pater, 2026-11-20: ProArt P16, `replay_state` 48 on 7.3.4/7.3.5, 6.18.60 works, `dcdebugmask=0x400` fixes and falls back to PSR): https://lists.freedesktop.org/archives/amd-gfx/2026-November/158294.html
- omacom/omarchy #20631 — ASUS Zenbook S16 UM5606GA (Ryzen AI 9 465 / 880M, DCN 3.5): eDP Panel Replay freezes the internal panel; `replay_state` 48; `disallow_edp_enter_replay` hot test; `dcdebugmask=0x400` fixes it (2026-11-28): https://github.com/omacom/omarchy/issues/20631
- CachyOS Forum — "ASUS Zenbook S16 freezes since October 23" (kernel 7.3.1; `replay_state` 48; `disallow_edp_enter_replay` + `chvt 1` recovery; `options amdgpu dcdebugmask=0x400` in `/etc/modprobe.d`; 2026-11-04 to 2026-11-10): https://discuss.cachyos.org/t/asus-zenbook-s16-freezes-since-october-23/38688
- Manjaro Forum — "System freeze (amdgpu - flip_done timed out) after switch to kernel 6.12", post 22 (2026-08-13) quoting AMD's note that the most common cause is fixed in 6.18.44, 7.1.8 and 7.2-rc7: https://forum.manjaro.org/t/system-freeze-amdgpu-flip-done-timed-out-after-switch-to-kernel-6-12/176608
- CachyOS/linux-cachyos #959 — Plasma login screen freezes on 7.1.6 due to amdgpu pageflip timeouts, LTS works (closed, "Fixed in 7.1.8"): https://github.com/CachyOS/linux-cachyos/issues/959
- Framework Knowledge Base — "PSR Display Flicker Workaround for Linux" (updated 2026-07-14; `0x410` is the fix; trade-off: slightly higher idle power draw): https://knowledgebase.frame.work/en_us/psr-display-flicker-workaround-for-linux-SJTKb7VMl
- Framework Community — "Framework Laptop 16 primary monitor stops working after a while", post 8 by Mario Limonciello (AMD), 2025-09-24 (`0x400` falls back to PSR; `0x610` turns off both): https://community.frame.work/t/framework-laptop-16-primary-monitor-stops-working-after-a-while/75417/8
- FrameworkComputer/linux-docs — `framework13/Ryzen-AI-300-Series.md` (`grubby --update-kernel=ALL --args="amdgpu.dcdebugmask=0x610"`): https://github.com/FrameworkComputer/linux-docs/blob/main/framework13/Ryzen-AI-300-Series.md
- ArchWiki — AMDGPU, "Frozen or unresponsive display (flip_done timed out)" (`amdgpu.dcdebugmask=0x10` or `0x12`): https://wiki.archlinux.org/title/AMDGPU
- Opinionated Omarchy (audited record) — "Stop AMD laptop panel flicker or a frozen internal screen caused by Panel Replay" (checked 2026-10-05; cites drm/amd #5519 Zenbook S16 / Ryzen AI 9 465 `0x400`, #5772 Radeon 780M IdeaPad `0x410`, #3912 Framework 16 `0x400`, #5561 TUXEDO default `0x610`, #3344; not opened directly here): https://techluddite.github.io/opinionated-omarchy/records/amdgpu-panel-replay-flicker-or-frozen-edp.html
- Opinionated Omarchy (audited record) — "Fix a frozen AMD display with 'flip_done timed out' in the log" (re-audited 2026-09-11; notes drm/amd#4141 was closed 2026-08-12): https://techluddite.github.io/opinionated-omarchy/records/amdgpu-flip-done-timed-out.html
- Proxmox VE Wiki — Host Bootloader (GRUB `/etc/default/grub` + `update-grub`; systemd-boot `/etc/kernel/cmdline` + `proxmox-boot-tool refresh`): https://pve.proxmox.com/wiki/Host_Bootloader

## Related fixes

- [Hardware category](/categories/hardware/) — mini PC, NIC, firmware and display troubleshooting posts.
- [r8169 NETDEV WATCHDOG & rtl_rxtx_empty_cond == 0: Fix 802.1Q VLAN reorder_hdr off, Not ASPM](/blog/r8169-netdev-watchdog-rtl-rxtx-empty-cond-vlan-reorder-hdr-fix/) — the same "the error line everyone blames is not the fault" pattern: a boot-time flag that looks right but does not touch the code path that fails.
- [I225-V / I226-V "PCIe link lost, device now detached": What "igc: Failed to read reg 0xc030!" Proves](/blog/igc-failed-to-read-reg-0xc030-pcie-link-lost/) — reading the driver's own state before changing boot parameters.
- [Intel e1000e Detected Hardware Unit Hang on Proxmox VE 9: Fix TSO Offload Drops on I219 and 82579](/blog/intel-e1000e-detected-hardware-unit-hang-proxmox-tso-offload-fix/) — Proxmox host kernel parameters applied on the right interface, with rollback.
- [NVMe "controller is down; csts=0xffffffff": APST vs PCIe Link](/blog/nvme-controller-is-down-csts-0xffffffff-apst-vs-link/) — another kernel-side power-state transition that freezes a device while the rest of the host runs.
