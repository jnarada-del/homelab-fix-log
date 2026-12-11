---
title: 'Immich v3.4 "Failed to load model": Smart Search Download Failures, the /v2 Cache Path, and Offline Preload'
description: 'Immich smart search fails with "Failed to load model" when CLIP weights cannot download, and the retry deletes the cache. Fix the /v2 path, preload offline.'
pubDate: 2026-12-11
updatedDate: 2026-12-11
category: "Immich"
tags:
  - immich
  - machine-learning
  - smart-search
  - huggingface
  - docker
testedVersion: "Immich v3.0 – v3.4.2 (stable), v4.0.0-rc.1; immich-machine-learning v3 – v3.4.2"
heroImage: "/images/immich-smart-search-model-download-failed.jpg"
heroImageAlt: "Isometric illustration of a server block connected to a distant model crate by a dashed line that breaks at a small amber warning marker"
faq:
  - q: "Can Immich smart search run without internet access?"
    a: "Yes, once the models are on disk. The machine learning container downloads CLIP, facial recognition and OCR models from Hugging Face the first time each one is used, and after that it loads them from the model-cache volume without touching the network. What Immich has no download-only mode for is the first fetch: there is no flag that says \"download everything and exit\", so the supported way to fill the cache before cutting the network is to set MACHINE_LEARNING_PRELOAD__CLIP__TEXTUAL and the other PRELOAD variables, let one container populate the volume, then run the real stack offline."
  - q: "Why does Immich delete the model cache when a download fails?"
    a: "Because the loader treats a failed download and a damaged file the same way. In v3.4.2 the model load is wrapped in a handler that catches OSError, BadZipFile and the ONNX file errors, logs \"Failed to load <type> model '<name>', clearing cache: <error>\", deletes the model directory and retries once. A network failure arrives as an OSError subclass, so it takes that branch too: two download attempts, two cache deletions, and then HTTP 500 \"Failed to load model '<name>'\" once the second attempt fails as well."
  - q: "Do I need to re-run Smart Search after the models load?"
    a: "Yes. Every job in Immich runs with a single attempt and failed jobs are kept, so all the assets that were processed while the model was missing stay in the failed list and are never retried on their own. Once the log shows the models being loaded to memory, open Job Status and press All next to Smart Search; the same applies to Face Detection and OCR if those jobs failed in the same window."
sources:
  - title: "Immich Docs — Environment Variables (MACHINE_LEARNING_PRELOAD__*, MACHINE_LEARNING_MODEL_REVISION, MACHINE_LEARNING_CACHE_FOLDER)"
    url: "https://docs.immich.app/install/environment-variables/"
  - title: "Immich Docs — Searching (CLIP models, changing a model, re-processing)"
    url: "https://docs.immich.app/features/searching/"
  - title: "Immich — docker/docker-compose.yml at v3.4.2 (MACHINE_LEARNING_MODEL_REVISION: v2, model-cache volume)"
    url: "https://github.com/immich-app/immich/blob/v3.4.2/docker/docker-compose.yml"
  - title: "immich-app/immich issue #24208 — Machine learning container fails without internet access"
    url: "https://github.com/immich-app/immich/issues/24208"
  - title: "immich-app/immich issue #32984 — ML jobs fail after switching to MACHINE_LEARNING_MODEL_REVISION=v2"
    url: "https://github.com/immich-app/immich/issues/32984"
  - title: "immich-app/immich issue #26299 — immich-machine-learning container is unable to download OCR models"
    url: "https://github.com/immich-app/immich/issues/26299"
  - title: "Hugging Face — huggingface_hub environment variables (HF_HUB_OFFLINE, HF_TOKEN, HF_HUB_DOWNLOAD_TIMEOUT)"
    url: "https://huggingface.co/docs/huggingface_hub/package_reference/environment_variables"
  - title: "Hugging Face — immich-app/ViT-B-32__openai (model files, main and v2 revisions)"
    url: "https://huggingface.co/immich-app/ViT-B-32__openai"
draft: false
---

