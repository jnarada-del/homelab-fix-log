---
title: 'Home Assistant 2026.12.3 Backup and Recorder Fixes: Subdir -shm SIGBUS, 8 GiB Decrypt, Lock Stuck'
description: 'Fix Home Assistant backup crashes in 2026.12.3: subdir SQLite -shm SIGBUS, ignored database excludes, >8 GiB decrypt corruption, and Database already locked.'
pubDate: 2026-12-22
updatedDate: 2026-12-22
category: "Home Assistant"
tags:
  - home-assistant
  - backup
  - recorder
  - sqlite
  - troubleshooting
testedVersion: "Home Assistant Core 2026.12.2 – 2026.12.3 (SQLite 3.53.x, Python 3.14, securetar 2026.10.0+)"
heroImage: "/images/home-assistant-2026-12-3-backup-recorder-sigbus-8gb-decrypt-fix.jpg"
heroImageAlt: "Isometric illustration of a silver server tower with a glowing mint cube hub beside a translucent mint glass archive cube on a conveyor, where a warm amber ring gate blocks a stream of mint data cubes next to a cracked silver database cylinder and a hanging silver padlock"
faq:
  - q: "Why does Home Assistant crash with Bus error during a backup when SQLite is in a subdirectory?"
    a: >-
      Because the backup exclude patterns in 2026.12.2 and earlier were anchored to the top level of the config directory. is_excluded_by_filter checks path.full_match with data/ plus the pattern, and in Python's PurePath.full_match a single-segment wildcard does not cross a slash, so the .db-shm exclude matched data/home-assistant_v2.db-shm but not data/db/home-assistant_v2.db-shm. Backup processing opens, reads and closes the live -shm file inside the Home Assistant process; on POSIX, closing it drops every SQLite lock held on it, including the shared DMS lock. A second process that opens the database (for example a command_line sensor using mode=ro) then sees no DMS lock, assumes it is the first connection and truncates the wal-index, so the queued recorder backlog hits missing mmap pages and the Recorder thread dies with Fatal Python error: Bus error (exit 135). Home Assistant 2026.12.3 changes the .db-shm, home-assistant_v2.db and home-assistant_v2.db-wal patterns so they match at any depth under /config.
  - q: "Does upgrading to 2026.12.3 repair backups that were already created or already decrypted?"
    a: >-
      No. The 2026.12.3 fixes only change what new backups include and how the new Core code decrypts on the fly. Backups created on 2026.12.2 or earlier may still contain /config/db/home-assistant_v2.db and its -wal file even with Exclude database turned on, so delete or rotate those old archives yourself. An encrypted backup over 8 GiB that was already downloaded decrypted or uploaded to an unencrypted agent by an older Core is still a corrupt tar and will not be fixed by upgrading. Keep the original encrypted backup, upgrade to 2026.12.3, and download or upload it again from the encrypted source.
  - q: "The automatic backup failed and history stopped updating, but the recorder still says recording true. What fixes it on 2026.12.3?"
    a: >-
      Issue #191745 is still open as of 2026-12-22, so 2026.12.3 does not change this behavior. A failed automatic backup can log pre_backup_actions_failed with an empty Error during pre-backup: message and leave the recorder lock orphaned; recorder/info still reports recording: true and thread_running: true while the backlog climbs toward max_backlog 65000 (60677 in the report) and history and graphs freeze even though live states keep updating. Trigger a manual backup (backup/generate) to release the orphaned lock; the reporter's backlog drained from 60677 to 0 in about 70 seconds with no history gaps. If the manual backup also fails, restart Core.
sources:
  - title: "home-assistant/core Issue #198081 — Backup copies the live recorder -shm when the database is in a subdirectory, which crashes core with SIGBUS (Bus error)"
    url: "https://github.com/home-assistant/core/issues/198081"
  - title: "home-assistant/core PR #198148 — Exclude database files in config subdirectories from backups"
    url: "https://github.com/home-assistant/core/pull/198148"
  - title: "home-assistant/core Issue #181621 — Backup containing large MariaDB unable to retrieve"
    url: "https://github.com/home-assistant/core/issues/181621"
  - title: "home-assistant/core PR #198677 — Fix decrypting backups with inner archives larger than 8 GiB"
    url: "https://github.com/home-assistant/core/pull/198677"
  - title: "home-assistant/core Issue #191745 — Failed automatic backup (empty pre-backup error) leaves the recorder locked until the next backup"
    url: "https://github.com/home-assistant/core/issues/191745"
  - title: "Home Assistant Core 2026.12.3 release (2026-12-19)"
    url: "https://github.com/home-assistant/core/releases/tag/2026.12.3"
  - title: "SQLite — How To Corrupt An SQLite Database File (Posix advisory locks canceled by a separate thread doing close())"
    url: "https://www.sqlite.org/howtocorrupt.html#_posix_advisory_locks_canceled_by_a_separate_thread_doing_close_"
  - title: "home-assistant/supervisor Issue #5597 — Use full match in homeassistant backup excludes"
    url: "https://github.com/home-assistant/supervisor/issues/5597"
  - title: "home-assistant-libs/securetar PR #179 — Drop stale PAX size record when importing a tar"
    url: "https://github.com/home-assistant-libs/securetar/pull/179"
