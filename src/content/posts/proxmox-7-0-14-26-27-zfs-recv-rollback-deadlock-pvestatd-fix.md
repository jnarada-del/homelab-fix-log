---
title: 'Proxmox 7.0.14-26 & 7.0.14-27 ZFS Receive/Rollback Deadlock: pvestatd D-State Hang (OpenZFS #19013)'
description: 'Proxmox kernel 7.0.14-26 and 7.0.14-27 deadlock ZFS receive or rollback on mounted datasets, hanging pvestatd in D state. Pin 7.0.14-25 or move to 7.0.14-28.'
pubDate: 2027-01-01
updatedDate: 2027-01-01
category: "Proxmox"
tags:
  - proxmox
  - zfs
  - openzfs
  - kernel
  - troubleshooting
testedVersion: "Proxmox VE 9.2–9.3 (pve-kernel 7.0.14-26 – 7.0.14-27-pve; fixed in 7.0.14-28+) / OpenZFS 2.4.5 & 2.3.10"
heroImage: "/images/proxmox-7-0-14-26-27-zfs-recv-rollback-deadlock-pvestatd-fix.jpg"
heroImageAlt: "Isometric illustration of a brushed silver server tower on a white plinth linked by a glass tube of glowing mint cubes to a silver storage vault cube, the tube pinched shut by two interlocked frosted amber clamps with a small glass padlock hanging beside it and a tiny glass hourglass of mint sand at the plinth edge"
faq:
  - q: "Which Proxmox kernel versions have the ZFS receive/rollback deadlock?"
    a: >-
      Only pve-kernel 7.0.14-26-pve (2026-10-22) and 7.0.14-27-pve (2026-10-31). 7.0.14-26 backported OpenZFS PR #19013 (commit 8eb65b0, "Linux: drop cached pages in zfs_rezget()") for Proxmox bug #7653. 7.0.14-27's changelog says it reverted that fix, but the build reused outdated ZFS sources prepared before the drop, so the patch was still inside the package and the deadlock stayed. 7.0.14-28-pve (2026-11-02) actually removed it; 7.0.14-28 through 7.0.14-37 (the newest package in trixie pve-no-subscription on 2027-01-01) and 7.0.14-38 (pvetest, 2026-12-28) are not affected, and Proxmox's ZFS stays at 2.4.4-pve1. 7.0.14-24 and 7.0.14-25 are also safe, and 7.0.14-25 is the pin target. Separately, upstream OpenZFS 2.4.5 (2026-12-03) and 2.3.10 (2026-12-23) shipped the same change, so a self-installed OpenZFS 2.4.5 or 2.3.10 module is affected again (issue #20155).
  - q: "Does the deadlock only happen with encrypted datasets or zfs receive like syncoid?"
    a: >-
      No. The first report (Proxmox forum thread 187369, 2026-10-31) used syncoid replication into encrypted datasets, but neither encryption nor a particular replication tool is part of the trigger. Any mounted dataset whose files are being accessed at the moment zfs_resume_fs() resumes it can deadlock: the rollback or receive path calls zfs_rezget() while holding z_teardown_lock as writer, and zfs_rezget() now calls truncate_inode_pages(), which waits for the folio lock that a concurrent page fault holds while zfs_getpage() waits for z_teardown_lock. oh-forf reproduced it on a plain dataset on a file-backed pool with a loop of zfs rollback (no encryption, no receive); issue #20155 reproduced it with zfs rollback while fio reads through mmap; and wrouesnel hit it on a production host with zfs receive -F when a process exec'd a binary stored on the dataset about 3 seconds after the stream ended. An idle dataset with no page faults, mmap reads or writeback during the resume window usually survives.
  - q: "Is there an upstream OpenZFS fix for the zfs_rezget deadlock yet?"
    a: >-
      Not merged as of 2027-01-01. PR #19013 itself is merged (2026-09-03, merge commit 8eb65b0) and shipped in zfs-2.4.5 (2026-12-03) and zfs-2.3.10 (2026-12-23, via the 2.3.10 patchset PR #20211 that includes commit ca375c5). The backport PRs #19526 (2.4.5-staging) and #19527 (2.3.10-staging) are open drafts. PR #19764 ("Linux: don't wait for page locks in zfs_rezget()", oh-forf) was closed on 2026-11-09 in favour of Proxmox developer Thomas Lamprecht's rezget-teardown-deadlock branch, which wrouesnel tested successfully on 2.4.5 and master on 2026-12-07, but no pull request for it existed as of 2026-12-11 and issue #20155 (opened 2026-12-04) was still open. Proxmox's own fix was simply to drop the #19013 patch in pve-kernel 7.0.14-28. A separate related deadlock in posix_fadvise() is tracked in issue #19765.