**Short answer:** Immich's machine learning container does not download models at install time. It fetches each CLIP, facial recognition and OCR model from Hugging Face the first time a job asks for it, and if that fetch fails the loader does not wait and retry politely — it decides the cache is corrupt, deletes the model directory, tries once more, and then returns HTTP 500 `Failed to load model '<name>'`, which the server can only report as `Machine learning request '…' failed for all URLs`. Two things decide whether the next attempt works: the network path out of the container, and whether the weights are under the directory that the configured model revision actually reads, because v3.4.x ships with `MACHINE_LEARNING_MODEL_REVISION: v2` in its compose file and that moves every model one folder deeper.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if the stack has no egress — an <code>internal: true</code> Docker network, a firewall or proxy that only allows the web port, or a DNS resolver that will not answer for <code>huggingface.co</code> and its download CDN. <strong>Also exposed:</strong> anyone who migrated a model cache by hand between machines or revisions, deleted the <code>model-cache</code> volume with <code>docker compose down -v</code>, or pulled the 3.4.x images while keeping an older compose file, so the container and the directory layout disagree. <strong>Not this problem:</strong> assets that are indexed but return poor results, a search box that errors while the log shows <code>Loading textual model … to memory</code> on each query, or a database-side failure such as <code>could not access file "$libdir/vectors"</code> — those are model quality, RAM and Postgres layers respectively.</p>
</div>

**Verified against 2026-12-11:** Immich's latest stable release is **v3.4.2** (2026-11-18), with **v4.0.0-rc.1** published 2026-12-07; there is no v3.4.3. The `docker/docker-compose.yml` shipped with v3.4.2 sets `MACHINE_LEARNING_MODEL_REVISION: v2` on the `immich-machine-learning` service, the image defaults in `server/src/dtos/config.dto.ts` are `ViT-B-32__openai` for smart search, `buffalo_l` for facial recognition and `PP-OCRv5_mobile` for OCR, and the cache-path and failure behaviour below was read from `machine-learning/immich_ml/models/base.py` and `immich_ml/main.py` at tag `v3.4.2`.

## The revision decides the path, and the compose file decides the revision

The machine learning container stores each model under `/cache/<task>/<model name>`, where the task is `clip`, `facial-recognition` or `ocr`. When a model revision other than `main` is configured, the code appends the revision as another directory: `settings.cache_folder / model_task / model_name`, plus `settings.model_revision` unless that revision is `main`. The machine learning code default is `main` and the documentation table lists `main`, but the compose file shipped with 3.4.x sets `v2` — so which path your container reads depends on the file you deployed, not on the version of the image.

| What you run | Effective model revision | CLIP cache directory | `visual/model.onnx` on disk |
| :--- | :--- | :--- | :--- |
| v3.0 – v3.3 with that release's compose file | `main` (code default) | `/cache/clip/ViT-B-32__openai/` | ~351 MB, weights inside the ONNX file |
| v3.4.0 – v3.4.2 with the shipped compose file | `v2` (env override in compose) | `/cache/clip/ViT-B-32__openai/v2/` | ~145 KB graph + `model.safetensors` |
| v4.0.0-rc.0 / rc.1 with the shipped compose file | `v2` (code default, no env line) | `/cache/clip/ViT-B-32__openai/v2/` | ~145 KB graph + `model.safetensors` |
| Any version, but the compose file was kept from before 3.4 | `main` | `/cache/clip/ViT-B-32__openai/` | ~351 MB monolithic |

The last row is the one that quietly breaks pre-seeding: people update `IMMICH_VERSION`, pull the new images and keep the old compose file, because nothing in the upgrade output tells them to replace it. The container then reads the `main` path while a guide written for 3.4 describes the `v2` path, and a cache filled at the wrong one is simply not seen.

![Isometric illustration of one server block feeding two directory towers, one lit in mint and one ending at an amber marker](/images/immich-smart-search-model-download-failed-1.jpg)

