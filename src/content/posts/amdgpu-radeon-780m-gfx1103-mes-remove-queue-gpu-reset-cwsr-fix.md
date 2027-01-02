---
title: 'AMD Radeon 780M (gfx1103) "MES failed to respond to msg=REMOVE_QUEUE" GPU Reset: cwsr_enable=0 & Limits'
description: 'Fix Radeon 780M (gfx1103) MES REMOVE_QUEUE GPU resets: set amdgpu.cwsr_enable=0, update gc_11_0_1 firmware, and see why resets still hit under GTT churn.'
pubDate: 2027-01-02
updatedDate: 2027-01-02
category: "Hardware"
tags:
  - amdgpu
  - radeon-780m
  - gfx1103
  - rocm
  - troubleshooting
testedVersion: "Linux 7.0 (Ubuntu 26.04 / 26.04.1, Linux Mint 22.3; kernel 7.0.0-43-generic – 7.0.0-48-generic; Radeon 780M gfx1103; Strata 0.1.60 – 0.2.46)"
heroImage: "/images/amdgpu-radeon-780m-gfx1103-mes-remove-queue-gpu-reset-cwsr-fix.jpg"
heroImageAlt: "Isometric illustration of a brushed silver APU board on a white plinth with a frosted amber ring gripping a glass tube of glowing mint cubes, while a second clear glass tube carries mint cubes around the blocked gate into a translucent silver engine block"
faq:
  - q: "Does amdgpu.cwsr_enable=0 permanently fix the Radeon 780M MES REMOVE_QUEUE GPU reset?"
    a: >-
      Treat it as a workaround with two limits. With the parameter set, KFD never enables CWSR: kfd_cwsr_init() checks
      cwsr_enable && device_info.supports_cwsr before setting kfd->cwsr_enabled, and the queue teardown path then passes
      KFD_PREEMPT_TYPE_WAVEFRONT_DRAIN to destroy_mqd() instead of KFD_PREEMPT_TYPE_WAVEFRONT_SAVE. Reporters measured
      the effect directly: 1/4 requests passing with CWSR on versus 8/8 with it off, +2 versus 0 GPU resets, +6 versus 0
      REMOVE_QUEUE failures, and a cold 84,058-token prefill completing in 383 s (219 tok/s) after the change. That
      steers the teardown/eviction path away from the failing flow, but it does not repair the MES firmware. On
      2026-12-31 fecolinhares reported that with /sys/module/amdgpu/parameters/cwsr_enable reading 0 on kernel
      7.0.0-48-generic, a 13-minute session still produced 11 engine deaths, 20 GPU resets and 29 "MES failed to
      respond" lines while the OS read 15797.6 MB from storage (19758 major faults) and the serve layer restarted the
      engine after every exit. Separately, updated gc_11_0_1 firmware from linux-firmware commit 9ec083c3 (release
      20261019 and later) is what AMD's dhuang3-amd and anaathan used to close ROCm/TheRock#9285 and
      ROCm/legacy-rocm-build#6386: 5/5 clean runs on the same reproducer and 46 hours with zero faults on a second
      gfx1103 box. Update the firmware as well instead of treating the kernel parameter as a complete fix.
  - q: "Which GPUs, kernels and doorbell values show MES failed to respond to msg=REMOVE_QUEUE?"
    a: >-
      The gfx1103 reports are Radeon 780M integrated graphics inside Ryzen 7040/8040-family parts, including Ryzen 7
      255, Ryzen 7 8845HS, Ryzen 7 8745H and Ryzen 9 PRO 7940HS. They span Ubuntu 26.04 and 26.04.1 on kernels
      7.0.0-28, 7.0.0-34, 7.0.0-43 and 7.0.0-48-generic, Linux Mint 22.3, Debian 12/13, Proxmox kernel 7.0.14-8-pve,
      kernel 7.2.5 and Arch kernel 6.18.54-lts, with ROCm 10.0.0, Strata 0.1.60 – 0.2.46 and plain graphics workloads.
      The doorbell= value on the "failed to remove hardware queue from MES" line varies by report and queue:
      0x1002 (Strata #6132 and fecolinhares), 0x1004 (legacy-rocm-build#6386, fecolinhares), 0x1006 (ROCm/TheRock#9285,
      ccparks, fecolinhares) and 0x1202 (#6132). This is not the display-side DMCUB / flip_done timed out fault even
      though both appear on Radeon 780M — that one is eDP Panel Replay and has its own fix. Nor is it the gfx1201
      family: RX 9070 XT reports in Strata #5614, and a Radeon AI PRO R9700 comment in legacy-rocm-build#6386 with
      doorbell 0x1008, where a different GC (and on that commenter's workload HSA_USE_SVM=0) applies.
  - q: "Can amdgpu.cwsr_enable=0 be set inside a container or changed at runtime?"
    a: >-
      No — it only works on the host kernel command line. amdgpu_drv.c declares int cwsr_enable = 1 and registers it
      with module_param(cwsr_enable, int, 0444); mode 0444 is read-only in sysfs, so echo 0 >
      /sys/module/amdgpu/parameters/cwsr_enable fails and no reboot-free toggle exists (ccparks noted the same 0444
      permission in ROCm/TheRock#9285). The value is read once during KFD device initialisation in kfd_cwsr_init(), so
      it belongs to the loaded amdgpu module on the host: a container or a service inside it shares that kernel and
      cannot change it. Edit the host's GRUB or systemd-boot command line, reboot, then confirm with
      cat /sys/module/amdgpu/parameters/cwsr_enable (expect 0) and tr ' ' '\n' < /proc/cmdline | grep
      amdgpu.cwsr_enable. Strata's own note in #6132 makes the same point — it is a host GRUB change, so the
      application cannot set it for the user — and the gfx1103 guard in commit 5f6c45ff9 only reads the parameter to
      skip the hipBLASLt auto-table when cwsr_enable is not 0.
sources:
  - title: "Niko1221/Strata issue #6132 — [Engine] Radeon 780M (gfx1103) on Linux: amdgpu.cwsr_enable=0 stops the MES REMOVE_QUEUE GPU reset (0.2.15 known problem) (charlottekwinter-bit, opened 2026-11-17T05:17:53Z; open; comments by badzavr-lab 2026-11-22, zacharyblasczyk 2026-12-08, fecolinhares 2026-12-31T05:45:47Z; fetched 2027-01-02)"
    url: "https://github.com/Niko1221/Strata/issues/6132"
  - title: "Niko1221/Strata issue #6574 — hipBLASLt tuning table warm-up crash on gfx1103, fixed by amdgpu.cwsr_enable=0 (badzavr-lab, 2026-11-22; fetched 2027-01-02)"
    url: "https://github.com/Niko1221/Strata/issues/6574"
  - title: "Niko1221/Strata issue #5614 — [Engine] RX 9070 XT gfx1201: 0.1.58 verify unspecified launch failure triggers MES REMOVE_QUEUE GPU reset (opened 2026-11-08; open; referenced by #6132 for cwsr_enable=0; fetched 2027-01-02)"
    url: "https://github.com/Niko1221/Strata/issues/5614"
  - title: "Niko1221/Strata docs/RADEON_780M.md — build from source on Linux (section 3: setup hands over the hipBLASLt table when hipBLASLt 1.4.1 and Linux amdgpu.cwsr_enable=0 are active; without it warm-up can trigger a KFD/MES REMOVE_QUEUE reset; fetched 2027-01-02)"
    url: "https://github.com/Niko1221/Strata/blob/main/docs/RADEON_780M.md"
  - title: "Niko1221/Strata commit 5f6c45ff95cc200aef011a489f3fa99580c27c3c — hip: guard gfx1103 hipBLASLt auto-table on cwsr_enable!=0 and fall back on pre-launch error (#6574) (2026-11-22T14:11:59Z; 8 files; docs/RADEON_780M.md +8/−1; fetched 2027-01-02)"
    url: "https://github.com/Niko1221/Strata/commit/5f6c45ff95cc200aef011a489f3fa99580c27c3c"
  - title: "Niko1221/Strata release v0.2.20 — Strata 0.2.20 (published 2026-11-22T23:20:39Z; maintainer comment in #6132 says the cwsr_enable guard shipped in v0.2.20; fetched 2027-01-02)"
    url: "https://github.com/Niko1221/Strata/releases/tag/v0.2.20"
  - title: "ROCm/TheRock issue #9285 — Frequent and Random \"MES failed to respond to msg=REMOVE_QUEUE\" issues with \"failed to remove hardware queue from MES, doorbell=0x1006\" on gfx1103 with ROCm10.0.0 (wardchen737, opened 2026-08-30; closed 2026-10-28; comments through 2026-11-03: sruggier, anaathan, ccparks, MdeRhoter, dhuang3-amd; fetched 2027-01-02)"
    url: "https://github.com/ROCm/TheRock/issues/9285"
  - title: "ROCm/legacy-rocm-build issue #6386 — [Issue]: KFD SVM invalidation triggers MES REMOVE_QUEUE failure and GPU reset on Radeon 780M / gfx1103 (cccat6, opened 2026-06-26; closed; comments by svik72, kanthai, AiwendilInTheWoods, dhuang3-amd through 2026-10-13; fetched 2027-01-02)"
    url: "https://github.com/ROCm/legacy-rocm-build/issues/6386"
  - title: "kernel-firmware/linux-firmware commit 9ec083c3aba932190e3c160e52cbb7e264148b61 — amdgpu: update gc 11.0.1 and 11.0.4 firmware (Mario Limonciello, 2026-10-09; changes gc_11_0_1_me/mec/mes_2/pfp.bin and gc_11_0_4_me/mec/mes_2/pfp.bin; fetched 2027-01-02)"
    url: "https://gitlab.com/kernel-firmware/linux-firmware/-/commit/9ec083c3aba932190e3c160e52cbb7e264148b61"
  - title: "kernel-firmware/linux-firmware tags — 20261019 (2026-10-17), 20261124, 20261224, after 20260916; fetched 2027-01-02"
    url: "https://gitlab.com/kernel-firmware/linux-firmware/-/tags"
  - title: "torvalds/linux drivers/gpu/drm/amd/amdgpu/amdgpu_drv.c — DOC: cwsr_enable (int), int cwsr_enable = 1, module_param(cwsr_enable, int, 0444) at lines 739–746 (fetched 2027-01-02)"
    url: "https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/amd/amdgpu/amdgpu_drv.c"
  - title: "torvalds/linux drivers/gpu/drm/amd/amdkfd/kfd_device.c — kfd_cwsr_init(): if (cwsr_enable && kfd->device_info.supports_cwsr) { … kfd->cwsr_enabled = true; } at lines 524–597 (fetched 2027-01-02)"
    url: "https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/amd/amdkfd/kfd_device.c"
  - title: "torvalds/linux drivers/gpu/drm/amd/amdkfd/kfd_device_queue_manager.c — destroy_mqd preempt type KFD_PREEMPT_TYPE_WAVEFRONT_SAVE when cwsr_enabled else KFD_PREEMPT_TYPE_WAVEFRONT_DRAIN (lines 1235 and 1535), program_trap_handler_settings gate (line 759), wave-state checkpoint gates (lines 3433, 3485); fetched 2027-01-02"
    url: "https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/amd/amdkfd/kfd_device_queue_manager.c"
  - title: "Linux kernel documentation — amdgpu module parameters (cwsr_enable: CWSR allows the GPU to preempt shader execution in the middle of a compute wave; default 1, setting 0 disables it; fetched 2027-01-02, page built from 7.4.0)"
    url: "https://docs.kernel.org/gpu/amdgpu/module-parameters.html"
  - title: "torvalds/linux drivers/gpu/drm/ttm/ttm_tt.c — ttm.pages_limit module parameter (static unsigned long ttm_pages_limit; module_param_named(pages_limit, ttm_pages_limit, ulong, 0644) at lines 52–55; fetched 2027-01-02)"
    url: "https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/ttm/ttm_tt.c"
  - title: "torvalds/linux drivers/gpu/drm/amd/amdgpu/amdgpu_gtt_mgr.c — mem_info_gtt_total and mem_info_gtt_used sysfs attributes (lines 38–83; fetched 2027-01-02)"
    url: "https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/amd/amdgpu/amdgpu_gtt_mgr.c"
  - title: "Proxmox VE Wiki — Host Bootloader (/etc/kernel/cmdline and proxmox-boot-tool refresh for systemd-boot hosts; fetched 2027-01-02)"
    url: "https://pve.proxmox.com/wiki/Host_Bootloader"
draft: false
---

**Short answer:** On a Radeon 780M (`gfx1103`), `amdgpu: MES failed to respond to msg=REMOVE_QUEUE` followed by `failed to remove hardware queue from MES, doorbell=0x1002` and a GPU reset comes from the queue teardown/eviction path, not from steady compute — and the `unspecified launch failure` errors in your workload are victims of the reset, not its cause. Adding `amdgpu.cwsr_enable=0` to the host kernel command line stopped the reset in reporters' measurements (1/4 → 8/8 passing requests, +2 → 0 resets, +6 → 0 `REMOVE_QUEUE` failures, even with 1 GiB free RAM; a cold 84,058-token prefill completed in 383 s at 219 tok/s), and Strata now documents the parameter as a gfx1103 requirement (commit `5f6c45ff9`, v0.2.20 onward). It is still a workaround, not a root fix: a 2026-12-31 report on kernel 7.0.0-48-generic shows resets continuing with `/sys/module/amdgpu/parameters/cwsr_enable` reading `0` under heavy page-cache/GTT churn and rapid engine restarts, while updated gc_11_0_1 firmware from linux-firmware commit `9ec083c3` (release **20261019** and later) is what AMD engineers used to close the matching ROCm/TheRock#9285 and ROCm/legacy-rocm-build#6386 reports.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are on this page</strong> if you run a <strong>Radeon 780M (gfx1103)</strong> iGPU in a Ryzen 7040/8040-family APU (reports cover Ryzen 7 255, 8845HS, 8745H and Ryzen 9 PRO 7940HS) on the in-tree <code>amdgpu</code> driver, and your kernel log shows <code>MES failed to respond to msg=REMOVE_QUEUE</code> → <code>failed to remove hardware queue from MES, doorbell=0x1002</code> (also <code>0x1004</code>, <code>0x1006</code>, <code>0x1202</code>) → <code>MES might be in unrecoverable state, issue a GPU reset</code> → <code>GPU reset(N) succeeded!</code> / <code>[drm] device wedged, but recovered through reset</code>. It hits ROCm/HIP inference (Strata, llama.cpp ROCm, PyTorch), ComfyUI SDXL, and even graphics-only browsers on some machines; the workload-facing errors are <code>unspecified launch failure</code>, <code>hipStreamSynchronize: unspecified launch failure (719)</code>, <code>upload of 224 bytes failed: unspecified launch failure</code>, <code>strata prefill: QSA layers ...</code> or <code>HW Exception by GPU node-1 ... reason :GPU Hang</code>. <strong>Not this problem:</strong> the display-side <code>DMCUB error - collecting diagnostic data</code> + <code>flip_done timed out</code> panel freeze — that is eDP Panel Replay on the same chip and is covered in the <a href="/blog/amdgpu-dmcub-flip-done-timed-out-dcdebugmask-0x10-0x410-0x610-fix/">dcdebugmask 0x10 / 0x410 / 0x610 post</a>; other GPUs such as gfx1201 (RX 9070 XT in Strata #5614, Radeon AI PRO R9700 in a #6386 comment with doorbell <code>0x1008</code>); and any <code>unspecified launch failure</code> whose timestamp has no MES line in <code>dmesg</code>.</p>
</div>

**Verified against 2027-01-02:** Niko1221/Strata issue #6132 (opened 2026-11-17T05:17:53Z, open, updated 2026-12-31T05:45:47Z; comments by badzavr-lab, zacharyblasczyk, fecolinhares), #6574, #5614, `docs/RADEON_780M.md`, commit `5f6c45ff95cc200aef011a489f3fa99580c27c3c`, release v0.2.20; ROCm/TheRock issue #9285 (closed 2026-10-28; comments through 2026-11-03 by wardchen737, sruggier, al2fil, ccparks, anaathan, MdeRhoter, dhuang3-amd) and #9253; ROCm/legacy-rocm-build issue #6386 (closed; comments by cccat6, svik72, kanthai, AiwendilInTheWoods, dhuang3-amd); kernel-firmware/linux-firmware commit `9ec083c3aba932190e3c160e52cbb7e264148b61` (2026-10-09) and release tags `20261019`, `20261124`, `20261224`; `torvalds/linux` master `amdgpu_drv.c` (lines 739–746), `kfd_device.c` (lines 524–597), `kfd_device_queue_manager.c` (lines 759, 1235, 1535, 3433, 3485), `ttm_tt.c` (lines 52–55), `amdgpu_gtt_mgr.c` (lines 38–83); Linux kernel documentation for amdgpu module parameters; and the Proxmox VE Host Bootloader wiki.

## Which row is you?

Four different failures on a 780M are routinely mixed up with each other, and the right action differs for every row. Match the exact log line, the chip name and the CWSR state first.

| What you see | Environment / trigger | Cause | What to do |
| :--- | :--- | :--- | :--- |
| `MES failed to respond to msg=REMOVE_QUEUE` + `failed to remove hardware queue from MES, doorbell=0x1002` + `MES might be in unrecoverable state, issue a GPU reset` + `GPU reset(N) succeeded!`; `MES` lines present, CWSR on (`cwsr_enable` not 0) | Radeon 780M (gfx1103), 64 GB DDR5-5600, Ubuntu 26.04, in-tree `amdgpu`; GPU process started and torn down every ~10 s with 4 real prefills; baseline 26 resets in 21 h of mixed use; same harness 1/4 requests passed, +2 resets, +6 `REMOVE_QUEUE` failures | MES queue teardown (`REMOVE_QUEUE`) times out on the CWSR path; the GPU reset aborts every in-flight kernel | Set `amdgpu.cwsr_enable=0` on the host kernel command line (Path B, commands 6–9) and update gc_11_0_1 firmware (Path C). Reporter measured 8/8 requests, 0 resets, 0 failures with it off |
| Cold full-context prefill of 63–84K tokens dies at 4–24K tokens with `upload of 224 bytes failed: unspecified launch failure` / `strata prefill: QSA layers ...`; hipBLASLt full tuning table crashes right after `strata serve: window warm-up: ...`; ≤56K cold and warm growth to 73K were fine; CWSR on | Ryzen 7 255 / Radeon 780M, Linux Mint 22.3, kernel 7.0.0-43-generic, Strata 0.1.60 source build, hipBLASLt 1.2.0 (100200) | Same MES `REMOVE_QUEUE` family; the prefill and the tuning-table warm-up are the victims | `amdgpu.cwsr_enable=0` → cold 84,058-token prefill completes in 383 s (219 tok/s), GPU 99%, 77 °C peak; full ws0 table loads (Path B). Strata v0.2.20+ auto-skips the table when the parameter is not 0 |
| `/sys/module/amdgpu/parameters/cwsr_enable` reads `0`, yet engine dies 11 times in 13 min with `HW Exception by GPU node-1 ... reason :GPU Hang`, 20 GPU resets, 29 `MES failed to respond` lines; log shows `the OS read 15797.6 MB from storage (19758 major faults)` | Ryzen 7 8845HS / Radeon 780M, 27.7 GB shared RAM, GTT 22 GiB (`ttm.pages_limit=5767168`), Ubuntu 26.04.1, kernel 7.0.0-48-generic, Strata v0.2.46 official gfx1103 Docker build (engine 0.1.98), `--mmap-experts`, container `--memory 20g`, `STRATA_UMA_RESERVE_GIB=8`; engine restarted quickly after each exit | Reporter's hypothesis: heavy page-cache/GTT churn hits the queue **eviction** path even without CWSR, and the rapid restart loop clusters the resets. Not confirmed by a maintainer reply yet (latest comment in #6132, 2026-12-31) | Check firmware first (Path C; the report did not state its linux-firmware version), then cut GTT/page-cache churn and the restart storm (Path D, commands 14–17). Smaller/larger expert cache, `--conversation-cache-mib 0` and `STRATA_IGPU_PROMPT_SET=0` were all tried and did not fix it |
| Host available RAM was only 1 GiB during the two CWSR-off runs and they still stayed clean | Same queue-churn harness as row 1, CWSR off, 2 runs at 1 GiB available host RAM | Host RAM headroom was not the trigger in that harness — but this did not test GTT/page-cache eviction with `--mmap-experts` | Keep `amdgpu.cwsr_enable=0`; do not conclude that GTT/page-cache pressure is harmless just because the 1 GiB run passed (row 3 is the other kind of pressure) |
| Application log shows only `unspecified launch failure`, HIP 719, `hipStreamSynchronize` failing or `strata prefill: QSA layers ...`, and `dmesg` has the MES reset at the same timestamp | Any ROCm/HIP workload on gfx1103 | The kernel was killed by the GPU reset — a **victim**, not the cause; #6132's author wrote that chasing these "cost us a while" | Read the MES lines first (Path A, commands 1–2); do not tune prompt length, hipBLASLt tables or the model before that |
| `DMCUB error - collecting diagnostic data` + `flip_done timed out` / `[CRTC:80:crtc-0]` on the internal eDP panel, frozen display, SSH still alive; no `REMOVE_QUEUE` line | Ryzen 7040/8040 laptop with Radeon 760M/780M, DCN 3.1.4; Panel Replay negotiated (`replay_state` 48) | A separate amdgpu display bug (Panel Replay / PSR), not the MES queue path | Not this post. Use `amdgpu.dcdebugmask=0x400` / `0x410` / `0x610` — see the [DMCUB / flip_done post](/blog/amdgpu-dmcub-flip-done-timed-out-dcdebugmask-0x10-0x410-0x610-fix/) |
| `MES failed to respond` on a different chip: RX 9070 XT (gfx1201) `0.1.58 verify unspecified launch failure triggers MES REMOVE_QUEUE GPU reset` or Radeon AI PRO R9700 (gfx1201) with `doorbell=0x1008` | Strata #5614 (gfx1201, RX 9070 XT); comment in legacy-rocm-build#6386 (2× R9700, `amdgpu-dkms` 6.16.13, MES fw `0x84`, kernel 6.8.0-142) | Different GC. #6132 explicitly notes `amdgpu.cwsr_enable=0` already appears in #5614 for gfx1201, where it was removed to test something else; this workaround is reported for gfx1103 specifically | Do not copy the gfx1103 steps blindly. Follow the chip's own issue; on the R9700 comment, `HSA_USE_SVM=0` removed the eviction trigger for that workload |
| Updated firmware installed (`linux-firmware` release `20261019` or later, e.g. Arch `linux-firmware-amdgpu 20261019-1`): gc_11_0_1 firmware from commit `9ec083c3` | gfx1103 boxes in ROCm/TheRock#9285 (compute reproducer) and a graphics-only Beelink SER9 (Ryzen 7 255, Arch, no ROCm) | AMD engineer's suggested blob; after updating, the reproducer no longer failed (5/5 clean) and the graphics box ran 46 h with zero faults | Update firmware first if you can (Path C). Remember the MEC header still reports `ucode_version 0x46` — verify by file hash, not by `amdgpu_firmware_info` |

![Isometric illustration of two white plinths: on the left a glass tube feeds glowing mint cubes smoothly into a spinning brushed silver disc, and on the right an amber cube jams a silver gate while a frosted amber ring clamps the tube](/images/amdgpu-radeon-780m-gfx1103-mes-remove-queue-gpu-reset-cwsr-fix-1.jpg)

## What `MES failed to respond to msg=REMOVE_QUEUE` actually is

The MES (Micro Engine Scheduler) firmware manages the KFD/HIP hardware queues that ROCm user space submits work to. When a process exits, when its queues are evicted for a memory mapping change, or when the driver tears a queue down, `amdgpu` asks MES to remove it. The failing sequence looks like this (from the #6132 report and the fecolinhares dmesg excerpt, with the reset number varying):

```text
amdgpu 0000:c6:00.0: amdgpu: MES failed to respond to msg=REMOVE_QUEUE
amdgpu 0000:c6:00.0: amdgpu: failed to remove hardware queue from MES, doorbell=0x1002
amdgpu 0000:c6:00.0: amdgpu: MES might be in unrecoverable state, issue a GPU reset
amdgpu 0000:c6:00.0: amdgpu: GPU reset(17) succeeded!
amdgpu 0000:c6:00.0: [drm] device wedged, but recovered through reset
```

Related lines in the same family across the threads: `Failed to evict queue 4`, `Failed to evict process queues`, `remove_all_kfd_queues_mes: Failed to remove queue 3 for dev 39604`, `GPU reset begin!. Source:  3`, `MODE2 reset`, `ring comp_1.1.0 timeout`, `The CPFW hasn't support pipe reset yet.` and the userspace-side `HW Exception by GPU node-1 (Agent handle: 0x...) reason :GPU Hang`. In a ROCm/TheRock#9285 comment, `anaathan` decoded AMDGPU_RESET_SRCS as `1 = AMDGPU_RESET_SRC_JOB, 3 = AMDGPU_RESET_SRC_MES`, so `Source:  3` is the MES-triggered reset.

**It fires on teardown/eviction, not on load.** The #6132 author put it plainly after building a harness: "MES stops answering **REMOVE_QUEUE**, which fires on queue **teardown and eviction** — not during steady compute. The reset kills every in-flight kernel, so whatever was running reports `unspecified launch failure` (`prefill copy_i32`, `PLE postops`, `hipblaslt.cpp:170` in our logs). Those are **victims, not causes**." Four plausible theories died to the harness: prompt length (a 60k prompt passed twice), VRAM pressure, host RAM pressure, and the hipBLASLt tuning table. What reproduced it was **queue churn** — a GPU process started and torn down every ~10 seconds with 4 real prefills across it.

The same shape shows up in the other threads with different triggers:

- **Strata #6574** (same reporter as #6132): with a full 145-row gfx1103 hipBLASLt tuning table installed, the engine exited code 1 right after `strata serve: window warm-up: ...`. It was not a descriptor mismatch — it was "the same MES REMOVE_QUEUE family as #6132", and with `amdgpu.cwsr_enable=0` the full ws0 table loaded, warm-up completed and cold 56K prefill ran clean.
- **ROCm/legacy-rocm-build#6386** (`cccat6`): a minimal HIP/HSA program that invalidates an HSA SVM CPU mapping while unrelated HIP compute queues are active makes KFD enter queue quiesce/eviction; `REMOVE_QUEUE` then never completes, KFD eviction fails, the GPU resets, and user space sees `hipStreamSynchronize: unspecified launch failure (719)` (doorbell `0x1004`). The reporter later found `svm_range_cpu_invalidate_pagetables → kfd_process_evict_queues` in the stack from a `mprotect()`/`madvise`/`brk` path, and on a gfx1201 R9700 comment `HSA_USE_SVM=0` removed the trigger for that workload.
- **ROCm/TheRock#9285** (`ccparks`, kernel 7.2.5): two resets on one boot shared the entire MES failure sequence. Timestamps showed `REMOVE_QUEUE` first, then `SUSPEND` at exactly +1.002 s, with a browser's `ring comp_1.1.0 timeout` landing 249 ms after the MES failure in one event. The commenter retracted an earlier inference that a graphics client caused it: the ring timeout was "a casualty of an already-hung MES, not a trigger".
- **fecolinhares (#6132, 2026-12-31):** on a memory-tight 780M host the resets clustered while the serve layer started, killed and restarted the engine; right before them the log shows `strata serve: file tier I/O this request: the OS read 15797.6 MB from storage (19758 major faults)`. The reporter's hypothesis is that this page-cache/GTT churn triggers a queue eviction even with CWSR already disabled.

If your only symptom is `unspecified launch failure` and the dmesg timestamp has no MES line, this article does not apply — you are chasing a real kernel fault. If the MES line is there, everything in your application log is downstream of the reset.

## What `amdgpu.cwsr_enable=0` changes in the kernel

CWSR is "Compute Wave Save/Restore" — the mechanism that lets the GPU preempt shader execution in the middle of a compute wave by saving wave state, which is also what runs on teardown and preemption. The parameter is defined and documented in `drivers/gpu/drm/amd/amdgpu/amdgpu_drv.c` (master, lines 739–746):

```c
/**
 * DOC: cwsr_enable (int)
 * CWSR(compute wave store and resume) allows the GPU to preempt shader execution in
 * the middle of a compute wave. Default is 1 to enable this feature. Setting 0
 * disables it.
 */
int cwsr_enable = 1;
module_param(cwsr_enable, int, 0444);
MODULE_PARM_DESC(cwsr_enable, "CWSR enable (0 = Off, 1 = On (Default))");
```

Two details matter for anyone diagnosing this. First, the sysfs mode is **0444** — read-only — so `/sys/module/amdgpu/parameters/cwsr_enable` can only be read, never written; the value has to come from the kernel command line at boot (ccparks noted the same permission when explaining why toggling it required a reboot). Second, the value is consumed by KFD at device init. In `drivers/gpu/drm/amd/amdkfd/kfd_device.c`, `kfd_cwsr_init()` does:

```c
if (cwsr_enable && kfd->device_info.supports_cwsr) {
        /* ... selects cwsr_trap_gfx11_hex for KFD_GC_VERSION >= 11.0.0 ... */
        kfd->cwsr_enabled = true;
}
```

With `amdgpu.cwsr_enable=0`, `kfd->cwsr_enabled` stays false, and that changes what the queue manager does when it tears a queue down. In `drivers/gpu/drm/amd/amdkfd/kfd_device_queue_manager.c` the deactivate and evict paths call `destroy_mqd()` with a preemption type chosen by that flag (lines 1235 and 1535):

```c
retval = mqd_mgr->destroy_mqd(mqd_mgr, q->mqd,
                (dqm->dev->kfd->cwsr_enabled ?
                 KFD_PREEMPT_TYPE_WAVEFRONT_SAVE :
                 KFD_PREEMPT_TYPE_WAVEFRONT_DRAIN),
                KFD_UNMAP_LATENCY_MS, q->pipe, q->queue);
```

The same flag also gates `program_trap_handler_settings()` (line 759) and the wave-state checkpoint/restore gates (lines 3433 and 3485). In plain terms: setting the parameter to 0 does **not** repair the MES firmware or make `REMOVE_QUEUE` respond; it stops KFD from setting up the CWSR trap handler and makes queue teardown drain the wavefront instead of saving wave state through the path where MES was timing out. That matches the correlation in every report — the failures happen on teardown, and removing CWSR from the teardown removes the failures in those harnesses.

The trade-off is stated in #6132's own caveats: "The cost is coarser compute preemption, which we have not measured a penalty from on this workload." No public benchmark of the penalty on other workloads was found in the threads, so treat it as unmeasured rather than free. The same caveat also notes that this is a **host GRUB change**, so an application cannot set it for the user — relevant for Strata, which added an automatic guard in commit `5f6c45ff9` (merged 2026-11-22, in v0.2.20) that reads the parameter and falls back to plain hipBLAS / skips the gfx1103 hipBLASLt auto-table when `amdgpu.cwsr_enable=0` is not active. `docs/RADEON_780M.md` describes the same rule: setup hands the table over automatically when hipBLASLt 1.4.1 is installed and Linux `amdgpu.cwsr_enable=0` is active (#6132, #6574); otherwise warm-up on gfx1103 can trigger a KFD/MES `REMOVE_QUEUE` reset, and `STRATA_HIPBLASLT_TABLE=on` forces the table.

![Isometric illustration of a brushed silver toggle lever on a white plinth with a clear glass collar wrapped around a glowing mint cube in a glass tube on one side and an open collar draining mint cubes through a wide glass funnel on the other](/images/amdgpu-radeon-780m-gfx1103-mes-remove-queue-gpu-reset-cwsr-fix-2.jpg)

## Three reports, measured

The #6132 thread has the cleanest before/after numbers for `amdgpu.cwsr_enable=0`, plus one counter-example from December 2026. All values below are the reporters' own measurements, not estimates.

| Data point | System / build | CWSR | Trigger | Numbers |
| :--- | :--- | :--- | :--- | :--- |
| **charlottekwinter-bit**, #6132 opening report (2026-11-17) | Radeon 780M (gfx1103) iGPU, 64 GB DDR5-5600, Ubuntu 26.04, in-tree `amdgpu` | On vs off (`amdgpu.cwsr_enable=0` on `GRUB_CMDLINE_LINUX_DEFAULT`, `update-grub`, reboot) | Queue churn: GPU process started and torn down every ~10 s with 4 real prefills; baseline rate 26 resets in 21 h of mixed use | CWSR on: **1/4** requests passed, **+2** GPU resets, **+6** `REMOVE_QUEUE` failures. CWSR off (2 runs, both held at **1 GiB available RAM**): **8/8** requests passed, **0** resets, **0** failures |
| **badzavr-lab**, #6132 comment 2026-11-22 and #6574 | Ryzen 7 255 / Radeon 780M (gfx1103), Linux Mint 22.3, kernel 7.0.0-43-generic, Strata 0.1.60 source build, hipBLASLt 1.2.0 (100200) | On → off after adding `amdgpu.cwsr_enable=0` to the kernel cmdline | Cold full-context prefill of 63–84K tokens; full hipBLASLt tuning table warm-up | Before: engine exited code 1 after 4–24K tokens read, `upload of 224 bytes failed: unspecified launch failure` / `strata prefill: QSA layers ...`; ≤56K cold fine, warm growth with reuse to 73K fine. After: cold **84,058 tokens in 383 s (219 tok/s)**, GPU 99%, **77 °C** peak; full ws0 table warm-up completes. Table speed check: 145-row full table 225 tok/s vs 6-row subset 217–218 tok/s on cold 56K (73–77 °C peak) |
| **fecolinhares**, #6132 comment 2026-12-31 | Ryzen 7 8845HS / Radeon 780M (gfx1103), 27.7 GB shared RAM, GTT 22 GiB (`ttm.pages_limit=5767168`), Ubuntu 26.04.1, kernel **7.0.0-48-generic**, Strata v0.2.46 official gfx1103 Docker build (engine 0.1.98), `--mmap-experts`, `--ple-io direct`, `--kv int8`, `--max-context 16384`, `--spec 3`, `STRATA_UMA_RESERVE_GIB=8`, container `--memory 20g` | **Off confirmed**: on kernel cmdline, `/sys/module/amdgpu/parameters/cwsr_enable` reads `0` | 13-minute Qwen4-35B-A3B serve session; host 18.6 GB available idle; resets clustered while serve restarted the engine after each exit | **11** engine deaths (`HW Exception by GPU node-1 ... reason :GPU Hang`), **20** GPU resets between 01:21:27 and 01:34:52, **29** `MES failed to respond` lines; log shows `the OS read 15797.6 MB from storage (19758 major faults)` before resets. Stop points: 4× after `conversation copy stream ready`, 5× after `strata verify: captured the 1/2/4-token window`, 1× mid-request, 1× after conversation cache. Raising cache to 4257 slots (`STRATA_UMA_RESERVE_GIB=5`) made it die on the 1-token verify; the auto-sized 2298-slot / 3.65 GiB cache ran longer but still died; `--conversation-cache-mib 0` and `STRATA_IGPU_PROMPT_SET=0` still hung |

The third row is the important limit. It does not say the parameter never worked — it says a machine can still trip the same MES `REMOVE_QUEUE` reset with CWSR off when GTT/page-cache churn and rapid process restarts are extreme. The report does not state which `linux-firmware` version was installed, and as of 2027-01-02 no maintainer reply to its three questions had been posted, so whether the updated gc_11_0_1 firmware would have changed that result is unknown.

Other controlled runs and firmware results give context:

| Report | System | Condition | Result |
| :--- | :--- | :--- | :--- |
| anaathan, ROCm/TheRock#9285 comment 2026-09-24 | Ryzen 9 PRO 7940HS / Radeon 780M (gfx1103), Ubuntu 24.04, ROCm 10.0.0, AMD-SMI 27.0.0+6b0e43f3 | `cccat6`'s reproducer from legacy-rocm-build#6386, 5 runs per arm | Kernel 7.0.0-28, CWSR on: **5/5 fail**. Kernel 7.0.0-34, CWSR on: **5/5 fail**. Kernel 7.0.0-34, `cwsr_enable=0`: **0/5 fail**. In all runs the MES timeout occurred before `GPU reset begin!`, so MES caused the reset |
| dhuang3-amd and anaathan, ROCm/TheRock#9285, 2026-10-12 to 2026-10-28 | gfx1103 local systems, same reproducer | Updated `gc_11_0_1` firmware from linux-firmware commit `9ec083c3` (anaathan reports MEC `0x23 → 0x46`) | dhuang3-amd could no longer reproduce the failure on a system that "consistently" reproduced it before; anaathan: **5/5 runs good**, no MES failures or GPU resets. Ticket closed 2026-10-28 |
| MdeRhoter, ROCm/TheRock#9285 comment 2026-11-03 | Beelink SER9, Ryzen 7 255 / 780M (`1002:1900`), Arch, kernel 6.18.54 → 6.18.60-lts, Mesa 26.2.3 → 26.2.6, no ROCm, Brave + Hyprland | linux-firmware `20260916 → 20261019` (Arch `linux-firmware-amdgpu 20261019-1`; `gc_11_0_1_mec.bin` matches the blob from `9ec083c3`, sha256 `b0a4006b…`) | Before: deck.gl map faulted after 22 min, photo list almost immediately, 1–3 GL faults a day. After: all reproducers clean, **46 hours with zero faults**, no MES lines or GPU resets. Caveat: MEC header still reports `ucode_version 0x46`, feature 35 in both old and new blobs though ~55k bytes differ and the CRC differs |
| kanthai, ROCm/legacy-rocm-build#6386 comments 2026-08-08 and 2026-08-17 | Ryzen 7 8745H / Radeon 780M, Minisforum UM870 Slim, Proxmox kernel 7.0.14-8-pve, pve-firmware 3.18-5, one onnxruntime 1.20.1 Frigate NVR container | Batched change: `amdgpu.cwsr_enable=0` + `ppfeaturemask=0xffff7fff` (GFXOFF off) + `HSA_ENABLE_SDMA=0` + `GPU_MAX_HW_QUEUES=1` + `power_dpm_force_performance_level=high` | Before: 5 incidents in 10 days, then 9 MODE2 resets in one night on ROCm 7.1.1 native gfx1103. After: **7 days 0 minutes uptime, 0 GPU resets, 0 `MES failed` lines** across 19 cameras. Not an isolated A/B test — the flags were applied together |

![Isometric illustration of two glass test tubes on white plinths: the left tube shows many small glowing mint cubes cycling through a swinging glass door, the right holds one long chain of mint cubes passing uninterrupted through a clear straight tube](/images/amdgpu-radeon-780m-gfx1103-mes-remove-queue-gpu-reset-cwsr-fix-3.jpg)

## The firmware side: gc_11_0_1 update `9ec083c3`

The most important fact added after the November reports is on the firmware side. On 2026-10-09, Mario Limonciello (AMD) committed `9ec083c3aba932190e3c160e52cbb7e264148b61` to kernel-firmware/linux-firmware, titled **"amdgpu: update gc 11.0.1 and 11.0.4 firmware"**, replacing `gc_11_0_1_me.bin`, `gc_11_0_1_mec.bin`, `gc_11_0_1_mes_2.bin` and `gc_11_0_1_pfp.bin` (plus the four `gc_11_0_4_*` counterparts). The commit landed before the linux-firmware tags **`20261019`** (tag date 2026-10-17), `20261124` and `20261224`, so those releases and later carry the new blobs; Arch's split `linux-firmware-amdgpu 20261019-1` is the package the commenter verified.

The trail to the fix is documented in the threads:

- In ROCm/TheRock#9285, `dhuang3-amd` (2026-10-13) asked the original reporter to try `gc_11_0_1_mec.bin` from commit `9ec083c3` and said the issue looked like the same underlying cause as ROCm/legacy-rocm-build#6386.
- In legacy-rocm-build#6386, `dhuang3-amd` (2026-10-12) retested on a local gfx1103 system: previously the reproducer failed consistently; after updating the firmware, "I can no longer reproduce the failure", while noting the specific fix had not been identified.
- In ROCm/TheRock#9285, `anaathan` (2026-10-28) ran the reproducer 5/5 with the `9ec083c3` firmware (MEC `0x23 → 0x46`) and closed the ticket; `MdeRhoter` (2026-11-03) then confirmed the graphics-only case was fixed too (46 h clean).
- Meanwhile `kanthai` in legacy-rocm-build#6386 had reported (2026-08-08) continuing spontaneous hangs on a gfx1103 host with `pve-firmware 3.18-5`, an older firmware package — before this October 2026 update.

Two cautions before treating the firmware as a guaranteed fix. First, the blob header did not change its reported version: MdeRhoter measured the same `ucode_version 0x46`, feature 35 in both old and new `gc_11_0_1_mec.bin`, so `amdgpu_firmware_info` / `dmesg` version lines will not tell you whether you have the fixed blob — compare the file hash (or package version) instead. Second, the December 31 report in #6132 (fecolinhares) still shows resets under extreme GTT/page-cache churn with CWSR off on kernel 7.0.0-48-generic, and it does not mention its firmware version; the firmware addresses the CWSR/MES path the AMD engineers reproduced, not necessarily every eviction-pressure path.

## Path A — Confirm the signature, the chip, and the CWSR state

These are read-only checks. Run them on the host (not inside a container) before changing the boot configuration.

```bash
# 1. Capture the exact MES failure lines from this boot's kernel log.
sudo dmesg -T | grep -E 'MES failed to respond to msg=(REMOVE_QUEUE|SUSPEND|RESET)|failed to remove hardware queue from MES|MES might be in unrecoverable state|GPU reset|device wedged|Failed to evict queue'
# Look for doorbell=... on the "failed to remove hardware queue" line; reports show 0x1002, 0x1004, 0x1006 and 0x1202 on gfx1103.

# 2. Count how often it has happened and list the reset lines.
sudo dmesg -T | grep -c 'MES failed to respond to msg=REMOVE_QUEUE'
sudo dmesg -T | grep -E 'GPU reset begin|GPU reset\([0-9]+\) succeeded|device wedged'

# 3. Confirm the GPU is gfx1103 (Radeon 780M/760M) on the in-tree amdgpu driver.
lspci -nnk | grep -A3 -E 'VGA compatible controller|Display controller'
# With ROCm installed: rocminfo | grep -m1 -E 'gfx1103|Marketing Name'
# Expect "Kernel driver in use: amdgpu" and gfx1103 as the ISA name.

# 4. Is amdgpu.cwsr_enable already on the kernel command line, and what does the read-only parameter show?
tr ' ' '\n' < /proc/cmdline | grep amdgpu.cwsr_enable || echo 'amdgpu.cwsr_enable not set (kernel default 1)'
cat /sys/module/amdgpu/parameters/cwsr_enable
# 1 (or any non-zero value) = CWSR enabled; 0 = disabled. The sysfs file is 0444 and cannot be written.

# 5. Record the firmware files and their hashes for later comparison (Path C).
sudo dmesg | grep -i -E 'amdgpu.*(firmware|MEC|MES|gc_11_0_1)' | head -20
sha256sum /lib/firmware/amdgpu/gc_11_0_1_mec.bin /lib/firmware/amdgpu/gc_11_0_1_mes_2.bin 2>/dev/null
# Do not expect ucode_version to distinguish old and new blobs; keep the hash.
```

Reading the result: if command 1 prints nothing on a boot where the application reported `unspecified launch failure`, check `journalctl -k -b --no-pager` for the same strings — the message may have scrolled out of the ring buffer. If command 3 shows a different GPU (for example gfx1201), you are in another row of the decision table. If dmesg instead shows `DMCUB error - collecting diagnostic data` and `flip_done timed out` with no MES lines, read the [DMCUB / flip_done post](/blog/amdgpu-dmcub-flip-done-timed-out-dcdebugmask-0x10-0x410-0x610-fix/).

## Path B — Set `amdgpu.cwsr_enable=0` on the host (GRUB or systemd-boot)

This is the change #6132 measured and the one Strata v0.2.20+ expects for its gfx1103 hipBLASLt auto-table. It only takes effect after a reboot, and it must be applied on the host because the parameter is read when the amdgpu module initializes KFD.

```bash
# 6. Back up the boot configuration file you are about to edit.
sudo cp -a /etc/default/grub /root/grub.bak-$(date +%F)
# systemd-boot host: sudo cp -a /etc/kernel/cmdline /root/kernel-cmdline.bak-$(date +%F)

# 7. GRUB host: append amdgpu.cwsr_enable=0 to GRUB_CMDLINE_LINUX_DEFAULT and regenerate the config.
sudo sed -i 's/^GRUB_CMDLINE_LINUX_DEFAULT="\([^"]*\)"/GRUB_CMDLINE_LINUX_DEFAULT="\1 amdgpu.cwsr_enable=0"/' /etc/default/grub
grep '^GRUB_CMDLINE_LINUX_DEFAULT=' /etc/default/grub
sudo update-grub
# systemd-boot host (proxmox-boot-tool): /etc/default/grub is NOT read. Append amdgpu.cwsr_enable=0 to the single
# line in /etc/kernel/cmdline, then synchronize the ESPs: sudo proxmox-boot-tool refresh
# Plain systemd-boot: add it to the options line of your loader entry (usually /boot/loader/entries/*.conf),
# or to /etc/kernel/cmdline if your distribution generates entries from it.

# 8. Reboot and confirm both the command line and the parameter read back.
sudo reboot
tr ' ' '\n' < /proc/cmdline | grep amdgpu.cwsr_enable
cat /sys/module/amdgpu/parameters/cwsr_enable
# Expect amdgpu.cwsr_enable=0 on the command line and 0 in sysfs. If the command line lacks it, the file you edited is not the one your bootloader reads.

# 9. Re-run the workload (or a queue-churn harness) and count new resets.
sudo dmesg -T | grep -c 'MES failed to respond to msg=REMOVE_QUEUE'
# Compare with the count from command 2. In #6132's harness: 0 new failures, 0 resets, 8/8 requests passed over 2 runs.
```

Three cautions. First, do not try `echo 0 | sudo tee /sys/module/amdgpu/parameters/cwsr_enable` — the file is mode 0444 and the write fails. Second, there is no container-level switch: a container shares the host kernel, and the parameter is on the host's `amdgpu` module, so the change goes in the host bootloader and a reboot. Third, this is a workaround, not a firmware fix — it changes how teardown handles compute waves (coarser preemption). If you later update the firmware (Path C) and want to test whether the parameter is still needed, remove it the same way and watch dmesg.

![Isometric illustration of a brushed silver microchip being lifted from a white plinth while a darker silver replacement chip slides in, beside a clear glass tube carrying glowing mint cubes to a softly glowing silver server tower](/images/amdgpu-radeon-780m-gfx1103-mes-remove-queue-gpu-reset-cwsr-fix-4.jpg)

## Path C — Update the gc_11_0_1 firmware (`linux-firmware` 20261019 or later)

The firmware route is the one AMD engineers used to close the matching tickets. It does not require a kernel command line change, but it does require a boot firmware package that carries the `9ec083c3` blobs.

```bash
# 10. See which firmware package is installed and which gc_11_0_1 blobs exist.
dpkg-query -W -f='${Package} ${Version}\n' linux-firmware 2>/dev/null || rpm -q linux-firmware 2>/dev/null
ls -l /lib/firmware/amdgpu/gc_11_0_1_mec.bin /lib/firmware/amdgpu/gc_11_0_1_mes_2.bin

# 11. Record the before hashes, then update firmware packages (and the kernel if one is waiting).
sha256sum /lib/firmware/amdgpu/gc_11_0_1_mec.bin /lib/firmware/amdgpu/gc_11_0_1_mes_2.bin | tee ~/gc_11_0_1-before.sha256
sudo apt update && sudo apt full-upgrade
# Fedora/Arch family equivalents: sudo dnf upgrade linux-firmware / sudo pacman -Syu linux-firmware-amdgpu

# 12. Compare the new blob hash with the upstream commit 9ec083c3 and the release tags.
sha256sum /lib/firmware/amdgpu/gc_11_0_1_mec.bin /lib/firmware/amdgpu/gc_11_0_1_mes_2.bin
# The upstream hashes are on the linux-firmware commit page; MdeRhoter matched gc_11_0_1_mec.bin to the 9ec083c3 blob
# (sha256 b0a4006b…) on Arch linux-firmware-amdgpu 20261019-1. Kernel/ucode_version lines still print 0x46.

# 13. Reboot and re-test with the same workload.
uname -r
sudo dmesg -T | grep -E 'MES failed to respond|GPU reset begin|device wedged' || echo 'no MES timeout this boot'
# If you were on amdgpu.cwsr_enable=0, you can test removing it afterwards (Path B rollback) to see whether the firmware alone holds.
```

Package timing differs by distribution: the upstream release tag `20261019` exists (2026-10-17), and later snapshots `20261124` / `20261224` exist too, but whether your distribution's `linux-firmware` package has picked them up depends on its release schedule. Check the installed version and blob hash rather than assuming a kernel upgrade brought it in. If your distribution has not shipped it yet, Path B keeps the machine usable in the meantime.

## Path D — When `cwsr_enable=0` still resets: GTT/page-cache churn and restart loops

The 2026-12-31 report in #6132 is the case where the parameter is already active and the reset continues. Its environment was memory-tight: 27.7 GB shared RAM, GTT raised to 22 GiB with `ttm.pages_limit=5767168`, a `--memory 20g` container running `--mmap-experts` with `STRATA_UMA_RESERVE_GIB=8`, `STRATA_IO_PREFETCH=0`, and the PLE table read from SSD — 18.6 GB available at idle. During the 13-minute session the engine log showed `strata serve: file tier I/O this request: the OS read 15797.6 MB from storage (19758 major faults)` right before resets. The reporter's hypothesis (not yet confirmed by a maintainer in the thread) is that the heavy page-cache/GTT churn drives a queue eviction that waits on MES, bypassing the CWSR path.

```bash
# 14. Watch GTT usage and headroom while the model loads and serves.
for d in /sys/class/drm/card*/device; do
  echo "$d GTT used/total: $(cat "$d/mem_info_gtt_used" 2>/dev/null) / $(cat "$d/mem_info_gtt_total" 2>/dev/null)"
done
cat /sys/module/ttm/parameters/pages_limit 2>/dev/null
# fecolinhares booted with ttm.pages_limit=5767168, which is 22 GiB of GTT on a 27.7 GB host.

# 15. Look for the churn signature in the engine log and in dmesg.
grep -E 'major faults|read .* MB from storage|GPU Hang|file tier I/O' engine.log | tail -20
sudo dmesg -T | grep -E 'MES failed to respond|GPU reset\(' | tail -30
# fecolinhares saw 20 resets between 01:21:27 and 01:34:52 while the serve layer restarted the engine after each death.

# 16. Cut concurrent GTT/page-cache pressure and test one change at a time.
#     - Do not combine --mmap-experts, an 8 GiB UMA reserve and a 20g container on a host that has other tenants.
#     - fecolinhares tried the auto-sized 2298-slot / 3.65 GiB expert cache (ran longer, still died), a larger
#       4257-slot cache with STRATA_UMA_RESERVE_GIB=5 (died on the 1-token verify), --conversation-cache-mib 0,
#       and STRATA_IGPU_PROMPT_SET=0 (some requests went through, still hung): none was a fix.

# 17. Stop the restart storm after each reset and preserve evidence before the next launch.
systemctl show -p Restart <your-strata-unit> 2>/dev/null
docker inspect --format '{{.HostConfig.RestartPolicy.Name}}' <container> 2>/dev/null
# Pause the service/container after a reset instead of relaunching immediately; collect the driver coredump and logs.
sudo cat /sys/class/drm/card0/device/devcoredump/data > ~/devcoredump.bin 2>/dev/null
sudo journalctl -k -b --no-pager > ~/dmesg-reset-boot.log
```

The report's three questions to the maintainers — whether a MES reset is still expected on this firmware, whether the Docker/`--mmap-experts` path is known to trigger queue eviction, and whether serve has a switch to stop restarting in a loop — had no reply in the thread as of 2027-01-02. Until then, the defensible approach on a host like that is: update the firmware (Path C), keep `amdgpu.cwsr_enable=0` (Path B), reduce GTT/page-cache churn per step 16, and stop the tight restart loop per step 17.

![Isometric illustration of a brushed silver GPU engine block on a white plinth flooded by a crowded cluster of pale blue glass spheres pressing against a frosted amber ring around a narrow glass neck, with a mint cube queue stalled behind them](/images/amdgpu-radeon-780m-gfx1103-mes-remove-queue-gpu-reset-cwsr-fix-5.jpg)

## Rollback and recovery

| Change | How to undo | Caveat |
| :--- | :--- | :--- |
| `amdgpu.cwsr_enable=0` in GRUB | Restore `/root/grub.bak-YYYY-MM-DD` to `/etc/default/grub`, run `sudo update-grub`, reboot (commands 18) | Fully reversible; the pre-change reset pattern returns if the firmware is still old |
| `amdgpu.cwsr_enable=0` in systemd-boot / `proxmox-boot-tool` | Restore `/root/kernel-cmdline.bak-YYYY-MM-DD` to `/etc/kernel/cmdline`, run `sudo proxmox-boot-tool refresh`, reboot (command 19) | Verify with `tr ' ' '\n' < /proc/cmdline \| grep amdgpu.cwsr_enable` — a stale ESP entry keeps the old command line |
| gc_11_0_1 firmware package update | Reinstall the previous `linux-firmware` package version (`apt install linux-firmware=<old-version>`) or restore the saved `gc_11_0_1_*.bin` files, rebuild the initramfs if your distribution embeds firmware there, reboot (command 20) | Reverting brings the older MES/MEC/PFP blobs back; the old blob is the one reports blamed, so do this only for a real regression |
| Strata gfx1103 hipBLASLt auto-table skipped | With `amdgpu.cwsr_enable=0` active, Strata v0.2.20+ auto-selects the table when hipBLASLt is 1.4.1; `STRATA_HIPBLASLT_TABLE=on` forces it when the guard would skip it | Forcing the table without the parameter is what crashed warm-up in #6574 — not a way around the workaround |
| GPU reset recovery | The driver prints `GPU reset(N) succeeded!` and `[drm] device wedged, but recovered through reset`. If new HIP processes then fail until reboot (kanthai reported the GPU was "usually (not always) intolerant of new KFD process creation until a host reboot"), save the devcoredump and reboot the host | The devcoredump at `/sys/class/drm/card0/device/devcoredump/data` is lost on reboot; copy it first |
| Workload-side tweaks (`--conversation-cache-mib 0`, `STRATA_IGPU_PROMPT_SET=0`, cache size) | Remove the flags from the service/container definition and restart | None of them fixed the resets in the Dec 31 report; they only moved the stop point |

```bash
# 18. GRUB rollback: restore the saved file (or delete amdgpu.cwsr_enable=0 from GRUB_CMDLINE_LINUX_DEFAULT), regenerate, reboot.
sudo cp -a /root/grub.bak-YYYY-MM-DD /etc/default/grub
sudo update-grub && sudo reboot
tr ' ' '\n' < /proc/cmdline | grep amdgpu.cwsr_enable || echo 'parameter removed'

# 19. systemd-boot rollback (proxmox-boot-tool host): restore /etc/kernel/cmdline, refresh the ESPs, reboot.
sudo cp -a /root/kernel-cmdline.bak-YYYY-MM-DD /etc/kernel/cmdline
sudo proxmox-boot-tool refresh && sudo reboot

# 20. Firmware rollback if the new blob regresses something: reinstall the previous package version, then reboot.
sudo apt install --allow-downgrades linux-firmware=OLD_VERSION
sudo update-initramfs -u -k all   # if your distribution embeds firmware in the initramfs
sudo reboot
```

![Isometric illustration of a brushed silver server tower on a white plinth with a clean clear glass tube carrying glowing mint cubes through a mint ring, topped by a glowing mint orb and a small mint check disc](/images/amdgpu-radeon-780m-gfx1103-mes-remove-queue-gpu-reset-cwsr-fix-6.jpg)

## Ten pitfalls that waste an evening

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Chasing `unspecified launch failure` as the root cause | `upload of 224 bytes failed: unspecified launch failure`, `strata prefill: QSA layers ...`, `hipStreamSynchronize: unspecified launch failure (719)`, `hipblaslt.cpp:170` | These are victims of the GPU reset (#6132: "Those are victims, not causes — chasing them is a dead end, which cost us a while"; #6386 shows the same HIP 719 after the reset). Check dmesg for the MES line at the same timestamp first |
| Treating `amdgpu.cwsr_enable=0` as a complete fix | 0 resets in the queue-churn and prefill tests | The firmware bug is still there (#6132 caveat: "This is a workaround, not a fix"). fecolinhares reported 11 engine deaths and 20 resets in 13 minutes with the parameter reading 0 on kernel 7.0.0-48-generic; update firmware too |
| Believing memory pressure is irrelevant because the 1 GiB run stayed clean | The CWSR-off runs passed with only 1 GiB available RAM | That test held host RAM headroom down in a queue-churn harness; it did not create GTT/page-cache eviction with `--mmap-experts`. The Dec 31 host had 18.6 GB free at idle and still died with 19,758 major faults |
| Trying to reproduce on a warm server or with a long prompt | A 60k prompt passed twice; a warm server test never resets | #6132: "If you want to reproduce the fault rather than the fix, churn the queues — a long prompt on a warm server will not do it." Start and tear down a GPU process every ~10 s |
| Confusing it with the DMCUB / `flip_done timed out` display bug | Both are reported on Radeon 780M laptops; display freezes with `replay_state 48` and `flip_done timed out` | That is eDP Panel Replay (fix: `amdgpu.dcdebugmask=0x400`, `0x410` or `0x610`); it does not produce `MES failed to respond to msg=REMOVE_QUEUE` or a GPU reset |
| Assuming CWSR costs nothing to disable | Turning CWSR off and moving on | #6132: "The cost is coarser compute preemption, which we have not measured a penalty from on this workload." CWSR is what lets the GPU preempt a compute wave mid-wave; no general benchmark of the penalty exists in the threads |
| Trying to set it in a container, at runtime, or via sysfs write | `echo 0 \| sudo tee /sys/module/amdgpu/parameters/cwsr_enable`, or adding the flag inside a Docker compose file | The parameter is `module_param(..., 0444)` (read-only) and read by the host's amdgpu module at KFD init; a container shares the host kernel. ccparks noted the 0444 permission, and #6132 notes it is a host GRUB change that an application cannot make |
| Editing `/etc/default/grub` on a systemd-boot (`proxmox-boot-tool`) host | You add the flag, run `update-grub`, reboot, and `/proc/cmdline` has no `amdgpu.cwsr_enable` | On those hosts `/etc/default/grub` is not read; the command line is `/etc/kernel/cmdline` applied by `proxmox-boot-tool refresh`. Always confirm with command 8 |
| Checking `amdgpu_firmware_info` / MEC version to confirm the fixed firmware | The version line still prints the same value before and after the update | MdeRhoter found MEC still reports `ucode_version 0x46`, feature 35 in both old and new blobs though ~55k bytes changed and the CRC differs. Compare the file hash or package version |
| Applying gfx1103 advice to another GPU (or expecting `cwsr_enable=0` to be a universal MES fix) | RX 9070 XT (gfx1201) in #5614 or Radeon AI PRO R9700 (gfx1201, doorbell `0x1008`) in a #6386 comment | #6132 says `amdgpu.cwsr_enable=0` already appears in #5614 for gfx1201, where it was removed to test something else; the gfx1103 result is chip-specific. On the gfx1201 R9700 comment, `HSA_USE_SVM=0` was the workload-level trigger remover |

## Verification checklist

| Check | Command / where | Pass condition |
| :--- | :--- | :--- |
| The signature is the MES `REMOVE_QUEUE` one | `sudo dmesg -T \| grep -E 'MES failed to respond\|failed to remove hardware queue\|GPU reset\|device wedged'` (command 1) | The `MES failed to respond to msg=REMOVE_QUEUE` line and a `doorbell=0x…` line are present; note the reset count from command 2 |
| The GPU is gfx1103 | `lspci -nnk` and `rocminfo \| grep -m1 gfx1103` (command 3) | `Kernel driver in use: amdgpu`; `gfx1103` (or Radeon 780M/760M) |
| The parameter is on the command line | `tr ' ' '\n' < /proc/cmdline \| grep amdgpu.cwsr_enable` (command 8) | `amdgpu.cwsr_enable=0` |
| The parameter is active in the driver | `cat /sys/module/amdgpu/parameters/cwsr_enable` (command 8) | `0` (file is 0444 read-only, so this mirrors the command line) |
| No new resets after the workload | `sudo dmesg -T \| grep -c 'MES failed to respond to msg=REMOVE_QUEUE'` (command 9) | Count unchanged from command 2; ideally 0 on a fresh boot; no new `GPU reset(` lines |
| Firmware blob is the updated one | `sha256sum /lib/firmware/amdgpu/gc_11_0_1_mec.bin` vs the `9ec083c3` blob (commands 5, 12) | Hash matches the `20261019`+ blob (MdeRhoter's starts `b0a4006b…`); do not trust `ucode_version 0x46` |
| GTT headroom is not being exhausted | `cat /sys/class/drm/card*/device/mem_info_gtt_used` and `mem_info_gtt_total`; `cat /sys/module/ttm/parameters/pages_limit` (command 14) | GTT used well below total during load/serve; if near total with `--mmap-experts`, treat as the Dec 31 pressure case |
| Engine is not in a restart storm | `systemctl show -p Restart <unit>` or `docker inspect … RestartPolicy` (command 17); dmesg timestamps | Resets are not clustered seconds apart around rapid engine relaunches (fecolinhares saw 20 in 13 min) |
| Strata gfx1103 table path is as expected (if using Strata) | v0.2.20+ with hipBLASLt 1.4.1 and `cwsr_enable=0` active; check engine startup log for table use | The auto-table loads without the warm-up crash; if the guard skipped it, `amdgpu.cwsr_enable=0` is missing or hipBLASLt is not 1.4.1 |
| Upstream status is still the same on your date | Re-read #6132 (open, updated 2026-12-31), ROCm/TheRock#9285 (closed 2026-10-28), legacy-rocm-build#6386 (closed) and the linux-firmware tags | If any comment or release changed after 2027-01-02, re-check before applying the workaround |

## FAQ

**Does amdgpu.cwsr_enable=0 permanently fix the Radeon 780M MES REMOVE_QUEUE GPU reset?**
Treat it as a workaround with two limits. With the parameter set, KFD never enables CWSR: `kfd_cwsr_init()` checks `cwsr_enable && device_info.supports_cwsr` before setting `kfd->cwsr_enabled`, and the queue teardown path then passes `KFD_PREEMPT_TYPE_WAVEFRONT_DRAIN` to `destroy_mqd()` instead of `KFD_PREEMPT_TYPE_WAVEFRONT_SAVE`. Reporters measured the effect directly: 1/4 requests passing with CWSR on versus 8/8 with it off, +2 versus 0 GPU resets, +6 versus 0 `REMOVE_QUEUE` failures, and a cold 84,058-token prefill completing in 383 s (219 tok/s) after the change. That steers the teardown/eviction path away from the failing flow, but it does not repair the MES firmware. On 2026-12-31 `fecolinhares` reported that with `/sys/module/amdgpu/parameters/cwsr_enable` reading 0 on kernel 7.0.0-48-generic, a 13-minute session still produced 11 engine deaths, 20 GPU resets and 29 `MES failed to respond` lines while the OS read 15797.6 MB from storage (19,758 major faults) and the serve layer restarted the engine after every exit. Separately, updated `gc_11_0_1` firmware from linux-firmware commit `9ec083c3` (release 20261019 and later) is what AMD's `dhuang3-amd` and `anaathan` used to close ROCm/TheRock#9285 and ROCm/legacy-rocm-build#6386: 5/5 clean runs on the same reproducer and 46 hours with zero faults on a second gfx1103 box. Update the firmware as well instead of treating the kernel parameter as a complete fix.

**Which GPUs, kernels and doorbell values show MES failed to respond to msg=REMOVE_QUEUE?**
The gfx1103 reports are Radeon 780M integrated graphics inside Ryzen 7040/8040-family parts, including Ryzen 7 255, Ryzen 7 8845HS, Ryzen 7 8745H and Ryzen 9 PRO 7940HS. They span Ubuntu 26.04 and 26.04.1 on kernels 7.0.0-28, 7.0.0-34, 7.0.0-43 and 7.0.0-48-generic, Linux Mint 22.3, Debian 12/13, Proxmox kernel 7.0.14-8-pve, kernel 7.2.5 and Arch kernel 6.18.54-lts, with ROCm 10.0.0, Strata 0.1.60 – 0.2.46 and plain graphics workloads. The `doorbell=` value on the `failed to remove hardware queue from MES` line varies by report and queue: `0x1002` (Strata #6132 and fecolinhares), `0x1004` (legacy-rocm-build#6386, fecolinhares), `0x1006` (ROCm/TheRock#9285, ccparks, fecolinhares) and `0x1202` (#6132). This is not the display-side DMCUB / `flip_done timed out` fault even though both appear on Radeon 780M — that one is eDP Panel Replay and has its own fix. Nor is it the gfx1201 family: RX 9070 XT reports in Strata #5614, and a Radeon AI PRO R9700 comment in legacy-rocm-build#6386 with doorbell `0x1008`, where a different GC (and on that commenter's workload `HSA_USE_SVM=0`) applies.

**Can amdgpu.cwsr_enable=0 be set inside a container or changed at runtime?**
No — it only works on the host kernel command line. `amdgpu_drv.c` declares `int cwsr_enable = 1` and registers it with `module_param(cwsr_enable, int, 0444)`; mode 0444 is read-only in sysfs, so `echo 0 > /sys/module/amdgpu/parameters/cwsr_enable` fails and no reboot-free toggle exists (`ccparks` noted the same 0444 permission in ROCm/TheRock#9285). The value is read once during KFD device initialisation in `kfd_cwsr_init()`, so it belongs to the loaded `amdgpu` module on the host: a container or a service inside it shares that kernel and cannot change it. Edit the host's GRUB or systemd-boot command line, reboot, then confirm with `cat /sys/module/amdgpu/parameters/cwsr_enable` (expect 0) and `tr ' ' '\n' < /proc/cmdline | grep amdgpu.cwsr_enable`. Strata's own note in #6132 makes the same point — it is a host GRUB change, so the application cannot set it for the user — and the gfx1103 guard in commit `5f6c45ff9` only reads the parameter to skip the hipBLASLt auto-table when `cwsr_enable` is not 0.

## Sources

- Niko1221/Strata issue #6132 — [Engine] Radeon 780M (gfx1103) on Linux: amdgpu.cwsr_enable=0 stops the MES REMOVE_QUEUE GPU reset (0.2.15 known problem) (charlottekwinter-bit, opened 2026-11-17T05:17:53Z; open; comments by badzavr-lab 2026-11-22, zacharyblasczyk 2026-12-08, fecolinhares 2026-12-31T05:45:47Z): https://github.com/Niko1221/Strata/issues/6132
- Niko1221/Strata issue #6574 — hipBLASLt tuning table warm-up crash on gfx1103, fixed by amdgpu.cwsr_enable=0 (badzavr-lab, 2026-11-22): https://github.com/Niko1221/Strata/issues/6574
- Niko1221/Strata issue #5614 — [Engine] RX 9070 XT gfx1201: 0.1.58 verify unspecified launch failure triggers MES REMOVE_QUEUE GPU reset (2026-11-08; open): https://github.com/Niko1221/Strata/issues/5614
- Niko1221/Strata docs/RADEON_780M.md — build from source on Linux (section 3: hipBLASLt table handed over when hipBLASLt 1.4.1 and Linux amdgpu.cwsr_enable=0 are active): https://github.com/Niko1221/Strata/blob/main/docs/RADEON_780M.md
- Niko1221/Strata commit 5f6c45ff95cc200aef011a489f3fa99580c27c3c — hip: guard gfx1103 hipBLASLt auto-table on cwsr_enable!=0 and fall back on pre-launch error (#6574) (2026-11-22T14:11:59Z): https://github.com/Niko1221/Strata/commit/5f6c45ff95cc200aef011a489f3fa99580c27c3c
- Niko1221/Strata release v0.2.20 — Strata 0.2.20 (published 2026-11-22T23:20:39Z): https://github.com/Niko1221/Strata/releases/tag/v0.2.20
- ROCm/TheRock issue #9285 — Frequent and Random "MES failed to respond to msg=REMOVE_QUEUE" issues with "failed to remove hardware queue from MES, doorbell=0x1006" on gfx1103 with ROCm10.0.0 (wardchen737, opened 2026-08-30; closed 2026-10-28; comments through 2026-11-03): https://github.com/ROCm/TheRock/issues/9285
- ROCm/legacy-rocm-build issue #6386 — [Issue]: KFD SVM invalidation triggers MES REMOVE_QUEUE failure and GPU reset on Radeon 780M / gfx1103 (cccat6, opened 2026-06-26; closed; comments through 2026-10-13): https://github.com/ROCm/legacy-rocm-build/issues/6386
- kernel-firmware/linux-firmware commit 9ec083c3aba932190e3c160e52cbb7e264148b61 — amdgpu: update gc 11.0.1 and 11.0.4 firmware (Mario Limonciello, 2026-10-09): https://gitlab.com/kernel-firmware/linux-firmware/-/commit/9ec083c3aba932190e3c160e52cbb7e264148b61
- kernel-firmware/linux-firmware tags — 20261019 (2026-10-17), 20261124, 20261224, after 20260916: https://gitlab.com/kernel-firmware/linux-firmware/-/tags
- torvalds/linux drivers/gpu/drm/amd/amdgpu/amdgpu_drv.c — DOC: cwsr_enable (int), `int cwsr_enable = 1`, `module_param(cwsr_enable, int, 0444)` at lines 739–746: https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/amd/amdgpu/amdgpu_drv.c
- torvalds/linux drivers/gpu/drm/amd/amdkfd/kfd_device.c — `kfd_cwsr_init()`: `if (cwsr_enable && kfd->device_info.supports_cwsr) { … kfd->cwsr_enabled = true; }` at lines 524–597: https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/amd/amdkfd/kfd_device.c
- torvalds/linux drivers/gpu/drm/amd/amdkfd/kfd_device_queue_manager.c — `destroy_mqd` preempt type `KFD_PREEMPT_TYPE_WAVEFRONT_SAVE` when `cwsr_enabled` else `KFD_PREEMPT_TYPE_WAVEFRONT_DRAIN` (lines 1235, 1535), trap handler gate (line 759), wave-state gates (lines 3433, 3485): https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/amd/amdkfd/kfd_device_queue_manager.c
- Linux kernel documentation — amdgpu module parameters (`cwsr_enable`): https://docs.kernel.org/gpu/amdgpu/module-parameters.html
- torvalds/linux drivers/gpu/drm/ttm/ttm_tt.c — `ttm.pages_limit` module parameter (lines 52–55): https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/ttm/ttm_tt.c
- torvalds/linux drivers/gpu/drm/amd/amdgpu/amdgpu_gtt_mgr.c — `mem_info_gtt_total` and `mem_info_gtt_used` sysfs attributes (lines 38–83): https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/amd/amdgpu/amdgpu_gtt_mgr.c
- Proxmox VE Wiki — Host Bootloader (`/etc/kernel/cmdline`, `proxmox-boot-tool refresh`): https://pve.proxmox.com/wiki/Host_Bootloader

## Related fixes

- [Hardware category](/categories/hardware/) — every Hardware troubleshooting post on this site.
- [AMDGPU DMCUB Error & flip_done timed out: Why dcdebugmask=0x10 Fails (Use 0x410 or 0x610)](/blog/amdgpu-dmcub-flip-done-timed-out-dcdebugmask-0x10-0x410-0x610-fix/) — the other Radeon 780M amdgpu failure: a display-side Panel Replay freeze, not the MES queue reset described here.
- [igc: Failed to Read REG 0xc030 — PCIe Link Lost](/blog/igc-failed-to-read-reg-0xc030-pcie-link-lost/) — another "the device wedged and the log names the engine first" hardware fault, with the same discipline of reading the first kernel line before the driver's follow-on errors.
- [NVMe controller is down (csts 0xffffffff): APST vs link](/blog/nvme-controller-is-down-csts-0xffffffff-apst-vs-link/) — the same pattern of a controller that stops answering and a host that resets and recovers, on a different subsystem.
- [i226-V on N100/N150 Mini PCs: "can't disable ASPM; OS doesn't have ASPM control" Is a Refused Workaround](/blog/i226-v-cant-disable-aspm-os-doesnt-have-aspm-control/) — why a kernel parameter that reads back as set can still be a refused workaround, a useful contrast to `amdgpu.cwsr_enable=0` (which is read-only and must come from the kernel command line).
- [Realtek RTL8168h (r8169) No Link & PCIe DPC Error: SEND_LTR_MSG Fix](/blog/realtek-rtl8168h-r8169-pcie-dpc-send-ltr-msg-no-link-fix/) — a "hardware error" that turned out to be a driver/firmware choice, with a version timeline and rollback section like the firmware path above.
