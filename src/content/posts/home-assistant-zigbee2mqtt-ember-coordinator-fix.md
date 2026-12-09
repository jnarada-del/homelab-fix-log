---
title: "Fix Zigbee2MQTT 'Adapter disconnected' Error After Home Assistant 2026.12 Update"
description: "Resolve Zigbee2MQTT EmberZNet EZSP to Ember driver crashes and USB coordinator disconnects after updating Home Assistant 2026.12 on mini PCs."
pubDate: 2026-12-05
updatedDate: 2026-12-08
category: "Home Assistant"
tags:
  - zigbee2mqtt
  - home-assistant
  - ember
  - sonoff-dongle-e
testedVersion: "Home Assistant 2026.12"
sources:
  - title: "Zigbee2MQTT Adapters Documentation (Ember)"
    url: "https://www.zigbee2mqtt.io/guide/adapters/ember.html"
  - title: "Home Assistant Core Release Notes"
    url: "https://www.home-assistant.io/blog/"
  - title: "Koenkk/zigbee2mqtt Issue Tracker"
    url: "https://github.com/Koenkk/zigbee2mqtt/issues"
draft: false
---

After upgrading a Home Assistant OS or Docker-based stack to **Home Assistant 2026.12** alongside newer Zigbee2MQTT releases, Silicon Labs EFR32 coordinators (such as the **Sonoff ZBDongle-E** or **Home Assistant SkyConnect / ZBT-1**) frequently enter a restart loop with an `Adapter disconnected` or `Failed to connect to the adapter` error.

This happens because the legacy `ezsp` adapter driver has been deprecated in favor of the `ember` driver, which requires updated coordinator firmware (EmberZNet 7.4.x or newer) and an explicit `adapter: ember` setting.

<div class="callout callout-warning">
  <div class="callout-title">Warning — Back Up Coordinator Data First</div>
  <p>Before flashing coordinator firmware or switching drivers, stop Zigbee2MQTT and copy <code>coordinator_backup.json</code> and <code>database.db</code> to a safe location outside your container volume.</p>
</div>

## Error Symptoms in Logs

When Zigbee2MQTT attempts to boot with a mismatched driver or outdated NCP firmware, the add-on or container logs typically show:

<div class="terminal-output"><span class="term-dim">[2026-12-05 14:12:03]</span> info:  z2m: Starting Zigbee2MQTT version 2.x.x
<span class="term-dim">[2026-12-05 14:12:03]</span> info:  zh:controller: Starting with adapter 'ezsp'
<span class="term-err">[2026-12-05 14:12:19] error: z2m: Error while starting zigbee-herdsman</span>
<span class="term-err">[2026-12-05 14:12:19] error: z2m: Failed to start zigbee-herdsman</span>
<span class="term-err">[2026-12-05 14:12:19] error: zh:ezsp:uart: Adapter disconnected, stopping</span></div>

## EZSP vs. Ember Driver Comparison

| Setting / Requirement | Legacy `ezsp` Driver | Modern `ember` Driver |
| :--- | :--- | :--- |
| `serial.adapter` value | `ezsp` | `ember` |
| Minimum NCP Firmware | EmberZNet 6.10.x – 7.3.x | EmberZNet 7.4.0+ |
| Default Baud Rate | `115200` | `115200` (or `460800` if flashed) |
| Long-term Support | Deprecated / Removed | Active & Recommended |

## Step 1: Switch to Persistent USB Device Paths

On Intel N100 / N97 mini PCs running Proxmox or Debian, `/dev/ttyUSB0` or `/dev/ttyACM0` can shift across reboots. Always bind Zigbee2MQTT to the `/dev/serial/by-id/` symlink.

```bash
ls -l /dev/serial/by-id/
```

Look for your Silicon Labs or Sonoff device path, such as:

```text
/dev/serial/by-id/usb-ITead_Sonoff_Zigbee_3.0_USB_Dongle_Plus_V2_xxxx-if00
```

## Step 2: Update `configuration.yaml` for Ember

Edit your Zigbee2MQTT `configuration.yaml` (in `/config/zigbee2mqtt/configuration.yaml` for Home Assistant OS, or your mounted `./data/configuration.yaml` in Docker) and replace `ezsp` with `ember`:

```yaml
serial:
  port: /dev/serial/by-id/usb-ITead_Sonoff_Zigbee_3.0_USB_Dongle_Plus_V2_xxxx-if00
  adapter: ember
  baudrate: 115200
  rtscts: false
```

<div class="callout callout-tip">
  <div class="callout-title">Tip — Hardware Flow Control</div>
  <p>Set <code>rtscts: false</code> unless you specifically flashed firmware compiled with hardware RTS/CTS flow control enabled. Mismatched flow control is the #1 cause of silent timeouts on USB-UART bridges.</p>
</div>

## Step 3: Verify Coordinator Startup

Restart the Zigbee2MQTT add-on or Docker container and inspect the startup output:

```bash
docker compose restart zigbee2mqtt && docker compose logs -f --tail=40 zigbee2mqtt
```

A healthy startup confirms the `ember` adapter initialized and joined your existing PAN ID without re-pairing devices:

<div class="terminal-output"><span class="term-dim">[2026-12-05 14:18:41]</span> info:  zh:ember: Connecting to serial port '/dev/serial/by-id/...'
<span class="term-ok">[2026-12-05 14:18:42]</span> info:  zh:ember: EZSP adapter initialized successfully (v13)
<span class="term-ok">[2026-12-05 14:18:43]</span> info:  z2m: Zigbee2MQTT started!</div>

## If It Still Fails: Check for Competing ZHA Integration

Home Assistant automatically discovers USB Zigbee dongles and may prompt or silently attempt to claim the port via **ZHA (Zigbee Home Automation)**. If both ZHA and Zigbee2MQTT try to open the same serial device, both will drop with `Permission denied` or `Resource busy`.

1. Open **Settings → Devices & Services** in Home Assistant.
2. Confirm **Zigbee Home Automation** is either removed or explicitly **Ignored** for that USB stick.
3. Unplug and replug the USB dongle (prefer a USB 2.0 extension cable away from USB 3.0 SSD enclosures to avoid 2.4 GHz interference).