The file sizes in the table are the fastest way to tell the two layouts apart on a running host, and they come from the Hub listing of the model itself: on `main`, `textual/model.onnx` is 254,193,396 bytes and `visual/model.onnx` is 351,613,724 bytes; on the `v2` branch they are 130,389 and 145,156 bytes, and the weights live beside them in `textual/model.safetensors` (203,157,164 bytes) and `visual/model.safetensors` (351,412,816 bytes). That is not a cosmetic difference. Immich's cache test is a single check — `model.onnx` exists — so a v2 directory that has the 145 KB graph but not the safetensors file passes the "already downloaded" test and then fails when ONNX Runtime opens it.

## What a failed download actually does

The sequence is short, and knowing it explains every symptom people report as "smart search stopped working after the update".

1. A job asks the server to encode text or an image. The server posts to `/predict` on the machine learning container.
2. The ML container sees it has no usable file for that model, logs `Downloading visual model 'ViT-B-32__openai' to /cache/clip/ViT-B-32__openai/v2/visual. This may take a while.` and calls `snapshot_download` against `immich-app/<model>`.
3. If that raises — a `MaxRetryError` from a dead resolver, a proxy reset, a 404 for a typo'd model name, or a `TimeoutError` from a stalled transfer — the error is an `OSError` subclass, and the load handler catches `OSError`, `BadZipFile` and the ONNX file errors in the same branch.
4. It logs `Failed to load visual model 'ViT-B-32__openai', clearing cache: <error>`, deletes the model directory and retries.
5. The retry fails the same way, is logged again, the (now missing) directory is cleared again — you will see the paired `Attempted to clear cache for model '…', but cache directory does not exist` warning when the download never created it — and the third entry into the handler returns **HTTP 500 `Failed to load model 'ViT-B-32__openai'`**.
6. The server sees the 500 and logs `Machine learning request to "http://immich-machine-learning:3003" failed with status 500: Internal Server Error`, then throws `Machine learning request '{"clip":{"textual":{"modelName":"ViT-B-32__openai"}}}' failed for all URLs`. That job is not retried: the queue runs with `attempts: 1` and keeps failed jobs.

Two consequences follow directly. First, the server log never contains the reason — the 500 body does, and it is only visible in the machine learning container's own log. Second, an offline install does not degrade gracefully: every job in the window burns the cache, so a cache you copied in by hand can be deleted by the first automatic face detection job that runs while the network is still down.

<div class="callout callout-warning">
  <div class="callout-title">Read the ML log, not the server log</div>
  <p>The server line ends at <code>failed with status 500: Internal Server Error</code>. The sentence that tells you what happened — <code>clearing cache: MaxRetryError(…)</code>, <code>clearing cache: 404 Client Error</code>, <code>clearing cache: … CL_OUT_OF_RESOURCES …</code> — is printed by the <code>immich_machine_learning</code> container. <code>docker compose logs immich-machine-learning</code> is the first command to run, not the last.</p>
</div>

![Isometric illustration of a circular arrow loop passing a crate through a shredder and ending at a small amber stop block](/images/immich-smart-search-model-download-failed-2.jpg)

## Path A: give the container the network once

If the host has internet and only the container is cut off, this is the whole repair. The point of the checks is to prove egress from inside the container rather than from the host, because a proxy configured in the host shell is not inherited by a container.

```bash
# 1. which revision is the container actually using (no output = main)
docker exec immich_machine_learning env | grep -i MODEL_REVISION

# 2. where it will look, for that revision
docker exec immich_machine_learning ls -R /cache/clip | head -40
#   v2:     /cache/clip/ViT-B-32__openai/v2/textual, .../v2/visual
#   main:   /cache/clip/ViT-B-32__openai/textual,     .../visual

# 3. DNS and HTTPS from inside the container, not from the host
docker exec immich_machine_learning python -c "import socket; print(socket.gethostbyname('huggingface.co'))"
docker exec immich_machine_learning python -c "import urllib.request as u; print(u.urlopen('https://huggingface.co/api/models/immich-app/ViT-B-32__openai', timeout=10).status)"

# 4. watch the download and the load (leave this running)
docker logs -f immich_machine_learning 2>&1 | grep -E "Downloading|Loading|Failed to load"
```

