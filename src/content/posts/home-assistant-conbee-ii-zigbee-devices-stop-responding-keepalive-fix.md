---
title: "ConBee II Zigbee Devices Stop Responding After Home Assistant 2026.10: The 0x0025 Keep-Alive Fix in 2026.12"
description: "ConBee II Zigbee devices go unavailable hours after a Home Assistant 2026.10 update. zigpy 2.3.0 sends APS-encrypted keep-alive replies; 2026.12 reverts it."
pubDate: 2026-12-10
updatedDate: 2026-12-11
category: "Home Assistant"
tags:
  - zha
  - conbee-ii
  - zigbee
  - zigpy
  - home-assistant
testedVersion: "HA 2026.10 – 2026.12.1 (ConBee II)"
heroImage: "/images/home-assistant-conbee-ii-zigbee-devices-stop-responding-keepalive-fix.jpg"
heroImageAlt: "Isometric illustration of a USB Zigbee coordinator on a home server sending mint-green signal arcs to smart-home devices, with two devices detached on a broken dashed link"
faq:
  - q: "Does upgrading the ConBee II firmware fix the devices dropping off?"
    a: "No. The current stable ConBee II firmware is 0x26780700 from 2022-05-15, and the beta 0x28010700 published 2026-10-09 rewrites the USB driver, adds a network key sequence number and a sniffer mode, but its changelog lists nothing about APS link keys or keep-alive replies. The break is in the host library (zigpy 2.3.0 asking for an APS-encrypted reply), not in the stick's firmware, so the fix is Home Assistant 2026.12.0 or later."
  - q: "I am on 2026.11 — can I just disable the keep-alive server in ZHA?"
    a: "There is no such setting. zigpy registers the 0x0025 server on endpoint 1 unconditionally when it builds the coordinator endpoints, so every ZHA network advertises it; the ZHA UI has no switch for it and no quirk removes a cluster from the coordinator. Your options on 2026.11 are to restore a 2026.9.x backup, move the network to a coordinator that can encrypt the reply, or (unsupported) patch zigpy-deconz inside the container."
  - q: "Will 2026.12 break Zigbee networks that use another coordinator?"
    a: "The revert only removes the APS-encryption transmit option from zigpy-deconz, so deCONZ radios (ConBee, RaspBee) go back to network-key-only replies. Silicon Labs (bellows) and TI (znp) radios keep encrypting the keep-alive reply, which is what the Zigbee spec asks for, and their code path was not changed by zigpy-deconz 1.1.2."
sources:
  - title: "home-assistant/core Issue #188325 — ConBee II: Zigbee devices stop responding hours after start on 2026.10.2"
    url: "https://github.com/home-assistant/core/issues/188325"
  - title: "zigpy/zigpy Issue #1984 — KeepAlive server on the coordinator since 2.1.0: how and where to advertise it"
    url: "https://github.com/zigpy/zigpy/issues/1984"
  - title: "zigpy/zigpy-deconz PR #284 — Revert \"Support APS_Encryption transmit option (#277)\""
    url: "https://github.com/zigpy/zigpy-deconz/pull/284"
  - title: "zigpy/zigpy-deconz Release 1.1.2"
    url: "https://github.com/zigpy/zigpy-deconz/releases/tag/1.1.2"
  - title: "Home Assistant — Zigbee Home Automation (ZHA) integration docs"
    url: "https://www.home-assistant.io/integrations/zha/"
  - title: "dresden-elektronik Firmware Changelog (ConBee II / RaspBee II)"
    url: "https://github.com/dresden-elektronik/deconz-rest-plugin/wiki/Firmware-Changelog"
draft: false
---

