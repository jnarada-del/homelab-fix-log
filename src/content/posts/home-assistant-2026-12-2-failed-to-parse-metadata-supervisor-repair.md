---
title: 'Home Assistant 2026.12.2 "Failed to parse METADATA file": What ha supervisor repair Actually Clears'
description: 'Home Assistant 2026.12.2 "Failed to parse METADATA file" or ImportError: a damaged local image. What ha supervisor repair actually clears, and what it cannot.'
pubDate: 2026-12-18
updatedDate: 2026-12-18
category: "Home Assistant"
tags:
  - home-assistant
  - supervisor
  - docker
  - orjson
  - upgrade
testedVersion: "Home Assistant Core 2026.12.1 – 2026.12.2; Supervisor main branch (docker/manager.py repair(), 2026-12-18) and Supervisor 2026.12.2 – 2026.12.4 releases"
heroImage: "/images/home-assistant-2026-12-2-failed-to-parse-metadata-supervisor-repair.jpg"
heroImageAlt: "Isometric illustration of a tall stack of glass image layers with one cracked amber layer while a silver repair arm sweeps loose shards beside a mint home hub cube"
faq:
  - q: "Does ha supervisor repair fix \"Failed to parse METADATA file\" by itself?"
    a: >-
      Only after the damaged image is no longer in use. The repair endpoint calls DockerAPI.repair(), whose image step is images.prune(filters={"dangling": "false"}) — Docker's "all unused images" prune. It deletes images that no container references; it does not hash, verify or re-download anything. If the broken 2026.12.2 image is the one your Core container is running, or a layer it shares is still referenced by another image, prune leaves it in place. Restore or move off 2026.12.2 first so the damaged image becomes unused, run ha supervisor repair, then ha core update --version 2026.12.2.
  - q: "Why does updating to 2026.12.2 keep reinstalling the same broken image?"
    a: >-
      Because Supervisor reuses the image it already downloaded. The reporter in issue #197845 notes that simply retrying the update did not help "because the Supervisor reuses the already-downloaded (corrupt) image." A backup restore does not replace it either: Home Assistant backups do not include the Core Docker image, which the same reporter calls out when describing the working 2026.12.1 rollback. The prune step in ha supervisor repair is what makes the next update pull fresh layers, and Docker checks checksums only when fetching — once a layer is written to disk, it assumes it is intact (supervisor #6835).
  - q: "Is \"ImportError: cannot import name 'BuildPolicy' from 'probatio'\" the same corrupt-image problem?"
    a: >-
      No. That error is reported from Home Assistant Container on aarch64 (k3s/containerd on a Raspberry Pi 4, image ghcr.io/home-assistant/home-assistant:2026.12.2, issue #197849). The reporter removed the image, pulled it again and reproduced the same ImportError in an isolated container with no configuration mounted, so the local image store is not the cause and a Container install has no ha supervisor repair to run. Issue #197849 is still open; roll the container tag back to a working release such as 2026.11.1 while it is investigated.
sources:
  - title: "home-assistant/core Issue #197845 — upgrading to 2026.12.2 makes a lot devices unusable"
    url: "https://github.com/home-assistant/core/issues/197845"
  - title: "home-assistant/core Issue #197849 — Home Assistant Container 2026.12.2 fails on aarch64: cannot import BuildPolicy from probatio"
    url: "https://github.com/home-assistant/core/issues/197849"
  - title: "home-assistant/core Issue #197882 — Update to 2026.12.2 does not work from the GUI"
    url: "https://github.com/home-assistant/core/issues/197882"
  - title: "home-assistant/supervisor — supervisor/docker/manager.py (repair(), images.prune)"
    url: "https://github.com/home-assistant/supervisor/blob/main/supervisor/docker/manager.py"
  - title: "Home Assistant — Critical security update in Home Assistant 2026.12.2 (orjson to meteorjson, Link cutoff)"
    url: "https://www.home-assistant.io/blog/2026/12/11/critical-security-update-in-home-assistant-2026-12-2/"
draft: false
---

**Short answer:** If Home Assistant 2026.12.2 comes up with `Failed to parse METADATA file`, `ImportError: cannot import name 'parse' from 'xmltodict'` and several unrelated integrations dead at once, the Core container's local Docker image is damaged — retrying the update will reuse the same broken image from your disk. Restore 2026.12.1 (or otherwise stop using the 2026.12.2 container) so the damaged image is no longer referenced, run `ha supervisor repair` to let Supervisor's image prune remove it, then `ha core update --version 2026.12.2` to pull clean layers. The same-looking outage has at least three other causes — a GUI update that never landed, an aarch64 `probatio` image bug, and a single dead radio device — and `ha supervisor repair` only helps the first.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if a Home Assistant OS or Supervised install moved to 2026.12.2 and several unrelated integrations (ZHA, Z-Wave JS, Sonos, Fritz, Ring, Buienradar, Wyoming) fail together with import or package-metadata errors — all the more so if your disk was nearly full during the download; if you updated from the GUI and the About page or SSH banner still says 2026.12.1, or the update card sits at <code>Installing (100%)</code>; or if you run Home Assistant Container on aarch64 and see <code>cannot import name 'BuildPolicy' from 'probatio'</code>. <strong>Also exposed, silently:</strong> anyone who restored a 2026.12.1 backup and called it fixed — a backup does not carry the Core Docker image, so the damaged image is still on disk and the next update reuses it, and 2026.12.1 and older currently have Home Assistant Link remote access disabled and the orjson fix missing. <strong>Not this problem:</strong> a single Zigbee or Z-Wave device that stops reporting with no <code>cannot import</code> in the log; a Zigbee network that dies hours after a restart on a ConBee II (that is the <a href="/blog/home-assistant-conbee-ii-zigbee-devices-stop-responding-keepalive-fix/">keep-alive 0x0025 regression</a>); an entity going unavailable with "took an unusually long time to respond" (that is the <a href="/blog/home-assistant-2026-12-unresponsive-for-too-long-coordinator/">coordinator post</a>); and an empty <code>docker images</code> list after a Docker 29 upgrade (that is the <a href="/blog/docker-29-containerd-image-store-docker-images-empty/">containerd image store switch</a>). Each is a different row below.</p>
</div>

**Verified against 2026-12-18:** Home Assistant 2026.12.2 changelog and the December 11 security notice; core policy issue #197750 and PR #197772 (`meteorjson` import hook); Supervisor releases 2026.12.2 and 2026.12.3; issues #197845, #197849 and #197882 with their comment timelines; Supervisor `main` branch `supervisor/docker/manager.py` (`repair()`, lines 775–827), `supervisor/core.py` (`CoreSys.repair()`), `supervisor/api/supervisor.py` and `supervisor/api/__init__.py` (`/supervisor/repair`); issue supervisor #6835 on Docker layer corruption; the Docker Engine API `POST /images/prune` reference (`dangling=false`); Nabu Casa's December 10 remote-access notice and the December 16 support article.

## Four failures that look alike after 2026.12.2

Each row is a different cause with a different fix. Only Case A is a damaged local image, and only Case A is helped by `ha supervisor repair`.

| Case | What you see | What it really is | What to do |
| :--- | :--- | :--- | :--- |
| **A — damaged local image** | `Unable to install package xmltodict==1.0.4`, `Failed to parse METADATA file`, `ImportError: cannot import name 'parse' from 'xmltodict'`, and ZHA, Z-Wave JS, Sonos, Fritz, Ring and others failing together right after the 2026.12.2 update | The 2026.12.2 Core container image on your disk has truncated Python package files and unparseable metadata (issue #197845, Home Assistant OS on a Raspberry Pi 4) | Check `df -h`; restore 2026.12.1 so the damaged image becomes unused; `ha supervisor repair`; `ha core update --version 2026.12.2` |
| **B — GUI update never landed** | A restart leaves the About page and SSH banner on 2026.12.1, no further update offered, or the update card shows `Installing (100%)` with the button disabled (issue #197882) | Supervisor's update state and the GUI disagree; the downloaded image itself may be fine | `ha supervisor reload`, `ha core update --version 2026.12.2`, `ha core restart` |
| **C — aarch64 Container image bug** | A Home Assistant Container install on aarch64 stops at startup with `ImportError: cannot import name 'BuildPolicy' from 'probatio'` | Not your disk: `ghcr.io/home-assistant/home-assistant:2026.12.2` for arm64 reproduces the error after a clean re-pull in an isolated container (issue #197849, still open) | Container installs have no `ha` CLI or Supervisor. Roll the image tag back (the reporter's last working version: 2026.11.1) and track the issue |
| **D — one radio device** | No `cannot import` anywhere in the log; one Zigbee or Z-Wave device stops reporting or goes unavailable after the update (follow-up on #197845) | Not an image fault. A single device can fail for pairing, radio or hardware reasons, and the reporter's rollback did not bring it back | Re-pair or diagnose that device and its signal; leave the Core image alone |

![Isometric illustration of a silver path splitting into four lanes that end in a cracked amber glass stack, a conveyor blocked at a glass gate, a solid monolith block and a single mint sensor cube](/images/home-assistant-2026-12-2-failed-to-parse-metadata-supervisor-repair-1.jpg)

Start with the log and the version, not with the repair command. The `ha` CLI below exists only on Home Assistant OS and Supervised installs — Container installs manage the image tag themselves.

```bash
# 1. Read the exact error first — "cannot import" or "METADATA" points to Case A, not to a radio device
ha core logs | grep -i "cannot import"
ha core logs | grep -i "METADATA"

# 2. Confirm which Core version Supervisor thinks is installed, and how much disk is left
ha core info
df -h

# 3. See which container storage driver Supervisor is using (overlay2 or overlayfs)
ha docker info
```

No output from step 1 narrows you to Case B, C or D. If the grep hits several unrelated packages, the image is damaged and Case A applies. A disk at or near 100% makes a corrupt download likely — free space before retrying anything.

## What ha supervisor repair actually does

The command is usually repeated as "it verifies and repairs the Docker images." The Supervisor code verifies nothing. `ha supervisor repair` posts to `/supervisor/repair`, which calls `CoreSys.repair()`. The first thing that runs is `sys_docker.repair()`, and this is its entire image step from `supervisor/docker/manager.py` on `main` (error handling omitted):

```python
async def repair(self) -> None:
    """Repair local docker overlayfs2 issues."""

    _LOGGER.info("Prune stale containers")
    output = await self.docker.containers.prune()

    _LOGGER.info("Prune stale images")
    output = await self.images.prune(filters={"dangling": "false"})

    _LOGGER.info("Prune stale builds")
    await self.prune_build_cache()
    # ... volumes.prune(), networks.prune(), prune_networks() follow
```

`CoreSys.repair()` then runs `sys_plugins.repair()`, `sys_apps.repair()`, `sys_homeassistant.core.repair()` and `sys_supervisor.repair()`. The Core step is not a reinstall either: `HomeAssistantCore.repair()` returns immediately if the container exists, and only installs Core when it is missing. So the one action that touches your damaged image is that `images.prune` call.

The filter is the key detail. Docker Engine's `POST /images/prune` documentation says `dangling=false` means "all unused images are pruned" — the API form of `docker image prune -a`, "remove all images without at least one container associated to them." Docker therefore skips any image a container still references, and it does not compare any checksum.

That explains the whole sequence:

- **While you are running the damaged 2026.12.2 container, there is nothing for prune to remove.** The running Core image is referenced, so `ha supervisor repair` finishes without touching it.
- **Once you restore 2026.12.1 (or stop the 2026.12.2 container), the damaged image becomes unused.** Prune deletes it, and its layers go with it if no other image references them. The next `ha core update --version 2026.12.2` then has to download fresh layers.
- **If the damaged layer is shared with another image, prune keeps the layer.** Docker shares base layers between images, and `docker image rm` on one tag does not remove a layer another image still references. This is the mechanism described in supervisor issue #6835 by Home Assistant maintainer agners: "Docker has no 'check on disk container image integrity'. The checksums are only checked on fetch, once Docker wrote the image to the storage, it assumes all is good." In that May 2026 aarch64 Supervisor case a zero-byte `libreadline.so.8.2` was visible in three local images; deleting all three, then `docker image prune -f` and pulling again, restored the correct checksum. The same comment points to feature request #6555 for a dedicated Docker image storage repair.

![Isometric illustration of a sorting tray of glass image slabs where one slab is chained to a container box, a silver broom sweeps only unheld slabs, and another slab shares an amber-lit glass bridge with a second stack](/images/home-assistant-2026-12-2-failed-to-parse-metadata-supervisor-repair-2.jpg)

## Case A: the damaged local image

Issue #197845 is the primary report. The reporter was on Home Assistant OS on a Raspberry Pi 4, updated from core-2026.12.1 to core-2026.12.2, and found Z-Wave, Zigbee, Scrape, Samsung TV and Fritz integrations disconnected. Their second comment identified what was behind it:

```text
Unable to install package xmltodict==1.0.4: error: Failed to read `xmltodict==1.0.4`
  cause: Failed to parse `METADATA` file: .../xmltodict-1.0.4.dist-info/METADATA
  cause: Metadata field Name not found
ImportError: cannot import name 'parse' from 'xmltodict'
ImportError: cannot import name 'connect' from 'websockets.asyncio.client'
ImportError: cannot import name 'vincenty' from 'vincenty'
```

The same comment names the integrations that broke together — `zha`, `zwave_js`, `sonos`, `fritz`, `ring`, `buienradar` and `wyoming` — because each one imports a different damaged package. It also explains why a retry changes nothing: "Simply retrying the update didn't help because the Supervisor reuses the already-downloaded (corrupt) image." The reporter's own tips add the disk check, the clean-grep check, and the working temporary rollback: restoring a 2026.12.1 backup, with the note that "backups don't include the core image."

Here is the sequence with each step tied to the mechanism above:

```bash
# 1. Check free space first — a nearly full disk during the image download is the likely cause of the corruption
df -h

# 2. Leave the damaged image: restore the 2026.12.1 backup you took before the update
ha backups list
ha backups restore <slugname>

# 3. With 2026.12.2 no longer referenced by a container, let Supervisor prune the damaged image
ha supervisor repair

# 4. Pull the image again onto a clean store and return to the security release
ha core update --version 2026.12.2

# 5. Verify the version and confirm the import errors are gone (no grep output is the pass)
ha core info
ha core logs | grep -i "cannot import"
```

This is why the restore comes before the repair rather than after it: the restore is not the fix, it is what lets step 3 delete the damaged image. If you have no 2026.12.1 snapshot, the requirement is the same — get the Core container off 2026.12.2 so the image stops being referenced, run `ha supervisor repair`, then run the update again.

![Isometric illustration of a winding silver pathway through four stations: a round disk platter gauge with a mint fill level, a prism cube swept clean, a fresh mint glass layer stack lowering onto a slate pedestal, and a glowing home hub cube](/images/home-assistant-2026-12-2-failed-to-parse-metadata-supervisor-repair-3.jpg)

## Case B: the GUI update that never lands

Issue #197882 is a different failure with the same starting point. On x86 Home Assistant OS, a GUI update from 2026.12.1 to 2026.12.2 restarted "fine," but the About screen and SSH splash both still said 2026.12.1, and no further update was offered. The reporter fixed it with `ha supervisor reload`, `ha core update --version 2026.12.2`, and `ha core restart`. A second reporter described the GUI form of the same state: the card showed Installed 2026.12.1, Latest 2026.12.2, `Installing (100%)` and a disabled update button; after waiting 30 minutes nothing changed, and the CLI command started the update. A third, on 2026.9.1, said updating from the web did nothing while the command line processed correctly.

```bash
# 1. Resynchronise Supervisor's view of what is installed
ha supervisor reload

# 2. Run the update from the CLI where the GUI left it at Installing (100%)
ha core update --version 2026.12.2

# 3. Restart, then confirm the running version instead of trusting the card
ha core restart
ha core info
```

There is no `cannot import` in this case and the downloaded image may be perfectly fine — do not run `ha supervisor repair` to fix a stuck button, and do not keep pressing Check for updates.

## Case C: aarch64 Container and "BuildPolicy from probatio"

Issue #197849, opened 2026-12-11 and still open, reports Home Assistant Container on aarch64 — k3s/containerd on a Raspberry Pi 4 — failing at startup on `ghcr.io/home-assistant/home-assistant:2026.12.2` (image digest `sha256:03c0f60f78b6957be16883a996aca11ba3b8bb9cdde4110e6f926a85cdcb2c6d`) with:

```text
ImportError: cannot import name 'BuildPolicy' from 'probatio'
(/usr/local/lib/python3.14/site-packages/probatio/__init__.py)
```

The reporter ruled out the local store: the failure reproduced in a standalone `k3s ctr run` without the configuration mounted, and it came back after the image reference was removed with `crictl` and explicitly pulled again. Their last working version was 2026.11.1, and the report links #193177 as possibly related. Because this is a Container install, there is no Supervisor and no `ha supervisor repair` command at all; the fix is not on your side while the issue is open. Roll the container image tag back to 2026.11.1 and track #197849 — and remember that a rollback leaves you without the 2026.12.2 orjson security fix and with Link remote access cut off.

## Case D: one Zigbee or Z-Wave device

The other follow-up on #197845 is a useful negative result. A reporter ran the `ha supervisor repair` sequence and it "didn't work for me (and there's no 'cannot import' in the logs). Also the device remains broken under rollback." Only one device of that type existed in their setup: "Possibly it has died, but the time-correlation with the initial Core version update is concerning."

That is not a corrupt image signature. If the log has no import or metadata errors and one device stopped reporting, re-pair it, check its battery and signal, and compare with the rest of the network. If a whole Zigbee network goes unavailable hours after a restart on a ConBee II, read the <a href="/blog/home-assistant-conbee-ii-zigbee-devices-stop-responding-keepalive-fix/">keep-alive regression</a> first; if entities go unavailable with coordinator warnings, read the <a href="/blog/home-assistant-2026-12-unresponsive-for-too-long-coordinator/">coordinator code paths</a>.

## What 2026.12.2 changed: orjson, meteorjson and the Link cutoff

This matters because 2026.12.1 is not a destination worth parking on. The 2026.12.2 release note (December 10) says: "This release fixes critical security vulnerabilities. Update as soon as possible. Home Assistant used orjson to read and write JSON. Trail of Bits disclosed critical vulnerabilities in orjson. This release replaces orjson with meteorjson, a fork by Trail of Bits that contains the fixes (#197772)." The announcement by Franck Nijhof on December 11 gives the details: Trail of Bits publicly disclosed the orjson vulnerabilities on December 10, and the fixes replace orjson with `meteorjson`, which Home Assistant, Supervisor, Music Assistant and ESPHome all moved to.

Core PR #197772 adds `meteorjson==3.13.0` and the `meteorjson-orjson==0.1.0` companion package, whose import hook redirects `import orjson` to `meteorjson` so dependencies get the fix without code changes. The old `orjson==3.13.0` pin stays because many dependencies still require it; the hook takes precedence. The PR reports a local benchmark about 15–18% slower for dumps and loads on a 500 kB state list, and notes that Trail of Bits maintains the fork until May 31, 2027. Core issue #197750 lists the five CVEs (CVE-2026-111182, CVE-2026-111186, CVE-2026-111189, CVE-2026-120505 and CVE-2026-120506) and the affected range from 3.10.6 through 3.13.0. Supervisor releases 2026.12.2 and 2026.12.3 on December 10 say the same replacement happened there (#7586 and #7585).

Nabu Casa also cut off remote access as a precaution: Home Assistant Link (formerly Home Assistant Cloud) remote access was disabled for every system running Home Assistant 2026.12.1 or older, fully in effect as of 02:12 UTC on December 11, 2026. "Once you are on 2026.12.2, Link works as normal again." If you were away from home, the Nabu Casa Account page could temporarily re-enable remote access to let you update, and the support article (updated December 16) says reconnecting can take up to 15 minutes — unless "Allow external activation of remote access" was turned off in your Link settings.

![Isometric illustration of a polished silver shield behind a stack of translucent data blocks where a robotic arm lifts out an amber block and slots in a fresh mint one, beside a satellite dish with a mint light arc to a home cube](/images/home-assistant-2026-12-2-failed-to-parse-metadata-supervisor-repair-4.jpg)

## Rollback and backups: what a backup does not carry

Restoring a 2026.12.1 backup is a working temporary rollback, and it is the first move in Case A — but it does not touch your Docker store. The #197845 reporter puts the reason in parentheses: "backups don't include the core image." The 2026.12.2 image stays on disk, which is why you still need `ha supervisor repair` before re-running the update.

```bash
# 1. Take a fresh backup before changing anything else
ha backups new --name pre-repair

# 2. List the available slugs if you need a specific rollback point
ha backups list

# 3. Restore the 2026.12.1 backup (this does not replace the Core Docker image)
ha backups restore <slugname>
```

Two costs come with staying on 2026.12.1: the orjson vulnerability fix is missing, and Link remote access is disabled for 2026.12.1 and older. Use the rollback only long enough to free the damaged image and run the repair, then update back to 2026.12.2.

If the prune cannot free the damaged layer because another image shares it, there is no checksum-verification command to reach for in Docker. In #6835 the working path was deleting every image that referenced the corrupted layer, then `docker image prune -f`, then pulling again. For a shared layer you cannot identify, agners recommends making a full backup and downloading it, then reinstalling Home Assistant OS; wiping the Docker image store under `/mnt/data/docker` is described as possible but "a bit cumbersome and risky." Back up before either option.

![Isometric illustration of an open white backup case on a slate pedestal holding paper sheets and a tiny home cube, with one hollow glass tray slot empty while a cracked amber layer stack sits outside under a silver repair arm](/images/home-assistant-2026-12-2-failed-to-parse-metadata-supervisor-repair-5.jpg)

## Traps, and what each one costs

| Trap | What actually happens | What to do instead |
| :--- | :--- | :--- |
| Clicking Update again without repairing | Supervisor reuses the already-downloaded corrupt image (#197845) | Prune first: restore or stop 2026.12.2, run `ha supervisor repair`, then update |
| Running `ha supervisor repair` while still on the damaged 2026.12.2 | Prune only removes images no container references; the running Core image stays | Move the Core container off 2026.12.2 first |
| Believing repair "verifies the images" | The code calls containers, images, build cache, volumes and networks prune — no hash check | Treat it as delete-unused-images, then pull fresh |
| Restoring a 2026.12.1 backup and stopping there | The backup excludes the Core image, the bad image remains, and 2026.12.1 has Link remote access disabled | Restore, then repair, then update to 2026.12.2 |
| `docker image rm` on the broken tag | Shared layers survive while another image references them (#6835) | Delete all images sharing the layer, or let Supervisor prune it while unused |
| Wiping `/mnt/data/docker` as the first move | agners calls it "a bit cumbersome and risky"; every image is pulled again | Make and download a full backup; use only as a last resort |
| Waiting on `Installing (100%)` in the GUI | One reporter waited 30 minutes; the CLI command started the update immediately | `ha supervisor reload`, CLI update, `ha core restart` |
| Expecting repair to fix aarch64 `probatio` | Container installs have no Supervisor or `ha` CLI, and the arm64 image re-pull reproduces the error (#197849) | Roll back the image tag and track the open issue |
| Treating one dead device as a corrupt image | The #197845 follow-up had no `cannot import` and stayed broken after rollback | Re-pair or diagnose the device; leave the image alone |
| Assuming a quiet update means success | Case B leaves you on 2026.12.1 without an error, and Case C prints no import lines until startup check | Run `ha core info` after every update and grep for `cannot import` |

## Frequently asked

**Does `ha supervisor repair` fix `Failed to parse METADATA file` by itself?**
Only after the damaged image is no longer in use. The repair endpoint calls `DockerAPI.repair()`, whose image step is `images.prune(filters={"dangling": "false"})` — Docker's "all unused images" prune. It deletes images that no container references; it does not hash, verify or re-download anything. If the broken 2026.12.2 image is the one your Core container is running, or a layer it shares is still referenced by another image, prune leaves it in place. Restore or move off 2026.12.2 first so the damaged image becomes unused, run `ha supervisor repair`, then `ha core update --version 2026.12.2`.

**Why does updating to 2026.12.2 keep reinstalling the same broken image?**
Because Supervisor reuses the image it already downloaded. The reporter in issue #197845 notes that simply retrying the update did not help "because the Supervisor reuses the already-downloaded (corrupt) image." A backup restore does not replace it either: Home Assistant backups do not include the Core Docker image, which the same reporter calls out when describing the working 2026.12.1 rollback. The prune step in `ha supervisor repair` is what makes the next update pull fresh layers, and Docker checks checksums only when fetching — once a layer is written to disk, it assumes it is intact (supervisor #6835).

**Is `ImportError: cannot import name 'BuildPolicy' from 'probatio'` the same corrupt-image problem?**
No. That error is reported from Home Assistant Container on aarch64 (k3s/containerd on a Raspberry Pi 4, image `ghcr.io/home-assistant/home-assistant:2026.12.2`, issue #197849). The reporter removed the image, pulled it again and reproduced the same ImportError in an isolated container with no configuration mounted, so the local image store is not the cause and a Container install has no `ha supervisor repair` to run. Issue #197849 is still open; roll the container tag back to a working release such as 2026.11.1 while it is investigated.

![Isometric illustration of a pristine tower of translucent mint glass image layers on a slate pedestal beside a calm mint home hub cube with a gentle light ring and a silver arc to a small satellite dish](/images/home-assistant-2026-12-2-failed-to-parse-metadata-supervisor-repair-6.jpg)
