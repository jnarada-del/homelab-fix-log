---
title: 'Immich Android v4.0.1 "deleteWithIds failed" When "Sync remote deletions" Is Enabled (#34568)'
description: 'Immich Android v4.0.1 fails device sync with deleteWithIds failed when Sync remote deletions is on. Turn it off, restart the app, and let album sync finish.'
pubDate: 2027-01-01
updatedDate: 2027-01-01
category: "Immich"
tags:
  - immich
  - android
  - sync
  - backup
  - troubleshooting
testedVersion: "Immich Android v4.0.1 (build 4000199) / Server v3.4.2 – v4.0.1"
heroImage: "/images/immich-android-v4-sync-remote-deletions-deletewithids-failed-fix.jpg"
heroImageAlt: "Isometric illustration of a brushed silver server tower linked by a curved glass pipe of glowing mint cubes to a silver smartphone, with a frosted amber ring clamping the pipe shut and one amber cube stuck just before it"
faq:
  - q: "Why does Immich Android v4.0.1 fail every device sync with deleteWithIds failed when Sync remote deletions is enabled?"
    a: >-
      With Sync remote deletions enabled (Settings > Advanced, with the MANAGE_MEDIA permission granted), the Android app mirrors deletions it sees in Immich onto the phone. If a photo is still recorded in Immich's local database as a normal local file but has already been deleted from the phone's gallery — for example it sits in the Samsung Gallery recycle bin — LocalSyncService._syncTrashedAssets calls processTrashedAssets, which calls PhotoManagerPlugin.moveToTrash, and the photo_manager plugin throws PlatformException(deleteWithIds failed, null, null, null) because the file cannot be found. Neither method catches the exception in v4.0.1 (issue #34568, checked again on main as of 2026-12-26), so LocalSyncService.sync at local_sync.service.dart:51 aborts before the media sync that would remove the stale local record. The record stays, and the next app start or resume queues the same asset id again — the Samsung reporter got the same error 26 times between 07:47 and 17:17 with id 113472. Both reporters confirmed the same workaround: turn Sync remote deletions off, fully restart the app, and let the device sync finish.
  - q: "How do I recover device sync on Android without waiting for a new Immich release?"
    a: >-
      Turn off Settings > Advanced > Sync remote deletions in the Android app, fully close and relaunch the app, and wait for the device sync to finish. Reporter gabrielep-prog saw the next sync update the device albums (29 → 22) and the new album appear; @sebsche2k reported the same recovery on a Xiaomi 15 Ultra on Server v3.4.2: turn Sync remote deletions off, restart the app, let the sync finish, then turn it back on. If turning it back on brings the deleteWithIds failed lines back, leave it off until a release includes PR #34424. Re-enabling is a choice: @gabrielep-prog keeps the toggle off until a fixed release ships, while @sebsche2k turned it back on after the sync completed.
  - q: "Is there an official fix for deleteWithIds failed in an Immich release yet?"
    a: >-
      Not as of 2027-01-01. PR #34424, "fix(mobile): continue local sync after trash sync failure" by PeterOmbodi, was opened 2026-12-22T15:16:39Z and is still open and unmerged; the latest Immich release is v4.0.1 (published 2026-12-21T18:21:58Z), and the code path is unchanged in v4.0.1. The PR wraps the trash call in LocalSyncService in a try/catch, logs "Error moving assets to trash", and returns so the rest of local sync runs; SYNC_CANCELLED is still propagated, and SyncStreamService is unchanged, so remote sync can still fail once and recovers on the next sync after local sync removes the stale asset. It fixes only the missing-asset case, and the PR author lists related Android trash-sync PRs (#34360, #34512, #34588, #34630, and draft #34655) as separate parts of the same flow.
sources:
  - title: "immich-app/immich issue #34568 — [Android] \"Sync remote deletions\" makes every device sync fail (\"deleteWithIds failed\"), so device albums and new photos are never picked up (gabrielep-prog, opened 2026-12-27T14:15:01Z; open; 4 comments; updated 2026-12-29T16:37:05Z; no labels; fetched 2027-01-01)"
    url: "https://github.com/immich-app/immich/issues/34568"
  - title: "immich-app/immich PR #34424 — fix(mobile): continue local sync after trash sync failure (PeterOmbodi, opened 2026-12-22T15:16:39Z; open; not merged; 2 files changed, +207/−1, 3 commits; updated 2026-12-31T15:08:00Z; fetched 2027-01-01)"
    url: "https://github.com/immich-app/immich/pull/34424"
  - title: "immich-app/immich issue #29648 — Stale deletion from web deletion sync feature breaks data sync on Android (nodiaque, opened 2026-07-06T17:04:43Z; open; 17 comments; fetched 2027-01-01)"
    url: "https://github.com/immich-app/immich/issues/29648"
  - title: "immich-app/immich issue #26126 — [iOS] Some assets cannot be 'deleted from device', which also prevents Free Up Space from working (nikbpetrov, opened 2026-02-11T07:31:15Z; open; 6 comments; fetched 2027-01-01)"
    url: "https://github.com/immich-app/immich/issues/26126"
  - title: "immich-app/immich — mobile/lib/domain/services/local_sync.service.dart at v4.0.1 (LocalSyncService.sync line 51, _syncTrashedAssets line 360, processTrashedAssets line 387; fetched 2027-01-01)"
    url: "https://github.com/immich-app/immich/blob/v4.0.1/mobile/lib/domain/services/local_sync.service.dart"
  - title: "flutter_photo_manager — lib/src/internal/plugin.dart (PhotoManagerPlugin.moveToTrash, platform channel deleteWithIds; line 390 in the stack trace; fetched 2027-01-01)"
    url: "https://github.com/fluttercandies/flutter_photo_manager/blob/main/lib/src/internal/plugin.dart"
  - title: "immich-app/immich release v4.0.1 (published 2026-12-21T18:21:58Z; latest release as of 2027-01-01; fetched 2027-01-01)"
    url: "https://github.com/immich-app/immich/releases/tag/v4.0.1"
draft: false
---

**Short answer:** On **Immich Mobile v4.0.1 (build 4000199) for Android** with **Settings > Advanced > Sync remote deletions** turned on, every device sync fails with `Error performing device sync | PlatformException(deleteWithIds failed, null, null, null)` as soon as one local asset that Immich still lists as a normal file is already gone from the phone's gallery (for example sitting in the Samsung Gallery recycle bin). The exception is uncaught inside `LocalSyncService._syncTrashedAssets`, so `LocalSyncService.sync()` aborts before the media sync that would clean up the stale record — and the same asset id fails again on every app start or resume. Both reporters in **immich-app/immich#34568** recovered by **turning "Sync remote deletions" off, fully restarting the app, and letting the device sync finish**; the upstream fix, **PR #34424**, was still open on 2027-01-01 and is not in v4.0.1.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are on this page</strong> if you run the <strong>Immich Android app v4.0.1 (build 4000199)</strong> on Android 17 (reported on Samsung Galaxy Z Fold8 and Xiaomi 15 Ultra) against a server anywhere from <strong>v3.4.2 to v4.0.1</strong>, you enabled <strong>Settings &gt; Advanced &gt; Sync remote deletions</strong> (granting the media management / <code>MANAGE_MEDIA</code> permission), and the app log repeats <code>Moving to trash &lt;id&gt; assets</code> followed by <code>Error performing device sync | PlatformException(deleteWithIds failed, null, null, null)</code>, with <code>LocalSyncService._syncTrashedAssets</code> and <code>processTrashedAssets</code> in the stack. Symptoms that follow: a new device album never appears in the backup album selection, a deleted device folder stays in the list, new photos in backup albums are never picked up, and on the Xiaomi report the backup page showed <code>Sync failed. Cannot process backup.</code> while still reading 6481 of 6481 backed up, 0 remaining. <strong>Not this problem:</strong> devices with the toggle off, iOS, and other Android trash-sync failures tracked in #29648 and the rest of the PR series.</p>
</div>

**Verified against 2027-01-01:** immich-app/immich issue `#34568` (opened 2026-12-27T14:15:01Z by gabrielep-prog, **open**, 4 comments, updated 2026-12-29T16:37:05Z) and all four comments by PeterOmbodi, gabrielep-prog and sebsche2k; PR `#34424` "fix(mobile): continue local sync after trash sync failure" (PeterOmbodi, opened 2026-12-22T15:16:39Z, **open**, not merged, 2 files changed, +207/−1, 3 commits, updated 2026-12-31T15:08:00Z) and its diff; related issue `#29648` (opened 2026-07-06T17:04:43Z, open, 17 comments) and iOS issue `#26126` (opened 2026-02-11T07:31:15Z, open, 6 comments); `mobile/lib/domain/services/local_sync.service.dart` at tag `v4.0.1`; and the release list, where `v4.0.1` (published 2026-12-21T18:21:58Z) is still the newest release. Version notes from the reports: the Samsung user was on Server **v4.0.0** when the bug hit on 2026-12-22 and later v4.0.1 (Debian 13, Docker), and the Xiaomi user was on Server **v3.4.2** — both on app **v4.0.1 build 4000199**.

## Which Android sync failure is yours?

The mobile app version, the toggle state and the exact log line decide it. The server version does not.

| What you see | Exact error / evidence | App version + setting | What to do |
| :--- | :--- | :--- | :--- |
| Samsung Galaxy Z Fold8, Android 17, Server v4.0.0 → v4.0.1; log repeats `Moving to trash <id> assets` then `Error performing device sync \| PlatformException(deleteWithIds failed, null, null, null)` | Stack: `LocalSyncService.sync` (:51) → `_syncTrashedAssets` (:360) → `processTrashedAssets` (:387) → `PhotoManagerPlugin.moveToTrash` (`plugin.dart:390`). Same error 26 times between 07:47 and 17:17 with the same id 113472 | **v4.0.1 + Sync remote deletions ON** | **Path A:** turn Sync remote deletions off, fully restart the app, let the sync finish (Steps 1–5) |
| Xiaomi 15 Ultra, Android 17 (`CP2A.260605.016`), **Server v3.4.2**; backup page says `Sync failed. Cannot process backup.` (6481 of 6481 backed up, 0 remaining) | Log shows `Moving to trash` with **13 local asset IDs**, then the same `PlatformException(deleteWithIds failed, null, null, null)` from the same stack; retried with the same 13 IDs | **v4.0.1 + ON, Server v3.4.2** | Same fix. The server is not the variable — v3.4.2 reproduces it exactly like v4.0.x. Toggle off → restart → let sync finish → toggle back on (confirmed) |
| Sync remote deletions is **OFF**, or the media management permission was never granted | Device sync works; after turning the toggle off, the next sync updated the device albums (29 → 22) and the new album appeared | **v4.0.1 + OFF** | You are not hitting this bug — the trash-sync path is skipped. Decide whether to re-enable the toggle (Step 5) |
| App v4.0.1 with PR #34424 applied (custom build from branch `fix/android-trash-sync-stale-id`; **not in any release on 2027-01-01**) | Log shows `Error moving assets to trash` and local sync continues; the stale record is cleaned up in that pass | **v4.0.1 + PR #34424** | Expected fixed behaviour. Remote sync can still fail once, then recovers on the next sync (per the PR description) |
| Toggle ON, but the log has no `deleteWithIds failed` line — just thumbnail job errors, "Server Offline", or upload errors | Different error strings such as `Output stream closed`, `Cross-origin request blocked` or `413 Request Entity Too Large` | Other Immich v4 issue | Not this bug. See the related v4 posts below |
| **iOS** device: some assets cannot be deleted from device, and Free Up Space does not work | iOS `deleteWithIds` failure — issue **#26126**, opened 2026-02-11 by nikbpetrov, open, 6 comments | iOS | Different platform and issue. #34568 only mentions #26126 as possibly related |

![Isometric illustration of two silver smartphones on a white plinth connected to a central server tower: the left phone's glass pipe is clamped by a frosted amber ring with an amber cube stuck before it, the right phone's pipe flows freely with mint cubes through a thin mint ring](/images/immich-android-v4-sync-remote-deletions-deletewithids-failed-fix-1.jpg)

## What the log actually says — and why the failure never ends

This is the log block from #34568 (Samsung Galaxy Z Fold8, 2026-12-22), reproduced as posted:

```text
2026-12-22 17:17:39.891729 | info     | DeviceSyncService    | Moving to trash 113472 assets |
2026-12-22 17:17:39.897788 | severe   | DeviceSyncService    | Error performing device sync | PlatformException(deleteWithIds failed, null, null, null)
#0      StandardMethodCodec.decodeEnvelope (package:flutter/src/services/message_codecs.dart:653)
#1      MethodChannel._invokeMethod (package:flutter/src/services/platform_channel.dart:366)
<asynchronous suspension>
#2      PhotoManagerPlugin.moveToTrash (package:photo_manager/src/internal/plugin.dart:390)
<asynchronous suspension>
#3      LocalSyncService.processTrashedAssets (package:immich_mobile/domain/services/local_sync.service.dart:387)
<asynchronous suspension>
#4      LocalSyncService._syncTrashedAssets (package:immich_mobile/domain/services/local_sync.service.dart:360)
<asynchronous suspension>
#5      LocalSyncService.sync (package:immich_mobile/domain/services/local_sync.service.dart:51)
<asynchronous suspension>
#6      runInIsolateGentle.<anonymous closure> (package:immich_mobile/utils/isolate.dart:50)
<asynchronous suspension>
#7      IsolateWorker._isolateEntry.<anonymous closure> (package:immich_mobile/utils/isolate_worker.dart:146)
<asynchronous suspension>
```

The Xiaomi report posted the same frames with a slightly shorter trace (`#2`–`#5`), and added the backup-page side of the symptom: `Sync failed. Cannot process backup.` while the page still read **6481 of 6481 backed up, 0 remaining**. Its log showed `Moving to trash` with 13 local asset IDs and the remote sync failing about 12 ms later, retried with the same 13 IDs.

Read the trace from the bottom up and the deadlock is visible in five steps:

1. **The remote copy is in the Immich trash, the local record is not cleaned.** gabrielep-prog moved three Samsung Camera photos (taken 2026-12-19 at 11:51, `DCIM/Camera`) to the Immich trash from the web UI on 2026-12-21 around 21:00 UTC+1. With **Sync remote deletions** enabled and the `MANAGE_MEDIA` permission granted, the app queues the matching local assets for the device trash.
2. **The local file is already gone from the gallery.** On 2026-12-28 the reporter checked: none of the three photos was in the phone gallery — all three were in the Samsung Gallery recycle bin with 23 of 30 days left, moved there on 2026-12-21, before the first error on 2026-12-22 at 07:47. He could not say whether he deleted them by hand or the app moved them.
3. **Immich still had it recorded as a regular local file.** As contributor PeterOmbodi summed up on 2026-12-28: "The photo was already in the device trash, but Immich still had it recorded as a regular local file. The move failed because the file couldn't be found". `_syncTrashedAssets` calls `processTrashedAssets`, which calls `PhotoManagerPlugin.moveToTrash`; the plugin's `deleteWithIds` platform call throws `PlatformException(deleteWithIds failed, null, null, null)` — the null detail fields are simply what the plugin returns when the IDs cannot be processed.
4. **Nothing catches the exception.** `LocalSyncService._syncTrashedAssets` and `processTrashedAssets` have no error handling in v4.0.1 — the reporter re-checked on `main` as of 2026-12-26 and found the same. The exception propagates out of `LocalSyncService.sync` at line 51, and the local sync isolate stops.
5. **The step that would have removed the stale row never runs.** The normal media sync (and the album sync) comes *after* the trash step in `LocalSyncService.sync`, so it is skipped; the stale local record survives, and the next app start or resume queues the same asset id again. That is why the reporter's log shows the identical failure **26 times between 07:47 and 17:17**, always with the same id, on every app start and resume — and it also happened when he triggered **Sync local** from Sync Status. PeterOmbodi's 2026-12-28 comment: "the sync continues after the error, so the record should be cleaned up and the error shouldn't come back" — that is what PR #34424 adds. Also in the same comment: "The move failed because the file couldn't be found, and that stopped the sync before the outdated record could be removed, so it failed again every time."

Because `sync()` is cut short at line 51, everything downstream of the trash step is blocked for as long as the stale row exists. gabrielep-prog listed the visible effects over about 10 hours on 2026-12-22:

- a new device album did not appear in the backup album selection;
- a device folder he deleted stayed in the list;
- new photos in the backup albums were not detected, so they were not backed up.

On the Xiaomi phone the same early abort surfaced as the generic backup-page message `Sync failed. Cannot process backup.` — with 0 remaining items, so the page gave no hint that the trash sync or the toggle was involved. sebsche2k asked for the backup page to show the real reason.

![Isometric illustration of a server tower and a silver smartphone on a white plinth linked by a transparent glass pipe bent into a closed circular loop, pinched shut at one point by a frosted amber clamp with a single amber cube jammed there while mint cubes circulate behind it](/images/immich-android-v4-sync-remote-deletions-deletewithids-failed-fix-2.jpg)

## Path A — recover device sync in five steps

This is the workaround both reporters confirmed in #34568 as of 2026-12-29. It changes one app setting and one restart; nothing on the server side is involved.

### 1. Confirm the signature before you change anything

Open the app's log output (the lines the issue reporter pasted) and look for the pair:

```text
Moving to trash <id> assets
Error performing device sync | PlatformException(deleteWithIds failed, null, null, null)
```

Check that the stack trace goes through `PhotoManagerPlugin.moveToTrash` (`photo_manager/src/internal/plugin.dart:390`), `LocalSyncService.processTrashedAssets` (`local_sync.service.dart:387`), `LocalSyncService._syncTrashedAssets` (`:360`) and `LocalSyncService.sync` (`:51`). If the error repeats with the same asset id across app starts, this is #34568. If the log shows only `Sync failed. Cannot process backup.` on the backup page, look further down the log for the same `deleteWithIds failed` line — the Xiaomi report had both.

Also note how many IDs are in the `Moving to trash` line. In the Samsung log it is one id (`113472`, rendered as "Moving to trash 113472 assets"); in the Xiaomi log it was 13 IDs. These are asset IDs, not a count of photos.

### 2. Turn off Sync remote deletions

In the Android app, go to **Settings > Advanced** and switch **Sync remote deletions** off. The issue's reproduction steps name the same path: "Android app, Settings > Advanced: enable 'Sync remote deletions' and grant the media management permission". This toggle is the only switch for the `_syncTrashedAssets` path that is failing.

### 3. Fully close and relaunch the app

The verified workaround pairs the toggle with an app restart — the issue reporter's step 6 is "Disable 'Sync remote deletions' and restart the app: the device sync works again", and sebsche2k's words are "turn 'Sync remote deletions' off, restart the app, let the sync finish". Close the app completely (remove it from recents or force-stop it) and open it again so the failed sync isolate is recreated.

### 4. Let the device sync finish and check the albums

Once the trash step is skipped, `LocalSyncService.sync` reaches the media sync it was never reaching before. gabrielep-prog saw the result on the very next sync: "Turning 'Sync remote deletions' off fixes it immediately: the next sync updated the device albums (29 -> 22) and the new album appeared." Check that:

- the new device album now shows up in the backup album selection;
- the deleted device folder is gone from the list (his list went from 29 to 22 albums);
- new photos in the backup-selected albums are detected and backed up again.

If you want to push it, the issue reporter also triggered **Sync local** from Sync Status after turning the toggle off.

### 5. Decide whether to turn Sync remote deletions back on

Both reporters validated the same recovery, and they made different final choices:

- **@sebsche2k** (Xiaomi 15 Ultra, Server v3.4.2): "Workaround that worked for me: turn 'Sync remote deletions' off, restart the app, let the sync finish, then turn it back on." Re-enabling after the sync completed was fine for him.
- **@gabrielep-prog** (Samsung Galaxy Z Fold8): "I keep the option off since then." He is waiting for a fixed release.

If you re-enable it and the `deleteWithIds failed` lines come back, turn it off again and wait for a release that includes PR #34424. There is no setting in v4.0.1 that audits or purges the stale local record other than letting the local sync complete.

![Isometric illustration of a silver phone on a white plinth with a large silver toggle lever flipped to the off side glowing mint, a frosted amber ring split open in two halves on the adjacent glass pipe, and mint cubes streaming freely from the server tower to the phone](/images/immich-android-v4-sync-remote-deletions-deletewithids-failed-fix-3.jpg)

## Path B — confirm the loop from the log and prevent a recurrence

### Match the failing asset to a remote deletion

The two reports point at the same trigger condition: a remote deletion processed while the local file is already in the device trash. The evidence gabrielep-prog gave:

- Three photos taken with the Samsung Camera on **2026-12-19 at 11:51** in `DCIM/Camera`.
- All three moved to the **Immich trash from the web UI on 2026-12-21 around 21:00** UTC+1.
- On **2026-12-28** all three were in the **Samsung Gallery recycle bin with 23 of 30 days left** — so they had been moved out of the gallery on 2026-12-21, the same evening, before the first error at 2026-12-22 07:47.
- The error then repeated with the same id (`113472`) 26 times over about ten hours.

sebsche2k's Xiaomi log showed the same shape — `Moving to trash` with 13 local asset IDs and the failure about 12 ms later — and he wrote he "had most likely already deleted these photos on the phone before they were moved to the trash in Immich", though he could not say for sure.

So if you want to identify the culprits in your own log: take the IDs from the `Moving to trash` line and look for those photos in the phone's gallery trash or recycle bin, or among photos you deleted on the phone around the time you trashed them from the Immich web UI.

### What PR #34424 changes (and what it does not)

PeterOmbodi's PR `#34424` is the direct fix for this issue. The code change is 8 lines added and 1 removed in `mobile/lib/domain/services/local_sync.service.dart`, wrapping the delete call in the trash step:

```text
final List<String> movedIds;
try {
  movedIds = await _assetMediaRepository.deleteAll(localIds);
} on PlatformException catch (e, s) {
  // Keep going: the media sync removes stale assets that can cause this failure
  _log.severe("Error moving assets to trash", e, s);
  return;
}
```

What the PR description and diff establish:

- **The local sync continues after a failed trash request.** The exception is logged as `Error moving assets to trash` and the trash step returns, so `LocalSyncService.sync()` proceeds to the media sync that removes stale assets.
- **`SYNC_CANCELLED` is still propagated** — only `PlatformException` is caught.
- **Remote sync can still fail once.** `SyncStreamService` is unchanged: the PR says remote sync may fail one more time and recovers on the next sync, after local sync has removed the stale asset.
- **It fixes only the missing-asset case.** The PR says so explicitly ("This fixes only the missing asset case") and lists the related Android trash-sync PRs as independent pieces: `#34360` (batch Android trash requests within the 2,000-URI limit), `#34512` (remote sync continues when a soft-delete trash request fails), `#34588` (defer device trash operations when no activity is available), `#34630` (continue hashing and backup when sync finishes while the app is inactive) and `#34655` (handle concurrent Android trash and restore requests — draft).
- **It was tested on a Pixel 6a.** The PR's reproduction: back up photos A and B, force stop the app, delete A with a file manager or `adb shell content delete`, trash A and B in the web UI and open the app. Without the fix both syncs failed on two consecutive launches with the same two IDs and a new photo did not appear; with the fix applied local sync completes, the stale asset is removed from the database, the remaining asset is moved to trash on the next sync, and newly taken photos appear in the timeline. The PR also adds a 199-line medium test, `mobile/test/medium/services/trash_sync_recovery_test.dart`.
- **It is not merged.** As of 2027-01-01 the PR is open with no reviews, 3 commits (`a9bb8b8`, `882ac6e`, `92a3ded`) and `mergeable: true`, last updated 2026-12-31T15:08:00Z. The latest release is still v4.0.1 from 2026-12-21, which predates the PR.

### What you can do until a fixed build lands

- Keep **Sync remote deletions** off if you can live without it — that is the reporter's choice and it skips the only path that throws.
- Or follow sebsche2k's sequence: toggle off, restart, let the sync finish, then toggle back on. That clears the stale record once by letting media sync run, and is what he reported working.
- Watch `#34568` and PR `#34424`. When a mobile release after 2026-12-22 contains PR #34424, the trash failure becomes a logged `Error moving assets to trash` that no longer blocks album sync.
- If your failure is not the missing-asset case, the older issue `#29648` ("Stale deletion from web deletion sync feature breaks data sync on Android", opened 2026-07-06 by nodiaque, open, 17 comments) and the sibling PRs above track the other pieces.

![Isometric illustration of a silver phone beside a frosted silver cylindrical bin with a glass lid on a white plinth; a glass pipe from the server tower carries mint cubes toward the phone, one cube turns amber above an empty hollow amber slot while the bin holds dim amber cubes](/images/immich-android-v4-sync-remote-deletions-deletewithids-failed-fix-4.jpg)

## Rollback, prevention, and what to expect until the fix ships

| Situation | What to do | What the thread actually shows |
| :--- | :--- | :--- |
| Every device sync fails with `deleteWithIds failed`, toggle is ON | **Path A:** Settings > Advanced > Sync remote deletions **off** → fully close and relaunch the app → let the device sync finish | gabrielep-prog: "Turning 'Sync remote deletions' off fixes it immediately: the next sync updated the device albums (29 -> 22) and the new album appeared" |
| You turned the toggle off but did not restart the app, and the next sync still looks stuck | Fully close the app and relaunch it, then let the sync run | Both reporters' verified wording includes the restart: issue step 6 "Disable ... and restart the app", sebsche2k "turn off, restart the app, let the sync finish" |
| You want remote-deletion mirroring back after recovery | Turn Sync remote deletions back ON **after** the sync completes | sebsche2k: "turn 'Sync remote deletions' off, restart the app, let the sync finish, then turn it back on" — worked on Xiaomi 15 Ultra with Server v3.4.2 |
| The error comes back after you re-enable the toggle | Turn it off again and keep it off until a release includes PR #34424 | gabrielep-prog: "I keep the option off since then." PR #34424 was still open on 2027-01-01; latest release v4.0.1 (2026-12-21) does not include it |
| You built or installed a custom build with PR #34424 (branch `fix/android-trash-sync-stale-id`) | Expect `Error moving assets to trash` in the log instead of a blocked sync; check that new albums and new photos come through | PR: stale asset is removed on that local sync; `SyncStreamService` unchanged, so remote sync can still fail once and recovers on the next sync |
| You are on Server v3.4.2 and wonder whether upgrading or downgrading the server is the fix | Leave the server alone and fix the Android app side | sebsche2k reproduced the identical stack on **Server v3.4.2**; gabrielep-prog on **Server v4.0.0 → v4.0.1**. The failing code is `mobile/lib/domain/services/local_sync.service.dart` |
| You deleted a photo on the phone (gallery or another app) and trashed it in Immich, with the toggle ON | This is the known trigger state; after Path A the stale row is cleared, and PR #34424 is what stops the next one from blocking sync | gabrielep-prog's three photos were in the Samsung Gallery recycle bin since 2026-12-21; PeterOmbodi: "The photo was already in the device trash, but Immich still had it recorded as a regular local file" |
| You want the backup page to tell you why | For now read the app log, not the backup page | Xiaomi backup page read `Sync failed. Cannot process backup.` with 6481 of 6481 backed up, 0 remaining; sebsche2k asked for the page to show the actual reason — not part of v4.0.1 |

![Isometric illustration of a brushed silver server tower protected under a clear glass bell jar with a glowing mint shield emblem on a white plinth, a glass pipe running out to a silver smartphone, and a few amber cubes sealed in a small separate round glass container](/images/immich-android-v4-sync-remote-deletions-deletewithids-failed-fix-5.jpg)

## Ten pitfalls that waste an evening

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Blaming the server version and upgrading or downgrading it | "v4.0.1 server broke my phone sync" | sebsche2k hit the identical `deleteWithIds failed` stack on **Server v3.4.2**, while gabrielep-prog was on v4.0.0 → v4.0.1. The exception is thrown in the Android app (`local_sync.service.dart`) through `photo_manager`, so the server release is not the variable |
| Trusting the backup page message | `Sync failed. Cannot process backup.` with *6481 of 6481 backed up, 0 remaining* | The page shows a generic failure while reporting nothing remaining. sebsche2k: "The generic message gives no hint that this setting is involved." The real line is `Error performing device sync \| PlatformException(deleteWithIds failed, ...)` in the log |
| Assuming the photo is still on the phone because Immich calls it a local file | The asset shows up as a local asset in Immich's database | gabrielep-prog checked on 2026-12-28: all three photos were already in the Samsung Gallery recycle bin (23 of 30 days left), moved there 2026-12-21 — before the first error at 07:47 on 2026-12-22. That gap between the local record and the gallery is the whole trigger |
| Tapping Sync local or reopening the app over and over | Each attempt repeats the same failure instantly | The loop is deterministic: the same stale asset id is queued on every app start, resume and manual Sync local. gabrielep-prog's log has it 26 times between 07:47 and 17:17 with the same id 113472 |
| Reading "Moving to trash 113472 assets" as 113,472 photos | "It is trying to trash a hundred thousand files" | The log line joins the asset IDs. The Samsung report had a single id (113472); the Xiaomi report printed 13 local asset IDs. Count the IDs, not the digits |
| Turning the toggle off without restarting the app, then concluding it did not work | "I disabled it and the sync is still broken" | Both verified reports pair the toggle-off with an app restart (issue repro step 6; sebsche2k's workaround). Restart first, then judge |
| Waiting for a server-side or "next update" fix that is already out | "I am on the latest v4.0.1, why is it not fixed?" | v4.0.1 was published 2026-12-21T18:21:58Z; PR #34424 was opened 2026-12-22T15:16:39Z and is still open, not merged, on 2027-01-01. The reporter re-checked main on 2026-12-26 and the uncaught path was unchanged |
| Confusing this with the older Android stale-deletion issue #29648 | "There is an old issue about web deletion breaking Android sync" | #29648 (opened 2026-07-06, open, 17 comments) is the older umbrella report; PR #34424 says "Related to #29648, #34568. This fixes only the missing asset case." The other Android trash-sync cases are in sibling PRs #34360, #34512, #34588, #34630 and #34655 |
| Confusing it with the iOS `deleteWithIds` issue #26126 | Searching `deleteWithIds` finds an iOS thread | #26126 is iOS ("Some assets cannot be 'deleted from device', which also prevents Free Up Space from working", opened 2026-02-11, open, 6 comments). #34568 mentions it only as possibly related |
| Expecting PR #34424 to make remote sync flawless in one pass | After applying the PR, remote sync still fails once | The PR states `SyncStreamService` is unchanged: remote sync can still fail once and recovers on the next sync, after local sync has removed the stale asset |

![Isometric illustration of a brushed silver server tower and a silver smartphone on a white plinth joined by an open glass pipe streaming mint cubes through a slim mint ring, with a glowing mint check-mark badge and a small silver shield beside the server](/images/immich-android-v4-sync-remote-deletions-deletewithids-failed-fix-6.jpg)

## Verify the fix

| Check | Where / how | Pass condition |
| :--- | :--- | :--- |
| Toggle state during recovery | Android app: **Settings > Advanced > Sync remote deletions** | **Off** while you run Path A; later your choice (sebsche2k turned it back on after sync; gabrielep-prog kept it off) |
| App fully restarted | Close from recents or force-stop, then reopen | The `Moving to trash` + `deleteWithIds failed` pair no longer appears on start or resume |
| Device sync log | App log output | No `Error performing device sync \| PlatformException(deleteWithIds failed, null, null, null)` after a `Moving to trash` line |
| Device album list refreshed | Backup album selection | New device album is listed; deleted folder is gone (gabrielep-prog: 29 → 22 albums on the next sync) |
| New photos are picked up | Take a photo in a backup-selected album | It is detected and backed up on the next sync (previously not detected, per the issue) |
| Backup page message | Sync / backup status screen | No `Sync failed. Cannot process backup.` (the Xiaomi symptom); 0 remaining with a successful sync |
| Re-enabling is safe (optional) | Turn Sync remote deletions back ON after sync completes | Sync still completes with no `deleteWithIds failed` lines; if they return, turn it off and wait for the release |
| Upstream status | PR #34424 and the Immich release list | PR merged and a mobile release published after 2026-12-22 that includes it — **not yet true on 2027-01-01** (latest v4.0.1, PR open) |

## FAQ

**Why does Immich Android v4.0.1 fail every device sync with deleteWithIds failed when Sync remote deletions is enabled?**
With Sync remote deletions enabled (Settings > Advanced, with the MANAGE_MEDIA permission granted), the Android app mirrors deletions it sees in Immich onto the phone. If a photo is still recorded in Immich's local database as a normal local file but has already been deleted from the phone's gallery — for example it sits in the Samsung Gallery recycle bin — `LocalSyncService._syncTrashedAssets` calls `processTrashedAssets`, which calls `PhotoManagerPlugin.moveToTrash`, and the `photo_manager` plugin throws `PlatformException(deleteWithIds failed, null, null, null)` because the file cannot be found. Neither method catches the exception in v4.0.1 (issue #34568, checked again on main as of 2026-12-26), so `LocalSyncService.sync` at `local_sync.service.dart:51` aborts before the media sync that would remove the stale local record. The record stays, and the next app start or resume queues the same asset id again — the Samsung reporter got the same error 26 times between 07:47 and 17:17 with id 113472. Both reporters confirmed the same workaround: turn Sync remote deletions off, fully restart the app, and let the device sync finish.

**How do I recover device sync on Android without waiting for a new Immich release?**
Turn off **Settings > Advanced > Sync remote deletions** in the Android app, fully close and relaunch the app, and wait for the device sync to finish. Reporter gabrielep-prog saw the next sync update the device albums (29 → 22) and the new album appear; @sebsche2k reported the same recovery on a Xiaomi 15 Ultra on Server v3.4.2: turn Sync remote deletions off, restart the app, let the sync finish, then turn it back on. If turning it back on brings the `deleteWithIds failed` lines back, leave it off until a release includes PR #34424. Re-enabling is a choice: @gabrielep-prog keeps the toggle off until a fixed release ships, while @sebsche2k turned it back on after the sync completed.

**Is there an official fix for deleteWithIds failed in an Immich release yet?**
Not as of 2027-01-01. PR #34424, "fix(mobile): continue local sync after trash sync failure" by PeterOmbodi, was opened 2026-12-22T15:16:39Z and is still open and unmerged; the latest Immich release is v4.0.1 (published 2026-12-21T18:21:58Z), and the code path is unchanged in v4.0.1. The PR wraps the trash call in `LocalSyncService` in a try/catch, logs `Error moving assets to trash`, and returns so the rest of local sync runs; `SYNC_CANCELLED` is still propagated, and `SyncStreamService` is unchanged, so remote sync can still fail once and recovers on the next sync after local sync removes the stale asset. It fixes only the missing-asset case, and the PR author lists related Android trash-sync PRs (#34360, #34512, #34588, #34630, and draft #34655) as separate parts of the same flow.

## Sources

- immich-app/immich issue #34568 — [Android] "Sync remote deletions" makes every device sync fail ("deleteWithIds failed"), so device albums and new photos are never picked up (gabrielep-prog, opened 2026-12-27T14:15:01Z; open; 4 comments; updated 2026-12-29T16:37:05Z; fetched 2027-01-01): https://github.com/immich-app/immich/issues/34568
- immich-app/immich PR #34424 — fix(mobile): continue local sync after trash sync failure (PeterOmbodi, opened 2026-12-22T15:16:39Z; open; not merged; 2 files changed, +207/−1, 3 commits; updated 2026-12-31T15:08:00Z; fetched 2027-01-01): https://github.com/immich-app/immich/pull/34424
- immich-app/immich issue #29648 — Stale deletion from web deletion sync feature breaks data sync on Android (nodiaque, opened 2026-07-06T17:04:43Z; open; 17 comments; fetched 2027-01-01): https://github.com/immich-app/immich/issues/29648
- immich-app/immich issue #26126 — [iOS] Some assets cannot be 'deleted from device', which also prevents Free Up Space from working (nikbpetrov, opened 2026-02-11T07:31:15Z; open; 6 comments; fetched 2027-01-01): https://github.com/immich-app/immich/issues/26126
- immich-app/immich — `mobile/lib/domain/services/local_sync.service.dart` at v4.0.1 (LocalSyncService.sync line 51, `_syncTrashedAssets` line 360, `processTrashedAssets` line 387; fetched 2027-01-01): https://github.com/immich-app/immich/blob/v4.0.1/mobile/lib/domain/services/local_sync.service.dart
- flutter_photo_manager — `lib/src/internal/plugin.dart` (PhotoManagerPlugin.moveToTrash, platform channel `deleteWithIds`; line 390 in the stack trace; fetched 2027-01-01): https://github.com/fluttercandies/flutter_photo_manager/blob/main/lib/src/internal/plugin.dart
- immich-app/immich release v4.0.1 (published 2026-12-21T18:21:58Z; latest release as of 2027-01-01; fetched 2027-01-01): https://github.com/immich-app/immich/releases/tag/v4.0.1

## Related fixes

- [Immich category](/categories/immich/) — every Immich troubleshooting post on this site.
- [Immich v4.0.0 "Server Offline" & "Cross-origin request blocked": Nginx $http_host Fix (#34222)](/blog/immich-v4-server-offline-cross-origin-request-blocked-nginx-host/) — another v4.0.1-era failure where the exact error string, not the server version, points at the layer to fix.
- [Immich v4.0 "Output stream closed" in AssetGenerateThumbnails: Why Jobs Fail After Upgrade (#34314)](/blog/immich-v4-output-stream-closed-thumbnail-job-failures-fix/) — another v4 job failure where one uncaught error stops everything behind it.
- [Immich v4.0.0 PostgreSQL 14 to 19 Upgrade Fixes: vectors Missing, VectorChord 0.3, 19.tmp Permissions](/blog/immich-v4-postgres-14-to-19-vectorchord-upgrade-fix/) — what the v4.0.0 → v4.0.1 server side did change, and why this Android bug is not on that list.
- [Immich External Library Permission Denied: Photos Not Showing (EACCES Fix)](/blog/immich-external-library-permission-denied-photos-not-showing/) — the other common reason new photos never appear in Immich, when the cause is filesystem permissions rather than an aborted device sync.
