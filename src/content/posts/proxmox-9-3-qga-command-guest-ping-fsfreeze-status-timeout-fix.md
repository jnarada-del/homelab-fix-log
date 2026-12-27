---
title: 'Proxmox VE 9.3.1 "qga command ''guest-ping'' failed - got timeout": Cause & QMPClient Fix'
description: 'Proxmox VE 9.3.1 qga guest-ping and guest-fsfreeze-status timeouts: how bug #8355, #8421''s 3-second pre-check, and the Dec 22 vioserial patch differ.'
pubDate: 2026-12-27
updatedDate: 2026-12-27
category: "Proxmox"
tags:
  - proxmox
  - qemu-guest-agent
  - vzdump
  - windows
  - troubleshooting
testedVersion: "Proxmox VE 9.3.1 (qemu-server 9.2.24, pve-qemu-kvm 11.1.3-4, Windows Server 2025, qemu-ga 110.2.3, virtio-win 0.1.302)"
heroImage: "/images/proxmox-9-3-qga-command-guest-ping-fsfreeze-status-timeout-fix.jpg"
heroImageAlt: "Isometric illustration of a brushed silver server tower on a white plinth sending glowing mint cubes through a looping glass tube to a small silver cube-shaped VM box, with one mint cube slipping out of an open gap in the glass, a frosted amber ring around the connector, and a glass hourglass of mint sand beside the plinth"
faq:
  - q: "Does installing the Bugzilla #8355 fix stop QGA timeouts on Proxmox VE 9.3.1?"
    a: >-
      No. Bugzilla #8355 is a different defect: a stale QGA reply left in the shared buffer by another client process (different PID) was compared numerically against the current command id, which aborted guest-fsfreeze-thaw with "got wrong command id" and could leave the guest file systems frozen. Fiona Ebner's patch (posted 2026-11-19, applied 2026-11-20 by Thomas Lamprecht) adds parse_qga_command_id() and should_handle_qga_response() and changes the QGA command id format to "$$" . "8" . sprintf("%o", $cmdid_seq_qga). Jan Öqvist verified that both functions are present in QMPClient.pm on PVE 9.3.1 with qemu-server 9.2.24, and the guest-ping and guest-fsfreeze-status timeouts still reproduced. The 2026-12-22 upstream series attributes those timeouts to a lost guest-sync-delimited response right after a quick reconnect with the Windows vioserial driver. Grep /usr/share/perl5/PVE/QMPClient.pm for parse_qga_command_id: if it is there, #8355 is not the cause of your timeout.
  - q: "Should I apply the 10 ms usleep patch in /usr/share/perl5/PVE/QMPClient.pm on production nodes?"
    a: >-
      No. Its author presented it as an experimental workaround, not a production-ready patch. Jan Öqvist noted that sleeping inside the multiplexer callback (in $close_connection) may affect other queued connections; he loaded the modified copy with PERL5LIB in individual test processes and did not modify the installed production module; and he validated only guest-ping and guest-fsfreeze-status reliability, not real VSS freeze/thaw or backup runs. Jonas Theisen's 2026-12-22 series adds that a sleep only helps when the same process connects again — in his tests a new connection from another process still failed. Editing the packaged file also means the next qemu-server update overwrites it. If you need the gap in your own script, put Time::HiRes::usleep(10000) between consecutive QGA calls there; otherwise wait for the upstream series to be applied and shipped.
  - q: "Is a guest-fsfreeze-status timeout warning in vzdump a failed backup?"
    a: >-
      Usually no. Bugzilla #8421 (reported 2026-12-03 by Mark, status NEW as of 2026-12-27) documents exactly "WARN: unable to check guest fs freeze status - VM <id> qga command 'guest-fsfreeze-status' failed - got timeout". PVE::QemuServer::Agent::guest_fs_is_frozen() calls mon_cmd() without a timeout, so PVE::QMPClient::queue_execute() falls back to its generic "$timeout = 3 if !$timeout" for this pre-check only; the reporter says the guest-fsfreeze-freeze and guest-fsfreeze-thaw calls that follow succeed and the backup completes. A timeout on the freeze or thaw itself is a different matter: a failed thaw can leave the guest frozen (the #8355 "got wrong command id" scenario). Read the freeze/thaw lines in the backup task log, and check qm guest cmd <vmid> fsfreeze-status afterwards.
sources:
  - title: "pve-devel RFC: [RFC][qemu-server] Reproducible QGA timeouts on PVE 9.3.1 resolved by a 10 ms delay after socket closure (Jan Öqvist, Genesis IT AB, 2026-12-16 06:44 UTC; environment, symptoms, isolation methods A-D, strace, minimal reproduction, delay experiment, experimental patch, 1,200-call comparison)"
    url: "https://lore.proxmox.com/pve-devel/GV3P280MB531950396C6761D442E369BA47EF5E2@GV3P280MB531950.SWEP280.PROD.OUTLOOK.COM/"
  - title: "pve-devel: [PATCH qemu-server] fix #8355: qga response: properly handle left-overs from other clients (Fiona Ebner, 2026-11-19; parse_qga_command_id, should_handle_qga_response, octal sequence number with '8' separator; applied 2026-11-20 by Thomas Lamprecht)"
    url: "https://lore.proxmox.com/pve-devel/20261119140355.137355-1-f.ebner@proxmox.com/"
  - title: "Proxmox Bugzilla #8355 — QGA: stale reply of another process aborts guest-fsfreeze-thaw ('got wrong command id'), guest can stay frozen (reported 2026-11-18 by Imre Lázár; reporter re-test of the patch 2026-11-20)"
    url: "https://bugzilla.proxmox.com/show_bug.cgi?id=8355"
  - title: "Proxmox Bugzilla #8421 — vzdump: guest-fsfreeze-status pre-check uses hardcoded 3s QMP timeout, causes spurious 'unable to check guest fs freeze status' warning (reported 2026-12-03 by Mark; Status NEW; modified 2026-12-16)"
    url: "https://bugzilla.proxmox.com/show_bug.cgi?id=8421"
  - title: "pve-devel: [PATCH qemu-server 0/2] fix lost guest agent responses after reconnecting (Jonas Theisen, 2026-12-22 12:59 UTC; cover letter, QEMU traces, Server 2025 / 2019 / Debian 13 test results, link to bug #8421)"
    url: "https://lore.proxmox.com/pve-devel/20261222125946.236877-1-j.theisen@proxmox.com/T/"
  - title: "pve-devel: [PATCH qemu-server 1/2] qmp client: qga: send command only after a successful guest-sync (Jonas Theisen, 2026-12-22; QGA_SYNC_RETRY_INTERVAL, qga_set_timer, qga_send_sync, qga_handle_input; ping, ping 78/100 -> 100/100 with 18 sync resends)"
    url: "https://lore.proxmox.com/pve-devel/20261222125946.236877-2-j.theisen@proxmox.com/"
  - title: "pve-devel: [PATCH qemu-server 2/2] qmp client: qga: send 0xFF before guest-sync-delimited (Jonas Theisen, 2026-12-22; cites the QEMU Guest Agent protocol documentation for the leading 0xFF byte)"
    url: "https://lore.proxmox.com/pve-devel/20261222125946.236877-3-j.theisen@proxmox.com/"
  - title: "QEMU Guest Agent protocol — guest-sync-delimited (clients should send 0xFF before the command so the agent discards partially read JSON left by a previous client)"
    url: "https://www.qemu.org/docs/master/interop/qemu-ga-ref.html#command-QGA-qapi-schema.guest-sync-delimited"
