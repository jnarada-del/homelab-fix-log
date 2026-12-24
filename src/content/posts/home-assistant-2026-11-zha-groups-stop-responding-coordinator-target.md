---
title: 'Home Assistant 2026.11 ZHA Light Groups Stopped Responding? Retarget From Coordinator (#188830)'
description: 'Home Assistant 2026.11 moved ZHA group lights to new group devices. Coordinator device targets now match zero lights; retarget them to light.<group> instead.'
pubDate: 2026-12-24
updatedDate: 2026-12-24
category: "Home Assistant"
tags:
  - home-assistant
  - zha
  - zigbee
  - light-groups
  - breaking-change
testedVersion: "Home Assistant Core 2026.11.0 – 2026.12"
heroImage: "/images/home-assistant-2026-11-zha-groups-stop-responding-coordinator-target.jpg"
heroImageAlt: "Isometric illustration of a tall brushed-silver server tower linked by a thin glass thread to a separate small silver cube device on a white plinth, with translucent mint glass cubes resting on the new device instead of the tower"
faq:
  - q: "Why did my ZHA group lights stop responding after upgrading to Home Assistant 2026.11?"
    a: >-
      PR #188830 (merged 2026-10-28T01:37:06Z, merge commit a468d47f9ec6769436dabec4d7a2e0d05164be72, label breaking-change, included in 2026.11.0 and not in 2026.10.4) gives every ZHA group with group entities its own service device named after the group (model "Group", identifier {entry_id}_group_0x{group_id:04x}), linked to the coordinator only through via_device_id. In 2026.11.0 a device target expands to the device's own entities plus its child devices (homeassistant/helpers/target.py, _add_referenced_device), not to devices linked via via_device, so an automation, script, or blueprint that targets the coordinator device resolves to zero group lights and silently does nothing. Entity IDs and settings were kept, so the fix is to retarget the action to the group's light entity (light.<group>) or to the new group device; targeting the entity is the most robust choice.
  - q: "Do I need to recreate my ZHA group, or will my entity IDs and dashboards break?"
    a: >-
      No. Entity IDs and settings are kept: group entities moved from the coordinator device to the new group device but keep the same light.<group> entity ID, so dashboards, scenes, and automations that reference the entity keep working. What changed is the device association: the coordinator device page no longer lists the group entities, and a group entity's area moves to the new group device (for a single-entity group). Give the new group device or its entity an area if you relied on the coordinator device's area. If an automation or script targeted the coordinator device, retarget it to the group entity or the new group device. For a group with several group entities (for example a light and a switch), custom names can double up ("Kitchen Kitchen lights") and differing entity areas raise a repair issue: set the area on the group device, rename the group device, and clear the entities' custom names.
  - q: "Is the IKEA STYRBAR group binding failure the same problem as #188830?"
    a: >-
      No. Issue #195210 (opened 2026-11-28, still open as of 2026-12-24) describes separate, unresolved behavior: an IKEA STYRBAR (Remote Control N2) on a ConBee II with Core 2026.11.3, Supervisor 2026.11.0 and Home Assistant OS 18.5 has valid direct Zigbee bindings (On/Off, Level Control, Scenes to group 0x0003) and ZHA receives button events, but the bound lights do not react. That is a native Zigbee direct group binding, not a Home Assistant automation target: the remote sends the command to the group address without going through the device registry or target expansion changed in #188830. Verify whether your failure is an automation/script targeting the coordinator device (issue #190913, fix = retarget) or a direct binding failure (#195210, open, no confirmed fix) before rebuilding bindings.
sources:
  - title: "home-assistant/core PR #188830 — Create devices for ZHA groups (merged 2026-10-28T01:37:06Z, merge commit a468d47f9ec6769436dabec4d7a2e0d05164be72, label breaking-change; in 2026.11.0, not in 2026.10.4)"
    url: "https://github.com/home-assistant/core/pull/188830"
  - title: "home-assistant/core Issue #190913 — Zigbee(Hue) light groups failing to respond to commands after 2026.11 (drunix66, opened 2026-11-06, updated 2026-11-19, open)"
    url: "https://github.com/home-assistant/core/issues/190913"
  - title: "home-assistant/core Issue #195210 — ZHA: IKEA STYRBAR group bindings stopped controlling lights after 2026.11 update despite valid binding table (markuslindarp, opened 2026-11-28, open)"
    url: "https://github.com/home-assistant/core/issues/195210"
  - title: "zigpy/zha PR #965 — Allocate Zigbee group IDs at random instead of filling gaps (merged 2026-10-23T18:11:53Z, merge commit 3d53bc7f5ac062b7f8c41cd600e6b86c59a2aedb)"
    url: "https://github.com/zigpy/zha/pull/965"
  - title: "Home Assistant 2026.11 release notes — Zigbee Home Automation: ZHA groups get their own device (2026-11-04)"
    url: "https://www.home-assistant.io/blog/2026/11/04/release-202611"
  - title: "Home Assistant Core 2026.11.0 release (2026-11-04T17:32:55Z)"
    url: "https://github.com/home-assistant/core/releases/tag/2026.11.0"
  - title: "home-assistant/core Issue #187377 — ZHA: Recreated group reusing a previous group ID inherits old entity name, entity_id and labels from deleted_entities (opened 2026-10-19, closed 2026-12-07)"
    url: "https://github.com/home-assistant/core/issues/187377"