draft: false
---

**Short answer:** Home Assistant Core **2026.12.3** (released 2026-12-19) fixes three backup faults in one release: the backup filter read the live SQLite `-shm` file when the database sat in a subdirectory of `/config`, crashing the Recorder thread with `Fatal Python error: Bus error` (SIGBUS); `Exclude database` was silently ignored for a database in a subdirectory, so `home-assistant_v2.db` stayed inside backups; and decrypting an encrypted backup whose inner archive is larger than 8 GiB corrupted the tar stream. A fourth fault — a failed automatic backup leaving the Recorder locked with `Database already locked` (#191745) — is still open as of 2026-12-22 and is cleared by triggering a manual backup or restarting Core. All three 2026.12.3 fixes come from PR #198148 (merged 2026-12-15, `01763f5b`) and PR #198677 (merged 2026-12-17); upgrading makes future backups correct but does not repair old archives.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if <code>recorder:</code> sets <code>db_url:</code> to a path inside a subdirectory of <code>/config</code>, for example <code>sqlite:////config/db/home-assistant_v2.db</code> — especially if a second process opens that database (for example a <code>command_line</code> sensor with <code>?mode=ro</code>): the local backup tar finishes and then Core dies with <code>Fatal Python error: Bus error</code> in the <code>[Recorder]</code> thread, Cloud or OneDrive uploads never run, and the next start warns <code>The system could not validate that the sqlite3 database at /config/db/home-assistant_v2.db was shutdown cleanly</code>. You are also exposed if you run <code>Exclude database</code> with a subdirectory database and your backups are still as large as the database, or if you hold an encrypted backup with an inner archive over 8 GiB (a MariaDB or InfluxDB add-on) that fails to decrypt, download or restore. <strong>Also exposed, silently:</strong> anyone who saw an automatic backup fail with <code>pre_backup_actions_failed</code> and an empty <code>Error during pre-backup: </code> and then found <code>recorder/info</code> still reporting <code>recording: true</code> while history and graphs froze and <code>backlog</code> climbed toward <code>max_backlog</code> <code>65000</code>; and anyone <strong>still on 2026.12.2</strong> whose database is in a subdirectory — the next backup re-runs the same filter. <strong>Not this problem:</strong> a recorder database that is simply too big on a default <code>/config/home-assistant_v2.db</code> path (<a href="/blog/home-assistant-recorder-database-too-large-sqlite-mariadb/">recorder database size and purge post</a>); a 2026.12.2 update that broke unrelated integrations with <code>Failed to parse METADATA file</code> (<a href="/blog/home-assistant-2026-12-2-failed-to-parse-metadata-supervisor-repair/">Supervisor repair post</a>); or a coordinator that logs <code>took an unusually long time to respond</code> without any backup involved (<a href="/blog/home-assistant-2026-12-unresponsive-for-too-long-coordinator/">coordinator timeout post</a>). Each branch below is a different layer with its own fix.</p>
</div>

**Verified against Home Assistant Core 2026.12.3 (2026-12-22):** home-assistant/core issue #198081 (opened 2026-12-13, closed 2026-12-15) and its standalone `-shm` reproducer; PR #198148 (`Exclude database files in config subdirectories from backups`, merged 2026-12-15, `01763f5b`); `homeassistant/components/backup/const.py` and `manager.py` (`is_excluded_by_filter`, `path.full_match(f"data/{exclude}")`) on tags `2026.12.2` and `2026.12.3`; issue #181621 (closed 2026-12-17) and PR #198677 (`Fix decrypting backups with inner archives larger than 8 GiB`, merged 2026-12-17); issue #191745 (still open); the 2026.12.3 release (published 2026-12-19T21:13:25Z); SQLite's `howtocorrupt.html` section on POSIX advisory locks canceled by `close()`; Supervisor issue #5597 (closed 2025-02-03); and securetar PR #179.

## Which of the four branches are you on?

Each row is a different layer, from the backup file filter to the recorder lock. Find your exact log line and go to that branch's section — only the first two rows were changed in 2026.12.3's backup filter, and only the third row was changed in the decrypt path.

| Symptom / exact log | Layer | Why it happens | Primary fix |
| :--- | :--- | :--- | :--- |
| Backup runs, then Core dies: `Backup end notification, releasing write lock`, `Database queue backlog reached 41023 entries during backup`, `Fatal Python error: Bus error` in the `[Recorder]` thread (`compile_statistics` → `session.commit()` → `do_commit`); on restart `The system could not validate that the sqlite3 database at /config/db/home-assistant_v2.db was shutdown cleanly`; Cloud/OneDrive uploads never ran | Backup exclude filter + SQLite WAL sidecar (`-shm`) | `full_match("data/*.db-shm")` does not cross `/`, so `data/db/home-assistant_v2.db-shm` is copied; opening and closing the live `-shm` inside the Core process drops all POSIX SQLite locks; a second reader then truncates the wal-index and the queued backlog commit hits missing mmap pages → SIGBUS (exit 135) | Upgrade to **2026.12.3** (PR #198148, `**/*.db-shm`). Stuck on 2026.12.2: move the DB back to `/config/` root or stop `?mode=ro` readers during backups |
| `Exclude database` is on (`database_included = False`), yet the inner tar still contains `data/db/home-assistant_v2.db` and `data/db/home-assistant_v2.db-wal`; backups never shrink below the DB size | `EXCLUDE_DATABASE_FROM_BACKUP` pattern matching | The patterns were `home-assistant_v2.db` and `home-assistant_v2.db-wal` with no `**/` prefix, so `full_match` anchored them to the `/config` root only (same PR #198148) | Upgrade to **2026.12.3** (`**/home-assistant_v2.db`, `**/home-assistant_v2.db-wal`). Existing bloated archives are not shrunk — delete or rotate them by hand |
| Encrypted backup with an inner archive over 8 GiB (e.g. MariaDB or InfluxDB add-on) loses every member after the large archive when Core decrypts on the fly (decrypted download, or upload to an unencrypted backup agent); GNU tar / `tarfile` report unexpected EOF; restore fails with `filename './backup.json' not found` | Tar header rewrite in `_decrypt_backup` (PAX `size` record) | Sizes over 8 GiB live in a PAX `size` record, which `TarInfo.tobuf` prefers over `TarInfo.size`; Core rewrote only `size`, so the header carried the ciphertext length while plaintext was streamed → stream desync (same class as securetar #179, fixed in securetar 2026.10.0) | Upgrade to **2026.12.3** (PR #198677) and re-download or re-upload from the **original encrypted** backup. Upgrading does not repair an already-decrypted corrupt tar |
| Automatic backup fails with `pre_backup_actions_failed` and an empty `Error during pre-backup: `; afterwards `recorder/info` still reports `recording: true` and `thread_running: true` while `backlog` climbs toward `max_backlog` `65000` (60677 over 4+ hours) and history/graphs freeze while live entity states update; a manual backup starts with `WARNING (MainThread) [homeassistant.components.recorder.core] Database already locked` | Recorder lock lifecycle after a failed pre-backup action | The failed automatic backup leaves the recorder lock orphaned (issue #191745, still open as of 2026-12-22); the recorder thread keeps running but cannot commit history | Trigger a manual backup (`backup/generate`) to release the orphaned lock — the reporter's backlog drained from 60677 to 0 in about 70 seconds with no history gaps. Restart Core if the manual backup also fails |

Read the table as a branch, not a menu: if the log shows `Bus error` in the Recorder thread and your `db_url` has a folder between `/config/` and the filename, that is row 1. If you only notice that backups of a subdirectory database ignore `Exclude database`, that is row 2. If a tar truncates right after a multi-gigabyte add-on archive, that is row 3. If no crash happened but history stopped after a failed automatic backup and a manual backup logs `Database already locked`, that is row 4.

![Isometric illustration of four small white dioramas: a silver database cylinder in a glass box with a probe arm triggering an amber burst on a sidecar lid, a mint glass filter gate passing a cube while a nested glass box slips past into an amber tray, a huge amber archive crystal shattering in a glass tube, and a silver padlock chained across a conveyor with a tall pile of mint cubes and a small lever](/images/home-assistant-2026-12-3-backup-recorder-sigbus-8gb-decrypt-fix-1.jpg)

## The root cause: `PurePath.full_match` does not let `*` cross `/`

Both backup-filter bugs come from one line in `homeassistant/components/backup/manager.py`. The backup tar stores the config directory under a `data/` prefix, so the filter prepends `data/` to every exclude pattern and matches it with `PurePath.full_match`:

```python
def is_excluded_by_filter(path: PurePath) -> bool:
    """Filter to filter excludes."""
    for exclude in excludes:
        # The home assistant core configuration directory is added as "data"
        # in the tar file, so we need to prefix that path to the filters.
        if not path.full_match(f"data/{exclude}"):
            continue
        LOGGER.debug("Ignoring %s because of %s", path, exclude)
        return True
    return False
```

In Python's `PurePath.full_match`, `*` matches a single path segment — it does **not** cross `/`. The 2026.12.2 patterns were therefore anchored to the top level of `/config`:

```text
PurePath("data/home-assistant_v2.db-shm").full_match("data/*.db-shm")            -> True
PurePath("data/db/home-assistant_v2.db-shm").full_match("data/*.db-shm")         -> False
PurePath("data/db/home-assistant_v2.db").full_match("data/home-assistant_v2.db") -> False
```

The 2026.12.3 release (published 2026-12-19T21:13:25Z) changes exactly three patterns in `homeassistant/components/backup/const.py`. In `2026.12.3`, `"*.db-shm"` becomes `"**/*.db-shm"` (with the code comment `# Reading a live -shm in this process drops SQLite's locks on it (SIGBUS)`), and both database patterns get a `**/` prefix: `"home-assistant_v2.db"` → `"**/home-assistant_v2.db"` and `"home-assistant_v2.db-wal"` → `"**/home-assistant_v2.db-wal"`. Everything else stays top level on purpose.

| `const.py` pattern | 2026.12.2 | 2026.12.3 | Effect |
| :--- | :--- | :--- | :--- |
| `-shm` sidecar | `"*.db-shm"` | `"**/*.db-shm"` | Live WAL shared-memory file is excluded at any depth, including `data/db/` |
| Recorder DB | `"home-assistant_v2.db"` | `"**/home-assistant_v2.db"` | `Exclude database` now reaches a database in a subdirectory |
| Recorder WAL | `"home-assistant_v2.db-wal"` | `"**/home-assistant_v2.db-wal"` | Same for the write-ahead log file |
| Backups / temp backups | `"backups/*.tar"`, `"tmp_backups/*.tar"` | unchanged | Stay top-level on purpose |
| TTS cache / `.cache` | `"tts/*"`, `".cache/*"` | unchanged | Stay top-level on purpose |
| Logs | `"*.log"`, `"*.log.*"`, `"OZW_Log.txt"` | unchanged | Stay top-level |
| Restore marker | `".HA_RESTORE"` | unchanged | Stay top-level |
| Python cache / macOS metadata | `"**/__pycache__/*"`, `"**/.DS_Store"` | unchanged | Already recursive before 2026.12.3 |

PR #198148 also records where the anchored style came from: Supervisor issue #5597 (`Use full match in homeassistant backup excludes`, closed 2025-02-03) introduced the same `full_match` pattern style in Supervisor. **PR #198148 only changes Core, not Supervisor.**

![Isometric illustration of a mint glass sieve gate on a white slab where one mint cube passes straight through at top level while a cube inside a nested glass box travels along a raised rail past the gate into an amber tray, divided by a thin silver bar](/images/home-assistant-2026-12-3-backup-recorder-sigbus-8gb-decrypt-fix-2.jpg)

## Branch 1 — Subdirectory SQLite `-shm` and the SIGBUS crash (#198081)

Issue #198081 (`Backup copies the live recorder -shm when the database is in a subdirectory, which crashes core with SIGBUS (Bus error)`) was opened 2026-12-13 and closed 2026-12-15 by PR #198148 (`01763f5b`), which shipped in 2026.12.3. It affects any host where `recorder.db_url` puts SQLite below a subdirectory of `/config`, such as `sqlite:////config/db/home-assistant_v2.db` — especially when another process also opens the database, for example a `command_line` sensor using `sqlite:////config/db/home-assistant_v2.db?mode=ro`.

What the reporter's log shows, in order:

```text
Backup end notification, releasing write lock
Database queue backlog reached 41023 entries during backup
Fatal Python error: Bus error
...
  [Recorder] thread:
    ... in compile_statistics
    ... session.commit()
    ... in do_commit
```

and on the following start:

```text
The system could not validate that the sqlite3 database at /config/db/home-assistant_v2.db was shutdown cleanly
```

The local tar had finished (`Backup end notification, releasing write lock`), but Cloud/OneDrive uploads after local tar creation never ran because the process died.

**The lock mechanism.** While writing the backup, `atomic_contents_add` opens, reads and closes the live `-shm` file inside the Home Assistant process. POSIX advisory locks are per-process: closing `-shm` drops every lock SQLite holds on it, including the shared DMS lock — SQLite's own corruption guide describes this as *"Posix advisory locks canceled by a separate thread doing close()"* (`howtocorrupt.html`). A second process that opens the database after that sees no DMS lock, assumes it is the first connection, and truncates/re-initializes the wal-index. When the write lock is released, the queued backlog commit hits missing mmap pages → `SIGBUS` (exit 135).

The issue's standalone reproducer shows the same mechanism without Home Assistant: closing `-shm` shrank it from **163840** to **32768** bytes after the reader had opened it, and the next bulk commit crashed with `Bus error (exit 135)`; without closing, the file stayed at **163840** bytes and the commit succeeded.

On 2026.12.3 the filter skips `**/*.db-shm` at any depth, so the backup never opens the live sidecar. If you are still on 2026.12.2, either move the database back to the `/config` root or keep external `?mode=ro` readers away during the backup window — both are covered under the workaround section below.

![Isometric illustration of a brushed silver database cylinder with a small mint glass sidecar panel that a probe arm closes as mint lock rings shatter, while a second darker arm slices an internal glass index grid smaller with an amber wedge and a stream of mint cubes hits an amber burst above](/images/home-assistant-2026-12-3-backup-recorder-sigbus-8gb-decrypt-fix-3.jpg)

## Branch 2 — `Exclude database` was ignored for a subdirectory database

Same PR #198148, same release. When `EXCLUDE_DATABASE_FROM_BACKUP` is active (`database_included = False`, the `Exclude database` backup setting), `home-assistant_v2.db` and `home-assistant_v2.db-wal` inside a subdirectory such as `/config/db/` were still copied into the backup tar on 2026.12.2 and earlier: the unanchored-looking pattern `home-assistant_v2.db` was in fact matched with `data/home-assistant_v2.db`, which `data/db/home-assistant_v2.db` never satisfies.

2026.12.3 fixes the match with the `**/` prefix. This does **not** retroactively shrink already-created backup archives; old backups that carry the database stay large. Delete or rotate those archives manually if you need the space back.

## Branch 3 — Encrypted backups over 8 GiB corrupt on decrypt (#181621 / PR #198677)

Issue #181621 (`Backup containing large MariaDB unable to retrieve`) was closed 2026-12-17 by PR #198677 (`Fix decrypting backups with inner archives larger than 8 GiB`, merged 2026-12-17), shipped in 2026.12.3. It triggers when an encrypted backup has an inner archive larger than 8 GiB — for example a MariaDB or InfluxDB add-on archive — and Core decrypts it on the fly: downloading an encrypted backup decrypted, or uploading an encrypted backup to an unencrypted backup agent.

Exact symptoms: every tar member after the large inner archive disappears; GNU tar and Python's `tarfile` hit an unexpected EOF; and a restore fails with `filename './backup.json' not found`.

**Why the stream breaks.** Tar stores a member size over 8 GiB in a PAX `size` record. Python's `tarfile` keeps that record in `TarInfo.pax_headers`, and `TarInfo.tobuf` prefers the PAX `size` record over the `TarInfo.size` attribute. In the old code, `_decrypt_backup` deep-copied the encrypted member and updated only `size`, so the rewritten header carried the ciphertext size while plaintext was streamed after it — stream desync from the first byte after the header.

The same class of bug had already been fixed for encryption in `home-assistant-libs/securetar#179` (`securetar 2026.10.0`). PR #198677 applies the fix in Core: it copies the header with a new size and drops the PAX `size` record for decrypted inner archives and for the rewritten `backup.json`, on both the decrypt and encrypt paths.

**Recovery note:** upgrading to 2026.12.3 does not repair an already-decrypted corrupt tar. Keep the original encrypted backup, upgrade, then re-download or re-upload from that original encrypted backup.

![Isometric illustration of a huge amber glass archive block inside a silver tube with a tiny silver header plaque beside it and an amber ribbon shattering after the block, while across a silver divider an intact glass archive sits with a smooth continuous mint ribbon](/images/home-assistant-2026-12-3-backup-recorder-sigbus-8gb-decrypt-fix-4.jpg)

## Branch 4 — Failed automatic backup leaves the Recorder locked (#191745, still open)

Issue #191745 was opened 2026-11-10 and is still **OPEN** as of 2026-12-22, so 2026.12.3 does not change this one. It shows up after an automatic backup fails with `pre_backup_actions_failed` and an empty message:

```text
Error during pre-backup: 
```

Afterwards, `recorder/info` still reports `recording: true` and `thread_running: true`, while `backlog` climbs toward `max_backlog` `65000` — the reporter saw `60677` over more than four hours — and history and graphs freeze while live entity states keep updating. When a manual backup is then started, the log shows:

```text
WARNING (MainThread) [homeassistant.components.recorder.core] Database already locked
```

The workaround confirmed in #191745: trigger a manual backup (`backup/generate`) to release the orphaned lock — the reporter's backlog drained from **60,677 to 0 in about 70 seconds** with no history gaps. If the manual backup fails too, restart Core instead.

![Isometric illustration of a large rounded silver padlock with a warm amber glow chained across a glass conveyor gate, with a tall dense backlog tower of translucent mint cubes piled behind it, a small mint-handled release lever beside the lock, and cubes flowing freely down a mint channel beyond it](/images/home-assistant-2026-12-3-backup-recorder-sigbus-8gb-decrypt-fix-5.jpg)

## Five diagnostic commands

Run these before upgrading so you keep the evidence. Numbered steps map to the four branches above.

```bash
# 1. Where does recorder.db_url put the SQLite file?
grep -rn "db_url" /config/configuration.yaml /config/packages 2>/dev/null
#   sqlite:////config/db/home-assistant_v2.db   -> a subdirectory: Branch 1 and 2 apply
#   sqlite:////config/home-assistant_v2.db      -> the default root: filter matched even on 2026.12.2
```

A folder name between `/config/` and the `.db` filename is the trigger for Branches 1 and 2; no `db_url` line at all means the default `/config/home-assistant_v2.db`, which the old patterns already matched.

```bash
# 2. Look inside the newest local backup tar for the live sidecar or a subdirectory DB
ls -lt /config/backups/*.tar | head -3
tar -tvf /config/backups/<backup>.tar | grep -E 'home-assistant_v2\.db|db-shm'
#   .../db/home-assistant_v2.db-shm   -> 2026.12.2 and older copied the live sidecar
#   .../db/home-assistant_v2.db       -> Exclude database did not reach the subdirectory
```

If the archive is encrypted, list the inner tar after decrypting it with the original password; seeing `-shm` or `db/home-assistant_v2.db` members confirms the pre-2026.12.3 filter let them through.

```bash
# 3. Did the Recorder thread die with SIGBUS? The fault log survives the crash
ls -l /config/home-assistant.log.fault
grep -n -B2 -A8 "Bus error" /config/home-assistant.log.fault
#   Fatal Python error: Bus error
#   Thread ... [Recorder] ... compile_statistics -> session.commit -> do_commit
```

A `home-assistant.log.fault` entry with `Bus error` in the `[Recorder]` thread is the SIGBUS crash of Branch 1 — and its presence also means the next start was unclean.

```bash
# 4. Is the recorder locked after a failed automatic backup?
grep -nE "pre_backup_actions_failed|Error during pre-backup|Database already locked" /config/home-assistant.log
#   WARNING (MainThread) [homeassistant.components.recorder.core] Database already locked
```

Then ask the recorder over the WebSocket API with `{"type": "recorder/info"}`: `recording: true` and `thread_running: true` with `backlog` climbing toward `max_backlog` `65000` means the orphaned lock of Branch 4, not a healthy recorder.

```bash
# 5. Did the decrypted archive lose members after a large inner archive?
tar -tvf home-assistant-backup.tar > /tmp/members.txt 2>&1; tail -5 /tmp/members.txt
#   tar: Unexpected EOF in archive
#   and no ./backup.json -> >8 GiB decrypt bug (Branch 3)
```

If the original encrypted backup lists cleanly but the decrypted copy stops with an unexpected EOF right after the large MariaDB or InfluxDB member, do not retry the restore — upgrade to 2026.12.3 and re-download or re-upload from the original encrypted backup.

## Upgrade, verify, and workarounds while stuck on 2026.12.2

**Path A — upgrade (the fix for Branches 1–3).**

```bash
# 1. Check the running version, then update Core to 2026.12.3
ha core info
ha core update --version 2026.12.3

# 2. Confirm the restart landed on 2026.12.3
ha core info
```

Container installs have no `ha` CLI: pull `ghcr.io/home-assistant/home-assistant:2026.12.3` and recreate the container with the same config volume. The fixes are in the Core Python code, so the new version must actually be running before the next backup.

**Path B — workarounds while stuck on 2026.12.2.**

- **Move the database back to the `/config` root.** Stop Core, then move `home-assistant_v2.db`, `-wal` and `-shm` from `/config/db/` to `/config/` (or point `db_url` at `sqlite:////config/home-assistant_v2.db`) and start Core. The default top-level path was always matched by `data/*.db-shm` and `data/home-assistant_v2.db`.
- **Keep external `?mode=ro` readers out of the backup window.** A `command_line` sensor or script that opens the same database with `?mode=ro` is what turns the dropped lock into a truncated wal-index. Disable it around the backup, or leave the database on the default root path.
- **For an over-8 GiB encrypted backup:** do not decrypt it on the fly with 2026.12.2; wait for 2026.12.3 and re-download or re-upload from the original encrypted backup.
- **For the #191745 lock:** trigger a manual backup (`backup/generate`; the reporter saw the backlog drain from 60,677 to 0 in about 70 seconds with no history gaps). If the manual backup fails, restart Core.

## Rollback and what upgrading does NOT fix

| Item | What 2026.12.3 changes | What you still have to do |
| :--- | :--- | :--- |
| Backup archives already created on 2026.12.2 or older | Nothing — the filter only affects new backups | Delete or rotate old archives that contain `db/home-assistant_v2.db` or `-shm` by hand |
| An already-decrypted corrupt >8 GiB tar | Nothing — it is already corrupt on disk | Keep and re-download or re-upload from the **original encrypted** backup after upgrading |
| Supervisor's own backup excludes (#5597) | Nothing — PR #198148 changes Core only, not Supervisor | Supervisor still uses the anchored `full_match` pattern style |
| Orphaned recorder lock after a failed automatic backup (#191745) | Nothing — still open as of 2026-12-22 | Trigger a manual backup (`backup/generate`); restart Core if the manual backup fails |
| A backup running on a still-running 2026.12.2 process | Nothing until the new code is loaded | Restart Core on 2026.12.3 before the next backup |
| Rolling back to 2026.12.2 | Re-exposes the SIGBUS filter, the ignored database exclude and the >8 GiB decrypt bug | Prefer fixing forward to 2026.12.3; if you must roll back for another reason, move the DB to `/config` root and avoid decrypted downloads of >8 GiB backups |

Before changing anything, keep a copy of what you have: the fault log, the current `const.py` behavior is proved by the version, and a copy of `configuration.yaml` showing `recorder.db_url`. If you need to undo a `db_url` move, restore the original line and the three SQLite files together while Core is stopped.

## Ten pitfalls that waste a day

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Trusting a "successful" local backup on 2026.12.2 with a subdirectory DB | The local tar finishes and logs `Backup end notification, releasing write lock`, then Core dies | Cloud/OneDrive uploads after local tar creation never ran, and the next start warns the database was not shut down cleanly |
| Reading the live `-shm` from another process during backup | A `command_line` sensor with `?mode=ro` works all day, then a backup crashes Core | On POSIX, closing `-shm` inside Core drops every SQLite lock on it; the second opener sees no DMS lock and truncates the wal-index |
| Assuming `Exclude database` excludes a subdirectory database on 2026.12.2 | The setting is on, yet backups are as large as the database | `data/home-assistant_v2.db` never matched `data/db/home-assistant_v2.db`; the `**/` prefix only arrived in 2026.12.3 |
| Expecting the update to shrink old backup files | Backups stay huge after upgrading | The filter only changes new archives; delete or rotate old ones manually |
| Re-downloading a >8 GiB encrypted backup as "decrypted" on 2026.12.2 | GNU tar says `Unexpected EOF`, restore says `filename './backup.json' not found` | The old `_decrypt_backup` rewrote `size` but left the PAX `size` record — ciphertext length header, plaintext stream. Upgrade and decrypt again from the original |
| Retrying the restore of an already-decrypted corrupt tar | Same EOF and missing `./backup.json` after upgrading | Upgrading does not repair a tar that was already written corrupt; only the original encrypted backup is good |
| Treating `Database already locked` as a leftover of your last manual backup | The recorder looks alive (`recording: true`, `thread_running: true`) while history freezes | It is the orphaned lock after a failed automatic backup (empty `Error during pre-backup: `, #191745); watch `backlog` against `max_backlog` 65000 |
| Watching `recording: true` instead of `backlog` | Dashboard says the recorder is running, graphs are frozen | The thread keeps running while `backlog` climbs toward `65000`; history and graphs stall while live states still update |
| Assuming PR #198148 also updated Supervisor | Supervisor backups still use anchored patterns | PR #198148 notes Supervisor #5597 introduced the same style and changes Core only |
| Blaming a stuck Supervisor update entity on this backup bug | The update card stays in progress after a failed update | PR #198015 in 2026.12.3 fixes that separate Supervisor entity state; it is not the recorder lock or the backup filter |

## Verified clean state after 2026.12.3

After the restart on 2026.12.3, run one backup and check three things: a fresh backup tar lists no `-shm` members at any depth, an `Exclude database` backup no longer includes a subdirectory `home-assistant_v2.db`, and `recorder/info` shows `backlog` at `0` with no `Database already locked` line in the log.

```bash
# 1. Confirm the running Core is 2026.12.3
ha core info

# 2. A fresh backup should contain no live -shm sidecar anywhere
tar -tf /config/backups/<new-backup>.tar | grep -E 'db-shm' || echo "no -shm members"

# 3. With Exclude database on, the DB should be absent at any depth
tar -tf /config/backups/<new-backup>.tar | grep -E 'home-assistant_v2\.db' || echo "database excluded"

# 4. No recorder lock or fault log after the backup
grep -n "Database already locked" /config/home-assistant.log || echo "recorder lock clean"
ls /config/home-assistant.log.fault 2>/dev/null || echo "no fault log"
```

An empty `-shm` grep plus `backlog` `0` in `recorder/info` after the backup completes is the state 2026.12.3 is meant to produce — if `grep` still finds `db/home-assistant_v2.db-shm`, the running container is still on 2026.12.2.

![Isometric illustration of stacked brushed silver server trays holding a sealed glowing mint glass archive cube, a small side tray of excluded glass sidecar pieces behind a low clear barrier, a smooth flowing stream of mint cubes in a mint channel and three small mint checkmark-shaped blocks beside it](/images/home-assistant-2026-12-3-backup-recorder-sigbus-8gb-decrypt-fix-6.jpg)

## FAQ

**Why does Home Assistant crash with Bus error during a backup when SQLite is in a subdirectory?**
Because the backup exclude patterns in 2026.12.2 and earlier were anchored to the top level of the config directory. is_excluded_by_filter checks path.full_match with data/ plus the pattern, and in Python's PurePath.full_match a single-segment wildcard does not cross a slash, so the .db-shm exclude matched data/home-assistant_v2.db-shm but not data/db/home-assistant_v2.db-shm. Backup processing opens, reads and closes the live -shm file inside the Home Assistant process; on POSIX, closing it drops every SQLite lock held on it, including the shared DMS lock. A second process that opens the database (for example a command_line sensor using mode=ro) then sees no DMS lock, assumes it is the first connection and truncates the wal-index, so the queued recorder backlog hits missing mmap pages and the Recorder thread dies with Fatal Python error: Bus error (exit 135). Home Assistant 2026.12.3 changes the .db-shm, home-assistant_v2.db and home-assistant_v2.db-wal patterns so they match at any depth under /config.

**Does upgrading to 2026.12.3 repair backups that were already created or already decrypted?**
No. The 2026.12.3 fixes only change what new backups include and how the new Core code decrypts on the fly. Backups created on 2026.12.2 or earlier may still contain /config/db/home-assistant_v2.db and its -wal file even with Exclude database turned on, so delete or rotate those old archives yourself. An encrypted backup over 8 GiB that was already downloaded decrypted or uploaded to an unencrypted agent by an older Core is still a corrupt tar and will not be fixed by upgrading. Keep the original encrypted backup, upgrade to 2026.12.3, and download or upload it again from the encrypted source.

**The automatic backup failed and history stopped updating, but the recorder still says recording true. What fixes it on 2026.12.3?**
Issue #191745 is still open as of 2026-12-22, so 2026.12.3 does not change this behavior. A failed automatic backup can log pre_backup_actions_failed with an empty Error during pre-backup: message and leave the recorder lock orphaned; recorder/info still reports recording: true and thread_running: true while the backlog climbs toward max_backlog 65000 (60677 in the report) and history and graphs freeze even though live states keep updating. Trigger a manual backup (backup/generate) to release the orphaned lock; the reporter's backlog drained from 60677 to 0 in about 70 seconds with no history gaps. If the manual backup also fails, restart Core.

## Sources

- home-assistant/core Issue #198081 — Backup copies the live recorder -shm when the database is in a subdirectory, which crashes core with SIGBUS (Bus error): https://github.com/home-assistant/core/issues/198081
- home-assistant/core PR #198148 — Exclude database files in config subdirectories from backups: https://github.com/home-assistant/core/pull/198148
- home-assistant/core Issue #181621 — Backup containing large MariaDB unable to retrieve: https://github.com/home-assistant/core/issues/181621
- home-assistant/core PR #198677 — Fix decrypting backups with inner archives larger than 8 GiB: https://github.com/home-assistant/core/pull/198677
- home-assistant/core Issue #191745 — Failed automatic backup (empty pre-backup error) leaves the recorder locked until the next backup: https://github.com/home-assistant/core/issues/191745
- Home Assistant Core 2026.12.3 release (2026-12-19T21:13:25Z): https://github.com/home-assistant/core/releases/tag/2026.12.3
- SQLite — How To Corrupt An SQLite Database File (Posix advisory locks canceled by a separate thread doing close()): https://www.sqlite.org/howtocorrupt.html#_posix_advisory_locks_canceled_by_a_separate_thread_doing_close_
- home-assistant/supervisor Issue #5597 — Use full match in homeassistant backup excludes: https://github.com/home-assistant/supervisor/issues/5597
- home-assistant-libs/securetar PR #179 — Drop stale PAX size record when importing a tar: https://github.com/home-assistant-libs/securetar/pull/179