draft: false
---

**Short answer:** On Proxmox VE **9.3.1** with `qemu-server 9.2.24`, the error `VM <id> qga command 'guest-ping' failed - got timeout` (and the same for `guest-fsfreeze-status`) is **not** the bug that Bugzilla **#8355** fixed. #8355 was a stale reply from another PID aborting `guest-fsfreeze-thaw` with `got wrong command id`, and its fix is already in `qemu-server 9.2.24`. The timeouts are a separate, timing-sensitive problem: right after the Proxmox QMP client reconnects to the QGA socket, the Windows guest's `vioserial` driver can drop the agent's response to `guest-sync-delimited`, so the client waits for the `0xFF` sentinel until the timeout expires. That is the diagnosis in Jan Öqvist's 2026-12-16 RFC (10 ms delay after closing a QGA socket took **569/600 → 600/600** CLI calls) and in Jonas Theisen's 2026-12-22 upstream patch series (**78/100 → 100/100** back-to-back `ping` calls; **not merged as of 2026-12-27**). The `WARN: unable to check guest fs freeze status` line in `vzdump` is a third, separate issue — Bugzilla **#8421**, a hardcoded 3-second timeout on the pre-check — and the backup still completes.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are on this page</strong> if you run Proxmox VE <strong>9.3.1</strong> (<code>pve-manager 9.3.1</code>, <code>qemu-server 9.2.24</code>, <code>pve-qemu-kvm 11.1.3-4</code>, kernel <code>7.0.14-34-pve</code> or <code>7.0.14-31-pve</code>) with Windows VMs on <strong>qemu-ga 110.2.3</strong> and <strong>virtio-win 0.1.302</strong> (or 0.1.271), and you see one of these: <code>VM &lt;id&gt; qga command 'guest-ping' failed - got timeout</code>; <code>VM &lt;id&gt; qga command 'guest-fsfreeze-status' failed - got timeout</code>; <code>QEMU guest agent is not running</code> even though the QEMU Guest Agent service is running in Windows; <code>WARN: unable to check guest fs freeze status</code> at the start of a <code>vzdump</code> backup; or <code>got wrong command id '…'</code> in a snapshot, replication or backup task. <strong>Unaffected / not this bug:</strong> a guest where even a single <code>qm guest cmd &lt;vmid&gt; ping</code> fails and the agent service really is stopped (start the service or check that <code>agent: 1</code> is set in <code>qm config</code>); a guest older than the affected stack, such as the control VM in the report with <code>qemu-ga 106.0.1</code> and <code>virtio-win 0.1.215</code>, which passed 100/100 calls; and Linux VMs, which did not lose responses in the upstream tests (a Debian 13 guest passed 30 backup-like freeze/thaw cycles, and a Server 2019 guest lost only one sync in 250 runs, recovered by the retry). This is also not a <a href="/blog/proxmox-ve-9-2-9-3-kubernetes-vxlan-virtio-host-tunnel-fix/">VirtIO network <code>host_tunnel</code> regression</a> or a <a href="/blog/proxmox-lxc-docker-permission-denied/">Docker permission denial inside LXC</a> — different layer entirely.</p>
</div>