sources:
  - title: "Proxmox Support Forum — Kernel 7.0.14-26 makes zfs replication hang on receive (jdavidpeter, 2026-10-31; pvestatd/libvips worker/zfs D-state stacks; t.lamprecht: reproduced, notified upstream, boot 7.0.14-25; 2026-11-01 pinning 7.0.14-25 resolved it; fetched 2027-01-01)"
    url: "https://forum.proxmox.com/threads/kernel-7-0-14-26-makes-zfs-replication-hang-on-receive.187369/"
  - title: "openzfs/zfs PR #19013 — Linux: drop cached pages in zfs_rezget() (fix stale page cache after rollback) (cppudge; created 2026-08-29; merged 2026-09-03; merge commit 8eb65b0ea563945280217d14fae82ea59580b774; +9/−0 in module/os/linux/zfs/zfs_znode_os.c; ThomasLamprecht comment 2026-10-31 on the deadlock; fetched 2027-01-01)"
    url: "https://github.com/openzfs/zfs/pull/19013"
  - title: "openzfs/zfs PR #19526 — Backport to 2.4.5: Linux: drop cached pages in zfs_rezget() (oh-forf; opened 2026-10-22; open draft; updated 2026-12-07; oh-forf 2026-10-31 reproducer matrix: 7.0.14-24-pve 398 rollbacks/90 s no hang, 7.0.14-26-pve hangs on first rollback, 2.4.5-staging + ccc1ab5 hangs on first rollback; fetched 2027-01-01)"
    url: "https://github.com/openzfs/zfs/pull/19526"
  - title: "openzfs/zfs PR #19527 — Backport to 2.3.10: Linux: drop cached pages in zfs_rezget() (open draft; updated 2026-11-13; fetched 2027-01-01)"
    url: "https://github.com/openzfs/zfs/pull/19527"
  - title: "openzfs/zfs issue #20155 — ZFS 2.4.5: deadlock on rollback of mounted filesystem if a process reads from files via mmap (siv0, opened 2026-12-04; open; 5 comments; updated 2026-12-07; kernel 7.0.14-31-pve and 7.3.7, OpenZFS 2.4.5; wrouesnel production zfs receive -F + exec report and VM test matrix; fetched 2027-01-01)"
    url: "https://github.com/openzfs/zfs/issues/20155"
  - title: "openzfs/zfs PR #19764 — Linux: don't wait for page locks in zfs_rezget() (oh-forf; created 2026-11-07; closed 2026-11-09; ThomasLamprecht review pointing to rezget-teardown-deadlock branch; fetched 2027-01-01)"
    url: "https://github.com/openzfs/zfs/pull/19764"
  - title: "openzfs/zfs issue #19765 — Linux: posix_fadvise() deadlocks with zfs rollback / zfs receive -F (zpl_fadvise() holds the teardown lock across a page-cache flush) (oh-forf; fetched 2027-01-01)"
    url: "https://github.com/openzfs/zfs/issues/19765"
  - title: "openzfs/zfs PR #20211 — zfs-2.3.10 patchset (tonyhutter; merged 2026-12-23; includes ca375c5 'Linux: drop cached pages in zfs_rezget()'; wrouesnel 2026-12-11 test comment; fetched 2027-01-01)"
    url: "https://github.com/openzfs/zfs/pull/20211"
  - title: "openzfs/zfs release zfs-2.4.5 (published 2026-12-03; release notes list 'Linux: drop cached pages in zfs_rezget() #10931 #19013'; fetched 2027-01-01)"
    url: "https://github.com/openzfs/zfs/releases/tag/zfs-2.4.5"
  - title: "openzfs/zfs release zfs-2.3.10 (published 2026-12-23; release notes list 'Linux: drop cached pages in zfs_rezget() #10931 #19013'; fetched 2027-01-01)"
    url: "https://github.com/openzfs/zfs/releases/tag/zfs-2.3.10"
  - title: "proxmox/pve-kernel commit 4e21f82099bf — bump version to 7.0.14-26 (Thomas Lamprecht, 2026-10-22; changelog entry 'fix #7653: ZFS: fix memory-mapped files serving stale data after a rollback or a receive'; fetched 2027-01-01)"
    url: "https://github.com/proxmox/pve-kernel/commit/4e21f82099bf0c52b0acde5aed6495755311f5d2"
  - title: "proxmox/pve-kernel commit b31878457e9d — cherry-pick ZFS fixes for #7653 and #8178 (2026-10-22; updates submodules/zfsonlinux; fetched 2027-01-01)"
    url: "https://github.com/proxmox/pve-kernel/commit/b31878457e9d1b11895d8bf77d7399e38d530f39"
  - title: "proxmox/pve-kernel commit bca939f5ed85 — update ZFS submodule to drop the fix that deadlocks receive (2026-10-31; fetched 2027-01-01)"
    url: "https://github.com/proxmox/pve-kernel/commit/bca939f5ed853969387429558339580880ba424f"
  - title: "proxmox/pve-kernel commit 9cc8f709e9ad — update ZFS submodule to really drop the fix that deadlocks receive (2026-11-02; '7.0.14-27 ... build reused ZFS sources prepared before the drop, so it still contains the fix'; fetched 2027-01-01)"
    url: "https://github.com/proxmox/pve-kernel/commit/9cc8f709e9ad1080d1914c4784fece2e00a6f92e"
  - title: "proxmox/pve-kernel debian/changelog — proxmox-kernel-7.0 7.0.14-26 (2026-10-22), 7.0.14-27 (2026-10-31), 7.0.14-28 (2026-11-02, 'actually revert'), 7.0.14-37 (2026-12-23), 7.0.14-38 (2026-12-28); fetched 2027-01-01"
    url: "https://github.com/proxmox/pve-kernel/blob/master/debian/changelog"
  - title: "proxmox/zfsonlinux commit 9ec8ca7076d6 — fix #7653: d/patches: cherry-pick fix for stale page-cache on receive/rollback (Stoiko Ivanov, committed 2026-10-22; adds debian/patches/0025-Linux-drop-cached-pages-in-zfs_rezget.patch; fetched 2027-01-01)"
    url: "https://git.proxmox.com/?p=zfsonlinux.git;a=commit;h=9ec8ca7076d660a1c37b37fb90cf126a46713de4"
  - title: "proxmox/zfsonlinux commit 1330a6434a0e — d/patches: drop zfs_rezget page cache fix that deadlocks receive (Thomas Lamprecht, 2026-10-31; deletes patch 0025; 'Upstream proposes the same change for the 2.4.5 and 2.3.10 releases'; fetched 2027-01-01)"
    url: "https://git.proxmox.com/?p=zfsonlinux.git;a=commit;h=1330a6434a0e183d01a0f736a02918e254d79b0d"
  - title: "proxmox/zfsonlinux summary — last change 2026-11-02 'Merge commit dropping the zfs_rezget page cache fix master'; latest bump 2.4.4-pve1 (fetched 2027-01-01)"
    url: "https://git.proxmox.com/?a=summary&p=zfsonlinux.git"
  - title: "Proxmox package index, trixie pve-no-subscription (read 2027-01-01: proxmox-kernel-7.0.14-37-pve newest, zfsutils-linux 2.4.4-pve1) and pvetest (proxmox-kernel-7.0.14-38-pve present)"
    url: "https://download.proxmox.com/debian/pve/dists/trixie/pve-no-subscription/binary-amd64/Packages.gz"
  - title: "Proxmox VE Documentation — Host Bootloader: proxmox-boot-tool kernel pin / unpin / refresh, --next-boot, pin should be removed as soon as possible (fetched 2027-01-01)"
    url: "https://pve.proxmox.com/wiki/Host%5FBootloader"
  - title: "FreeBSD src commit cdf74673bc — zfs: Fix a deadlock between page busy and the teardown lock (markjdb, 2021-12-12; zfs_rezget() purges only valid pages with vn_pages_remove_valid; cited by ThomasLamprecht as the earlier FreeBSD fix)"
    url: "https://github.com/freebsd/freebsd-src/commit/cdf74673bc7993a02264210b796a77193357966c"
  - title: "openzfs/zfs issue #10931 — Kernel keeps caching previous contents of mmaped files after ZFS snapshot rollback (the stale page-cache bug #19013 set out to fix; referenced by PR #19013)"
    url: "https://github.com/openzfs/zfs/issues/10931"
draft: false
---

