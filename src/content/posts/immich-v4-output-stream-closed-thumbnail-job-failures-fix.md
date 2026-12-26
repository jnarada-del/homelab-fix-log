---
title: 'Immich v4.0 "Output stream closed" in AssetGenerateThumbnails: Why Jobs Fail After Upgrade (#34314)'
description: 'Immich v4.0 and v4.0.1 video thumbnail jobs fail with "Output stream closed" under CPU load. How getVideoFrame, fluent-ffmpeg''s 20 ms timer, and retries work.'
pubDate: 2026-12-26
updatedDate: 2026-12-26
category: "Immich"
tags:
  - immich
  - v4
  - thumbnails
  - ffmpeg
  - libvips
testedVersion: "Immich v4.0.0 – v4.0.1 (vs v3.4.3), fluent-ffmpeg 2.1.3"
heroImage: "/images/immich-v4-output-stream-closed-thumbnail-job-failures-fix.jpg"
heroImageAlt: "Isometric illustration of a brushed silver server tower on a white plinth sending glowing mint cubes through a translucent glass pipe that is pinched shut at a frosted amber ring, while a thin side pipe carries cubes on to a silver photo frame"
faq:
  - q: "Why do Immich v4 thumbnail jobs fail with \"Output stream closed\"?"
    a: >-
      Immich v4.0.0 moved video thumbnails onto getVideoFrame() in server/src/repositories/media.repository.ts (PR #33735). ffmpeg now writes the first frame as an uncompressed 16-bit PNG to stdout (-f image2pipe), piped into an in-memory Writable, and transcode() resolves only when fluent-ffmpeg emits its end event. fluent-ffmpeg 2.1.3 listens for the output stream's close event and starts a 20 ms timer (lib/processor.js:489): if ffmpeg has not exited by then it emits Error: Output stream closed and kills the process. Under CPU saturation ffmpeg can take longer than 20 ms to exit after its stdout closes - in jessejamesjohnston's 400-run test on a saturated CPU, all 260 failures took more than 20 ms - so the timer wins and the job logs ERROR [Microservices:MediaRepository] Error: Output stream closed followed by Unable to run job handler (AssetGenerateThumbnails): Error: Output stream closed, even though the video is healthy. A retry usually succeeds. No fix shipped in v4.0.1, and issue #34314 was still open with no linked pull request on 2026-12-26.
  - q: "Are all the job failures in #34314 the same bug? What about VipsJpeg, moov atom not found, and exit code 69?"
    a: >-
      No. Only failures carrying the exact string Output stream closed at fluent-ffmpeg/lib/processor.js:489 are the streaming race. VipsJpeg: premature end of JPEG image, ./lib/jpegli/decode_scan.cc:543: Failed to decode DCT block, rawler: General error: TIFF: don't know marker 0xd8ff and is not a known file format are genuine decode failures on truncated or mislabelled images; a maintainer's reply to those was "These just look like broken files to me". moov atom not found (ffprobe exited with code 1) and ffmpeg exited with code 69: Conversion failed! are broken video files - one example read 436 packets, decoded 0 frames, and a motion-photo -MP.mp4 sidecar had no moov atom. Machine learning server became unhealthy is an ML health flap reported while the whole server went unresponsive during bulk thumbnail generation. Sort the log by exact string first: only clean-file Output stream closed failures are worth retrying, and broken files will fail again on every retry.
  - q: "Did the PostgreSQL 19 upgrade cause it, and does v4.0.1 fix it?"
    a: >-
      Neither. OnkelArmus reported the same failures on the old PostgreSQL version with photos untouched since the last thumbnail run, and jessejamesjohnston reproduced it on PostgreSQL 14.19 and on v4.0.1: 6 of 960 video thumbnails failed with Output stream closed on v4.0.1, while v3.4.3 produced 0 failures on the same library (910 videos counted in that row). spidgorny hit it on a fresh 2026-12-22 install using the documented docker-compose file and a read-only external library, so an upgrade is not required either. v4.0.1 (2026-12-21) has no change to getVideoFrame, and main still carries the same lines as of 2026-12-26. You cannot downgrade your way out: Immich states that downgrading is not supported, and after the v4 migration the way back is a backup or the Postgres 14.bak restore the migration guide describes, not a tag swap.
sources:
  - title: "immich-app/immich issue #34314 — Upgrading to v4 intruduces failures in job queues (opened 2026-12-20 by randombullet321, open, 12 comments, last update 2026-12-23; no linked pull request in the timeline)"
    url: "https://github.com/immich-app/immich/issues/34314"
  - title: "immich-app/immich PR #33735 — feat(server): use libvips directly for HDR previews (mertalev, merged 2026-11-28T16:25:16Z, merge commit 78db80b2adcb038a58db3cde0ff27881116e5316; added getVideoFrame and switched ThumbnailConfig to -f image2pipe)"
    url: "https://github.com/immich-app/immich/pull/33735"
  - title: "immich-app/immich server/src/repositories/media.repository.ts (main, 2026-12-26: getVideoFrame lines 365-375, configureFfmpegCall line 382 with ffmpeg(input, { niceness: 10 }); same in tags v4.0.0 and v4.0.1)"
    url: "https://github.com/immich-app/immich/blob/main/server/src/repositories/media.repository.ts"
  - title: "immich-app/immich server/src/services/media.service.ts (v4.0.1: generateVideoThumbnails calls getVideoFrame at line 524 and decodeImage at line 525; line 89 queues AssetGenerateThumbnails with data: { id: asset.id })"
    url: "https://github.com/immich-app/immich/blob/main/server/src/services/media.service.ts"
  - title: "immich-app/immich server/src/utils/media.ts (ThumbnailConfig.getBaseOutputOptions line 527: -frames:v 1 -c:v png -compression_level 0 -f image2pipe; v3.4.3 line 521 was -fps_mode vfr -frames:v 1 -update 1)"
    url: "https://github.com/immich-app/immich/blob/main/server/src/utils/media.ts"
  - title: "fluent-ffmpeg v2.1.3 lib/processor.js (lines 479-492: output stream close handler, setTimeout ... 20, emitEnd(new Error('Output stream closed')), ffmpegProc.kill(); lines 417-428 emitEnd runs once)"
    url: "https://github.com/fluent-ffmpeg/node-fluent-ffmpeg/blob/v2.1.3/lib/processor.js"
  - title: "immich-app/immich release v4.0.0 (published 2026-12-18T14:12:14Z; release notes list PR #33735)"
    url: "https://github.com/immich-app/immich/releases/tag/v4.0.0"
  - title: "immich-app/immich release v4.0.1 (published 2026-12-21T18:21:58Z; no thumbnail stream fix listed)"
    url: "https://github.com/immich-app/immich/releases/tag/v4.0.1"
  - title: "immich-app/immich server/src/dtos/config.dto.ts (v4.0.1 defaults: job.thumbnailGeneration.concurrency = 3)"
    url: "https://github.com/immich-app/immich/blob/v4.0.1/server/src/dtos/config.dto.ts"
  - title: "immich-app/immich docs — Upgrading (\"We do not backport patches to earlier versions ... Downgrading to an earlier version, even within the same minor version, is not supported.\")"
    url: "https://docs.immich.app/install/upgrading/"
  - title: "Immich blog — Migrating to v4 (December 17, 2026; Postgres 14.bak rollback steps and the ./cache:/cache mount)"
    url: "https://immich.app/blog/v4-migration"
  - title: "immich-app/immich docs — System settings, Job settings (thumbnail generation concurrency advice) and Jobs (Administration -> Jobs)"
    url: "https://docs.immich.app/administration/system-settings/"
draft: false
---

**Short answer:** In Immich **v4.0.0** and **v4.0.1**, video thumbnail generation reads its frame through an in-memory stream: `getVideoFrame()` (`server/src/repositories/media.repository.ts:365-375`, added by PR `#33735`) pipes ffmpeg's stdout into a Node `Writable`, and `fluent-ffmpeg` 2.1.3 starts a **20 ms timer** the moment that stream closes (`lib/processor.js:489`) before declaring `Error: Output stream closed` and killing ffmpeg. Under CPU saturation ffmpeg can take longer than 20 ms to exit after it has already written the frame, so the timer wins over the normal `end` event and `AssetGenerateThumbnails` fails with `ERROR [Microservices:MediaRepository] Error: Output stream closed` — on videos that `ffprobe` and a full decode show are healthy and that v3.4.3 processed fine. A retry usually succeeds; the same issue (#34314) also collects three unrelated failures (`VipsJpeg` / jpegli / rawler decode errors, `moov atom not found` / `ffmpeg exited with code 69`, and an unhealthy ML server), so match the exact log string before you delete a file. **No fix has shipped in v4.0.1 (2026-12-21), and #34314 was still open with no linked pull request on 2026-12-26.**

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are on this page</strong> if the job queue of a v4.0.0 or v4.0.1 server shows failures under <code>Generate Thumbnails</code>; the server log contains <code>ERROR [Microservices:MediaRepository] Error: Output stream closed</code> with a stack frame at <code>fluent-ffmpeg@2.1.3/.../lib/processor.js:489:25</code>, followed by <code>Unable to run job handler (AssetGenerateThumbnails): Error: Output stream closed</code>; the failed assets are videos; and retrying the job succeeds with <code>ffprobe</code> and a full decode clean. It is not tied to upgrading or to PostgreSQL 19: <code>spidgorny</code> hit it on a fresh 2026-12-22 install with a read-only external library, and <code>OnkelArmus</code> saw it on the old PostgreSQL version. <strong>Not this problem:</strong> image failures with <code>VipsJpeg: premature end of JPEG image</code>, <code>./lib/jpegli/decode_scan.cc:543: Failed to decode DCT block</code> or <code>rawler: General error: TIFF: don't know marker 0xd8ff</code> (broken or mislabelled files); video failures with <code>moov atom not found</code> or <code>ffmpeg exited with code 69: Conversion failed!</code> (broken containers); <code>Machine learning server became unhealthy</code> while the host stalls during bulk thumbnail generation; photo-only libraries (photos never call <code>getVideoFrame</code>); v3.4.3 and earlier, where the frame is written to a file path instead of a stream; and hosts with CPU headroom — the synthetic test saw 0 failures in 400 runs while idle.</p>
</div>

**Verified against 2026-12-26:** Releases `v4.0.0` (published 2026-12-18T14:12:14Z), `v4.0.1` (2026-12-21T18:21:58Z) and `v3.4.3` (2026-12-16T17:30:38Z). Issue `#34314` opened 2026-12-20T19:26:03Z by `randombullet321`, state **open**, 12 comments, last update 2026-12-23T21:24:40Z; the timeline shows no linked pull request. Source read at tags `v4.0.0`, `v4.0.1`, `v3.4.3` and `main`: `server/src/repositories/media.repository.ts` (`getVideoFrame` lines 365–375 on main and v4.0.1, 367–376 on v4.0.0, absent in v3.4.3; `configureFfmpegCall` line 381–382), `server/src/services/media.service.ts` (`generateVideoThumbnails`: v4.0.1 lines 505–560 vs v3.4.3 lines 500–547), `server/src/utils/media.ts` (`ThumbnailConfig.getBaseOutputOptions`), `server/src/dtos/config.dto.ts` (default `thumbnailGeneration: { concurrency: 3 }`). `fluent-ffmpeg` **v2.1.3** `lib/processor.js` lines 417–428 and 479–492 from the v2.1.3 tag. PR `#33735` merged 2026-11-28T16:25:16Z (merge commit `78db80b2adcb038a58db3cde0ff27881116e5316`). Issue quotes are from the 12 comments as of 2026-12-23. No maintainer has answered the `Output stream closed` reports in the thread.

## Which row is you?

Four different failures arrive in one "Upgrading to v4 introduced failures in job queues" report. Match the exact string from your log first, then use only that row's action — the rows have different answers, and only one of them is a retry problem.

| Log signature | Real cause | Healthy file? | Action |
| :--- | :--- | :--- | :--- |
| `ERROR [Microservices:MediaRepository] Error: Output stream closed` at `fluent-ffmpeg@2.1.3/.../lib/processor.js:489:25` → `Unable to run job handler (AssetGenerateThumbnails): Error: Output stream closed` | v4 timing race: ffmpeg's PNG frame is piped to an in-memory `Writable` (`getVideoFrame`) and fluent-ffmpeg's 20 ms exit timer fires before ffmpeg exits under CPU load | **Yes** — `ffprobe` and a full decode are clean on the failed files, retries succeed (jessejamesjohnston, 2026-12-23) | Verify the file with commands 3a–3b, then retry (command 4), drop `thumbnailGeneration` concurrency to 1, and wait for an upstream fix |
| `vips error: OperationError - Getpoint (vips_getpoint) failed. VipsJpeg: premature end of JPEG image` · `VipsJpeg: ./lib/jpegli/decode_scan.cc:543: Failed to decode DCT block` · `rawler: General error: TIFF: don't know marker 0xd8ff` · `... is not a known file format` | The image itself is truncated, corrupt, or has the wrong extension for its content — a maintainer's reply to this log was "These just look like broken files to me" | **No** — one reporter found the files "half white" | Verify with a decoder; restore from backup or replace; deleting a photo is a per-file decision, not a fix |
| `ffprobe exited with code 1` + `[mov,mp4,m4a,3gp,3g2,mj2] moov atom not found` → `/usr/src/app/upload/encoded-video/...-MP.mp4: Invalid data found when processing input` · `Exiting with exit code 69` → `ffmpeg exited with code 69: Conversion failed!` (log shows e.g. `436 packets read ... 0 frames decoded; 436 decode errors`) | The video container is broken or incomplete: a motion-photo `-MP.mp4` sidecar without a `moov` atom, a 2016 HTC One M8 `VIDEO0001.mp4` with h264 NAL errors | **No** — decoding fails at the file level in ffmpeg 8.1.3 itself | Not a v4 regression: confirm with `ffprobe`/full decode, re-import from the original device or accept the asset cannot be thumbnailed |
| `LOG [Api:MachineLearningRepository] Machine learning server became unhealthy (http://immich-machine-learning:3003)` (and the same line from `Microservices`, then `became healthy` seconds later); one reporter says "even with concurrency 1, my whole server becomes unresponsive until i stop the docker container" | Reported alongside bulk external-library thumbnail generation on v4.0.1; looks like resource contention while the server is saturated, but the thread does not confirm it is the same cause as row 1 | Not stated in the thread | Stop the job, lower thumbnail concurrency, check container memory and CPU headroom, then retry a small batch; treat it as a separate symptom from `Output stream closed` until an upstream diagnosis exists |

![Isometric illustration of a silver sorting conveyor and robot arm on a white plinth, feeding one glass bin of clean glowing mint cubes and three glass bins of cracked amber cubes](/images/immich-v4-output-stream-closed-thumbnail-job-failures-fix-1.jpg)

## What v4.0.0 changed: the frame comes back through a stream

### v3.4.3 wrote two files; v4.0.0 reads one stream

`generateVideoThumbnails()` is the handler behind `AssetGenerateThumbnails`. In v3.4.3 it ran ffmpeg twice per video and let ffmpeg write the result to two file paths on disk:

```ts
// server/src/services/media.service.ts — v3.4.3, generateVideoThumbnails (lines 528-529)
await this.mediaRepository.transcode(asset.originalPath, previewFile.path, previewOptions);
await this.mediaRepository.transcode(asset.originalPath, thumbnailFile.path, thumbnailOptions);
```

In v4.0.0 (PR #33735, "feat(server): use libvips directly for HDR previews") the same handler asks for one frame as a `Buffer`, then makes both image sizes with the native libvips pipeline:

```ts
// server/src/services/media.service.ts — v4.0.1, generateVideoThumbnails (lines 523-530)
const command = ThumbnailConfig.create(ffmpeg).getCommand(TranscodeTarget.Video, videoStream, undefined, format);
const frame = await this.mediaRepository.getVideoFrame(asset.originalPath, command);
using bitmap = await this.mediaRepository.decodeImage(frame, {
  profile: image.colorspace,
  strict: process.env.IMMICH_PROCESS_INVALID_IMAGES !== 'true',
  size: image.preview.size,
});
```

`getVideoFrame()` is the new function PR #33735 added — an in-memory `Writable` instead of a file path:

```ts
// server/src/repositories/media.repository.ts — v4.0.1 (lines 365-375); identical on main 2026-12-26
async getVideoFrame(input: string, options: TranscodeCommand): Promise<Buffer> {
  const chunks: Buffer[] = [];
  const output = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      chunks.push(chunk);
      callback();
    },
  });
  await this.transcode(input, output, options);
  return Buffer.concat(chunks);
}
```

And the command it runs changed too. PR #33735 replaced the scene-picking thumbnail filter and `-update 1` file output with the first frame — "The first frame, which playback starts on, as an uncompressed 16-bit PNG. Its cICP chunk keeps the frame's light" — written to stdout:

```ts
// server/src/utils/media.ts — ThumbnailConfig.getBaseOutputOptions (v4.0.1 line 527)
return ['-frames:v', '1', '-c:v', 'png', '-compression_level', '0', '-f', 'image2pipe'];
// v3.4.3 line 521 was: ['-fps_mode', 'vfr', '-frames:v', '1', '-update', '1']  (output to a file path)
```

| Stage | v3.4.3 | v4.0.0 / v4.0.1 |
| :--- | :--- | :--- |
| ffmpeg runs per video | 2 (`transcode` for preview path and thumbnail path) | 1 (`getVideoFrame` → `transcode`) |
| Frame chosen | scene-picked frame via `thumbnail=12`, `select=gt(scene,0.1)…` filter chain | "The first frame, which playback starts on" |
| Output destination | file paths (`previewFile.path`, `thumbnailFile.path`) | **stdout pipe** (`-f image2pipe`) into a Node `Writable` |
| Output format | image file written by ffmpeg | uncompressed 16-bit PNG (`-compression_level 0`) in memory |
| Downstream | `decodeImage(previewFile.path …)` | `decodeImage(frame …)` (libvips), then `generateThumbnail()` for both sizes |
| Can `Output stream closed` happen? | No — `transcode()` gets a string path, so fluent-ffmpeg never attaches the output-stream close handler | **Yes** — the `outputStream.target.on('close')` handler in `lib/processor.js` is attached to the `Writable` |

### The 20 ms timer in fluent-ffmpeg 2.1.3

`transcode()` resolves on fluent-ffmpeg's `end` event and rejects on its `error` event. When the output is a stream, fluent-ffmpeg 2.1.3 pipes ffmpeg's stdout into it and arms a 20 ms timer on the stream's `close` event:

```js
// fluent-ffmpeg v2.1.3 lib/processor.js (lines 478-492)
if (outputStream) {
  // Pipe ffmpeg stdout to output stream
  ffmpegProc.stdout.pipe(outputStream.target, outputStream.pipeopts);

  // Handle output stream events
  outputStream.target.on('close', function() {
    self.logger.debug('Output stream closed, scheduling kill for ffmpeg process');

    // Don't kill process yet, to give a chance to ffmpeg to
    // terminate successfully first  This is necessary because
    // under load, the process 'exit' event sometimes happens
    // after the output stream 'close' event.
    setTimeout(function() {
      emitEnd(new Error('Output stream closed'));
      ffmpegProc.kill();
    }, 20);
  });
```

`emitEnd()` (`lib/processor.js:417-428`) fires `end` or `error` exactly once — the first one wins. The success path is the child process's `exit` event with code 0, which calls `emitEnd(null, …)` → `end` → `resolve()`; the failure path is the 20 ms timeout above → `error` → `reject()`. So the race is between **"ffmpeg exits"** and **"20 ms after the output stream closes"**.

Put the three pieces together and the error message explains itself:

1. ffmpeg writes the complete PNG frame to stdout and closes stdout. The piped `Writable` gets `.end()`, finishes and emits `close`.
2. fluent-ffmpeg starts its 20 ms timer and logs `Output stream closed, scheduling kill for ffmpeg process` at debug level.
3. If ffmpeg's process exit takes longer than 20 ms — a busy CPU, or the `niceness: 10` that `configureFfmpegCall()` sets with `ffmpeg(input, { niceness: 10 })` (present in both v3.4.3 and v4.0.1) — the timer fires first: `emitEnd(new Error('Output stream closed'))` and `ffmpegProc.kill()`.
4. Nest logs `ERROR [Microservices:MediaRepository] Error: Output stream closed` from the stack location `lib/processor.js:489:25`, then `Unable to run job handler (AssetGenerateThumbnails): Error: Output stream closed`. The frame that was already in `chunks` is discarded.

![Isometric illustration of a silver film projector pouring glowing mint cubes through a glass funnel into a glass bowl, with a small silver pendulum dial gate beside the funnel](/images/immich-v4-output-stream-closed-thumbnail-job-failures-fix-2.jpg)

### Why a healthy file fails only under load

Nothing in this path looks at whether the video is valid. That is why the same file fails once and succeeds on retry, why `ffprobe` and a full decode are clean, and why the failures cluster when the server is busy: thumbnails are generated three at a time by default (`job.thumbnailGeneration.concurrency = 3`, `config.dto.ts` v4.0.1 defaults), each job runs ffmpeg and then libvips, and the 20 ms grace is short enough for scheduling delay to swallow it.

Treat the causal link as strong evidence, not a closed case. The reporter who measured the 20 ms difference wrote: **"Not proven: that this is what caused the 6 above."** No maintainer has confirmed it in the thread, and no pull request is linked to #34314 as of 2026-12-26. What is certain from the source is the failure mechanism in `getVideoFrame` + fluent-ffmpeg 2.1.3; what the thread adds is a measurement that matches it.

## What the issue thread measured

`jessejamesjohnston` (2026-12-23) ran `regenerate-thumbnail` through `POST /api/assets/jobs` against a restored copy of his library, on a busy 16-core VM, PostgreSQL 14.19, CPU-only transcoding, default thumbnail concurrency 3:

| Run | Version | Video thumbnails | `Output stream closed` |
| :--- | :--- | :--- | :--- |
| Library copy, `regenerate-thumbnail` via `POST /api/assets/jobs` | **v4.0.1** | 960 | **6** |
| Same videos | **v3.4.3** | 910 | **0** |
| Synthetic clip, `getVideoFrame` only, idle | v4.0.1 | 400 runs | 0 |
| Synthetic clip, `getVideoFrame` only, CPU saturated | v4.0.1 | 400 runs | **260** |

What he recorded with them:

- **The 6 failed files were clean.** `ffprobe` and a full decode were clean on the two failed files he kept, and retries succeeded. The comment does not explain why the v3.4.3 row counts 910 videos for the "same videos".
- **Every failure in the saturated run was a late exit.** "In exactly those 260, ffmpeg took more than 20 ms to exit after its output closed." That is the exact threshold in `lib/processor.js:489`.
- **Idle, the same code passed 400 of 400.** Load, not file content, separates the two rows.
- **The link to the 6 library failures is still labelled unproven** by the author.

Other reporters fill in the scope:

| Comment (date) | Setup | What it shows |
| :--- | :--- | :--- |
| `randombullet321` (2026-12-20, issue author) | ARM64 Ubuntu 26.04.1 LTS, v4.0.0, database image `19-vectorchord1.5.0`, upgraded from 3.4.3 | "Generate Thumbnails: 179, Extract Metadata: 348, Smart Search: 2, Face Detection: 2, OCR: 1" — one counter over a mix of rows A–C; his log sample contains `rawler… 0xd8ff`, `moov atom not found` on a `-MP.mp4` and `Output stream closed` |
| `gl4zz-temp` (2026-12-21) | v4.0.0 with PostgreSQL 19 | "same issue, i cant see thumbnails" |
| `spidgorny` (2026-12-22) | Installed that day from the documented `docker-compose.yml` and default `.env`, external library mounted `:ro` | Scan works, thumbnails do not, full image view works; logs show `Output stream closed` at `processor.js:489:25` → not upgrade-specific |
| `OnkelArmus` (2026-12-22) | Old PostgreSQL version | "It also happens with the old postgres version. My photos were untouched since the last time I generated thumbnails." |
| `MarkStephan89` (2026-12-22) | Daily run adds 22 failures | `VipsJpeg: premature end of JPEG image`; edit: "I think some of this images are broken (half white)" → row B |
| `maxawake` (2026-12-23) | Upgraded 3.4 → 4.0.1, large external drive library | `VipsJpeg`, `jpegli … Failed to decode DCT block`, `is not a known file format`, `moov`-less h264, `ffmpeg exited with code 69`; "even with concurrency 1, my whole server becomes unresponsive until i stop the docker container"; ML server unhealthy at 5:54:19 PM, healthy again at 5:54:46 PM; the 14 → 19 Postgres migration itself "worked without issues" |

### What this is not: the PostgreSQL 19 migration or a v4.0.1 fix

- **Not the Postgres upgrade.** The same error appears on old PostgreSQL (`OnkelArmus`) and on PostgreSQL 14.19 in the controlled run (`jessejamesjohnston`), and the reporter whose 14 → 19 migration completed cleanly still hit the other rows (`maxawake`). Whether your database is 14, 16 or 19 does not change `getVideoFrame`.
- **Not fixed in v4.0.1.** The v4.0.1 release notes (2026-12-21) list image-processing fixes (`#34246`, `#34279`, `#34317`, `#34281`) but nothing for `getVideoFrame` or the thumbnail stream; `media.repository.ts` `getVideoFrame` is unchanged between v4.0.0, v4.0.1 and `main` as fetched on 2026-12-26.
- **Not an upgrade-only bug.** `spidgorny` had never run v3 on that host.
- **Not one counter for one bug.** `Generate Thumbnails: 179` in the opening post was a total over rows A–C. The `Output stream closed` string at `processor.js:489` is the identifier of this bug — not the queue name and not the count.

![Isometric illustration of two white plinths: the left server beside two stacked glass trays holding smooth mint tiles, the right server pouring mint cubes from a glass pipe into one overflowing cracked glass bowl](/images/immich-v4-output-stream-closed-thumbnail-job-failures-fix-3.jpg)

## Triage first: sort the failed queue before deleting anything

Commands 1–2 need only the running stack. Commands 3–4 need an admin API key: create one under **Account Settings → API Keys** (the queue endpoints are admin-only: `@Authenticated({ permission: …, admin: true })` in `queue.controller.ts` v4.0.1).

```bash
# 1. Classify the failures you actually have: one line per distinct signature, with a count.
#    Run from the directory with docker-compose.yml.
docker compose logs --no-color immich-server 2>&1 \
  | grep -oE 'Output stream closed|VipsJpeg: [^;"]+|rawler: General error[^;"]+|moov atom not found|ffmpeg exited with code [0-9]+|is not a known file format|Machine learning server became unhealthy' \
  | sort | uniq -c | sort -rn
```

If `Output stream closed` is the only signature, or the one behind your thumbnail failures, you are in row A and the files are probably fine. Any `VipsJpeg`, `rawler`, `moov atom not found`, `is not a known file format` or `code 69` count is row B or C — broken content that a retry will not fix. If `became unhealthy` appears with a stalled host, stop the running job first (row D).

```bash
# 2. List the failed thumbnailGeneration jobs and print (job id, asset id).
#    The second column is data.id, which media.service.ts queues as data: { id: asset.id } (v4.0.1 line 89).
export IMMICH_URL="http://localhost:2283"        # or https://photos.example.com
export IMMICH_API_KEY="paste-admin-api-key-here"
curl -s -H "x-api-key: $IMMICH_API_KEY" \
  "$IMMICH_URL/api/queues/thumbnailGeneration/jobs?status=failed" \
  | python3 -c 'import sys,json; [print(j["id"], j["data"].get("id")) for j in json.load(sys.stdin)]'
```

Keep the asset IDs: command 4b re-runs a single asset, and command 5 checks whether its thumbnail exists after the retry. If the list is long, sample a handful of videos first rather than regenerating everything.

```bash
# 3a. Inspect a suspect video with the ffprobe bundled inside immich-server (jellyfin-ffmpeg 8.1.3 in the issue log).
docker compose exec immich-server ffprobe -v error \
  -show_entries stream=codec_name,width,height:format=format_name,duration \
  -of default=noprint_wrappers=1 \
  "/usr/src/app/upload/library/<user>/<file>.mp4"

# 3b. Full decode: exit 0 with no output means the file itself is healthy.
docker compose exec immich-server ffmpeg -v error \
  -i "/usr/src/app/upload/library/<user>/<file>.mp4" -f null - ; echo "decode exit=$?"
```

Use the path shown in the error line (uploads live under `/usr/src/app/upload/...`; external libraries use the path you mounted, such as `/mnt/Bilder/...` in `maxawake`'s log). `ffprobe` exiting 0 with no error lines and `ffmpeg -f null -` exiting 0 means the file is healthy — that is row A, and the failure was the stream race. `moov atom not found`, `Invalid data found when processing input`, NAL errors or a non-zero decode exit means row C; `VipsJpeg` / `jpegli` / `rawler` errors identify row B images the same way.

```bash
# 4a. Lower load, then re-queue only assets that still have no thumbnail (force=false).
#     First: Administration -> Settings -> Job settings -> Thumbnail Generation concurrency 1
#     (default is 3: server/src/dtos/config.dto.ts, job.thumbnailGeneration.concurrency).
curl -s -X PUT -H "x-api-key: $IMMICH_API_KEY" -H "Content-Type: application/json" \
  -d '{"command":"start","force":false}' \
  "$IMMICH_URL/api/jobs/thumbnailGeneration"

# 4b. Or re-run one specific asset (asset id from command 2) through POST /api/assets/jobs (SDK: AssetJobName RegenerateThumbnail = "regenerate-thumbnail")
curl -s -X POST -H "x-api-key: $IMMICH_API_KEY" -H "Content-Type: application/json" \
  -d '{"assetIds":["<ASSET_ID>"],"name":"regenerate-thumbnail"}' \
  "$IMMICH_URL/api/assets/jobs"
```

With `force: false`, `streamForThumbnailJob()` queues every asset that has no thumbnail or preview file (or a null `thumbhash`) — the ones that failed. In the code that is `not(exists(file(AssetFileType.Thumbnail)))`, `not(exists(file(AssetFileType.Preview)))`, `asset.thumbhash is null`. Broken files from rows B and C come back and fail again; that is expected and is why command 1 comes first. With `force: true` the job reprocesses the whole library, which on a weak host is exactly the load that triggers the race.

```bash
# 5. Confirm the retried asset has a thumbnail again: expect 200 and an image content type.
curl -s -o /dev/null -w "%{http_code} %{content_type}\n" \
  -H "x-api-key: $IMMICH_API_KEY" \
  "$IMMICH_URL/api/assets/<ASSET_ID>/thumbnail?size=thumbnail"
```

A 200 with `image/webp` or `image/jpeg` means the retry wrote the thumbnail. Repeated 5xx or a 404 for an asset whose `ffprobe` was clean points back at row A — lower concurrency further or retry when the host is quiet.

![Isometric illustration of a large round glass magnifying lens over a brushed silver circuit board on a white plinth, revealing glowing mint and frosted amber capsules with fine silver probe wires](/images/immich-v4-output-stream-closed-thumbnail-job-failures-fix-4.jpg)

## Rollback limits and the mitigations that fit inside the race

There is no flag to turn off the `getVideoFrame` stream path; `Output stream closed` is not a setting. What you can choose is how much CPU contention you put around it, and what you are willing to undo.

**Downgrading is not supported.** Immich's Upgrading page states: "We do not backport patches to earlier versions. We encourage all users to run the most recent stable release of Immich. Downgrading to an earlier version, even within the same minor version, is not supported." After v4 has migrated the database, a v3 image is not a rollback path. The v4 migration guide describes the supported Postgres undo instead: the old cluster is kept in a `14.bak` folder inside `DB_DATA_LOCATION` — stop the containers, delete the `19` folder, move the contents of `14.bak` back, and switch back to the previous image. That is a restore, not a tag swap, and it also reverts every change made after the upgrade.

| Mitigation | What it does | Cost / limit |
| :--- | :--- | :--- |
| Retry the failed thumbnail jobs (`start` with `force: false`, or `regenerate-thumbnail` per asset) | Re-runs only the assets that still lack thumbnails; the same files passed on retry in jessejamesjohnston's test | Works while the host is quiet; nothing stops the next bulk run from hitting the same 20 ms race |
| Lower `thumbnailGeneration` concurrency to 1 (Administration → Settings → Job settings; default 3 in `config.dto.ts`) | Fewer ffmpeg + libvips jobs competing for the same cores, which is the condition the race needs | Slower bulk runs; one reporter (`maxawake`) says the server still went unresponsive at concurrency 1 while thumbnails of a large external library were generating — lowering it is not a guaranteed cure |
| Run bulk thumbnail jobs when the host is idle | The synthetic test had 0 failures in 400 idle runs | Only shifts timing; a busy VM can still saturate |
| Wait for an upstream fix | #34314 is open with 12 comments and no linked pull request as of 2026-12-26; v4.0.1 (2026-12-21) does not touch `getVideoFrame` | No ETA is stated in the thread |
| Pin to v3.4.3 or restore the pre-v4 backup | Removes v4's stream-based `getVideoFrame` | Downgrade unsupported; after the v4 migration this means the `14.bak`/backup restore above, and you lose v4-only changes |

```bash
# Back up the database before any upgrade or restore attempt (official path: Administration -> Backup or pg_dumpall from the database container)
docker compose exec -T database sh -c 'pg_dumpall --clean --if-exists --username="$POSTGRES_USER"' \
  | gzip > "immich-db-$(date +%F-%H%M).sql.gz"
ls -lh immich-db-*.sql.gz      # a few kilobytes is an empty dump or a broken pipe, not a backup
```

If you have not upgraded to v4 yet and read this first: the fault is not a reason to avoid v4 for photos, but if you have a large video library on a weak host, run the thumbnail generation in a quiet window and keep the pre-upgrade backup until the queue drains clean.

![Isometric illustration of a brushed silver server tower on a white plinth beside a translucent glass pipe with a round silver handwheel valve turned down, few glowing mint cubes flowing through, and a small amber plug](/images/immich-v4-output-stream-closed-thumbnail-job-failures-fix-5.jpg)

## Ten pitfalls that waste an evening

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Blaming the PostgreSQL 14 → 19 migration | "All failures started right after upgrading to v4, so it is the database" | The upgrade and the thumbnail regression arrived together in v4.0.0. OnkelArmus saw the same errors on the old Postgres, and jessejamesjohnston reproduced `Output stream closed` on PostgreSQL 14.19 |
| Deleting every failed file at once | "The maintainer said they look like broken files" | That reply was to the `rawler`/`VipsJpeg` sample. The row A failures are healthy files — `ffprobe` and full decode are clean, and a retry succeeds |
| Reading `Output stream closed` as "the video is corrupt" | "Stream closed, so the file closed early" | The stream is ffmpeg's stdout pipe to `getVideoFrame`; it closes normally after the full PNG frame is written. The error is fluent-ffmpeg's 20 ms exit timer |
| Trusting `concurrency 1` to save the host | "One at a time, so load is not the issue" | One reporter with a large external library still saw the whole server unresponsive at concurrency 1 (row D), and even a single job gets a `niceness: 10` ffmpeg behind other work |
| Retrying before sorting | Failed count stays the same after every "Start" | A bucket that mixes rows A, B and C will always keep the B/C failures. Sort by signature (command 1), then retry only the clean videos |
| Clearing the failed jobs first | Failed list disappears; nothing is re-queued | `clear-failed` only drops the failed records (`QueueCommand.ClearFailed` → `clear(name, QueueCleanType.Failed)`). List the assets (command 2) before clearing anything |
| Using `force: true` on a struggling host | Full-library re-run immediately saturates the CPU | `force: true` reprocesses every asset; with `force: false` only assets missing thumbnails are queued — the ones that failed |
| Waiting for v4.0.1 or a later patch to have fixed it | Upgrading v4.0.0 → v4.0.1 changes nothing | The reporter reproduced the failure on v4.0.1 (6 of 960), and `getVideoFrame` is unchanged on main as of 2026-12-26 |
| Checking only the queue counters | "179 thumbnail failures, so 179 broken videos" | The reporter's numbers came from a queue that had been failing on mixed causes; one counter is not one bug. Match the log line per failure |
| Expecting a disk-space or permission fix | Re-mounting, re-running `docker compose pull`, chmod on the library | The race happens after ffmpeg has written the frame successfully. Read-only external mounts (`spidgorny`, `docker volume:ro`) fail the same way as uploads — permissions are not the trigger |

## Verify the queue is clean

| Check | Command | Pass condition |
| :--- | :--- | :--- |
| No new `Output stream closed` lines after a retry | `docker compose logs --no-color immich-server 2>&1 \| grep -c 'Output stream closed'` | Count stays flat across a rerun with the host idle |
| Failed thumbnail jobs drained | `GET /api/queues/thumbnailGeneration/jobs?status=failed` (command 2) | Empty list, or only assets from rows B/C you have chosen not to keep |
| The retried video shows a thumbnail | `GET /api/assets/<ID>/thumbnail?size=thumbnail` (command 5) | `200` and `image/webp` or `image/jpeg` |
| A row A file really is healthy | `ffprobe` + `ffmpeg -f null -` (commands 3a–3b) | Exit 0 on both, no error output |
| The broken files are identified, not guessed | Same two commands on each row B/C asset | Non-zero exit or decoder error lines matching the log |
| Version is what you think | `docker compose exec immich-server sh -c 'echo $IMMICH_VERSION'` or the startup log line `Immich Server is listening … [v4.0.1]` | Matches the image tag in `.env` / compose |
| Thumbnail concurrency is what you set | Administration → Settings → Job settings, or the config API | Thumbnail Generation set to 1 while triaging (default 3) |
| A database backup exists before any rollback plan | `ls -lh immich-db-*.sql.gz` | Non-trivial size and a recent timestamp |

![Isometric illustration of a brushed silver server tower on a white plinth encircled by a closed loop of glass pipe with glowing mint cubes, a mint check shield badge, a broken amber ring, and a tall mint gauge pillar](/images/immich-v4-output-stream-closed-thumbnail-job-failures-fix-6.jpg)

## FAQ

**Why do Immich v4 thumbnail jobs fail with "Output stream closed"?**
Immich v4.0.0 moved video thumbnails onto `getVideoFrame()` in `server/src/repositories/media.repository.ts` (PR #33735). ffmpeg now writes the first frame as an uncompressed 16-bit PNG to stdout (`-f image2pipe`), piped into an in-memory `Writable`, and `transcode()` resolves only when fluent-ffmpeg emits its `end` event. fluent-ffmpeg 2.1.3 listens for the output stream's `close` event and starts a 20 ms timer (`lib/processor.js:489`): if ffmpeg has not exited by then it emits `Error: Output stream closed` and kills the process. Under CPU saturation ffmpeg can take longer than 20 ms to exit after its stdout closes — in jessejamesjohnston's 400-run test on a saturated CPU, all 260 failures took more than 20 ms — so the timer wins and the job logs `ERROR [Microservices:MediaRepository] Error: Output stream closed` followed by `Unable to run job handler (AssetGenerateThumbnails): Error: Output stream closed`, even though the video is healthy. A retry usually succeeds. No fix shipped in v4.0.1, and issue #34314 was still open with no linked pull request on 2026-12-26.

**Are all the job failures in #34314 the same bug? What about VipsJpeg, moov atom not found, and exit code 69?**
No. Only failures carrying the exact string `Output stream closed` at `fluent-ffmpeg/lib/processor.js:489` are the streaming race. `VipsJpeg: premature end of JPEG image`, `./lib/jpegli/decode_scan.cc:543: Failed to decode DCT block`, `rawler: General error: TIFF: don't know marker 0xd8ff` and `is not a known file format` are genuine decode failures on truncated or mislabelled images; a maintainer's reply to those was "These just look like broken files to me". `moov atom not found` (`ffprobe exited with code 1`) and `ffmpeg exited with code 69: Conversion failed!` are broken video files — one example read 436 packets, decoded 0 frames, and a motion-photo `-MP.mp4` sidecar had no `moov` atom. `Machine learning server became unhealthy` is an ML health flap reported while the whole server went unresponsive during bulk thumbnail generation. Sort the log by exact string first: only clean-file `Output stream closed` failures are worth retrying, and broken files will fail again on every retry.

**Did the PostgreSQL 19 upgrade cause it, and does v4.0.1 fix it?**
Neither. OnkelArmus reported the same failures on the old PostgreSQL version with photos untouched since the last thumbnail run, and jessejamesjohnston reproduced it on PostgreSQL 14.19 and on v4.0.1: 6 of 960 video thumbnails failed with `Output stream closed` on v4.0.1, while v3.4.3 produced 0 failures on the same library (910 videos counted in that row). spidgorny hit it on a fresh 2026-12-22 install using the documented docker-compose file and a read-only external library, so an upgrade is not required either. v4.0.1 (2026-12-21) has no change to `getVideoFrame`, and main still carries the same lines as of 2026-12-26. You cannot downgrade your way out: Immich states that downgrading is not supported, and after the v4 migration the way back is a backup or the Postgres `14.bak` restore the migration guide describes, not a tag swap.

## Sources

- immich-app/immich issue #34314 — "Upgrading to v4 intruduces failures in job queues" (opened 2026-12-20T19:26:03Z by randombullet321; open; 12 comments as of 2026-12-23T21:24:40Z; no linked pull request): https://github.com/immich-app/immich/issues/34314
- immich-app/immich PR #33735 — "feat(server): use libvips directly for HDR previews" (mertalev; merged 2026-11-28T16:25:16Z; merge commit `78db80b2adcb038a58db3cde0ff27881116e5316`; adds `getVideoFrame` and changes `ThumbnailConfig` to `-f image2pipe`): https://github.com/immich-app/immich/pull/33735
- `server/src/repositories/media.repository.ts` (main, fetched 2026-12-26: `getVideoFrame` lines 365–375; `configureFfmpegCall` line 382 `ffmpeg(input, { niceness: 10 })`; v4.0.0 lines 367–376 and 384; v3.4.3 has no `getVideoFrame`): https://github.com/immich-app/immich/blob/main/server/src/repositories/media.repository.ts
- `server/src/services/media.service.ts` (v4.0.1: `generateVideoThumbnails` lines 505–560 with `getVideoFrame` at 524 and `decodeImage` at 525; line 89 `jobs.push({ name: JobName.AssetGenerateThumbnails, data: { id: asset.id } })`; v3.4.3 lines 500–547 call `transcode(…, previewFile.path)` and `transcode(…, thumbnailFile.path)`): https://github.com/immich-app/immich/blob/main/server/src/services/media.service.ts
- `server/src/utils/media.ts` — `ThumbnailConfig.getBaseOutputOptions()` v4.0.1 line 527 `['-frames:v', '1', '-c:v', 'png', '-compression_level', '0', '-f', 'image2pipe']`; v3.4.3 line 521 `['-fps_mode', 'vfr', '-frames:v', '1', '-update', '1']`: https://github.com/immich-app/immich/blob/main/server/src/utils/media.ts
- fluent-ffmpeg v2.1.3 — `lib/processor.js` lines 479–492 (output stream `close` → `setTimeout(…, 20)` → `emitEnd(new Error('Output stream closed')); ffmpegProc.kill()`), lines 417–428 (`emitEnd` fires once), success path on child `exit` code 0: https://github.com/fluent-ffmpeg/node-fluent-ffmpeg/blob/v2.1.3/lib/processor.js
- immich-app/immich release v4.0.0 (published 2026-12-18T14:12:14Z; lists PR #33735): https://github.com/immich-app/immich/releases/tag/v4.0.0
- immich-app/immich release v4.0.1 (published 2026-12-21T18:21:58Z; bug fixes listed, none for the thumbnail stream): https://github.com/immich-app/immich/releases/tag/v4.0.1
- `server/src/dtos/config.dto.ts` (v4.0.1 defaults: `job.thumbnailGeneration.concurrency = 3`): https://github.com/immich-app/immich/blob/v4.0.1/server/src/dtos/config.dto.ts
- `server/src/controllers/queue.controller.ts` and `job.controller.ts`, `server/src/repositories/asset-job.repository.ts` (v4.0.1: queue endpoints are admin-only; `streamForThumbnailJob` with `force: false` selects assets without thumbnail/preview files): https://github.com/immich-app/immich/tree/v4.0.1/server/src/controllers
- `packages/sdk/src/fetch-client.ts` (v4.0.1: `/queues/{name}/jobs?status=failed`, `/jobs/{name}` PUT, `/assets/jobs` POST with `AssetJobName.RegenerateThumbnail = "regenerate-thumbnail"`, `/assets/{id}/thumbnail`): https://github.com/immich-app/immich/blob/v4.0.1/packages/sdk/src/fetch-client.ts
- Immich docs — Upgrading ("Downgrading to an earlier version, even within the same minor version, is not supported."): https://docs.immich.app/install/upgrading/
- Immich blog — "Migrating to v4" (December 17, 2026; `14.bak` rollback steps, `./cache:/cache` mount, Postgres 19 upgrade notes): https://immich.app/blog/v4-migration
- Immich docs — System settings (Job settings: thumbnail generation concurrency advice): https://docs.immich.app/administration/system-settings/

## Related fixes

- [Immich category](/categories/immich/) — every Immich troubleshooting post on this site.
- [Immich v4.0.0 PostgreSQL 14 to 19 Upgrade Fixes: vectors Missing, VectorChord 0.3, 19.tmp Permissions](/blog/immich-v4-postgres-14-to-19-vectorchord-upgrade-fix/) — the errors that really do come from the v4 database migration, so you can tell them apart from the thumbnail stream race in this post.
- [Immich v3.4 "Failed to load model": Smart Search Download Failures, the /v2 Cache Path, and Offline Preload](/blog/immich-smart-search-model-download-failed/) — another v4-era job queue error (Smart Search) with its own separate cause.
- [Immich External Library Permission Denied: Photos Not Showing (EACCES Fix)](/blog/immich-external-library-permission-denied-photos-not-showing/) — why the read-only external library in spidgorny's report scanned fine while its video thumbnails failed here.
- [Immich 413 Request Entity Too Large: client_max_body_size on Nginx, NPM, Traefik, Caddy and Cloudflare](/blog/immich-upload-413-request-entity-too-large-proxy-body-size/) — another Immich failure where the first log line points at the wrong layer.