**Short answer:** Home Assistant **2026.10.0** ships zigpy **2.3.0**, which marks cluster `0x0025` (Zigbee Keep-Alive) as a cluster whose replies must be APS-encrypted. On a **ConBee II**, zigpy-deconz **1.0.0/1.1.1** obeys that by sending the reply with APS link-key security, which the stick cannot do, so the reply fails with `<Status.APS_NO_ACK: 183>`, keep-alive clients rejoin every few minutes, and hours later the coordinator stops passing received frames while still being detected — every device goes `unavailable`. **2026.12.0 and 2026.12.1** ship zigpy-deconz **1.1.2**, which reverts the transmit option ([#284](https://github.com/zigpy/zigpy-deconz/pull/284)), and that is the fix.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p>ZHA on a <strong>deCONZ-radio coordinator</strong> — ConBee II, with zigpy-deconz 1.0.0 or 1.1.1; every confirmed report is a ConBee II on firmware <code>0x26780700</code>, and RaspBee II runs the same R21 firmware but has no confirmed report yet — with at least one device that runs a Trust Center keep-alive client — SONOFF ZBMINIL2 and SNZB-06P, Inovelli VZM3x, Adeo ZBEK-1/ZBEK-4 are the models named in the tracker. <strong>Not affected:</strong> Zigbee2MQTT, whose herdsman stack does not advertise <code>0x0025</code> at all, and ZHA on Silicon Labs (bellows) or TI (znp) radios, because those radios encrypt the reply the way the spec asks.</p>
</div>

**Verified against 2026-12-10:** versions read from the `zha` manifest and `pyproject.toml` pins in each Home Assistant tag, the zigpy 2.2.0 → 2.5.2 source, the zigpy-deconz 1.1.1 → 1.1.2 diff, and the issue threads. Latest stable HA at that date is **2026.12.1** (2026-12-07); there is no 2026.12.2 yet. Issue [#188325](https://github.com/home-assistant/core/issues/188325) is still **open**, last activity 2026-12-05.

## The change that broke ConBee II networks

| Change / version | Who it hits | What to do |
| :--- | :--- | :--- |
| **HA 2026.8.0** — zigpy 2.1.0 registers the Keep-Alive server (`0x0025`) on coordinator endpoint 1 | Everyone on ZHA; harmless on its own, but it tells client devices where to poll | Nothing. This is the setup that later collides with the bug |
| **HA 2026.10.0** — zigpy 2.3.0 marks the KeepAlive cluster `aps_encryption = True` | Every ZHA network with a keep-alive client; on ConBee II the reply becomes impossible | Do not upgrade to 2026.10.x/2026.11.x if you are on a ConBee II and cannot roll back |
| **HA 2026.10.0 – 2026.11.3** — zigpy-deconz 1.0.0 / 1.1.1 sends the reply with `SECURITY_ENABLED` (APS link key) | ConBee II: `APS_NO_ACK`, rejoin loop, then a silent RX stall | Restore a 2026.9.x backup, migrate the radio, or wait for 2026.12 |
| **HA 2026.12.0 / 2026.12.1** — zigpy-deconz 1.1.2 reverts #277, reply goes out with the network key again | ConBee II | Upgrade; no YAML, no re-pairing, no firmware change |

![Isometric illustration of a USB Zigbee coordinator sending signal arcs to a sensor block, with one reply blocked by a dark shield plate](/images/home-assistant-conbee-ii-zigbee-devices-stop-responding-keepalive-fix-1.jpg)

## Version matrix: what each patch actually pins

Every row below was read from `homeassistant/components/zha/manifest.json` in that HA tag, then from `pyproject.toml` in the matching `zigpy/zha` tag. This is the only reliable way to know whether a given 2026.11 patch is still exposed.

| Home Assistant Core | Released | `zha` | `zigpy` | `zigpy-deconz` | ConBee II result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **2026.9.3** | 2026-09-18 | 2.2.2 | 2.2.0 | 1.0.0 | Stable — the KeepAlive cluster is not APS-encrypted yet |
| **2026.10.0** | 2026-10-07 | 2.3.0 | 2.3.0 | 1.0.0 | Failure begins on networks with keep-alive clients |
| **2026.10.2** | 2026-10-16 | 2.3.1 | 2.3.0 | 1.0.0 | State in bug report #188325 |
| **2026.11.0** | 2026-11-04 | 2.4.2 | 2.4.1 | 1.1.1 | Still affected |
| **2026.11.3** | 2026-11-23 | 2.4.3 | 2.4.1 | 1.1.1 | Still affected — last patch of the 2026.11 line |
| **2026.12.0** | 2026-12-02 | 2.5.2 | 2.5.2 | **1.1.2** | Revert included |
| **2026.12.1** | 2026-12-07 | 2.5.2 | 2.5.2 | **1.1.2** | Revert included; current stable |

The trap is the middle rows: `zigpy-deconz 1.0.0` is not the culprit by itself. It has supported the `APS_Encryption` transmit option since PR #277 (2026-07-28) and it shipped in 2026.9.3 too, where nothing breaks — because zigpy 2.2.0 never asked it to encrypt a keep-alive reply. The trigger is the zigpy side in 2026.10.0.

![Isometric illustration of three firmware chips in cradles on a rail, the middle chip dark and lifted out of its cradle](/images/home-assistant-conbee-ii-zigbee-devices-stop-responding-keepalive-fix-2.jpg)

## Check which side of the line you are on

### Without a shell: ZHA diagnostics

1. **Settings → Devices & services → Zigbee Home Automation → ⋮ → Download diagnostics.**
2. Open the JSON and read the `data.versions` block. A real ZHA diagnostics file from the failing setup in #188325 contains exactly this:

```json
"versions": {
  "bellows": "1.1.0",
  "zigpy": "2.3.0",
  "zigpy_deconz": "1.0.0",
  "zigpy_xbee": "0.22.0",
  "zigpy_znp": "1.1.1",
  "zigpy_zigate": "0.14.0",
  "zhaquirks": "2.3.0",
  "zha": "2.3.1"
}
```

`zigpy_deconz` **1.0.0 or 1.1.1 on a ConBee II is the affected combination**. `1.1.2` is the fixed one.

![Isometric illustration of a diagnostic panel showing a small network graph being inspected with a magnifier](/images/home-assistant-conbee-ii-zigbee-devices-stop-responding-keepalive-fix-3.jpg)

### With a shell (HAOS Terminal & SSH add-on or a container install)

```bash
# 1. print the three packages ZHA actually loaded
docker exec homeassistant python -c \
  "import importlib.metadata as m; print({p: m.version(p) for p in ('zha','zigpy','zigpy-deconz')})"
```

On 2026.12.1 that prints `{'zha': '2.5.2', 'zigpy': '2.5.2', 'zigpy-deconz': '1.1.2'}`. On 2026.11.3 it prints `zigpy-deconz: 1.1.1` — the pin, not the image, decides.

```bash
# 2. count keep-alive failures since the last start (HAOS)
ha core logs | grep -c "APS_NO_ACK"

# 3. and the rejoin/failed-send pair
ha core logs | grep -E "device did not respond|Ignoring message on unknown cluster: 0x0025" | tail -5
```

A non-zero count of `APS_NO_ACK` on a ConBee II network is the fingerprint of this bug. A count of zero with devices still dropping points at a different cause (interference, a dying stick, or a genuinely unsupported device).

## What the failure looks like in the log

Four strings recur, and each one says something different:

```text
WARNING [zigpy.application] ... callback failed - DeliveryError('Failed to send request: <Status.APS_NO_ACK: 183>')
ERROR [homeassistant.components.websocket_api.http.connection] Error during service call to light.turn_on: Failed to send request: device did not respond
ERROR [homeassistant.components.websocket_api.http.connection] Error during service call to light.turn_off: Failed to send request: Failed to deliver packet: <TXStatus.MAC_NO_ACK: 233>
DEBUG [zigpy.device] Ignoring message on unknown cluster: 0x0025
```

- `APS_NO_ACK` (status **183**) is the coordinator failing to deliver an APS-secured frame — this is the keep-alive reply the stick cannot send.
- `Failed to send request: device did not respond` is the three-attempt timeout afterwards, for any command.
- `TXStatus.MAC_NO_ACK` (status **233**) is a failed MAC-level delivery: the frame never got an acknowledgement at all.
- `Ignoring message on unknown cluster: 0x0025` is a device polling the keep-alive server that it never listed in its own endpoint descriptor — the behaviour zigpy#1984 documents across every confirmed model.

The stall itself is quieter. In the capture posted by a second reporter (68 devices, 2026.11.1), the last inbound frame is at 21:31:35, then for the next ten minutes **981 of 981 `aps_data_confirm` results report `TXStatus.SUCCESS`** with **zero `aps_data_indication` frames**, `network_state` still `CONNECTED`, and the serial watchdog still being fed every 30 s — so the firmware never resets itself. Same signature as `Unexpected transmit confirm for request id …` if you log the deCONZ API: a confirm arriving for a request the host already gave up on.

<div class="callout callout-warning">
  <div class="callout-title">The symptom is not "the integration crashed"</div>
  <p>The coordinator still answers ZDO requests, still reports the network as connected, and the USB device stays enumerated with no kernel event. A ZHA reload does <strong>not</strong> recover it; physically replugging the stick does, for another few hours. That is why restarting Home Assistant "fixes" it long enough to look like a flaky stick.</p>
</div>

![Isometric illustration of a dark display slab with a broken signal line crossing it and a small amber warning triangle at its base](/images/home-assistant-conbee-ii-zigbee-devices-stop-responding-keepalive-fix-4.jpg)

## Why the reply fails: the mechanism, in order

1. **zigpy 2.1.0** (HA 2026.8.0, zigpy#1829) registers the Keep Alive server cluster `0x0025` on coordinator endpoint 1, and answers `TCKeepAliveBase` / `TCKeepAliveJitter` reads.
2. A device running a Trust Center keep-alive client — the Silicon Labs plugin is the open reference — discovers that server with a unicast `Match_Desc_req` to `0x0000`, then reads it. Three failed reads (5 s each) mean "Trust Center connectivity lost", and the device performs an unsecured Trust Center rejoin. In #188325 a ZBMINIL2 did that roughly every 7.5 minutes.
3. **zigpy 2.3.0** (HA 2026.10.0, zigpy#1889) makes that reply APS-encrypted. The class attribute is right there in the source:

```python
class KeepAlive(Cluster):
    cluster_id: Final[t.uint16_t] = 0x0025
    # The Trust Center's Read Attributes Response must be APS encrypted or the client
    # treats the keep-alive as failed.
    aps_encryption: Final = True
```

That comment is the Zigbee spec requirement (BDB 3.1 §7.3: a Keep Alive response "must also use APS security regardless of its stack/BDB version"), not a zigpy invention.

4. **zigpy-deconz 1.0.0 / 1.1.1** honours the flag by switching the transmit option:

```python
if zigpy.types.TransmitOptions.APS_Encryption in packet.tx_options:
    # APS encryption is performed with the link key, not the network key, so
    # the "use NWK key" option must not be set
    tx_options = t.DeconzTransmitOptions.SECURITY_ENABLED
else:
    tx_options = t.DeconzTransmitOptions.USE_NWK_KEY_SECURITY
```

5. The ConBee cannot carry that. The revert's description states it plainly: *"Conbee adapters don't meaningfully implement APS security: they don't generate unique link keys per device from some sort of seed via HMAC and they can only hold four imported APS link keys."* Every reply therefore ends in `APS_NO_ACK`, and the same text adds the second half of the failure: *"it looks like RX can get stuck on the Conbee II independently from TX."*
6. The rejoin loop that follows is what wears the radio down. After enough of it the stick stops forwarding received frames altogether, and the network goes `unavailable` node by node — mains-powered routers first, because those are the ones with state to report.

<div class="callout callout-warning">
  <div class="callout-title">How firm is the link? Read this before quoting a cause</div>
  <p>The revert is confirmed and shipped; the <strong>causal chain to the RX stall is described by the zigpy maintainer as a suspected link</strong>, not a proven one — zigpy#1984 marks the ConBee path as “suspected, not proven, link to home-assistant/core#188325”. What is established: 2026.9.3 is stable, 2026.10.0–2026.11.3 is not, every 2026.10+ failure report shows the APS-encrypted keep-alive path, and reverting it removed the rejoins and the <code>APS_NO_ACK</code> errors for the reporter who backported it. Treat “the ConBee firmware is broken” as wrong and “the 2026.10 reply requirement is the trigger” as right.</p>
</div>

![Isometric illustration of two small radio towers exchanging a padlock badge, one tower turning away as the badge drops](/images/home-assistant-conbee-ii-zigbee-devices-stop-responding-keepalive-fix-5.jpg)

## Fix: move to 2026.12.0 or later

1. **Take a backup first.** **Settings → System → Backups → Create backup**, full backup. Restoring that file is your only supported way back if the upgrade itself goes wrong.
2. **Upgrade Core.** **Settings → System → Updates** — install the 2026.12.x release. On a container install, pull the new image and recreate:

```bash
# 1. fetch the new image for whatever tag your compose file pins
docker compose pull homeassistant

# 2. recreate only the core container
docker compose up -d homeassistant
```

3. **Confirm the pin, not the version banner.** Re-run the diagnostics check above, or `docker exec homeassistant python -c "import importlib.metadata as m; print(m.version('zigpy-deconz'))"`. You want `1.1.2`.
4. **Do nothing else.** No re-pairing, no stick power cycle, no firmware flash, no reconfiguration of the radio. Devices come back on their own as the rejoin loop stops; the ones that were already `unavailable` recover within the next keep-alive cycle, which the tracker puts at ~7.5 minutes for a ZBMINIL2.

If devices still drop after the upgrade, you are looking at a second problem: check `APS_NO_ACK` again — at 1.1.2 the reply goes out with the network key, so the count should stay at zero.

## If you are stuck on 2026.10 or 2026.11

Three options, in the order I would take them.

**1. Restore a 2026.9.x backup (fastest, proven).** The reporter in #188325 restored a 2026.9.3 backup **without power-cycling the stick** and the network recovered immediately, then stayed stable for five days. A full HA backup carries the database, so the restore also rolls back recorder and ZHA state together. Cost: everything you changed since that backup.

**2. Migrate the radio to a coordinator that can encrypt the reply.** ZHA supports migrating between adapters based on Silicon Labs, TI or ConBee/RaspBee chips, provided the backup was made **inside ZHA** (not deCONZ, not Zigbee2MQTT) and the old radio runs firmware `0x26700700` or later. Settings → Devices & services → ZHA → ⋯ → **Migrate radio**. People in the thread moved to an EFR32MG24 stick (Sonoff ZBDongle-E class) and reported it working. This is the option that stops the problem from coming back when zigpy#1984 lands a real design.

**3. Patch zigpy-deconz inside the container (advanced, unsupported).** The reporter who confirmed the fix replaced `send_packet` so it always uses `USE_NWK_KEY_SECURITY`, i.e. exactly what 1.1.2 does. It works, and it disappears on the next core update, and it makes your install unreproducible. Do this only to buy days, and write down that you did.

<div class="callout callout-info">
  <div class="callout-title">Zigbee2MQTT on a ConBee II is a different story</div>
  <p>If you run Zigbee2MQTT rather than ZHA, this bug is not yours: herdsman does not advertise <code>0x0025</code> on any adapter, so devices never poll it and never rejoin over it. For the EmberZNet / <code>ezsp</code> driver crash after the 2026.12 update, see <a href="/blog/home-assistant-zigbee2mqtt-ember-coordinator-fix/">Zigbee2MQTT “Adapter disconnected” after the Home Assistant 2026.12 update</a>. The only thing the two incidents share is the word Zigbee.</p>
</div>

## What does not fix it

| Attempt | Why it fails |
| :--- | :--- |
| **Updating ConBee II firmware** | Stable is `0x26780700` (2022-05-15). The beta `0x28010700` (2026-10-09) rewrites the USB driver, adds a network key sequence number and sniffer mode — its changelog says nothing about APS link keys. ZHA itself only requires `0x26700700` or later. |
| **Installing the ZBMINIL2 quirk** | The quirk (zha-device-handlers#5349, shipped in zha-quirks 2.3.0) fixes the device-side cluster declaration. It does not give the ConBee an APS link key. |
| **Reloading the ZHA integration** | Verified in #188325: a reload does not recover a stalled stick; only a physical replug does, and only until the next stall. |
| **`TRUST_CENTER_POLICY: 0x0002`** | That workaround belongs to **EZSP/bellows** networks (EmberZNet 8.0.2 + ZBMINIL2 in core#190025), where it allows unsecured rejoins. It has no effect on a deCONZ radio and is not a ConBee fix. |
| **Downgrading only zigpy-deconz by hand in HACS/custom deps** | ZHA pins its dependencies; a partial pin drifts on the next core update and leaves you on an unsupported combination. Restore a backup instead. |

## Rollback

- **Before the upgrade:** the backup from step 1. Test that it exists and is not still "in progress" before you press update.
- **After the upgrade, if 2026.12 misbehaves for another reason:** **Settings → System → Backups →** pick the pre-upgrade backup **→ Restore**. This is a restore, not a package downgrade — HA has no supported in-place "install older core" path in the UI, and restoring puts the database back with the core.
- **On a container install,** pin the old tag explicitly (`image: homeassistant/home-assistant:2026.11.3`) and restore the same backup of `/config`. Do not restore a 2026.12 database into a 2026.11 core; recorder migrations are not reversible.
- **After migrating the radio,** keep the ZHA radio backup file from *⋯ → Migrate radio*. That file is what lets you move back to the ConBee later, once the keep-alive design issue is settled.

## Verification checklist

| Check | Where | Good result |
| :--- | :--- | :--- |
| `zigpy-deconz` version | ZHA diagnostics → `data.versions` | `1.1.2` |
| Keep-alive failures | `ha core logs \| grep -c APS_NO_ACK` | `0` over a full day |
| Rejoin loop stopped | `ha core logs \| grep "unknown cluster: 0x0025"` | No new entries after startup |
| Devices stay available | Settings → Devices & services → ZHA → device list | No new `unavailable` overnight |
| Stick still detected | Settings → System → Hardware | ConBee II present, `/dev/serial/by-id/usb-dresden_elektronik_...` |

![Isometric illustration of a USB coordinator on a stand with clean signal arcs reaching three device blocks around it](/images/home-assistant-conbee-ii-zigbee-devices-stop-responding-keepalive-fix-6.jpg)

## The bottom line

This is a host-library regression, not a hardware fault and not a firmware fault. zigpy 2.3.0 in Home Assistant 2026.10.0 started requiring an APS-encrypted Keep-Alive (`0x0025`) reply; a ConBee II cannot produce one, so the reply dies with `APS_NO_ACK`, client devices rejoin in a loop, and the radio eventually stops passing received frames while still looking healthy. zigpy-deconz 1.1.2 in Home Assistant 2026.12.0/2026.12.1 reverts that transmit option and the loop stops. If you cannot upgrade, restore a 2026.9.x backup or move the network to a coordinator that can encrypt the reply — and expect the keep-alive design itself to change again, because zigpy#1984 is still open and the revert is a retreat rather than a fix.

## Frequently asked questions

### Does upgrading the ConBee II firmware fix the devices dropping off?

No. The current stable ConBee II firmware is `0x26780700` from 2022-05-15, and the beta `0x28010700` published 2026-10-09 rewrites the USB driver, adds a network key sequence number and a sniffer mode, but its changelog lists nothing about APS link keys or keep-alive replies. The break is in the host library — zigpy 2.3.0 asking for an APS-encrypted reply — not in the stick's firmware, so the fix is Home Assistant 2026.12.0 or later.

### I am on 2026.11 — can I just disable the keep-alive server in ZHA?

There is no such setting. zigpy registers the `0x0025` server on endpoint 1 unconditionally when it builds the coordinator endpoints, so every ZHA network advertises it; the ZHA UI has no switch for it, and no quirk removes a cluster from the coordinator. Your options on 2026.11 are to restore a 2026.9.x backup, move the network to a coordinator that can encrypt the reply, or (unsupported) patch zigpy-deconz inside the container.

### Will 2026.12 break Zigbee networks that use another coordinator?

The revert only removes the APS-encryption transmit option from zigpy-deconz, so deCONZ radios (ConBee, RaspBee) go back to network-key-only replies. Silicon Labs (bellows) and TI (znp) radios keep encrypting the keep-alive reply — which is what the Zigbee spec asks for — and their code path was not changed by zigpy-deconz 1.1.2. If you run Zigbee2MQTT instead of ZHA, none of this applies at all; start from the [Home Assistant category](/categories/home-assistant/) for the current Z2M issues.