**Short answer:** Proxmox kernel **`7.0.14-26-pve`** and **`7.0.14-27-pve`** contain OpenZFS PR **#19013** (`truncate_inode_pages()` added to `zfs_rezget()`), which deadlocks a **`zfs receive` or `zfs rollback` into a mounted dataset** against a concurrent page fault or memory-mapped read on its files: `zfs_rezget()` waits for the folio lock while holding `z_teardown_lock`, the faulting reader holds the folio lock and waits for `z_teardown_lock` — so the whole dataset locks up, **`pvestatd` stalls in `D` state** reading `/proc/mounts`, the Web UI stops responding and a soft reboot cannot finish. **`7.0.14-27-pve`** is the trap: its changelog says it reverted the fix, but the build reused outdated ZFS sources and still shipped it. The real fix is **`pve-kernel 7.0.14-28-pve` or newer** (latest on 2027-01-01: `7.0.14-37-pve` in pve-no-subscription, `7.0.14-38-pve` in pvetest), or temporarily **pin `7.0.14-25-pve`** with `proxmox-boot-tool kernel pin`. Separately, upstream **OpenZFS 2.4.5 and 2.3.10** released with the change in December 2026, so self-installed 2.4.5/2.3.10 modules are affected again ([#20155](https://github.com/openzfs/zfs/issues/20155)).

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are on this page</strong> if a Proxmox VE 9.2/9.3 node runs <strong>pve-kernel 7.0.14-26-pve or 7.0.14-27-pve</strong> and a storage replication, <code>zfs receive</code> (for example syncoid) or <code>zfs rollback</code> into a mounted dataset hangs the pool: <code>INFO: task pvestatd:&lt;pid&gt; blocked for more than 122 seconds.</code> appears in the kernel log (then 368 seconds), the stack runs through <code>cv_wait_common</code> → <code>rrw_enter_read_impl</code> → <code>rrm_enter_read</code> → <code>zpl_show_devname</code> → <code>show_vfsmnt</code>, other tasks such as <code>libvips worker</code> sit in <code>D</code> state in <code>zfs_getpage</code> → <code>zpl_read_folio</code> → <code>filemap_fault</code>, and the blocked <code>zfs</code> task sits in <code>__folio_lock</code> → <code>truncate_inode_pages_range</code> → <code>truncate_inode_pages</code> → <code>zfs_rezget</code> → <code>zfs_resume_fs</code> → <code>zfs_ioc_recv_impl</code>. The Web UI is largely unusable because <code>pvestatd</code> is stuck, and a reboot blocks on ZFS. You are also on this page if you built or installed <strong>OpenZFS 2.4.5 or 2.3.10</strong> yourself (reported with 7.0.14-31-pve and mainline 7.3.7 in #20155). <strong>Not this bug:</strong> 7.0.14-24/-25 and 7.0.14-28 and newer Proxmox kernels as packaged by Proxmox; a <code>zpool</code> that hangs with no <code>zfs_rezget</code>/<code>truncate_inode_pages</code> frame (other writeback deadlocks such as #19748, or the separate <code>posix_fadvise()</code> deadlock #19765); and an SDN, bootloader or NIC failure after the same upgrade — see the related Proxmox posts at the end.</p>
</div>

**Verified against 2027-01-01:** the Proxmox Support Forum thread of 2026-10-31 (`jdavidpeter`, Proxmox VE 9.2.24 on `7.0.14-26-pve`; reply by `t.lamprecht` and the 2026-11-01 confirmation that pinning `7.0.14-25-pve` resolved it); OpenZFS PR `#19013` (merged 2026-09-03, merge commit `8eb65b0`, +9/−0 in `module/os/linux/zfs/zfs_znode_os.c`) and Thomas Lamprecht's 2026-10-31 analysis comment on it; PR `#19526` (oh-forf, draft, updated 2026-12-07) with the three-way reproducer matrix, and PR `#19527` (draft, updated 2026-11-13); issue `#20155` (siv0, opened 2026-12-04, 5 comments, updated 2026-12-07) and PR `#19764` (closed 2026-11-09); release notes of `zfs-2.4.5` (2026-12-03) and `zfs-2.3.10` (2026-12-23) and the merged patchset PR `#20211`; `proxmox/pve-kernel` commits `b3187845` (2026-10-22), `4e21f82` (bump 7.0.14-26), `bca939f5` (2026-10-31), `9cc8f709` (2026-11-02, "really drop"); `proxmox/zfsonlinux` commits `9ec8ca70` (2026-10-22 cherry-pick) and `1330a643` (2026-10-31 drop); the `proxmox-kernel-7.0` `debian/changelog` entries through `7.0.14-38` (2026-12-28); and the live trixie package indexes read today (**pve-no-subscription**: newest `proxmox-kernel-7.0.14-37-pve`, `zfsutils-linux 2.4.4-pve1`; **pvetest**: `proxmox-kernel-7.0.14-38-pve`).

## Which kernel and ZFS build is on your node?

Two different release trains carry the same `truncate_inode_pages()` change now: the Proxmox kernel packages of 2026-10-22 and 2026-10-31 (fixed on 2026-11-02), and upstream OpenZFS 2.4.5 / 2.3.10 (released in December 2026). Match your exact kernel and ZFS module version before touching anything.

| Kernel / ZFS build | Status | What it actually contains | What to do |
| :--- | :--- | :--- | :--- |
| `pve-kernel 7.0.14-24-pve` or `7.0.14-25-pve` (no backport) | **Not affected** | ZFS 2.4.4 without `#19013`. `7.0.14-25-pve` (2026-10-17) is what `t.lamprecht` told the reporter to boot and what `jdavidpeter` pinned on 2026-11-01 with success | Safe fallback. Pin `7.0.14-25-pve` only while you cannot move to 7.0.14-28+ (Path C) |
| `pve-kernel 7.0.14-26-pve` (2026-10-22, commit `4e21f82099bf`) | **Affected** | Changelog: `fix #7653: ZFS: fix memory-mapped files serving stale data after a rollback or a receive`. `zfsonlinux` commit `9ec8ca70` (2026-10-22) added `debian/patches/0025-Linux-drop-cached-pages-in-zfs_rezget.patch` | Upgrade to 7.0.14-28+ (Path B) or pin `7.0.14-25-pve` (Path C) |
| `pve-kernel 7.0.14-27-pve` (2026-10-31) — **the trap** | **Still affected** | Changelog says it reverted `#7653`, but the build reused ZFS sources prepared before the drop, so the package still contained the fix (`9cc8f709`, 2026-11-02: "the zfsonlinux commit it references was not on the master branch there") | **Do not stop at 7.0.14-27.** Upgrade to 7.0.14-28 or newer, or pin `7.0.14-25-pve` |
| `pve-kernel 7.0.14-28-pve` (2026-11-02) through `7.0.14-37-pve` (2026-12-23, newest in pve-no-subscription on 2027-01-01) and `7.0.14-38-pve` (2026-12-28, pvetest) | **Fixed** | Changelog 7.0.14-28: "ZFS: actually revert the fix for memory-mapped files serving stale data after a rollback or receive (#7653). The 7.0.14-27 package still contained it, as its build reused outdated ZFS sources". `zfsonlinux` master dropped patch `0025` on 2026-11-02 (`1330a643`, merge `7970b719`); Proxmox's ZFS remains `2.4.4-pve1` (`zfsutils-linux` 2.4.4-pve1) | The real fix. Stay current; the stale page cache of #7653 returns as a known trade-off (pitfall 9) |
| Upstream **OpenZFS 2.4.5** (2026-12-03) or **2.3.10** (2026-12-23), or master | **Affected again** | Both releases list `Linux: drop cached pages in zfs_rezget() #10931 #19013` (2.3.10 via merged patchset `#20211`, commit `ca375c5`). Issue `#20155` (siv0, 2026-12-04) reports the deadlock with OpenZFS 2.4.5 on kernel `7.0.14-31-pve` and mainline `7.3.7`; wrouesnel hit it on 2.4.5 / kernel 6.18.64 with `zfs receive -F` and an `exec` | No upstream fix PR merged as of 2027-01-01 (`#19526`/`#19527` are open drafts). Use the distribution/Proxmox module `2.4.4-pve1` (with the patch dropped) or wait for the fix |
| "It only happens on **encrypted** datasets or with syncoid" | **Myth** | The 2026-10-31 report used syncoid into encrypted datasets, but the trigger is any mounted dataset whose pages are faulted in during `zfs_resume_fs()`. oh-forf's reproducer is a plain dataset on a file vdev; `#20155` uses `zfs rollback` with fio `mmap`; wrouesnel's production case is an incremental `zfs receive -F -s` and a binary `exec` | Treat every mounted dataset that receives replication or is rolled back as exposed on 7.0.14-26/-27 and OpenZFS 2.4.5/2.3.10 |
| `pvestatd` stuck in `D` state: "restart `pvestatd`", "`pvestatd` is a pve-manager bug", or `echo 0 > /proc/sys/kernel/hung_task_timeout_secs` | **Not the cause / not a fix** | `pvestatd` is a victim: it reads `/proc/mounts`, reaches `zpl_show_devname()` → `rrm_enter_read()` → `rrw_enter_read_impl` and waits on `z_teardown_lock`, which the blocked `zfs_rezget()` holds as writer. The `echo 0` line printed in the log only disables the "blocked for more than 122 seconds" message | Fix the kernel/ZFS build (Path B or C); expect to need a hard reset if the dataset is already hung (Path D) |
| `zfs rollback` only, no `zfs receive` running | **Affected too** | Both paths call `zfs_resume_fs()` → `zfs_rezget()`: `zfs_ioc_recv_impl` in the forum trace, `zfs_ioc_rollback` in `#20155` and in oh-forf's rollback loop | Same fix. Test rollbacks with a throwaway dataset only after moving to a fixed kernel |

![Isometric illustration of a brushed silver diagnostic console on a white plinth holding four clear glass vials in a row — mint cubes, amber cubes, amber cubes behind a frosted amber stopper, and mint cubes with a small silver badge — with a slim silver pointer hovering above](/images/proxmox-7-0-14-26-27-zfs-recv-rollback-deadlock-pvestatd-fix-1.jpg)

## What the hung-task log looks like: three D-state stacks

This is the kernel log from Proxmox forum thread 187369 (`jdavidpeter`, `7.0.14-26-pve`, first reports at 122 seconds on 2026-10-30 19:45:27, then 368 seconds at 19:49:33), trimmed to the relevant frames but otherwise as posted:

```text
INFO: task pvestatd:2905 blocked for more than 122 seconds.
      Tainted: P           O        7.0.14-26-pve #1
"echo 0 > /proc/sys/kernel/hung_task_timeout_secs" disables this message.
task:pvestatd        state:D stack:0     pid:2905  tgid:2905  ppid:1
Call Trace:
 <TASK>
 cv_wait_common+0x10a/0x140 [spl]
 __cv_wait+0x15/0x30 [spl]
 rrw_enter_read_impl+0x53/0x1a0 [zfs]
 rrm_enter_read+0x3f/0x50 [zfs]
 zpl_show_devname+0x34/0x140 [zfs]
 show_vfsmnt+0x54/0x180
 m_show+0x1a/0x30
 seq_read_iter+0x2c8/0x490
 vfs_read+0x274/0x390
 ksys_read+0x6f/0xf0

INFO: task libvips worker:363640 blocked for more than 122 seconds.
 rrw_enter_read_impl+0x53/0x1a0 [zfs]
 rrm_enter_read+0x3f/0x50 [zfs]
 zfs_getpage+0x61/0x370 [zfs]
 zpl_read_folio+0x3e/0x70 [zfs]
 filemap_read_folio+0x42/0xf0
 filemap_fault+0xa27/0x1300
 __do_fault+0x3d/0x190
 do_fault+0x33a/0x580
 __handle_mm_fault+0x9c4/0x1020
 do_user_addr_fault+0x2f8/0x820
 exc_page_fault+0x81/0x1c0

INFO: task zfs:20661 blocked for more than 122 seconds.
task:zfs             state:D stack:0     pid:20661 tgid:20661 ppid:20656
 folio_wait_bit_common+0x136/0x330
 __folio_lock+0x17/0x30
 truncate_inode_pages_range+0x484/0x4e0
 truncate_inode_pages+0x15/0x30
 zfs_rezget+0x152/0x810 [zfs]
 zfs_resume_fs+0x2bd/0x4a0 [zfs]
 zfs_ioc_recv_impl.constprop.0+0x6e4/0x13e0 [zfs]
 zfs_ioc_recv_new+0x356/0x3c0 [zfs]
 zfsdev_ioctl_common+0x525/0x970 [zfs]
 zfsdev_ioctl+0x57/0xf0 [zfs]
 __x64_sys_ioctl+0xa5/0x100
```

Read the three call traces together and the cycle is complete:

- **`zfs` (the receive ioctl) owns `z_teardown_lock` as writer** and is inside `zfs_resume_fs()` → `zfs_rezget()` → `truncate_inode_pages_range()`, sleeping in `__folio_lock` on a page lock.
- **`libvips worker` took a page fault on a memory-mapped file** of the dataset: `filemap_fault()` locked the folio, then `zfs_getpage()` called `rrm_enter_read()` and is waiting for `z_teardown_lock`. It holds the exact folio lock that `truncate_inode_pages_range()` wants.
- **`pvestatd` is only collateral**: any reader of `/proc/mounts` runs `show_vfsmnt()` → `zpl_show_devname()` → `rrm_enter_read()`, so it queues behind the writer-held `z_teardown_lock` too. That is why the Web UI becomes largely useless (PVE relies on `pvestatd` statistics) and why a soft reboot can also block: `umount`, snapshot expiry and mount-table readers hit the same lock, as wrouesnel described in `#20155` (load average reached about 114 on the production host).

## Why the fix deadlocks: AB-BA lock-order inversion between `zfs_resume_fs()` and `zfs_getpage()`

The change itself is nine lines. PR `#19013` ("Linux: drop cached pages in `zfs_rezget()` (fix stale page cache after rollback)", cppudge, merged 2026-09-03, merge commit `8eb65b0`) closes the old issue `#10931`: after a `zfs rollback` or `zfs recv -F` of a mounted dataset, files whose object number, generation and size did not change kept serving stale pages from the Linux page cache. The FreeBSD port already handled this in its `zfs_rezget()`; the Linux port did not (`module/os/linux/zfs/zfs_znode_os.c`, around line 1201):

```c
/* module/os/linux/zfs/zfs_znode_os.c — from PR #19013 (merge commit 8eb65b0) */
int
zfs_rezget(znode_t *zp)
{
	...
	if (zp->z_is_ctldir)
		return (0);

	/*
	 * Drop cached pages before reloading the znode.  After a rollback or
	 * a forced receive the object may hold different data under the same
	 * inode, size and generation; stale Uptodate pages would otherwise be
	 * served by mappedread() and mmap() (see #10931).  FreeBSD does the
	 * same here via vn_pages_remove().
	 */
	truncate_inode_pages(ZTOI(zp)->i_mapping, 0);
```

The problem is *where* `zfs_rezget()` runs. In the rollback and receive paths, `zfs_resume_fs()` calls it **with `z_teardown_lock` already held as writer**. `truncate_inode_pages()` then walks the inode's page cache and takes the lock of every resident folio — but a page-fault or writeback thread may be holding that folio lock while it waits to enter the filesystem. Thomas Lamprecht's analysis on PR `#19013`, 2026-10-31:

```text
zfs:    __folio_lock <- truncate_inode_pages_range <- zfs_rezget <- zfs_resume_fs   (holds z_teardown_lock writer)
reader: rrm_enter_read <- zfs_getpage <- zpl_read_folio <- filemap_fault            (holds folio lock)
flush:  rrm_enter_read <- zfs_putpage <- zpl_writepages
```

- **Thread A (receive/rollback):** holds `z_teardown_lock` (writer) → wants the folio lock.
- **Thread B (page fault / mmap read / readahead / `exec`):** holds the folio lock → wants `z_teardown_lock` (reader) inside `zfs_getpage()`.
- **AB-BA deadlock.** Neither can release what the other needs, and the writer-held teardown lock freezes every other access to the dataset, including `zpl_show_devname()` via `/proc/mounts`.

Two details decide how easily you hit it:

- **An `mmap` reader is not required.** wrouesnel showed in `#20155` that a dirty shared mapping written back with `msync()` deadlocks on the first rollback too (the `zfs_putpage()` path), and that a plain `exec` of a binary stored on the dataset takes the same `filemap_fault()` path. His production receive deadlocked about 3 seconds after the stream ended when a process exec'd a binary from that dataset. An `exec` loop alone did not hit the window in 300 seconds (1,988 rollbacks, 94 `recv -F`), so the race is narrow — but real.
- **FreeBSD had the same lock order and fixed it differently.** Commit `cdf74673bc` (2021-12-12, markjdb, "zfs: Fix a deadlock between page busy and the teardown lock") observes that `zfs_rezget()` only needs to purge pages marked valid; pages busied by the fault handler are by definition invalid, so it uses `vn_pages_remove_valid()` instead of waiting for them. Lamprecht pointed to this on 2026-10-31 as the direction a Linux fix would need: skip folios that are not uptodate instead of waiting on them.

### The reproduction matrix (oh-forf, PR #19526 and #19764)

oh-forf reproduced the hang within seconds on a pool on a file vdev with four 16 MiB files, four reader processes looping `mmap` → read 512 random pages → `munmap` → `posix_fadvise(DONTNEED)`, while a foreground loop rewrote one page and ran `zfs rollback` to a snapshot (20 seconds without return counted as a hang):

| Kernel / module | Rollback result (90 s loop) | Stack / note |
| :--- | :--- | :--- |
| stock `7.0.14-24-pve` (no patch, ZFS 2.4.4) | **398 rollbacks in 90 s, no hang** | Pre-#19013 behaviour, but the #10931 stale page cache exists |
| `7.0.14-26-pve` (Proxmox build of 2.4.4 with the #19013 backport) | **Hangs on the first rollback** | `zfs rollback: __folio_lock ← truncate_inode_pages_range ← truncate_inode_pages ← zfs_rezget ← zfs_resume_fs ← zfs_ioc_rollback` |
| `2.4.5-staging` + `ccc1ab5` (the head of PR `#19526`, built out of tree against the `-24` headers) | **Hangs on the first rollback** | Same stacks; both backports (`#19526`, `#19527`) set back to draft on 2026-10-31 |
| master with `truncate_inode_pages()` (`#19013`) — PR `#19764` test table | **Hangs** (mmap readers, dirty mmap writers + `sync -f`), stale data with the stock code | ZTS test `mmap_rollback_fault` fails in ~2 minutes on master |
| 7.0.14-28+ Proxmox kernel (`2.4.4-pve1`, patch dropped 2026-11-02) | Patch removed — the deadlock path is gone | Trade-off: #10931 stale page cache returns (pitfall 9) |
| Upstream OpenZFS **2.4.5** (2026-12-03) and **2.3.10** (2026-12-23) | **Deadlock present** again (siv0 `#20155`; wrouesnel 2.4.5 VM tests: hang on the 1st rollback 2/2 and 1st `recv -F` 1/1) | `#20211` (2.3.10 patchset) included `ca375c5`; `#19526`/`#19527` were never merged |

![Isometric illustration of two brushed silver gear rings interlocked at a right angle on a white plinth, each holding a small clear glass key the other needs, with a frosted amber ring wedged at the contact point and glowing mint cubes stalled inside a clear glass box](/images/proxmox-7-0-14-26-27-zfs-recv-rollback-deadlock-pvestatd-fix-2.jpg)

## Version timeline: 7.0.14-26 shipped it, 7.0.14-27 claimed to remove it, 7.0.14-28 really did

| Date (2026) | Version / commit | What actually happened |
| :--- | :--- | :--- |
| 2026-08-29 | OpenZFS PR `#19013` opened (cppudge) | Fixes `#10931` stale page cache after rollback / `recv -F`; closes `#10931` |
| 2026-09-03 | PR `#19013` merged (`8eb65b0`) | Adds `truncate_inode_pages(ZTOI(zp)->i_mapping, 0)` to `zfs_rezget()` |
| 2026-10-20 | Stoiko Ivanov, `zfsonlinux` commit `9ec8ca70` (committed 2026-10-22) | `fix #7653: d/patches: cherry-pick fix for stale page-cache on receive/rollback` — adds `debian/patches/0025-Linux-drop-cached-pages-in-zfs_rezget.patch` |
| 2026-10-22 | `pve-kernel 7.0.14-26-pve` (`4e21f82099bf`) | Changelog: `fix #7653: ZFS: fix memory-mapped files serving stale data...`; ZFS patch `0025` included |
| 2026-10-31 | Forum thread 187369; PR `#19013` comment and `#19526` comment by Thomas Lamprecht | Reproduces the deadlock; says "until someone does this should not be merged for backports"; advises booting `7.0.14-25-pve`; oh-forf marks `#19526`/`#19527` draft |
| 2026-10-31 | `zfsonlinux` commit `1330a643`; `pve-kernel` commit `bca939f5`; `7.0.14-27-pve` | Patch `0025` dropped — but the 7.0.14-27 build reused ZFS sources prepared before the drop, so the package **still contained the fix**; the referenced `zfsonlinux` commit was not on its master branch |
| 2026-11-01 | Forum reply by jdavidpeter | "After pinning 7.0.14-25-pve the issue resolved" |
| 2026-11-02 | `zfsonlinux` merge `7970b719`; `pve-kernel` commit `9cc8f709`; `7.0.14-28-pve` (changelog Mon, 02 Nov 2026) | "ZFS: actually revert the fix…" — ZFS submodule updated to master with the patch really dropped; this is the first fixed package |
| 2026-11-07 → 11-09 | PR `#19764` opened and closed | oh-forf's fix (trylock pages, drop without sleeping); closed in favour of Lamprecht's `rezget-teardown-deadlock` branch; no PR for that branch as of 2026-12-07 |
| 2026-12-03 | OpenZFS **2.4.5** release | Includes `#19013` (`Linux: drop cached pages in zfs_rezget() #10931 #19013`) |
| 2026-12-04 | OpenZFS issue `#20155` (siv0) | Deadlock reported with OpenZFS 2.4.5 on kernel `7.0.14-31-pve` and `7.3.7`; `zfs rollback` with fio `mmap` |
| 2026-12-07 | `#20155` comments by wrouesnel | Production 2.4.5 `zfs receive -F` + `exec` deadlock; VM matrix on 2.4.5 and master; Lamprecht `rezget-teardown-deadlock` passes 3/3; `#19526`/`#19527` still open drafts |
| 2026-12-23 | OpenZFS **2.3.10** release (patchset `#20211` merged) | Includes `ca375c5` "Linux: drop cached pages in zfs_rezget()" — the deadlock ships in 2.3.10 too (wrouesnel reproduced it on `8d97b425cb` 3/3 on 2026-12-11) |
| 2026-12-23 / 12-28 | `pve-kernel 7.0.14-37-pve` / `7.0.14-38-pve` | No ZFS changes after `-28`; newest in pve-no-subscription is `7.0.14-37-pve` (pvetest has `7.0.14-38-pve`); `zfsutils-linux` stays `2.4.4-pve1` |
| 2027-01-01 | State checked | No upstream fix PR merged; `#20155` open; Proxmox packages `7.0.14-28+` unaffected |

![Isometric illustration of a brushed silver diagnostic console on a white plinth holding three tall clear glass cylinders filled with neat stacks of frosted glass discs, a polished silver magnifying glass hovering over the middle cylinder and a small amber wedge stuck between two discs](/images/proxmox-7-0-14-26-27-zfs-recv-rollback-deadlock-pvestatd-fix-3.jpg)

## Path A — Identify the kernel, ZFS module and whether you are already hung

Run these read-only checks on the node before changing anything. Commands 1–3 tell you which build you have; commands 4–5 tell you whether a deadlock is in progress.

```bash
# 1. Pin the two facts that decide this bug: the running kernel and the ZFS module version.
uname -r
pveversion -v | grep -E 'pve-kernel-7\.0|zfsutils-linux|zfs-linux'
# Affected Proxmox packages: 7.0.14-26-pve and 7.0.14-27-pve (ZFS 2.4.4-pve1 with patch 0025).
# Fixed Proxmox packages: 7.0.14-28-pve and newer (7.0.14-37-pve is newest in pve-no-subscription on 2027-01-01).
```

```bash
# 2. List installed kernels and see whether a pin is already active (proxmox-boot-tool systems).
proxmox-boot-tool kernel list
proxmox-boot-tool status
# The running or pinned entry is marked in the list; "7.0.14-25-pve" must be installed to use as a fallback.
```

```bash
# 3. Read the ZFS module version the kernel actually loaded (catches self-installed OpenZFS 2.4.5 / 2.3.10).
cat /sys/module/zfs/version
# 2.4.4-pve1 with a 7.0.14-28+ kernel = Proxmox fixed build. "2.4.5" or "2.3.10" = upstream release that carries #19013 again.
```

```bash
# 4. Look for tasks stuck in D state and see which wait channel they are on.
ps -eo pid,stat,wchan:28,comm | awk '$2 ~ /^D/'
# pvestatd, zfs, libvips worker (or any reader/exec on the dataset) in D state during a receive/rollback is the signature.
```

```bash
# 5. Confirm the kernel's hung-task signature in the log (the timeout defaults to 120 s, hence "more than 122 seconds").
cat /proc/sys/kernel/hung_task_timeout_secs
dmesg -T | grep -E 'blocked for more than|zfs_rezget|truncate_inode_pages|rrm_enter_read|zpl_show_devname' | tail -40
# Expect the three stacks in the order shown above: pvestatd, a reader/exec task, and zfs ... zfs_rezget <- zfs_resume_fs <- zfs_ioc_recv_impl / zfs_ioc_rollback.
```

If the checks show `7.0.14-26-pve` or `7.0.14-27-pve`, or a `2.4.5`/`2.3.10` ZFS module, continue to Path B (Proxmox package) or Path C (pin). Path D covers a node that is already stuck.

## Path B — Upgrade to pve-kernel 7.0.14-28 or newer (the real fix)

Proxmox's own fix is the reverted patch in `7.0.14-28-pve` (2026-11-02, changelog "actually revert"). Every kernel after it, through `7.0.14-37-pve` in pve-no-subscription and `7.0.14-38-pve` in pvetest on 2027-01-01, carries the revert and ships ZFS `2.4.4-pve1`.

```bash
# 6. Refresh the package index and see which kernel candidate your repository offers.
apt update
apt-cache policy proxmox-kernel-7.0 | head -12
# On 2027-01-01 the trixie pve-no-subscription candidate is 7.0.14-37 (7.0.14-38 in pvetest); anything 7.0.14-28 or newer has the fix.
```

```bash
# 7. Install the fixed kernel explicitly (name your candidate from step 6), keeping the old one installed as fallback.
apt install proxmox-kernel-7.0.14-37-pve
# Use --only-upgrade or apt full-upgrade if you prefer tracking the proxmox-kernel-7.0 metapackage.
```

```bash
# 8. Boot into it and verify the running version and module version.
reboot
# after the node is back:
uname -r                     # expect 7.0.14-37-pve (or any 7.0.14-28-pve and newer)
cat /sys/module/zfs/version  # expect 2.4.4-pve1
```

```bash
# 9. Confirm the deadlock is gone with a throwaway dataset — never test on production data.
zfs create -p rpool/zfsdeadlock-test
dd if=/dev/urandom of=/rpool/zfsdeadlock-test/f1.bin bs=1M count=16 status=none
zfs snapshot rpool/zfsdeadlock-test@a
zfs rollback rpool/zfsdeadlock-test@a && echo "rollback returned"
zfs destroy -r rpool/zfsdeadlock-test
# On 7.0.14-26/-27 this rollback can hang with the three stacks from Path A if a reader faults the file; on 7.0.14-28+ it returns.
```

If `/sys/module/zfs/version` reports `2.4.5` or `2.3.10`, the loaded ZFS is not Proxmox's `2.4.4-pve1` build — the kernel upgrade alone does not remove `#19013`. Check `dkms status` and where the module comes from, and return to the Proxmox-packaged module (remove the external ZFS build, reinstall `zfsutils-linux` / the Proxmox kernel, reboot) or stay off rollback/receive-into-mounted-dataset workloads until an upstream fix lands. The Proxmox `zfsutils-linux` package on 2027-01-01 is `2.4.4-pve1`.

Two more points about Path B:

- **Do not stop at 7.0.14-27.** It reports the revert in its changelog but still contains the patch (`9cc8f709`). Check `uname -r` after the reboot, not the changelog line you read before it.
- **Upgrading does not remove the #10931 behaviour.** With the revert, a file that was memory-mapped and modified before a rollback or forced receive can again serve its pre-rollback pages from the page cache until evicted (the original bug `#19013` addressed). That is the documented trade-off of the Proxmox revert until a lock-order fix is merged upstream.

## Path C — Pin 7.0.14-25-pve temporarily (proxmox-boot-tool or GRUB)

If you cannot upgrade immediately — a maintenance window, a node in production replication — boot the previous kernel, which has no `#19013` patch. Proxmox developer Thomas Lamprecht's advice in the thread was exactly this: boot `7.0.14-25-pve` in the meantime, and `jdavidpeter` confirmed on 2026-11-01 that pinning `7.0.14-25-pve` resolved the hang.

```bash
# 10. Make sure the good kernel is installed, then pin it permanently (not --next-boot).
dpkg -l proxmox-kernel-7.0.14-25-pve | tail -1
proxmox-boot-tool kernel pin 7.0.14-25-pve
# --next-boot would only cover one boot and silently return to the broken kernel on the next reboot — use a plain pin.
```

```bash
# 11. Sync the ESPs (interactive runs prompt you; otherwise run refresh explicitly) and check the pin.
proxmox-boot-tool refresh
proxmox-boot-tool kernel list
# The pinned entry 7.0.14-25-pve should now be listed as pinned.
```

```bash
# 12. Reboot and verify which kernel actually came up.
reboot
# after reboot:
uname -r   # expect 7.0.14-25-pve
```

```bash
# 13. GRUB systems (non-proxmox-boot-tool, or Secure Boot enabled): pick the kernel in the GRUB menu.
#     At the boot menu choose "Advanced options for Proxmox VE GNU/Linux" -> "Proxmox VE GNU/Linux, with Linux 7.0.14-25-pve".
#     To make that choice persistent, edit /etc/default/grub (root shell, GRUB systems only):
#     GRUB_DEFAULT="Advanced options for Proxmox VE GNU/Linux>Proxmox VE GNU/Linux, with Linux 7.0.14-25-pve"
update-grub
```

```bash
# 14. After you move to 7.0.14-28 or newer, remove the pin — the Proxmox docs say to remove it as soon as possible.
proxmox-boot-tool kernel unpin
proxmox-boot-tool refresh
reboot
uname -r   # confirm the fixed kernel is the one running now
```

The pin only hides the deadlock; it leaves the node on an older kernel without later security patches. Treat it as a stopgap between Path A and Path B, and remove it with command 14 once `7.0.14-28-pve` or newer boots cleanly. On GRUB systems command 14 does not apply — revert `GRUB_DEFAULT` and run `update-grub` instead.

![Isometric illustration of a brushed silver server tower on a white plinth beside a rail of five silver cartridge slots, a silver boot-selector lever with a glass pin inserted into one slot, and a clear glass tube carrying glowing mint cubes past a thin mint ring toward a small silver storage box with a wrench resting on the plinth](/images/proxmox-7-0-14-26-27-zfs-recv-rollback-deadlock-pvestatd-fix-4.jpg)

## Path D — If the dataset is already hung in D state

There is no supported way to unwind the cycle from userland: the `zfs` task is in uninterruptible sleep (`D`) on `__folio_lock` while holding `z_teardown_lock`, and the reader holds the folio lock waiting for `z_teardown_lock`. `pvestatd` cannot be restarted out of it, and a soft reboot blocks on ZFS and mount-table reads (the forum reporter: "This prevents soft reboots, as the reboot itself is being blocked on zfs as well as renders the web UI largely useless").

```bash
# 15. If SSH still answers, capture evidence before losing the state to a reset (commands that touch the hung dataset may block).
date -Is > /root/zfs-hang-$(date +%F-%H%M).txt
uname -r >> /root/zfs-hang-$(date +%F-%H%M).txt
cat /sys/module/zfs/version >> /root/zfs-hang-$(date +%F-%H%M).txt
ps -eo pid,stat,wchan:28,comm | awk '$2 ~ /^D/' >> /root/zfs-hang-$(date +%F-%H%M).txt
for p in $(ps -eo pid,stat | awk '$2 ~ /^D/ {print $1}'); do echo "-- $p $(cat /proc/$p/comm)" >> /root/zfs-hang-$(date +%F-%H%M).txt; cat /proc/$p/stack >> /root/zfs-hang-$(date +%F-%H%M).txt 2>/dev/null; done
journalctl -k -b | grep -E 'blocked for more than|zfs_rezget|truncate_inode_pages|rrm_enter_read' | tail -80 >> /root/zfs-hang-$(date +%F-%H%M).txt
# If writing to the hung pool blocks, copy the log command output over the SSH session instead of redirecting to disk.
```

```bash
# 16. After the hard reset, boot on a fixed or pinned kernel first — never let the node come back on 7.0.14-26/-27 for the next job.
#     With proxmox-boot-tool: run step 10/11 (pin 7.0.14-25-pve) or step 6-8 (install 7.0.14-28+) from the console before starting replication.
uname -r
zpool status -x
```

Notes for Path D:

- **Do not set `hung_task_timeout_secs` to 0 as a "fix".** The line `"echo 0 > /proc/sys/kernel/hung_task_timeout_secs" disables this message.` appears in the kernel warning; it only silences future hung-task reports, the dataset stays deadlocked.
- **Expect an unclean shutdown.** A hard reset or power cycle is the only way out once both sides of the cycle are in `D` state; the hung-task suppression message even notes later reports are suppressed (`Future hung task reports are suppressed, see sysctl kernel.hung_task_warnings`). Plan for the normal ZFS import on the following boot and check `zpool status` before resuming replication.
- **Restarting services is wasted time.** Restarting `pvestatd` (or `pveproxy`) produces another `D`-state process because `/proc/mounts` reads block in `zpl_show_devname()`; killing `zfs` does not release a kernel-held `z_teardown_lock` either.

![Isometric illustration of a flat white testing board on a plinth holding a grid of ten small clear glass cubes — some glowing mint, some glowing amber, some frosted grey — with a small silver stopwatch dial beside the grid and a silver robotic arm with a mint tip hovering over one amber cube](/images/proxmox-7-0-14-26-27-zfs-recv-rollback-deadlock-pvestatd-fix-5.jpg)

## Ten pitfalls that turn a ZFS deadlock into an outage

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Trusting the **7.0.14-27** changelog line | "7.0.14-27 says it reverted the fix, so I only need to avoid 7.0.14-26" | The 7.0.14-27 build reused ZFS sources prepared before the drop and still contained patch `0025`; `9cc8f709` (2026-11-02) states the `zfsonlinux` commit it referenced "was not on the master branch there". The first package that truly drops the patch is `7.0.14-28-pve` |
| Assuming "encrypted datasets only" or "syncoid only" | "My datasets are not encrypted, so I am fine" | The first report used syncoid into encrypted datasets, but encryption is incidental. oh-forf's reproducer is a plain dataset on a file vdev with `zfs rollback`; `#20155` uses `zfs rollback` + fio `mmap`; wrouesnel used `zfs receive -F -s` + `exec` |
| `echo 0 > /proc/sys/kernel/hung_task_timeout_secs` | The warning text itself suggests it: `"echo 0 > ..." disables this message` | It only hides the report; the deadlock and D-state tasks remain, and the node still cannot reboot cleanly or serve its Web UI |
| `systemctl restart pvestatd` (or pveproxy) | `pvestatd` looks like the broken service | `pvestatd` is blocked reading `/proc/mounts` in `zpl_show_devname()` → `rrm_enter_read()` → `rrw_enter_read_impl`; it is a victim of `z_teardown_lock`, so restarting it just hangs the new PID in the same lock |
| Blaming `pve-manager`, a container, or the sync tool | "zfs receive hangs the pool" / "libvips worker is stuck" | The cycle is between `zfs_rezget()` (`truncate_inode_pages`) and the page-fault/writeback path (`zfs_getpage`/`zfs_putpage`); the sync tool and the victim process only supply the receive and the page fault |
| Waiting for `reboot` to finish | "Shutdown is hanging on unmount" | The busy dataset blocks `umount`, snapshot expiry and every mount-table reader on `z_teardown_lock`; the forum reporter and `#20155` both show a soft reboot cannot complete — plan a hard reset (Path D) |
| Pinning with `proxmox-boot-tool kernel pin 7.0.14-25-pve --next-boot` | "It booted fine this time" | `--next-boot` is one-shot. The next reboot — possibly weeks later during another incident — returns to the broken kernel. Use a plain `pin`, then `unpin` once on 7.0.14-28+ (commands 10–14) |
| "Upgrade to the newest OpenZFS 2.4.5 / 2.3.10 to get the fix" | `cat /sys/module/zfs/version` shows `2.4.5` or `2.3.10` and the hang is back | Both upstream releases shipped `#19013` (2.4.5 on 2026-12-03, 2.3.10 on 2026-12-23 via `#20211`); `#20155` reported the deadlock with 2.4.5 on `7.0.14-31-pve` and mainline 7.3.7. No upstream fix was merged as of 2027-01-01; Proxmox's packaged ZFS stays at `2.4.4-pve1` with the patch dropped |
| Treating the revert as a pure win | After moving to 7.0.14-28+, a file shows old contents after a rollback / forced receive | Dropping `#19013` brings back the original stale page cache bug `#10931`: pages resident from an mmap or modified via `write()` can survive a rollback until evicted. The Proxmox commit `1330a643` says it "brings back the stale page cache of #7653 until there is a fix that does not drop pages under the teardown lock" |
| Testing rollback on an idle dataset | "My rollback works fine on 7.0.14-26" | The deadlock needs a page fault, `mmap` read, `exec` or writeback to hit the resume window while `z_teardown_lock` is held. An idle rollback usually succeeds; use the reproducer shape (mapped readers or a dirty mapping during rollback) or simply gate on the kernel version. Also note the separate `posix_fadvise()` deadlock `#19765`, which exists even without `#19013` |

## Verification checklist

| Check | Command / where | Pass condition |
| :--- | :--- | :--- |
| Running kernel is fixed or pinned | `uname -r` (commands 8, 12, 14) | `7.0.14-28-pve` or newer (e.g. `7.0.14-37-pve`), or `7.0.14-25-pve` while temporarily pinned |
| ZFS module is Proxmox's build | `cat /sys/module/zfs/version` (command 3) | `2.4.4-pve1` — not `2.4.5` or `2.3.10` from an external build |
| Pin state is what you intend | `proxmox-boot-tool kernel list` (commands 2, 11, 14) | No pin after upgrading to 7.0.14-28+; pinned `7.0.14-25-pve` only during the stopgap |
| No D-state tasks remain | `ps -eo pid,stat,wchan:28,comm \| awk '$2 ~ /^D/'` (command 4) | No `pvestatd`, `zfs` or reader tasks in `D` during and after a replication run |
| Kernel log stays clean | `dmesg -T \| grep -E 'blocked for more than\|zfs_rezget'` (command 5) | No new `blocked for more than 122 seconds` or `zfs_rezget` frames after a rollback/receive |
| Rollback smoke test returns | Commands in step 9 on `rpool/zfsdeadlock-test` | `zfs rollback` returns immediately and the throwaway dataset destroys cleanly |
| Replication completes | Next scheduled `zfs receive` / syncoid job on the node | Stream finishes; dataset mounted and readable; `pvestatd` and the Web UI stay responsive |
| Pool is healthy after any hard reset | `zpool status -x` (command 16) | Pool online, no resilver or errors triggered by the reset |
| Update watch | After each `apt upgrade`: `uname -r`; `apt-cache policy proxmox-kernel-7.0` | Stay on `7.0.14-28+`; when a future OpenZFS release merges an upstream fix (watch `#20155` / `#19526`), re-check whether Proxmox updates ZFS again |

![Isometric illustration of a brushed silver server tower on a white plinth connected by a clean clear glass tube carrying glowing mint cubes to a brushed silver storage vault cube, with a thin glowing mint ring around the tube and a silver shield carrying a raised mint check-shaped emblem beside the vault](/images/proxmox-7-0-14-26-27-zfs-recv-rollback-deadlock-pvestatd-fix-6.jpg)

## FAQ

**Which Proxmox kernel versions have the ZFS receive/rollback deadlock?**
Only `7.0.14-26-pve` (2026-10-22) and `7.0.14-27-pve` (2026-10-31). `7.0.14-26` backported OpenZFS PR #19013 (`8eb65b0`, `truncate_inode_pages()` in `zfs_rezget()`). `7.0.14-27`'s changelog says it reverted the fix, but the build reused outdated ZFS sources and still contained it (`9cc8f709`). `7.0.14-28-pve` (2026-11-02) actually dropped it; `7.0.14-28` through `7.0.14-37` (newest in trixie pve-no-subscription on 2027-01-01) and `7.0.14-38` (pvetest, 2026-12-28) are fixed, with Proxmox ZFS `2.4.4-pve1`. `7.0.14-24` and `7.0.14-25` are also unaffected, and `7.0.14-25` is the pin target. Upstream OpenZFS 2.4.5 (2026-12-03) and 2.3.10 (2026-12-23) shipped the same change, so self-installed 2.4.5/2.3.10 modules are affected again (#20155).

**Does the deadlock only happen with encrypted datasets or `zfs receive` like syncoid?**
No. The first report (Proxmox forum thread 187369) used syncoid into encrypted datasets, but the trigger is any mounted dataset whose files are faulted in while `zfs_resume_fs()` holds `z_teardown_lock` and `zfs_rezget()` calls `truncate_inode_pages()`. oh-forf reproduced it on a plain dataset with `zfs rollback`; #20155 reproduced it with `zfs rollback` + fio `mmap`; wrouesnel hit it on a production host with `zfs receive -F` when a process exec'd a binary stored on the dataset about 3 seconds after the stream ended. An idle dataset with no page faults, mmap reads or writeback during the resume window usually survives.

**Is there an upstream OpenZFS fix for the `zfs_rezget` deadlock yet?**
Not merged as of 2027-01-01. PR #19013 is merged and shipped in zfs-2.4.5 and zfs-2.3.10 (via patchset PR #20211, commit `ca375c5`). Backport PRs #19526 (2.4.5-staging) and #19527 (2.3.10-staging) are open drafts. PR #19764 ("Linux: don't wait for page locks in zfs_rezget()") was closed on 2026-11-09 in favour of Thomas Lamprecht's `rezget-teardown-deadlock` branch, which wrouesnel tested clean on 2.4.5 and master on 2026-12-07 but for which no pull request existed as of 2026-12-11; issue #20155 was still open. Proxmox's fix was to drop the #19013 patch in pve-kernel 7.0.14-28. A separate `posix_fadvise()` deadlock is tracked in #19765.

## Sources

- Proxmox Support Forum — `Kernel 7.0.14-26 makes zfs replication hang on receive` (jdavidpeter, 2026-10-31; t.lamprecht reply; 2026-11-01 pin confirmation): https://forum.proxmox.com/threads/kernel-7-0-14-26-makes-zfs-replication-hang-on-receive.187369/
- `openzfs/zfs` PR #19013 — `Linux: drop cached pages in zfs_rezget() (fix stale page cache after rollback)`: https://github.com/openzfs/zfs/pull/19013
- `openzfs/zfs` PR #19526 — `Backport to 2.4.5: Linux: drop cached pages in zfs_rezget()`: https://github.com/openzfs/zfs/pull/19526
- `openzfs/zfs` PR #19527 — `Backport to 2.3.10: Linux: drop cached pages in zfs_rezget()`: https://github.com/openzfs/zfs/pull/19527
- `openzfs/zfs` issue #20155 — `ZFS 2.4.5: deadlock on rollback of mounted filesystem if a process reads from files via mmap`: https://github.com/openzfs/zfs/issues/20155
- `openzfs/zfs` PR #19764 — `Linux: don't wait for page locks in zfs_rezget()`: https://github.com/openzfs/zfs/pull/19764
- `openzfs/zfs` issue #19765 — `Linux: posix_fadvise() deadlocks with zfs rollback / zfs receive -F`: https://github.com/openzfs/zfs/issues/19765
- `openzfs/zfs` PR #20211 — `zfs-2.3.10 patchset`: https://github.com/openzfs/zfs/pull/20211
- OpenZFS release `zfs-2.4.5` (2026-12-03): https://github.com/openzfs/zfs/releases/tag/zfs-2.4.5
- OpenZFS release `zfs-2.3.10` (2026-12-23): https://github.com/openzfs/zfs/releases/tag/zfs-2.3.10
- `proxmox/pve-kernel` commit `4e21f82099bf` — `bump version to 7.0.14-26`: https://github.com/proxmox/pve-kernel/commit/4e21f82099bf0c52b0acde5aed6495755311f5d2
- `proxmox/pve-kernel` commit `b31878457e9d` — `cherry-pick ZFS fixes for #7653 and #8178`: https://github.com/proxmox/pve-kernel/commit/b31878457e9d1b11895d8bf77d7399e38d530f39
- `proxmox/pve-kernel` commit `bca939f5ed85` — `update ZFS submodule to drop the fix that deadlocks receive`: https://github.com/proxmox/pve-kernel/commit/bca939f5ed853969387429558339580880ba424f
- `proxmox/pve-kernel` commit `9cc8f709e9ad` — `update ZFS submodule to really drop the fix that deadlocks receive`: https://github.com/proxmox/pve-kernel/commit/9cc8f709e9ad1080d1914c4784fece2e00a6f92e
- `proxmox/pve-kernel` — `debian/changelog`: https://github.com/proxmox/pve-kernel/blob/master/debian/changelog
- `proxmox/zfsonlinux` commit `9ec8ca7076d6` — `fix #7653: d/patches: cherry-pick fix for stale page-cache on receive/rollback`: https://git.proxmox.com/?p=zfsonlinux.git;a=commit;h=9ec8ca7076d660a1c37b37fb90cf126a46713de4
- `proxmox/zfsonlinux` commit `1330a6434a0e` — `d/patches: drop zfs_rezget page cache fix that deadlocks receive`: https://git.proxmox.com/?p=zfsonlinux.git;a=commit;h=1330a6434a0e183d01a0f736a02918e254d79b0d
- `proxmox/zfsonlinux` summary (last change 2026-11-02, version 2.4.4-pve1): https://git.proxmox.com/?a=summary&p=zfsonlinux.git
- Proxmox package index, trixie `pve-no-subscription` (read 2027-01-01: `proxmox-kernel-7.0.14-37-pve`, `zfsutils-linux 2.4.4-pve1`) and `pvetest` (`7.0.14-38-pve`): https://download.proxmox.com/debian/pve/dists/trixie/pve-no-subscription/binary-amd64/Packages.gz
- Proxmox VE Documentation — Host Bootloader (`proxmox-boot-tool kernel pin` / `unpin` / `refresh`, `--next-boot`): https://pve.proxmox.com/wiki/Host%5FBootloader
- FreeBSD `freebsd-src` commit `cdf74673bc` — `zfs: Fix a deadlock between page busy and the teardown lock`: https://github.com/freebsd/freebsd-src/commit/cdf74673bc7993a02264210b796a77193357966c
- `openzfs/zfs` issue #10931 — `Kernel keeps caching previous contents of mmaped files after ZFS snapshot rollback`: https://github.com/openzfs/zfs/issues/10931

## Related fixes

- [Proxmox category](/categories/proxmox/) — every Proxmox troubleshooting post on this site.
- [Proxmox VE 9.3 rpool "zpool upgrade": GRUB rescue After a ZFS Feature Upgrade](/blog/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue/) — another host-level ZFS problem right after a kernel upgrade.
- [Proxmox VE 8 to 9 "systemd-boot meta-package installed": Remove It, Then Fix the ESP Still Booting 6.8](/blog/proxmox-8-to-9-systemd-boot-meta-package-old-kernel/) — the bootloader side of pinning and choosing a kernel on systemd-boot vs GRUB.
- [Proxmox VE 9.3 SDN BGP "loopback: invalid format": BgpPlugin.pm Fix & IPv6 Route-Map Caveat](/blog/proxmox-9-3-sdn-bgp-loopback-invalid-format-pve-iface-fix/) — a different PVE 9.3.1 regression; match the exact error string first.
- [Proxmox VE 9 RAIDZ Expansion with zpool attach: One Disk, One Feature Flag, Two Ways to Lose the Pool](/blog/proxmox-ve-9-raidz-expansion-zpool-attach/) — ZFS pool changes worth reviewing before a kernel pin or rollback.
- [Realtek RTL8168h (r8169) No Link & PCIe DPC Error: SEND_LTR_MSG Fix (Proxmox 7.0.14-20 & Ubuntu #2172748)](/blog/realtek-rtl8168h-r8169-pcie-dpc-send-ltr-msg-no-link-fix/) — the other 7.0.14-2x kernel regression that sent admins back to an older `pve-kernel`.