Step 3 answering `200` is the difference between "the network is fine and the cache is wrong" and "the network is the problem". If step 3 hangs or raises `NameResolutionError`, nothing below will help until that is fixed — see Path C.

When step 4 prints `Loading textual model 'ViT-B-32__openai' to memory` and then the same for the visual model, the weights are on disk. Immich will not re-process the assets that failed while they were missing, so the last step is in the UI: **Job Status → Smart Search → All**. Do that after the load line appears, not before — a job that runs during the download fails with `attempts: 1` and stays failed.

![Isometric illustration of a container joined to a floating crate by a mint cable, model slabs sliding down into an open slot in a cylinder](/images/immich-smart-search-model-download-failed-3.jpg)

## Path B: pre-seed the cache with PRELOAD, then run offline

Immich has no download-only mode. What it does have is six documented variables that preload and cache specific models at container start: `MACHINE_LEARNING_PRELOAD__CLIP__TEXTUAL`, `MACHINE_LEARNING_PRELOAD__CLIP__VISUAL`, `MACHINE_LEARNING_PRELOAD__FACIAL_RECOGNITION__DETECTION`, `MACHINE_LEARNING_PRELOAD__FACIAL_RECOGNITION__RECOGNITION`, `MACHINE_LEARNING_PRELOAD__OCR__DETECTION` and `MACHINE_LEARNING_PRELOAD__OCR__RECOGNITION`. Point one throwaway container at the volume your stack uses, let it fill, stop it, and the real container will load from disk without a network call.