draft: false
---

**Short answer:** Home Assistant **2026.11.0** (PR #188830, "Create devices for ZHA groups", merged 2026-10-28, label `breaking-change`) moved every ZHA group's entities off the coordinator device onto a new service device named after the group. That group device is linked to the coordinator only through `via_device_id`, and 2026.11's device-target expansion follows a device's own entities and child devices — not `via_device` — so an automation, script, or blueprint that targets the **coordinator device** to control a light group now resolves to zero lights and silently does nothing. Entity IDs (`light.<group>`) and settings were kept: change the action's target to `light.<group>` (the most robust choice) or to the new group device. This is the failure in issue #190913; the direct-binding report in issue #195210 is a different, still-open problem.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if you upgraded from 2026.10.x to <strong>2026.11.0 or later</strong> (2026.12.x included) and an automation, script, blueprint, or dashboard target that used to control a ZHA group points at the <strong>coordinator device</strong> — typically a light action whose YAML shows <code>target:</code> with <code>device_id:</code> set to the coordinator's device ID. In issue #190913 that was a Philips Hue group via ZHA controlled by an automation created from the Philips v2 Smart Dimmer Switch and Remote blueprint on <code>core-2026.11.0</code>. The typical signature is silence: the automation runs without an error, the trace shows a device target, and no group light changes. <strong>Also check:</strong> a group that no longer appears on the coordinator's device page (it moved, it was not deleted); a room or dashboard area that lost its group lights because group entities used to inherit the coordinator's area; and a group entity that now shows a doubled name like "Kitchen Kitchen lights". <strong>Not this problem:</strong> direct Zigbee group bindings from a remote that show a valid binding table but stopped controlling lights (<a href="https://github.com/home-assistant/core/issues/195210">issue #195210</a>, covered separately below); ConBee II devices going unavailable hours after a restart (<a href="/blog/home-assistant-conbee-ii-zigbee-devices-stop-responding-keepalive-fix/">the 0x0025 keep-alive post</a>); Zigbee2MQTT's adapter disconnecting instead of ZHA (<a href="/blog/home-assistant-zigbee2mqtt-ember-coordinator-fix/">the Ember coordinator post</a>); or a coordinator that logs <code>took an unusually long time to respond</code> (<a href="/blog/home-assistant-2026-12-unresponsive-for-too-long-coordinator/">the coordinator timeout post</a>).</p>
</div>

**Verified against Home Assistant Core 2026.11.0 – 2026.12.3 (2026-12-24):** `home-assistant/core` PR #188830 (merged 2026-10-28T01:37:06Z, merge commit `a468d47f9ec6769436dabec4d7a2e0d05164be72`, +1619/-60 in 11 files, label `breaking-change`), and the `2026.11.0` and `2026.10.4` tag source for `homeassistant/components/zha/entity.py`, `homeassistant/components/zha/helpers.py` and `homeassistant/helpers/target.py`; issue #190913 (drunix66, opened 2026-11-06, open; zigpy-review-bot reply 2026-11-19); issue #195210 (markuslindarp, opened 2026-11-28, open); zigpy/zha PR #965 (merged 2026-10-23, merge commit `3d53bc7f5ac062b7f8c41cd600e6b86c59a2aedb`); the Home Assistant 2026.11 release notes ("Zigbee Home Automation" breaking-change section, 2026-11-04); and issue #187377 (closed 2026-12-07).

## Which ZHA group failure are you on?

Each row is a different layer: the device-registry migration, the area and name side effects of that migration, an unresolved direct-binding issue, or the group lifecycle. Match your symptom first, then read only that section.

| Symptom | Cause | Affected | Fix |
| :--- | :--- | :--- | :--- |
| An automation, script, or blueprint light action that targets the **coordinator device** stopped controlling a ZHA group after the upgrade; the automation runs with no error and the trace shows a device target that matches no lights | PR #188830 moved group entities to a new service device linked to the coordinator only through `via_device_id`; `_add_referenced_device` in `target.py` expands a device target to its own entities and child devices, not `via_device` devices — so the coordinator target resolves to zero group lights | Core **2026.11.0+** (2026.12.x included) upgraded from 2026.10.x; any ZHA group with group entities whose entity was previously attached to the coordinator | Retarget the action to `light.<group>` (recommended — the entity ID did not change) or to the new group device (model `Group`). See Fix 1 and Fix 2 |
| Group lights vanished from the coordinator's device page or from the room/area they were in, or show a doubled custom name such as "Kitchen Kitchen lights"; a repair issue about an area appears | Same migration: the entity's area (when all group entities agree) and a single group entity's custom name moved to the new group device; with several group entities, existing custom names get the group name prefixed | Core **2026.11.0+** upgrade of an existing group | Assign an area to the new group device (or entities); rename the group device and clear the entities' custom names. See "Recover areas and custom names" |
| Pressing a bound remote sends a Zigbee command **directly** to the group; ZHA receives the button events and the binding table shows Valid (On/Off, Level Control, Scenes to the group), but the lights do not react — the group had also lost its members after the upgrade | **Issue #195210** — a separate, open report; not the device-target breaking change in #188830 | Reported on Core **2026.11.3**, Supervisor 2026.11.0, OS 18.5, Frontend 20261028.8, ConBee II, IKEA STYRBAR (Remote Control N2); last working 2026.9.2 | No confirmed fix as of 2026-12-24. First rule out an automation/blueprint that targets the coordinator device (#190913), then track #195210. Do not wipe working bindings on the assumption this is #188830 |
| A group entity or group device disappeared after removing members; a group below two members has no device or entity | Group lifecycle in #188830: the device exists while the group has group entities and is removed when the group drops below two members or is removed | Any Core **2026.11.0+** | Add a second member back to the group; the device and entities are restored from the deleted registry entries with area, name, labels and disabled state |

Read the table as a branch, not a checklist. Row 1 is issue #190913 — an automation, script, or blueprint target. Row 2 is the same migration's area/name housekeeping, with nothing broken in Zigbee. Row 3 is issue #195210 — native Zigbee direct binding, still open. Row 4 is what happens when a group loses members.

![Isometric illustration of four small white dioramas: a silver server tower with an amber ring gate blocking a stream of mint glass cubes, a small silver cube device holding mint glass cubes linked to a tower by a thin glass thread, a silver remote sending mint rings across a bridge blocked by an amber padlock, and a silver tray with two empty amber slots and one mint cube](/images/home-assistant-2026-11-zha-groups-stop-responding-coordinator-target-1.jpg)

## Before vs after: where a ZHA group entity lives in 2026.11

Before 2026.11 there was no group device at all. Every group entity — the `light.<group>` entity that controls a Zigbee group — reported the **coordinator** as its device, so it appeared on the coordinator's device page and was reached by any target that named the coordinator device. In 2026.10.4 the ZHA entity base class built `device_info` for all entities the same way (`homeassistant/components/zha/entity.py`):

```python
# Home Assistant Core 2026.10.4 — homeassistant/components/zha/entity.py
def device_info(self) -> DeviceInfo:
    """Return a device description for device registry."""
    zha_device_info = self.entity_data.device_proxy.device_info
    ieee = zha_device_info["ieee"]

    return DeviceInfo(
        connections={(CONNECTION_ZIGBEE, ieee)},
        identifiers={(DOMAIN, ieee)},
        manufacturer=zha_device_info[ATTR_MANUFACTURER],
        model=zha_device_info[ATTR_MODEL],
        name=zha_device_info[ATTR_NAME],
    )
```

In 2026.11.0, PR #188830 changes two things. First, the ZHA entity base class delegates group entities to a new `ZHAGroupProxy.device_info` (`homeassistant/components/zha/helpers.py`), which creates a **service device** named after the group:

```python
# Home Assistant Core 2026.11.0 — homeassistant/components/zha/entity.py
def device_info(self) -> DeviceInfo:
    """Return a device description for device registry."""
    # Group entities have their own device linked via the coordinator
    if self.entity_data.is_group_entity:
        group_proxy = self.entity_data.group_proxy
        assert group_proxy is not None
        return group_proxy.device_info
    # ... physical device entities continue as before
```

```python
# Home Assistant Core 2026.11.0 — homeassistant/components/zha/helpers.py
# GROUP_DEVICE_IDENTIFIER_SUFFIX = "_group_0x"
def _group_device_identifier(config_entry_id: str, group_id: int) -> str:
    """Return the ZHA group device identifier."""
    return f"{config_entry_id}{GROUP_DEVICE_IDENTIFIER_SUFFIX}{group_id:04x}"

# ZHAGroupProxy.device_info
return dr.DeviceInfo(
    identifiers={(DOMAIN, self.device_identifier)},
    name=self.group.name,
    configuration_url=f"homeassistant://config/zha/group/{int(self.group.group_id)}",
    manufacturer="Zigbee",
    model="Group",
    entry_type=dr.DeviceEntryType.SERVICE,
    via_device_id=dr.async_get_device_id_by_identifier(
        self.gateway_proxy.hass,
        (DOMAIN, coordinator_ieee),
        config_entry_id=self.gateway_proxy.config_entry.entry_id,
    ),
)
```

The group device's identifier is `{entry_id}_group_0x{group_id:04x}` (for example `..._group_0x0003`), its model is `"Group"`, its manufacturer is `"Zigbee"`, its entry type is `service`, and its only link to the coordinator is `via_device_id`. The entity's unique ID is unchanged: `light_zha_group_0x{group_id:04x}`. Its `configuration_url` powers the **Visit** button on the device page, which opens the group in the ZHA panel.

Second, a device target does not follow `via_device_id`. In 2026.11.0's `homeassistant/helpers/target.py`, a targeted device expands to itself and its registry child devices (the separate `parent_device_id` relation), not to devices that point at it through `via_device_id`:

```python
# Home Assistant Core 2026.11.0 — homeassistant/helpers/target.py
def _add_referenced_device(
    dev_reg: dr.DeviceRegistry, device_id: str, selected: SelectedEntities
) -> None:
    """Add a device and its child devices."""
    selected.referenced_devices.add(device_id)
    selected.referenced_devices.update(
        child_device.id
        for child_device in dr.async_entries_for_parent_device(dev_reg, device_id)
    )
```

That is why an action targeting the coordinator device now resolves to **zero group lights** and does not even log an error. The zigpy-review-bot reply on #190913 lists the same four checks: `a468d47f9ec` is in `2026.11.0` and not `2026.10.4`; 2026.10.4 reported the coordinator as the group entity's device; 2026.11.0 reports the via_device group device; and `_add_referenced_device` does not include `via_device` devices.

| Property | 2026.10.4 | 2026.11.0 – 2026.12 |
| :--- | :--- | :--- |
| Device that owns `light.<group>` | Coordinator device (the ZHA radio's IEEE device) | New service device named after the group, `model="Group"`, `manufacturer="Zigbee"` |
| Device identifier | `(DOMAIN, coordinator IEEE)` | `(DOMAIN, "{entry_id}_group_0x{group_id:04x}")` |
| Link to the coordinator | None needed — same device | `via_device_id` only ("Connected via" on the device page) |
| Where `device_info` comes from | `zha/entity.py` for every entity | `zha/entity.py` delegates to `ZHAGroupProxy.device_info` in `zha/helpers.py` |
| What a coordinator `device_id` target expands to | Coordinator's own entities, including the group entities attached to it | Coordinator's own entities plus its child devices; **not** devices linked via `via_device_id` → zero group lights |
| Entity ID and unique ID | `light.<group>` / `light_zha_group_0x{group_id:04x}` | Unchanged |
| Coordinator device page | Lists every group's light/switch entity | No group entities |
| ZHA device actions and triggers on the group device | n/a (entities sat on the coordinator) | None — group devices are kept out of the Zigbee device helpers; device diagnostics return the group info |
| "Visit" button on the device page | n/a | Opens `homeassistant://config/zha/group/<group id>` in the ZHA panel |

![Isometric illustration of two side-by-side white plinths: on the left a tall silver server tower holding a cluster of mint glass cubes on shelves attached to its side, on the right the same tower connected by a thin glass pipe to a small rounded silver cube device carrying the mint glass cubes on top](/images/home-assistant-2026-11-zha-groups-stop-responding-coordinator-target-2.jpg)

## Diagnose: is your automation really targeting the coordinator device?

No log line announces this breaking change, so confirm it from the entity registry before editing anything.

### Step 1 — confirm the group entity now belongs to a group device

Open **Developer Tools → Template** and paste this (replace `light.kitchen` with your group entity):

```jinja
{{ device_id('light.kitchen') }}
{{ device_attr('light.kitchen', 'name') }}
{{ device_attr('light.kitchen', 'model') }}
{{ device_attr('light.kitchen', 'manufacturer') }}
{{ device_attr('light.kitchen', 'entry_type') }}
{{ device_attr('light.kitchen', 'via_device_id') }}
{{ device_attr('light.kitchen', 'identifiers') }}
```

On 2026.11.0 or later the output looks like this:

```text
01J................................   <- the group device id (not the coordinator)
Kitchen
Group
Zigbee
service
01J................................   <- the coordinator device id
{('zha', '<entry_id>_group_0x0003')}
```

If `model` is `Group`, `entry_type` is `service`, and `via_device_id` is the coordinator's device ID, the migration ran and this entity is a group device's main entity. If `model` shows your radio's model instead, the group entity is still on a pre-2026.11 layout.

### Step 2 — see what the coordinator device still owns

```jinja
{{ device_entities('<coordinator_device_id>') }}
{{ device_entities('<coordinator_device_id>') | select('match', '^light\.') | list }}
```

Before 2026.11 the group's light appeared in the first list. On 2026.11+ `device_entities` returns only entities attached directly to the coordinator; the group light is no longer among them, while the entity itself still exists under **Developer Tools → States** as `light.<group>`.

### Step 3 — find automations, scripts, and blueprint inputs that target the coordinator device

```bash
# 1. Back up the YAML you are about to edit
cp /config/automations.yaml /config/automations.yaml.bak-2026-11
cp /config/scripts.yaml /config/scripts.yaml.bak-2026-11 2>/dev/null || true

# 2. List every device_id line in automation, script and package YAML
grep -rn "device_id:" /config/automations.yaml /config/scripts.yaml /config/packages 2>/dev/null

# 3. Search for the coordinator device id itself across the same files
grep -rn "<coordinator_device_id>" /config/automations.yaml /config/scripts.yaml /config/packages /config/configuration.yaml 2>/dev/null
```

Read the matches by where `device_id:` sits. A `device_id:` under `triggers:` is a device trigger (a remote button, for example) and is not the breaking pattern. A `device_id:` under `target:` — or inside a blueprint's stored `input:` — is the target to change. Compare the ID with the coordinator's device ID from Step 1 (`via_device_id`).

For a UI-managed automation: **Settings → Automations & scenes → open the automation → ⋮ → Edit in YAML**. The YAML there is the real config. You can also press **Run actions** and open **Traces**: a step that targets a device records the device target, matches no light entities, and ends without an error — the silent no-op.

### Step 4 — decide which layer you are on

- **Automation/script target is the coordinator device** → Fix 1 or Fix 2 below. This is #190913.
- **The remote drives a blueprint automation, and the trace shows the trigger fired but the light action targeted the coordinator device** → same fix; change the automation's light target, not only the blueprint file.
- **No automation is involved: pressing the remote should send a Zigbee group command straight to the lights** → read the #195210 section before touching bindings.

![Isometric illustration of a silver cube device with mint cubes connected by solid glass arms to two child cubes, while a tall server tower is linked by only a dotted thread to an isolated cube, and a stream of mint cubes on a rail stops at an empty amber ring](/images/home-assistant-2026-11-zha-groups-stop-responding-coordinator-target-3.jpg)

## Fix 1 — retarget the light action to `light.<group>` (recommended)

The group's entity ID did not change, so editing the target is all that is needed. Before (the breaking form):

```yaml
actions:
  - action: light.turn_on
    target:
      device_id: 2f4c0a9d1e6b7c8d9e0f1a2b3c4d5e6f   # ZHA coordinator device
    data:
      brightness_pct: 60
```

After (the fixed form):

```yaml
actions:
  - action: light.turn_on
    target:
      entity_id: light.kitchen
    data:
      brightness_pct: 60
```

In the UI: **Settings → Automations & scenes → open the automation → ⋮ → Edit in YAML**, replace the `device_id:` target with `entity_id: light.<group>`, save, then **Run actions**. For a script, open **Scripts → the script → ⋮ → Edit in YAML**. Dashboards and scenes that already reference `light.<group>` keep working because the entity ID is unchanged.

**Automation created from a blueprint (the Philips v2 Smart Dimmer Switch and Remote case in #190913).** The blueprint file itself stores no device ID; the value the user picked is saved inside the automation under `use_blueprint: input:`. Edit each automation's YAML and replace the stored `device_id:` with `entity_id: light.<group>`, or reopen the automation in the UI, clear the device from the light selector, and pick the group's light entity. Updating the blueprint alone does not rewrite automations that already exist.

**Why the entity is the most robust choice.** The zigpy-review-bot answer on #190913 puts it plainly: target the group's light entity (`light.<group>`, the same entity ID as before) or the new group device — "Targeting the entity is the most robust choice." The entity ID survived the migration; the group device is lifecycle-managed and disappears if the group drops below two members.

## Fix 2 — target the new group device instead

If an automation or script must use a device target, point it at the group device rather than the coordinator:

1. **Settings → Devices & services → Devices** (or the ZHA integration's device list), and search for the group's name.
2. Check the device: manufacturer `Zigbee`, model `Group`, entry type `Service`, **Connected via** the coordinator. The **Visit** button opens the group's page in the ZHA panel.
3. In the automation's target selector, choose that device. The stored YAML becomes:

```yaml
actions:
  - action: light.turn_on
    target:
      device_id: 0a1b2c3d4e5f60718293a4b5c6d7e8f9   # the new ZHA group device (model "Group")
```

Two limits apply to this route. Group devices are kept out of the Zigbee device helpers, so they offer **no ZHA device actions or triggers** — use entity actions (or the physical remote or coordinator) for triggers. And the group device exists only while the group has group entities: removing members below two, or deleting the group, removes the device and its entities (they are restored from deleted registry entries if the group grows back).

![Isometric illustration of three small white plinths: a mint glass magnifying glass over a silver clipboard with an amber block, a glass connector being fitted between a tall silver tower and a small silver cube device, and a glowing mint glass checkmark block](/images/home-assistant-2026-11-zha-groups-stop-responding-coordinator-target-4.jpg)

## Recover areas and custom names moved by the migration

PR #188830's breaking-change note lists two more things that only matter if you relied on them:

- **Area.** Group entities used to inherit the coordinator device's area. When the group device is first created for existing group entities, their area moves to the new group device when they agree on one (for a single group entity, so does its custom name). So if the group lights lived in "Living Room" only because the coordinator did, assign **Living Room** to the new group device — or to the group entities — to keep area-based dashboards and automations working.
- **Several group entities with different areas.** A group can expose more than one entity (for example a light and a switch). If those entities had different areas, the areas stay on the entities and Home Assistant reports a repair issue for each entity without a name of its own. Fix: set the area on the group device and clear the area on the entities.
- **Custom name.** For a group with a single group entity, the custom name moves to the new group device and the entity keeps showing it. For a group with several group entities, existing custom names now display with the group's name in front instead of the coordinator's name — "Kitchen lights" becomes "Kitchen Kitchen lights". To get a single name back: rename the new group device to the name you want (the ZHA group name itself cannot be changed), then clear the entities' custom names so they show the device name.
- **Pre-2026.11 names that start with the coordinator's name.** A custom name from 2026.10 or earlier that still begins with the coordinator's name, on a group entity with an area of its own, keeps that prefix when it moves to the group device (Home Assistant's entity name migration does not strip the device name from entities with their own area).

## Lifecycle and edge cases: restored groups, reused IDs, no device triggers

- **Device exists while the group has group entities.** ZHA creates the device once the group has group entities; it is removed with them when the group drops below two members or is removed. A group that grows back gets its device and entities restored from the registries' deleted entries, with their settings (area, name, labels, disabled state). Entities of other integrations attached to the group device are detached when the device is removed and are not attached again when it comes back.
- **Startup cleanup.** At startup ZHA removes group entities a group no longer has (and the device of a group left without any), devices of groups removed while Home Assistant was not running, and group entities still registered on the coordinator device that their group no longer has.
- **Reused group ID restores the old group.** A new group that reuses a removed group's ID gets the removed group's device and entities back, with their names, other settings and entity IDs (if still free). Issue #187377 reported the entity side of this on 2026.10.2 (closed 2026-12-07): a recreated group appeared under the old name, entity ID and labels because the entity registry's `deleted_entities` entry matched the group-ID-based `unique_id`. `zigpy/zha#965` (merged 2026-10-23, merge commit `3d53bc7f5ac062b7f8c41cd600e6b86c59a2aedb`) attacks the cause: new auto-allocated group IDs are now picked at random from unused IDs in `0x0100`–`0xfeff` instead of filling gaps from 2 upward (with the Green Power sink ID `0x0b84` reserved). Existing groups keep their IDs, and an explicitly requested group ID on the Add group page (the field is decimal) is unaffected. Reuse is "unlikely, not impossible" — one candidate out of about 65,000; persistent allocation state is tracked in `zigpy/zigpy#1921`.
- **No ZHA device actions or triggers on group devices.** Group devices are kept out of the Zigbee device helpers by design; their device diagnostics return the group info instead. The ZHA WebSocket API group members now list the group's entities (that list was always empty before).
- **The `zha` library bump is not the cause.** The bot reply on #190913 verified that 2026.11's `zha 2.3.1` → `2.4.2` update has no change to how group commands are sent; its group changes (member filtering to switch/light/fan entities, random IDs for new groups) do not affect Hue light groups. The break is in Core's device registry and device-target expansion.

## Separating #195210: direct Zigbee group bindings (still open)

Issue #195210, "ZHA: IKEA STYRBAR group bindings stopped controlling lights after 2026.11 update despite valid binding table" (markuslindarp, opened 2026-11-28, **open** as of 2026-12-24, assigned to puddly), looks like the same outage but is a different layer. The reporter's setup: Core **2026.11.3**, Supervisor **2026.11.0**, Operating System **18.5**, Frontend **20261028.8**, Zigbee coordinator **ConBee II**, remote **IKEA STYRBAR (Remote Control N2)**, last working Core 2026.9.2, ZHA group `0x0003`.

What the report records:

- The remotes still work in ZHA: button presses generate the expected ZHA events (`on`, `off`, `move_with_on_off`, `move`, `stop`).
- The affected ZHA group existed after the upgrade but had **lost all of its members**; the reporter re-added the light manually.
- Recreating the STYRBAR group bindings reported success, and Reconfigure succeeded. ZHA Bindings Manager / zha-toolkit shows **Valid** bindings from endpoint 1 for On/Off, Level Control and Scenes to the group.
- The light is controllable from ZHA/Home Assistant and is listed as a group member, yet pressing the STYRBAR buttons does not control it. Several separately bound remotes stopped at approximately the same time.

Why this is not #188830: the change in #188830 is about where Home Assistant stores the group entity and how a Home Assistant device target expands. A direct Zigbee group binding is a command the remote sends to the group address on the Zigbee network; no Home Assistant automation target (and no device registry expansion) sits in that path. The reporter also drew the line themselves: "Possibly related to #190913, although that issue appears to involve commands from a blueprint whereas this issue concerns native Zigbee direct/group binding." The issue is open with no confirmed root cause or fix, so do not treat retargeting as a cure for it.

**Check in this order before rebuilding anything:**

1. Does an automation, script, or blueprint (for example the Philips Hue dimmer blueprint of #190913) normally send the light command? If its target is the coordinator device, you are in #190913 — apply Fix 1. The trace will show a device target with no matching lights.
2. Listen to `zha_event` for the remote: **Developer Tools → Events → Listen to events → `zha_event`**. Receiving button events proves the remote is joined and talking; it does not prove the binding reaches the group.
3. Confirm the group still has its light member(s) in the ZHA panel, and that the binding table reports Valid (ZHA Bindings Manager / zha-toolkit).
4. Only then treat it as #195210 and follow the issue. The reporter already re-added the member, recreated the bindings and reconfigured, and the lights still did not react — there is no confirmed workaround to offer.

![Isometric illustration of a rounded silver remote with a mint button sending concentric mint rings along a glass bridge toward a cluster of mint glass cubes, with an amber padlock and crack in the middle of the bridge and a tall silver tower standing apart in the background](/images/home-assistant-2026-11-zha-groups-stop-responding-coordinator-target-5.jpg)

## Backup, rollback, and what upgrading does NOT undo

Before changing targets or areas, take a backup and keep the YAML you edit:

```bash
# 1. Full backup (HAOS / Supervised) before touching automations or the registry
ha backups new --name pre-zha-group-retarget
ha backups list

# 2. Keep copies of the files you are about to edit (container installs: snapshot /config)
cp /config/automations.yaml /config/automations.yaml.bak-2026-11
cp /config/scripts.yaml /config/scripts.yaml.bak-2026-11
```

| What you changed | How to roll it back | Caveat |
| :--- | :--- | :--- |
| Automation or script target | `cp /config/automations.yaml.bak-2026-11 /config/automations.yaml`, then **Developer Tools → YAML → Automations** to reload (and run a check config) | The old coordinator `device_id` target matches zero group lights on 2026.11+, so reverting the YAML alone does not restore control; it only makes sense alongside restoring a pre-2026.11 backup |
| Group device area or name | Reassign the area on the group device or entities; rename the group device; re-enter entity custom names | Nothing destructive; the ZHA group name itself cannot be renamed |
| Core version | Restore the full backup taken before upgrading to 2026.11 (**Settings → System → Backups**) | Home Assistant does not support downgrading in place. A restored pre-2026.11 backup brings back the coordinator-attached group entities; export any automation edits made after that backup first |
| A group removed by dropping below two members | Add a second member back to the group; the device and entities are restored from the deleted registry entries with area, name, labels and disabled state | Entities of other integrations that were attached to the group device are not re-attached when it comes back |
| A new group that took an old group ID | Create the group again with a different explicit ID | Explicit IDs on the Add group page are still honored; only auto-allocated IDs avoid reuse (zigpy/zha#965). Check `deleted_entities` if an old name reappears |
| #195210 direct binding | No confirmed fix; re-adding the member, recreating bindings and Reconfigure already failed in the report | Do not erase a working binding table or re-pair devices chasing #188830 |

## Ten pitfalls that waste a day

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Leaving the light action on the coordinator `device_id` and expecting a later patch to restore it | The automation runs green, no error, lights never change | A coordinator device target now expands to the coordinator's own entities plus child devices only; `via_device_id` group devices are never included, so the target resolves to zero lights |
| Thinking the group lights were deleted because the coordinator device page is empty | Group entities are missing from the coordinator's page | They moved to a service device named after the group with `model="Group"`; the entity ID `light.<group>` is unchanged |
| Rebuilding Zigbee bindings first for a blueprint automation that stopped working | Bindings show Valid, sensors still report, the lights still do not react | #190913 is a Home Assistant automation target problem; direct binding is not in the path. Change the automation target first |
| Assuming Fix 1 also cures #195210 | After retargeting, the STYRBAR still does nothing | #195210 is native Zigbee direct group binding and is still open with no confirmed fix; retargeting does not touch that path |
| Looking for ZHA device actions or triggers on the new group device | The automation editor lists no ZHA actions or triggers for the group device | Group devices are excluded from the Zigbee device helpers on purpose; use entity actions, or the physical remote or coordinator for device triggers |
| Using a device target on the group device and expecting it to persist through membership changes | A group left with fewer than two members loses its entity and device | The device exists only while the group has group entities; it is restored from deleted registry entries if the group grows back, but a group with fewer than two members has no group entity to control |
| Reusing a removed group's ID with an explicit number | A new group appears under the old group's name, area and entity ID | Restored registry entries match the group-ID-based unique ID (issue #187377). New auto IDs are random in `0x0100`–`0xfeff` since zigpy/zha#965, but an explicitly requested ID is still honored |
| Blaming the `zha 2.3.1` → `2.4.2` library bump | Searching the library changes for the regression | The zigpy-review-bot check on #190913 found no change to how group commands are sent; the change is Core's device registry and target expansion |
| Setting an area only on the entity in a multi-entity group with different areas | A repair issue appears for each entity without its own name | When several group entities keep different areas, set the area on the group device and clear it on the entities |
| Expecting "Kitchen lights" to stay a single custom name on a multi-entity group | It shows as "Kitchen Kitchen lights" | Existing custom names get the group's name prefixed. Rename the group device to the wanted name, then clear the entities' custom names |

## Verified clean state after retargeting

Run these checks after editing the automation. The first two confirm the registry layout, and the last grep confirms no light target still uses the coordinator device.

```bash
# 1. Confirm the running Core is 2026.11.0 or later
ha core info

# 2. No light target should still carry the coordinator device id
grep -rn -B2 -A2 "device_id:" /config/automations.yaml /config/scripts.yaml 2>/dev/null
#   expect entity_id: light.<group> for the group action instead

# 3. Reload automations after editing (or restart), then run the automation and open its Trace
```

```jinja
{# 4. Developer Tools -> Template: confirm the group device layout #}
{{ device_attr('light.kitchen', 'model') }}         {# Group #}
{{ device_attr('light.kitchen', 'entry_type') }}    {# service #}
{{ device_attr('light.kitchen', 'via_device_id') }} {# coordinator device id #}
{{ device_attr('light.kitchen', 'identifiers') }}   {# contains _group_0x #}
{{ device_entities('<coordinator_device_id>') | select('match', '^light\.') | list }}
{# group lights are NOT in this list #}
```

| Check | Expected after the fix | Where to look |
| :--- | :--- | :--- |
| Automation trace of the group action | Target resolves to `light.<group>` (an entity, not the coordinator device) and the group responds | **Settings → Automations & scenes → the automation → Traces** |
| Group device layout | `model` `Group`, `manufacturer` `Zigbee`, `entry_type` `service`, `via_device_id` = coordinator device ID | Developer Tools → Template and **Devices & services → Devices** |
| Coordinator device page | Lists no group entities | **Settings → Devices & services → Devices → coordinator** |
| Group device page | Lists the group entity and shows a **Visit** button to the ZHA group page | **Settings → Devices & services → Devices → group device** |
| Repairs | No area repair issue for a multi-entity group | **Settings → System → Repairs** |
| Remaining device targets | No light action still uses the coordinator device ID | `grep -rn "device_id:" /config/automations.yaml /config/scripts.yaml` |

After the fix: the automation trace shows `light.<group>` as the targeted entity, the group responds when the automation runs, the coordinator device page lists no group entities, the group device page lists them with a **Visit** button, and **Settings → System → Repairs** shows no area repair issue for a multi-entity group.

![Isometric illustration of a tall silver server tower linked by a clean glass pipe to a small silver cube device with mint glass cubes stacked on top, while a smooth glass channel carries a tidy stream of mint cubes past a glowing mint checkmark block](/images/home-assistant-2026-11-zha-groups-stop-responding-coordinator-target-6.jpg)

## FAQ

**Why did my ZHA group lights stop responding after upgrading to Home Assistant 2026.11?**
PR #188830 (merged 2026-10-28T01:37:06Z, merge commit `a468d47f9ec6769436dabec4d7a2e0d05164be72`, label `breaking-change`, included in 2026.11.0 and not in 2026.10.4) gives every ZHA group with group entities its own service device named after the group (model "Group", identifier `{entry_id}_group_0x{group_id:04x}`), linked to the coordinator only through `via_device_id`. In 2026.11.0 a device target expands to the device's own entities plus its child devices (`homeassistant/helpers/target.py`, `_add_referenced_device`), not to devices linked via `via_device`, so an automation, script, or blueprint that targets the coordinator device resolves to zero group lights and silently does nothing. Entity IDs and settings were kept, so the fix is to retarget the action to the group's light entity (`light.<group>`) or to the new group device; targeting the entity is the most robust choice.

**Do I need to recreate my ZHA group, or will my entity IDs and dashboards break?**
No. Entity IDs and settings are kept: group entities moved from the coordinator device to the new group device but keep the same `light.<group>` entity ID, so dashboards, scenes, and automations that reference the entity keep working. What changed is the device association: the coordinator device page no longer lists the group entities, and a group entity's area moves to the new group device (for a single-entity group). Give the new group device or its entity an area if you relied on the coordinator device's area. If an automation or script targeted the coordinator device, retarget it to the group entity or the new group device. For a group with several group entities (for example a light and a switch), custom names can double up ("Kitchen Kitchen lights") and differing entity areas raise a repair issue: set the area on the group device, rename the group device, and clear the entities' custom names.

**Is the IKEA STYRBAR group binding failure the same problem as #188830?**
No. Issue #195210 (opened 2026-11-28, still open as of 2026-12-24) describes separate, unresolved behavior: an IKEA STYRBAR (Remote Control N2) on a ConBee II with Core 2026.11.3, Supervisor 2026.11.0 and Home Assistant OS 18.5 has valid direct Zigbee bindings (On/Off, Level Control, Scenes to group `0x0003`) and ZHA receives button events, but the bound lights do not react. That is a native Zigbee direct group binding, not a Home Assistant automation target: the remote sends the command to the group address without going through the device registry or target expansion changed in #188830. Verify whether your failure is an automation/script targeting the coordinator device (issue #190913, fix = retarget) or a direct binding failure (#195210, open, no confirmed fix) before rebuilding bindings.

## Sources

- home-assistant/core PR #188830 — Create devices for ZHA groups (TheJulianJES, merged 2026-10-28T01:37:06Z, merge commit `a468d47f9ec6769436dabec4d7a2e0d05164be72`, +1619/-60 in 11 files, label `breaking-change`; contained in 2026.11.0 and not in 2026.10.4): https://github.com/home-assistant/core/pull/188830
- home-assistant/core Issue #190913 — Zigbee(Hue) light groups failing to respond to commands after 2026.11 (drunix66, opened 2026-11-06T13:58:44Z, updated 2026-11-19T05:43:08Z, state open; zigpy-review-bot reply 2026-11-19): https://github.com/home-assistant/core/issues/190913
- home-assistant/core Issue #195210 — ZHA: IKEA STYRBAR group bindings stopped controlling lights after 2026.11 update despite valid binding table (markuslindarp, opened 2026-11-28T19:35:15Z, state open): https://github.com/home-assistant/core/issues/195210
- zigpy/zha PR #965 — Allocate Zigbee group IDs at random instead of filling gaps (merged 2026-10-23T18:11:53Z, merge commit `3d53bc7f5ac062b7f8c41cd600e6b86c59a2aedb`): https://github.com/zigpy/zha/pull/965
- Home Assistant 2026.11 release notes — "Zigbee Home Automation: ZHA groups get their own device" breaking-change section (Franck Nijhof, 2026-11-04): https://www.home-assistant.io/blog/2026/11/04/release-202611
- Home Assistant Core 2026.11.0 release (published 2026-11-04T17:32:55Z): https://github.com/home-assistant/core/releases/tag/2026.11.0
- home-assistant/core Issue #187377 — ZHA: Recreated group reusing a previous group ID inherits old entity name, entity_id and labels from `deleted_entities` (overas, opened 2026-10-19, closed 2026-12-07): https://github.com/home-assistant/core/issues/187377

## Related fixes

- [Home Assistant category](/categories/home-assistant/) — ZHA, Core update, recorder and backup troubleshooting posts.
- [ConBee II Zigbee Devices Stop Responding After Home Assistant 2026.10: The 0x0025 Keep-Alive Fix in 2026.12](/blog/home-assistant-conbee-ii-zigbee-devices-stop-responding-keepalive-fix/) — a different post-upgrade "Zigbee stopped responding" path: APS-encrypted keep-alive replies on ConBee II, fixed in 2026.12.
- [Fix Zigbee2MQTT 'Adapter disconnected' Error After Home Assistant 2026.12 Update](/blog/home-assistant-zigbee2mqtt-ember-coordinator-fix/) — when the Zigbee stack is Zigbee2MQTT and the coordinator disconnects, not ZHA groups.
- [Home Assistant 2026.12 "is unresponsive for too long and now unavailable": Three Code Paths, One Message](/blog/home-assistant-2026-12-unresponsive-for-too-long-coordinator/) — the coordinator-level timeout message, unrelated to group entities and device targets.