**Verified against 2026-12-27:** Proxmox Bugzilla `#8355` (reported 2026-11-18 by Imre Lázár; page status `PATCH AVAILABLE`; reporter's re-test comment 2026-11-20) and `#8421` (reported 2026-12-03 by Mark; status `NEW`; modified 2026-12-16 13:00 CET), both read from bugzilla.proxmox.com. Fiona Ebner's `#8355` patch on pve-devel (`20261119140355.137355-1-f.ebner@proxmox.com`, 2026-11-19) and Thomas Lamprecht's `applied:` reply (2026-11-20 12:00). Jan Öqvist's RFC on pve-devel (`GV3P280MB531950396C6761D442E369BA47EF5E2@GV3P280MB531950.SWEP280.PROD.OUTLOOK.COM`, 2026-12-16 06:44 UTC) and Jonas Theisen's series (`20261222125946.236877-1/2/3-j.theisen@proxmox.com`, 2026-12-22 12:59 UTC) read from the lore.proxmox.com archives. The series thread shows three messages (cover letter and two patches) and no `applied` reply as of 2026-12-27, so it is treated here as **submitted, not merged**. Jonas Theisen is at Proxmox (`j.theisen@proxmox.com`); no shipped Proxmox package was verified to contain his patches.

## Which row is your QGA failure?

Four different problems produce similar lines in a Proxmox log. Match the exact string first: only row 1 is the reconnect timeout, and none of the rows is fixed by reinstalling the guest tools.

| Symptom / error string | Actual cause | Fix status (2026-12-27) | What to do |
| :--- | :--- | :--- | :--- |
| `VM <id> qga command 'guest-ping' failed - got timeout`, `VM <id> qga command 'guest-fsfreeze-status' failed - got timeout`, or `QEMU guest agent is not running` while the Windows agent service is running; Windows Server 2025 with `qemu-ga 110.2.3` + `virtio-win 0.1.302` or `0.1.271`, PVE 9.3.1 / `qemu-server 9.2.24` | **Lost `guest-sync-delimited` response after a quick reconnect** (Jan Öqvist RFC 2026-12-16; Jonas Theisen series 2026-12-22). The QMP client closes and immediately reopens the QGA socket (about **1.065 ms** apart), and the Windows `vioserial` driver fails writes until it sees the host reopen the port, so the sync reply is dropped. The client skips everything before the `0xFF` sentinel and waits out the timeout. Consecutive calls make it likely, because the availability check (`guest-ping`) runs before the real command | **No merged fix.** Patch series submitted to pve-devel on 2026-12-22 (`0/2`, `1/2`, `2/2`); no `applied` reply in the thread as of 2026-12-27. It is not the #8355 bug — that fix is already installed and the timeouts remain | Do **not** patch production `QMPClient.pm` with the 10 ms `usleep` (see below). Confirm with the two-call reproduction (command 4); check whether you are actually hitting row 3 first. For your own scripts, put `Time::HiRes::usleep(10000)` between consecutive QGA calls; watch for a qemu-server update that carries the series |
| `got wrong command id '2834500279' (expected 33110004)` and `guest-fsfreeze-thaw problems - …` during a snapshot, replication or backup; the guest stays **frozen** (`fsfreeze-status` keeps returning `frozen`) | **Bugzilla #8355** — a stale QGA reply left in the shared socket buffer by another client process (different PID, e.g. a timed-out `guest-ping` worker) was compared numerically (`return if $cmdid < $curcmd->{id}`), so a reply with a higher numeric id aborted the thaw instead of being skipped. The thaw is only a warning with no retry, and later jobs see "already frozen" and skip both freeze and thaw | **Fixed.** Fiona Ebner's patch posted 2026-11-19, applied 2026-11-20 by Thomas Lamprecht. It adds `parse_qga_command_id()` and `should_handle_qga_response()`, warns `skipping result from other PID '…' left in QGA buffer`, and changes the QGA command id to `"$$" . "8" . sprintf("%o", $cmdid_seq_qga)`. Present in `qemu-server 9.2.24` (Jan Öqvist verified both functions) | Grep `QMPClient.pm` (command 2). If both sub names are missing, update `qemu-server`. If the guest is frozen right now: the reporter's bug shows a VM reset was needed after the lost thaw — check `qm guest cmd <vmid> fsfreeze-thaw` before resetting, and never let a failed thaw pass as a warning |
| Backup log line: `WARN: unable to check guest fs freeze status - VM <id> qga command 'guest-fsfreeze-status' failed - got timeout`; the `guest-fsfreeze-freeze` and `guest-fsfreeze-thaw` lines right after it succeed and the backup finishes | **Bugzilla #8421** — `PVE::QemuServer::Agent::guest_fs_is_frozen()` calls `mon_cmd()` with no explicit timeout, so `PVE::QMPClient::queue_execute()` applies its generic `$timeout = 3 if !$timeout` to the pre-check that looks for an already-frozen filesystem. On Windows guests, QGA's VSS startup (COM+/VSS requestor init) can exceed 3 s for this query. No VM option or `vzdump.conf` setting changes it | **Open, status NEW** (reported 2026-12-03 by Mark; modified 2026-12-16). Suggested fix: pass a longer timeout from `guest_fs_is_frozen()` / `guest_fs_freeze_applicable()`. Jonas Theisen notes his Dec 22 series *might* also fix #8421 (same `guest-ping` then `guest-fsfreeze-status` sequence, same agent and driver versions) **but it was not confirmed with the reporter's setup** | Treat it as a false alarm: the backup completed. Confirm the freeze/thaw lines in the task log (command 7). Do not downgrade or roll back a good backup because of this warning, and do not reinstall the VirtIO drivers — the reporter's were freshly updated to `110.2.3` / `0.1.302` before the last occurrence |
| Single `qm guest cmd <vmid> ping` fails every time with `QEMU guest agent is not running` (or `No QGA instance available`), and the VM's Windows service `QEMU Guest Agent` is stopped or missing | **The agent really is stopped or not configured** — not any of the three bugs above. `agent: 1` may be missing from the VM config, or the service was disabled by a template/sysprep | Not a Proxmox bug | Check `qm config <vmid> \| grep agent` and the Windows service (`services.msc` → QEMU Guest Agent → Start). Reinstall the guest tools from the `virtio-win` ISO only if the service or the VirtIO Serial driver is missing. If single calls work and only consecutive ones time out, you are in row 1 |
| `guest-network-get-interfaces` timeouts from `pvedaemon`, or the same timeout lines appearing on a node that was just upgraded from 9.2.x to 9.3.1 | Same reconnect drop as row 1. Jan Öqvist reports the timeouts **existed before the upgrade** (PVE 9.2.11) and remained after it, and that `pvedaemon` calls to `guest-network-get-interfaces` timed out too | Same as row 1 — no merged fix | Same as row 1. Do not expect an upgrade or downgrade between 9.2.11 and 9.3.1 to remove it (Jan's five-node cluster showed the issue on both) |

![Isometric illustration of a brushed silver console with a glass funnel on a white plinth, a vertical glass tube dropping glowing mint cubes, one cube slipping out through a crack above a frosted amber glow, and a small silver robot arm beside a thin silver rod with an amber tip](/images/proxmox-9-3-qga-command-guest-ping-fsfreeze-status-timeout-fix-1.jpg)

## Why the timeout happens even with #8355 installed

`PVE::QMPClient` opens a fresh UNIX socket connection to the QGA channel for each command, performs the `guest-sync-delimited` handshake, sends `guest-ping` or the requested command, reads the reply and closes the socket. Jan Öqvist's strace of a successful `qm guest cmd 1035 ping` confirmed that pattern — two separate socket connections, `guest-sync-delimited` followed by `guest-ping` on each — with **about 1.065 ms** between closing the first socket and opening the second.

The QEMU Guest Agent protocol reserves `0xFF` as a sentinel delimiter. A client sends `guest-sync-delimited` with a numeric id; the agent answers with `0xFF`, then a JSON line whose `return` value is that id; and the client **skips everything before the `0xFF`** so that stale bytes from earlier sessions are discarded. That skip rule is what turns a lost reply into a timeout rather than a parse error: if the sync response never arrives, there is no `0xFF`, and the client discards the good response that follows and waits until its timeout expires.

Jonas Theisen's QEMU traces on a Windows Server 2025 guest (`virtio-win 0.1.302`, `qemu-ga 110.2.3`) pinpoint where the reply goes: right after a client connects, the **`vioserial` driver fails writes until it has seen the host open the port again**. The trace shows the request arriving and the `guest-ping` response leaving the guest, but **not** the `guest-sync-delimited` response. Because Proxmox calls the agent twice in a row — an availability check (`agent_cmd()` → `guest-ping`) and then the actual command — a quick reconnect after the first call lands squarely in that window. Proxmox's client also sends `guest-sync-delimited` with no leading `0xFF` byte, although the QEMU documentation asks clients to send one before the sync so the agent discards partially read JSON from a previous client; patch `2/2` adds it (`"\xff$request\n"`).

Why the existing `#8355` fix does not help: #8355 changed how a **reply that did arrive** is matched to the right client process. It compares the PID parsed from the command id and skips leftovers from other PIDs (`skipping result from other PID '…' left in QGA buffer`), and warns instead of dying. It does nothing about a reply that **never arrives**. Jan Öqvist confirmed both new functions (`parse_qga_command_id`, `should_handle_qga_response`) and the octal command-id format were present in the installed `QMPClient.pm`, and the timeouts still reproduced on PVE 9.3.1 — and had done so before the upgrade on 9.2.11.

```perl
# src/PVE/QMPClient.pm — command id formats around the #8355 fix (Fiona Ebner, 2026-11-19)
# Before:  "$$" . "0" . $cmdid_seq_qga        # not injective: 50501 could be pid 5 seq 501 or pid 505 seq 1
# After:   "$$" . "8" . sprintf("%o", $cmdid_seq_qga)   # octal sequence + '8' separator

# Reply matching that #8355 added (still only for replies that arrive):
sub should_handle_qga_response {
    my ($expected_cmd_id, $cmd_id) = @_;
    # ... dies on same PID with a higher sequence number,
    # warns and returns for other PIDs / unparsable ids, returns 1 on match
}

# The reconnect problem the Dec 22 series addresses (patch 1/2):
#   guest-sync-delimited is sent, but the Windows vioserial driver can drop its response
#   right after the client reconnects -> no 0xFF sentinel -> the client waits for the timeout.
```

## Minimal reproduction and diagnosis commands

Run these on the Proxmox node that hosts the Windows VM. The Perl reproduction is Jan Öqvist's (2026-12-16); the rest are read-only checks.

```bash
# 1. Pin the exact package versions on the node that runs the backup.
pveversion -v | grep -E 'pve-manager|pve-qemu-kvm|qemu-server|proxmox-kernel'
# Affected stack (both reports): pve-manager 9.3.1, qemu-server 9.2.24, pve-qemu-kvm 11.1.3-4.
# Jan's kernel: 7.0.14-34-pve; bug #8421 reporter's: 7.0.14-31-pve; OpenZFS 2.4.4-pve1 on both.
```

```bash
# 2. Is the #8355 fix in the installed QMPClient.pm?
grep -nE 'parse_qga_command_id|should_handle_qga_response|sprintf\("%o"' /usr/share/perl5/PVE/QMPClient.pm
# Expect both sub names plus: return "$$" . "8" . sprintf("%o", $cmdid_seq_qga);
# If you only see the old "$$" . "0" . $cmdid_seq_qga form, qemu-server is older than the fix.
```

```bash
# 3. Does the guest agent answer at all? One call through the CLI.
qm guest cmd <vmid> ping
qm guest cmd <vmid> guest-info | head -20
# guest-info prints the agent version (e.g. 110.2.3). If a single call fails every time with
# "QEMU guest agent is not running", the agent really is stopped (row 4 of the decision table).
```

```bash
# 4. Minimal reproduction: two consecutive QGA calls in one fresh Perl process (Jan Öqvist, 2026-12-16).
perl -MPVE::QemuServer::Monitor -e '
    PVE::QemuServer::Monitor::mon_cmd(
        <vmid>, "guest-ping", timeout => 3
    );
    PVE::QemuServer::Monitor::mon_cmd(
        <vmid>, "guest-ping", timeout => 5
    );
'
# Run it 20-50 times in a loop. An intermittent timeout on the SECOND call is the reconnect drop (row 1).
# In the report, method D (two consecutive calls, new process) failed 46/50 while single calls
# (methods B and C) were 300/300 across three VMs.
```

```bash
# 5. Same reproduction with a 10 ms gap — a diagnostic comparison, not a production fix.
perl -MTime::HiRes=usleep -MPVE::QemuServer::Monitor -e '
    PVE::QemuServer::Monitor::mon_cmd(<vmid>, "guest-ping", timeout => 3);
    Time::HiRes::usleep(10000);
    PVE::QemuServer::Monitor::mon_cmd(<vmid>, "guest-ping", timeout => 5);
'
# In Jan's tests every delay from 1 ms to 50 ms gave 100% success (see the evidence table).
```

```bash
# 6. Slowing the CLI down with strace hides the race in Jan's tests (41/50 -> 50/50), which
#    confirms it is timing-sensitive. strace is a diagnostic, not a fix.
strace -f -o /tmp/qm-guest-ping.strace qm guest cmd <vmid> ping
```

```bash
# 7. Tell the #8421 pre-check warning from a real freeze/thaw failure in the backup log.
journalctl -u pvedaemon -u pvescheduler --since '24 hours ago' --no-pager \
  | grep -E "qga command|guest-fsfreeze|unable to check guest fs"
# Only "unable to check guest fs freeze status" followed by a successful freeze and thaw = #8421 warning.
# A "guest-fsfreeze-thaw failed" line is different: check fsfreeze-status on the guest right away.
```

![Isometric illustration of two brushed silver dome push-buttons in a row on a long white plinth linked by a thin glass tube of glowing mint cubes, one cube stopped by a frosted amber disc, with a silver magnifying glass over a glass tray of alternating mint and amber beads and a small amber hourglass](/images/proxmox-9-3-qga-command-guest-ping-fsfreeze-status-timeout-fix-2.jpg)

## Comparing the three separate issues (#8355, #8421, and the Dec 22 `QMPClient.pm` series)

They touch the same file (`src/PVE/QMPClient.pm`), the same agent and often the same Windows VM, but they are three different bugs with three different statuses. Only #8355 is fixed and shipped in `qemu-server 9.2.24`.

| | Bugzilla **#8355** | Bugzilla **#8421** | Dec 16 RFC → Dec 22 `QMPClient.pm` series |
| :--- | :--- | :--- | :--- |
| Reported | 2026-11-18 by Imre Lázár (pve-manager 9.2.28, qemu-server 9.2.16, pve-qemu-kvm 11.1.3-2) | 2026-12-03 by Mark (pve-manager 9.3.1, qemu-server 9.2.24, pve-qemu-kvm 11.1.3-4, kernel 7.0.14-31-pve) | RFC 2026-12-16 by Jan Öqvist (Genesis IT AB); series 2026-12-22 by Jonas Theisen (Proxmox) |
| Exact error | `guest-fsfreeze-thaw failed - got wrong command id '2834500279' (expected 33110004)` | `WARN: unable to check guest fs freeze status - VM <id> qga command 'guest-fsfreeze-status' failed - got timeout` | `VM <id> qga command 'guest-ping' failed - got timeout`; same for `guest-fsfreeze-status`; `QEMU guest agent is not running` |
| Trigger | A reply from another client process (different PID) is still in the shared QGA buffer while a thaw runs | `vzdump` fires its already-frozen pre-check immediately at backup start; the check gets only the generic 3 s default | Two QGA connections in rapid succession (about 1.065 ms apart), e.g. the availability check then the command |
| Mechanism | Numeric id comparison (`$cmdid < $curcmd->{id}`) lets a higher-numbered stale reply die the connection with the thaw still in the write buffer; the failed thaw is only a warning and later jobs skip freeze/thaw as "already frozen" | `guest_fs_is_frozen()` → `mon_cmd()` without a timeout → `QMPClient::queue_execute()` `$timeout = 3 if !$timeout`; on Windows, QGA VSS startup (COM+/VSS requestor) can exceed 3 s for this one query | Windows `vioserial` driver fails writes until it sees the host reopen the port, so the `guest-sync-delimited` reply (the `0xFF` sentinel line) is lost; the client skips everything before `0xFF` and waits out the timeout. No leading `0xFF` byte is sent before the sync |
| Scope | Stale reply from another PID; guest can stay **frozen** for hours (reported ~8 hours until reset) | Warning only in the pre-check; `guest-fsfreeze-freeze` and `thaw` succeed and the backup completes | Windows Server 2025 with `qemu-ga 110.2.3`, `virtio-win 0.1.302` / `0.1.271`; control VM with `qemu-ga 106.0.1` / `virtio-win 0.1.215` passed 100/100 |
| Fix | **Applied 2026-11-20** (Fiona Ebner, 2026-11-19): `parse_qga_command_id()`, `should_handle_qga_response()`, id format `"$$" . "8" . sprintf("%o", $seq)`. Present in `qemu-server 9.2.24` | **Open, NEW.** Suggested: pass an explicit longer timeout from `guest_fs_is_frozen()` / `guest_fs_freeze_applicable()`. No patch posted as of 2026-12-27 | **Submitted 2026-12-22, not merged as of 2026-12-27.** Patch 1/2: send the command only after a successful sync and resend just the sync after `$QGA_SYNC_RETRY_INTERVAL = 1` s with a new id (command never sent twice). Patch 2/2: send `0xFF` before `guest-sync-delimited`. Cover letter says it *might* also fix #8421 but "was not confirmed with the reporter's setup" |
| Workaround | Upgrade `qemu-server`; if the guest is frozen, thaw or reset it | Ignore the warning if freeze/thaw succeed; verify in the task log | Experimental 10 ms `usleep` in `$close_connection` (test copy only). Gap of 1 ms+ between your own consecutive calls |

![Isometric illustration of three white plinths side by side: a glass jar overflowing with leftover amber cubes, an amber hourglass with a silver lid, and a clear glass pipe with an open gap where one glowing mint cube drifts away](/images/proxmox-9-3-qga-command-guest-ping-fsfreeze-status-timeout-fix-3.jpg)

## Evidence table: Genesis IT AB (Dec 16) vs Proxmox upstream (Dec 22)

Both sides ran controlled tests on the same guest stack (Windows Server 2025, `qemu-ga 110.2.3`, `virtio-win 0.1.302`). The numbers below are copied from the two threads; nothing is extrapolated.

**1. Jan Öqvist's isolation on VM 1035, PVE 9.3.1 (2026-12-16):**

| Method | Successful | Failed |
| :--- | :--- | :--- |
| A — standard CLI `qm guest cmd 1035 ping` | 43 | 7 |
| B — single direct `mon_cmd()`, new Perl process | 50 | 0 |
| C — single direct `mon_cmd()`, existing Perl process | 50 | 0 |
| D — two consecutive direct `mon_cmd()` calls, new Perl process | 46 | 4 |
| Single direct calls across three VMs (methods B and C) | 300 | 0 |
| Normal CLI vs CLI under `strace` (alternating) | 41 + 50 | 9 + 0 (100/100 under `strace` including an earlier 50/50) |

**2. Delay between two consecutive QGA calls (Jan, 2026-12-16, each pair in a new Perl process, order alternated):**

| Delay | Test pairs | Successful | Failed | Failure rate |
| :--- | :--- | :--- | :--- | :--- |
| 0 ms | 250 | 216 | 34 | 13.6% |
| 1 ms | 250 | 250 | 0 | 0% |
| 5 ms | 50 | 50 | 0 | 0% |
| 10 ms | 250 | 250 | 0 | 0% |
| 25 ms | 50 | 50 | 0 | 0% |
| 50 ms | 50 | 50 | 0 | 0% |

In the larger individual series, **31 of 32** failures at 0 ms happened on the **second** QGA call, and successful responses generally completed within about **125 ms** — which is why a longer command timeout does not address the problem.

**3. Final 1,200-call alternating comparison of original vs modified `QMPClient.pm` (Jan, 2026-12-16, 06:33:44–07:14:16 CET; each VM 100 calls per command and variant):**

| VM | Command | Original | Modified (10 ms `usleep`) |
| :--- | :--- | :--- | :--- |
| 1035 (Windows Server 2025, QGA 110.2.3, VirtIO 0.1.302) | `ping` | 87/100 | 100/100 |
| 1035 | `fsfreeze-status` | 88/100 | 100/100 |
| 2039 (Windows Server 2025, QGA 110.2.3, VirtIO 0.1.271) | `ping` | 97/100 | 100/100 |
| 2039 | `fsfreeze-status` | 97/100 | 100/100 |
| 3034 (control, QGA 106.0.1, VirtIO 0.1.215) | `ping` | 100/100 | 100/100 |
| 3034 | `fsfreeze-status` | 100/100 | 100/100 |
| **Total** | | **569/600 (5.17%)** | **600/600 (0.00%)** |

**4. Proxmox upstream tests of the Dec 22 series (Jonas Theisen, 2026-12-22):**

| Test | Before | After | Sync resent |
| :--- | :--- | :--- | :--- |
| Two `ping` calls in a fresh process, no delay, 100 runs, Windows Server 2025 (`virtio-win 0.1.302`, `qemu-ga 110.2.3`) | 78/100 | 100/100 | 18 |
| Server 2019 guest | — | 1 sync lost in 250 runs, recovered by the retry | — |
| Debian 13 guest, 30 backup-like freeze/thaw cycles including VSS, plus `guest-shutdown` | — | passed | — |

Note the two sides used slightly different measures: Jan counted single CLI calls to `guest-ping` and `guest-fsfreeze-status`; Jonas counted pairs of back-to-back calls in one fresh process. Both fail in the same way — the second, immediate call loses the sync response — and both were fixed by the same 10 ms-scale separation, which is what pointed to the reconnect race. When Jonas tested a sleep, he noted it only helps when the same process connects again; in his tests, a new connection from another process still failed. That is why his series changes the client protocol handling rather than adding a delay.

![Isometric illustration of two tall glass gauge pillars on a white plinth — one nearly empty with amber beads at the bottom, one filled high with glowing mint cubes — beside a silver balance scale with mint and amber cubes and a flat glass tray of alternating mint and amber beads](/images/proxmox-9-3-qga-command-guest-ping-fsfreeze-status-timeout-fix-4.jpg)

## What to do right now (and what NOT to patch on production nodes)

**Safe steps, in order:**

1. **Decide which row you are in first.** Run commands 1–4 and 7. If the only symptom is the `vzdump` pre-check warning and the freeze/thaw lines succeed, you have #8421 and there is nothing to repair — the backup is good.
2. **Confirm #8355 is installed** (command 2). On `qemu-server 9.2.24` it should be. If not, update `qemu-server`; that is the one issue with a shipped fix.
3. **For the reconnect timeout (row 1), wait for the upstream series — do not patch production.** As of 2026-12-27 the series is submitted but not applied. Watch pve-devel for an `applied` reply and for a `qemu-server` package bump.
4. **Work within the timing if you script QGA calls yourself.** Jan's delay table shows 1 ms is already enough (250/250 at 1 ms) and 10 ms is 250/250; put `Time::HiRes::usleep(10000)` between consecutive direct `mon_cmd()` calls in your own scripts or test harnesses. This does nothing for Proxmox's internal `agent_cmd()` sequence in `pvedaemon`/`vzdump` — you cannot add the gap there without changing the code.
5. **If you want to evaluate Jan's 10 ms patch, do it the way he did:** an isolated copy loaded via `PERL5LIB` in individual test processes, with the installed module untouched. Never edit `/usr/share/perl5/PVE/QMPClient.pm` in place on a production node.

**Why not the 10 ms `usleep` in production `QMPClient.pm`:**

- **It is a workaround, not a fix.** Jan himself wrote: "We understand that sleeping inside the multiplexer callback may affect other queued connections and are therefore presenting this as an experimental workaround rather than a production-ready upstream patch." The sleep sits inside `$close_connection`, which runs in the IO::Multiplex loop that also serves other connections.
- **It was never validated for actual backups.** Jan: "We have not yet validated actual VSS freeze/thaw and backup operations using the modified module. The current results establish improved reliability for guest-ping and guest-fsfreeze-status only."
- **It does not fix every path.** Jonas Theisen's cover letter: "A sleep only helps when the same process connects again; in tests, a new connection from another process still failed."
- **It only touches QGA connections** (`$queue_info->{peer}->{type} eq 'qga'`), not ordinary QMP connections — but it still modifies a packaged file that every `qemu-server` update overwrites, and a later update could leave you running a stale or half-merged module.

**What Jonas's two-patch series actually changes (so you know what to expect in a future package):**

- **Patch 1/2** (`qmp client: qga: send command only after a successful guest-sync`): waits for the `guest-sync-delimited` response before sending the real command, and if no response arrives within `$QGA_SYNC_RETRY_INTERVAL = 1` second, resends **only** the sync with a new command id. The real command is never sent twice — which matters for commands such as `guest-fsfreeze-freeze`. It also removes the existing IO::Multiplex timer before arming a new one (`qga_set_timer`), because "IO::Multiplex keeps every timer added with set_timeout() until one of them fires."
- **Patch 2/2** (`qmp client: qga: send 0xFF before guest-sync-delimited`): sends `0xFF` ahead of the sync, as the QEMU Guest Agent documentation asks; the agent replies to the `0xFF` with a parse error, which the client skips because it arrives before the sync's sentinel.
- Diff: one file, `src/PVE/QMPClient.pm`, 105 insertions and 68 deletions across the two patches.

![Isometric illustration of a brushed silver shield with a glowing mint glass cube on a white plinth, two glass pipes — one with a frosted amber valve plug and one looping around it carrying mint cubes — and a small brushed silver toolbox with an amber padlock](/images/proxmox-9-3-qga-command-guest-ping-fsfreeze-status-timeout-fix-5.jpg)

## Verification, rollback, and ten pitfalls

### Verify the state of your node

| Check | Command / where | Pass condition |
| :--- | :--- | :--- |
| Versions pinned | `pveversion -v \| grep -E 'pve-manager\|pve-qemu-kvm\|qemu-server\|proxmox-kernel'` (command 1) | You know whether you are on `qemu-server 9.2.24` / PVE 9.3.1 |
| #8355 fix installed | `grep -nE 'parse_qga_command_id\|should_handle_qga_response\|sprintf\("%o"' /usr/share/perl5/PVE/QMPClient.pm` (command 2) | Both sub names and `"$$" . "8" . sprintf("%o", $cmdid_seq_qga)` present |
| Single QGA call works | `qm guest cmd <vmid> ping` (command 3) | Returns `{"return":{}}`-style success; `guest-info` prints the agent version |
| Two consecutive calls | Perl reproduction (command 4), 20–50 runs | If only the **second** call times out intermittently → reconnect drop (row 1) |
| Delay confirms the diagnosis | Same reproduction with `usleep(10000)` (command 5) | Timeouts disappear with a 10 ms gap (Jan: 0 ms 216/250 vs 10 ms 250/250) |
| `strace` effect | `strace -f -o /tmp/qm-guest-ping.strace qm guest cmd <vmid> ping` (command 6) | No failures under `strace` confirms timing sensitivity, not a fix |
| Backup warning is only the pre-check | Task log / `journalctl` grep (command 7) | `unable to check guest fs freeze status` followed by successful `guest-fsfreeze-freeze` and `guest-fsfreeze-thaw` |
| Module matches the package | `dpkg -V qemu-server` | No modified `QMPClient.pm` line — proves nobody left an experimental edit in place |
| Guest not frozen after a failed thaw (#8355) | `qm guest cmd <vmid> fsfreeze-status` | Returns `thawed`; if `frozen`, run `qm guest cmd <vmid> fsfreeze-thaw` before anything else |

### Back up, syntax-check, and restore `QMPClient.pm`

```bash
# Back up the packaged module before any local test edit (do this on a test host, not a production node).
cp -a /usr/share/perl5/PVE/QMPClient.pm /root/QMPClient.pm.orig

# Syntax-check an edited copy before it is ever loaded.
perl -c /usr/share/perl5/PVE/QMPClient.pm

# See whether the installed file differs from the package's recorded checksums.
dpkg -V qemu-server

# Restore the packaged file if you edited it: reinstall the same qemu-server version.
apt --reinstall install qemu-server
perl -c /usr/share/perl5/PVE/QMPClient.pm
```

`apt --reinstall install qemu-server` pulls the packaged `QMPClient.pm` back from the configured Proxmox repository, replacing any local edit; `dpkg -V qemu-server` should then print nothing for that file. If you loaded a test copy with `PERL5LIB`, simply unset `PERL5LIB` after the test — the installed module was never changed.

### Ten pitfalls that waste an evening

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Believing the #8355 fix removes these timeouts | "I have `parse_qga_command_id` in `QMPClient.pm`, so the timeout must be another bug" | #8355 only handles replies that **arrive** from another PID. Jan verified both functions are present on 9.3.1 / `qemu-server 9.2.24` and the timeouts still reproduced. It is a separate, still-open problem (row 1) |
| Reading `QEMU guest agent is not running` as proof the service stopped | "The agent must be down, I'll restart it" | In Jan's report this line appeared while the Windows QGA service was running; restarting the agent and a full VM shutdown/startup did not eliminate it. Test a single `qm guest cmd <vmid> ping` first (command 3) |
| Raising the command timeout to fix the reconnect drop | "If 3 seconds is too short, make it 30" | Successful responses generally complete within about 125 ms (Jan). The response is **lost**, not slow, so a longer timeout only makes each failure wait longer |
| Editing `/usr/share/perl5/PVE/QMPClient.pm` on a production node with Jan's `usleep(10000)` | "It eliminated every failure, ship it" | Jan called it an experimental workaround, warned that sleeping in the multiplexer callback may affect other queued connections, never validated real VSS freeze/thaw or backups, and did not modify the production module. Jonas's tests found a new connection from another process still failed |
| Treating the Dec 22 series as already merged | "The patch exists, so the next `apt upgrade` fixes it" | The thread shows only the cover letter and two patches (2026-12-22) with no `applied` reply as of 2026-12-27. Check the package changelog or lore before assuming a package carries it |
| Reinstalling VirtIO drivers or the guest agent to fix #8421 | "Drivers must be outdated" | The #8421 reporter had just updated to `qemu-ga 110.2.3` and `virtio-win 0.1.302` before the last occurrence; manual `qm agent` calls with pauses never reproduced it — only vzdump's immediate pre-check did |
| Taking `guest-fsfreeze-status … got timeout` as a failed backup | "The backup is broken, I'll restore from the previous one" | #8421 is a false alarm: the freeze/thaw that follow succeed and the backup completes. Read the freeze/thaw lines in the task log (command 7) |
| Confusing a `got wrong command id` thaw abort with the timeout | "Same QGA problem, same fix" | `got wrong command id` is #8355 (fixed, shipped). A thaw that fails this way is only a warning in the old code path, and the guest can stay frozen for hours until reset — check `fsfreeze-status` right away |
| Looking at the old command-id format and thinking the fix is absent — or present when it is not | grep shows `"$$" . "0" . $cmdid_seq_qga` | `parse_qga_command_id()` only parses the `"$$" . "8" . sprintf("%o", …)` format (`^([0-9]+)8([0-7]+)\z`). If the old `"0"` form is there, the #8355 fix is not installed |
| Leaving a test edit in place across an upgrade | `perl -c` passes and things work until the next `qemu-server` update | A local edit to a packaged file is overwritten by the update without warning, or merges badly. Keep edits out of `/usr/share/perl5`, check `dpkg -V qemu-server`, and restore with `apt --reinstall install qemu-server` |

![Isometric illustration of a brushed silver circular arrow ring on a white plinth with glowing mint cubes traveling around it, a tall glass gauge column filled with mint glow, a small silver shield badge with a mint check mark, and a cracked amber ring on the floor](/images/proxmox-9-3-qga-command-guest-ping-fsfreeze-status-timeout-fix-6.jpg)

## FAQ

**Does installing the Bugzilla #8355 fix stop QGA timeouts on Proxmox VE 9.3.1?**
No. Bugzilla #8355 is a different defect: a stale QGA reply left in the shared buffer by another client process (different PID) was compared numerically against the current command id, which aborted `guest-fsfreeze-thaw` with `got wrong command id` and could leave the guest file systems frozen. Fiona Ebner's patch (posted 2026-11-19, applied 2026-11-20 by Thomas Lamprecht) adds `parse_qga_command_id()` and `should_handle_qga_response()` and changes the QGA command id format to `"$$" . "8" . sprintf("%o", $cmdid_seq_qga)`. Jan Öqvist verified that both functions are present in `QMPClient.pm` on PVE 9.3.1 with `qemu-server 9.2.24`, and the `guest-ping` and `guest-fsfreeze-status` timeouts still reproduced. The 2026-12-22 upstream series attributes those timeouts to a lost `guest-sync-delimited` response right after a quick reconnect with the Windows `vioserial` driver. Grep `/usr/share/perl5/PVE/QMPClient.pm` for `parse_qga_command_id`: if it is there, #8355 is not the cause of your timeout.

**Should I apply the 10 ms `usleep` patch in `/usr/share/perl5/PVE/QMPClient.pm` on production nodes?**
No. Its author presented it as an experimental workaround, not a production-ready patch. Jan Öqvist noted that sleeping inside the multiplexer callback (in `$close_connection`) may affect other queued connections; he loaded the modified copy with `PERL5LIB` in individual test processes and did not modify the installed production module; and he validated only `guest-ping` and `guest-fsfreeze-status` reliability, not real VSS freeze/thaw or backup runs. Jonas Theisen's 2026-12-22 series adds that a sleep only helps when the same process connects again — in his tests a new connection from another process still failed. Editing the packaged file also means the next `qemu-server` update overwrites it. If you need the gap in your own script, put `Time::HiRes::usleep(10000)` between consecutive QGA calls there; otherwise wait for the upstream series to be applied and shipped.

**Is a `guest-fsfreeze-status` timeout warning in `vzdump` a failed backup?**
Usually no. Bugzilla #8421 (reported 2026-12-03 by Mark, status NEW as of 2026-12-27) documents exactly `WARN: unable to check guest fs freeze status - VM <id> qga command 'guest-fsfreeze-status' failed - got timeout`. `PVE::QemuServer::Agent::guest_fs_is_frozen()` calls `mon_cmd()` without a timeout, so `PVE::QMPClient::queue_execute()` falls back to its generic `$timeout = 3 if !$timeout` for this pre-check only; the reporter says the `guest-fsfreeze-freeze` and `guest-fsfreeze-thaw` calls that follow succeed and the backup completes. A timeout on the freeze or thaw itself is a different matter: a failed thaw can leave the guest frozen (the #8355 `got wrong command id` scenario). Read the freeze/thaw lines in the backup task log, and check `qm guest cmd <vmid> fsfreeze-status` afterwards.

## Sources

- pve-devel RFC — `[RFC][qemu-server] Reproducible QGA timeouts on PVE 9.3.1 resolved by a 10 ms delay after socket closure` (Jan Öqvist, Genesis IT AB, 2026-12-16 06:44 UTC): https://lore.proxmox.com/pve-devel/GV3P280MB531950396C6761D442E369BA47EF5E2@GV3P280MB531950.SWEP280.PROD.OUTLOOK.COM/
- pve-devel — `[PATCH qemu-server] fix #8355: qga response: properly handle left-overs from other clients` (Fiona Ebner, 2026-11-19; applied 2026-11-20 by Thomas Lamprecht): https://lore.proxmox.com/pve-devel/20261119140355.137355-1-f.ebner@proxmox.com/
- Proxmox Bugzilla #8355 — QGA: stale reply of another process aborts `guest-fsfreeze-thaw` (`got wrong command id`), guest can stay frozen (reported 2026-11-18 by Imre Lázár; re-test comment 2026-11-20): https://bugzilla.proxmox.com/show_bug.cgi?id=8355
- Proxmox Bugzilla #8421 — vzdump: `guest-fsfreeze-status` pre-check uses hardcoded 3s QMP timeout (reported 2026-12-03 by Mark; Status NEW; modified 2026-12-16 13:00 CET): https://bugzilla.proxmox.com/show_bug.cgi?id=8421
- pve-devel — `[PATCH qemu-server 0/2] fix lost guest agent responses after reconnecting` (Jonas Theisen, 2026-12-22 12:59 UTC): https://lore.proxmox.com/pve-devel/20261222125946.236877-1-j.theisen@proxmox.com/T/
- pve-devel — `[PATCH qemu-server 1/2] qmp client: qga: send command only after a successful guest-sync` (Jonas Theisen, 2026-12-22): https://lore.proxmox.com/pve-devel/20261222125946.236877-2-j.theisen@proxmox.com/
- pve-devel — `[PATCH qemu-server 2/2] qmp client: qga: send 0xFF before guest-sync-delimited` (Jonas Theisen, 2026-12-22): https://lore.proxmox.com/pve-devel/20261222125946.236877-3-j.theisen@proxmox.com/
- QEMU Guest Agent protocol — `guest-sync-delimited` (leading 0xFF byte): https://www.qemu.org/docs/master/interop/qemu-ga-ref.html#command-QGA-qapi-schema.guest-sync-delimited

## Related fixes

- [Proxmox category](/categories/proxmox/) — every Proxmox troubleshooting post on this site.
- [Proxmox VE 9.2–9.3 Cross-Node Kubernetes & VXLAN Breaks: Disable VirtIO host_tunnel (Bug #7627)](/blog/proxmox-ve-9-2-9-3-kubernetes-vxlan-virtio-host-tunnel-fix/) — another PVE 9.3.1 / QEMU 11.1 VirtIO regression from the same release window.
- [Proxmox VE 8 to 9 "systemd-boot meta-package installed": Remove It, Then Fix the ESP Still Booting 6.8](/blog/proxmox-8-to-9-systemd-boot-meta-package-old-kernel/) — a PVE 9 upgrade trap that has nothing to do with QGA but hits the same upgrade day.
- [Proxmox 9.3 & Debian 13 "error: not a correct XFS inode" at grub rescue: Recreate i386-pc or Move /boot](/blog/proxmox-9-3-debian-13-not-a-correct-xfs-inode-grub-rescue/) — what the 9.3.x upgrades changed on the host side.
- [Proxmox VE 9 LXC + Docker "permission denied": Match the Error String Before You Disable AppArmor](/blog/proxmox-lxc-docker-permission-denied/) — if you are chasing a container error on the same node, start with the exact string.