The recipe that circulates from [issue #24208](https://github.com/immich-app/immich/issues/24208) was written on v2.3.1 and omits the revision. On a 3.4.x stack that omission is enough to make the whole exercise pointless, because the throwaway container defaults to `main` and fills a directory the running container never reads.

```bash
# 1. the volume name: compose prefixes the project name ("immich" in the shipped file)
docker volume ls | grep model-cache          # -> immich_model-cache

# 2. model names must be the ones the server asks for, not names from an old guide
#    v3.4.2 defaults: ViT-B-32__openai, buffalo_l, PP-OCRv5_mobile
#    (Administration > Settings > Machine Learning shows what yours actually requests)

# 3. fill the same volume, with the same revision, in a container that has network
docker run -d --name ml-preload \
  -v immich_model-cache:/cache \
  -e MACHINE_LEARNING_MODEL_REVISION=v2 \
  -e MACHINE_LEARNING_PRELOAD__CLIP__TEXTUAL=ViT-B-32__openai \
  -e MACHINE_LEARNING_PRELOAD__CLIP__VISUAL=ViT-B-32__openai \
  -e MACHINE_LEARNING_PRELOAD__FACIAL_RECOGNITION__DETECTION=buffalo_l \
  -e MACHINE_LEARNING_PRELOAD__FACIAL_RECOGNITION__RECOGNITION=buffalo_l \
  -e MACHINE_LEARNING_PRELOAD__OCR__DETECTION=PP-OCRv5_mobile \
  -e MACHINE_LEARNING_PRELOAD__OCR__RECOGNITION=PP-OCRv5_mobile \
  ghcr.io/immich-app/immich-machine-learning:v3.4.2

# 4. it is a server, not a script: it stays up, so watch the log and stop it yourself
docker logs -f ml-preload 2>&1 | grep -E "Preloading|Downloading|Loading|Failed to load"
```

If that container exits instead of staying up, the preload failed: a download error during startup is not caught the way a request-time error is, so the process ends and the last line of `docker logs ml-preload` is the reason. Once every slot has printed its `Loading … to memory` line, `docker rm -f ml-preload` and start the stack offline.

Then verify the layout rather than trusting it:

```bash
# 5. the v2 layout: a small graph and a large weight file per direction
docker run --rm -v immich_model-cache:/cache alpine \
  ls -l /cache/clip/ViT-B-32__openai/v2/textual /cache/clip/ViT-B-32__openai/v2/visual
#   model.onnx          ~130 KB (textual)  / ~145 KB (visual)
#   model.safetensors   ~203 MB (textual)  / ~351 MB (visual)

# 6. same shape for the other two tasks
docker run --rm -v immich_model-cache:/cache alpine \
  sh -c 'du -sh /cache/facial-recognition /cache/ocr; find /cache -name "model.safetensors" | sort'
```

A `model.onnx` of 351 MB where you expected 145 KB means the volume holds the `main` revision and the container is reading `v2` — or the reverse. Either way the fix is to make the revision in the preload command match `docker exec immich_machine_learning env | grep MODEL_REVISION`, and to delete the wrong tree so it is not mistaken for a complete one.

![Isometric illustration of a sidecar container pouring stacked model slabs through a pipe into a shared cylindrical volume](/images/immich-smart-search-model-download-failed-4.jpg)

Two costs are worth stating plainly. Preloaded models are resident: the cache skips the inactivity timer for a model that was loaded at startup, so `MACHINE_LEARNING_MODEL_TTL` (300 s by default) will not unload them and the RAM stays allocated. And preloading six slots of a larger CLIP model can be several gigabytes; the documentation's own table lists `ViT-B-32__openai` at roughly 1 GB resident on CPU, while the SigLIP2 variants in the same table start near 3 GB. Preload the models you actually configured.

## Path C: proxies, DNS resolvers and the download CDN

Two closed issues show the other half of the failure population, and neither is a bug in Immich.

- [#32984](https://github.com/immich-app/immich/issues/32984) (v3.3.6, Unraid): the reporter set `MACHINE_LEARNING_MODEL_REVISION=v2`, deleted the cache and waited seven days. The ML log showed `Downloading detection model 'buffalo_l' to /cache/facial-recognition/buffalo_l/v2/detection. This may take a while.` followed by `Failed to load detection model 'buffalo_l'. Clearing cache.` twice, and `/cache/facial-recognition/buffalo_l/` never grew a `v2` folder. The cause was in the compose file: the whole stack sat on a network declared `internal: true`, so the container had no route to the internet at all.
- [#26299](https://github.com/immich-app/immich/issues/26299) (v2.5.6, Debian): OCR model downloads failed while the host itself had connectivity. The reporter eventually pulled the file from a different network, and a later commenter hit the same thing through a restrictive DNS provider. A resolver that filters the CDN looks exactly like an outage from inside the container.

Diagnose from inside the container, then fix the route rather than the cache:

```bash
# 1. does the container resolve and reach the Hub at all
docker exec immich_machine_learning python -c "import socket; print(socket.gethostbyname('huggingface.co'))"
docker exec immich_machine_learning python -c "import urllib.request as u; print(u.urlopen('https://huggingface.co', timeout=10).status)"

# 2. what the compose file declares for this service
docker inspect immich_machine_learning \
  --format '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}'
# then check that network in the compose file for "internal: true"
```

On a slow or filtered link there are two Hugging Face settings worth knowing, both read by the download library that Immich uses: `HF_HUB_DOWNLOAD_TIMEOUT` (10 s per request by default — raise it on a slow proxy rather than letting transfers abort into the cache-clearing loop) and `HF_TOKEN` (an access token, which avoids anonymous rate limits on shared egress IPs). And once the cache is complete, `HF_HUB_OFFLINE=1` makes the library refuse to make any HTTP call at all and read only from cache, which converts a hang into an immediate, readable error.

![Isometric illustration of a firewall gate turning away a parcel while a second mint route carries it around to a server](/images/immich-smart-search-model-download-failed-5.jpg)

## Rollback: switching revisions without losing the working set

There is no downgrade for a model revision in the sense of converting one export into another — they are different files in different directories — but nothing is destroyed by switching, because the two layouts do not collide: `main` writes to `/cache/clip/<model>/visual`, `v2` writes to `/cache/clip/<model>/v2/visual`. Both can sit in the same volume.

- **To go back to `main`,** remove the `MACHINE_LEARNING_MODEL_REVISION: v2` line from the service (or set it to `main`), run `docker compose up -d` so the container is recreated with the new environment, and expect a fresh download of the `main` exports. On v4.0.0-rc the default is already `v2`, so the variable has to be set explicitly to change it.
- **Changing the revision changes the model**, so re-process afterwards: Smart Search index, and face detection if the facial model changed. Old vectors are not reusable by a different encoder.
- **Back up the volume before touching it.** `docker run --rm -v immich_model-cache:/cache -v "$PWD":/backup alpine tar czf /backup/model-cache.tgz -C /cache .` gives you a restore path that does not need the internet, which is the entire point of pre-seeding.
- **Never use `docker compose down -v` as a reset.** It removes the named `immich_model-cache` volume; the database is a bind mount and survives, which makes the loss look selective. On an offline host that is the one action with no recovery.

![Isometric illustration of a sealed backup crate on a platform beside a cylindrical volume with a mint return arrow curving back](/images/immich-smart-search-model-download-failed-6.jpg)

## Traps worth naming

| Attempt | Result |
| :--- | :--- |
| `docker compose down -v` "to start clean" | Deletes the model-cache volume; the next start re-downloads roughly 0.55 GB for CLIP alone, and offline it never comes back. |
| Copying only `*.onnx` files to the new host | On `v2` the ONNX file is a 145 KB graph whose weights are in `model.safetensors`; the cache test passes and the model fails to load. |
| Preloading without `MACHINE_LEARNING_MODEL_REVISION` on 3.4.x | The throwaway container defaults to `main`, fills `/cache/clip/<model>/`, and the stack reads `/cache/clip/<model>/v2/`. |
| Preloading `antelopev2` because a 2025 guide said so | The v3.4.2 default facial model is `buffalo_l`; the server requests a name nothing was cached for. |
| Reading the server log for the reason | It stops at `failed with status 500: Internal Server Error`; only the ML log carries `clearing cache: <error>`. |
| Raising `MACHINE_LEARNING_MODEL_TTL` to stop re-downloads | The TTL unloads models from RAM; it never deletes or fetches files. |
| Pressing Smart Search → All while the download is running | Jobs run once (`attempts: 1`) and stay failed; run it after `Loading … to memory`. |
| Using a third-party ML image to get hardware support | Community images ship their own runtime packages; a v2-model failure that disappears on the official image was that image's problem. |
| Leaving the whole stack on `internal: true` and expecting models to arrive | The ML container has no route out, which is the exact configuration in #32984. |

## Frequently asked questions

### Can Immich smart search run without internet access?

Yes, once the models are on disk — the container loads them from `/cache` and makes no network call. What has no download-only mode is the first fetch: there is no "fetch everything and exit" flag, so the way to fill the cache before cutting the network is `MACHINE_LEARNING_PRELOAD__CLIP__TEXTUAL` and the other PRELOAD variables, run once against the volume the stack uses. The maintainer answer on #24208 — "no, there is no flag for that" — was about a download-all switch; the PRELOAD variables are per model, and the workaround the reporter posted in the same thread uses exactly them.

### Why does Immich delete the model cache when a download fails?

Because a failed download and a corrupt file arrive at the same handler. The load is wrapped so that `OSError`, `BadZipFile` and ONNX's file errors lead to `Failed to load <type> model '<name>', clearing cache: <error>`, a directory deletion and one retry; network errors are `OSError` subclasses, so a dead resolver deletes the cache exactly like a half-written file would. The second failure returns HTTP 500 `Failed to load model '<name>'`, which is what the server reports as `failed for all URLs`.

### Do I need to re-run Smart Search after the models load?

Yes. Job options are `attempts: 1` with failed jobs retained, so everything processed during the outage is sitting in the failed list and will not retry itself. After the log shows `Loading textual model … to memory`, press All next to Smart Search in Job Status, and the same for Face Detection and OCR if they failed in the same window.

## Related fixes

- [Immich category](/categories/immich/) — search, database and storage failures across the Immich stack.
- [Immich v3 "could not access file $libdir/vectors"](/blog/immich-libdir-vectors-pgvecto-rs-vectorchord-wedge-fix/) — when the failure is the database's vector extension rather than the model that feeds it.
- [Immich external library permission denied: photos not showing](/blog/immich-external-library-permission-denied-photos-not-showing/) — the other case where the server is healthy and a single layer below it is not.
