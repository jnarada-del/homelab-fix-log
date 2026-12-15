---
title: "Home Assistant 2026.12 \"is unresponsive for too long and now unavailable\": Three Code Paths, One Message"
description: "A Gree unit that answers polls but never replies now logs \"took an unusually long time to respond\" on 2026.12. Identify the code path before you roll back."
pubDate: 2026-12-15
updatedDate: 2026-12-15
category: "Home Assistant"
tags:
  - home-assistant
  - update-coordinator
  - gree
  - unavailable
  - integrations
testedVersion: "Home Assistant Core 2026.11.3 – 2026.12.2; greeclimate 3.5.2 – 4.3.1; solarlog_cli 0.7.1 – 0.7.4; aiohomeconnect 0.39.1 – 0.43.0"
heroImage: "/images/home-assistant-2026-12-unresponsive-for-too-long-coordinator.jpg"
heroImageAlt: "Isometric illustration of a silver smart home hub with a glass dome, a wall air conditioner sending fading signal arcs, and a tall glass column holding a clockwork dial"
faq:
  - q: "Why did Home Assistant 2026.12 start logging 'took an unusually long time to respond' for my Gree air conditioner?"
    a: >-
      Because the Gree coordinator changed what it measures. Through 2026.11.3 the coordinator stamped the last response time at the end of every update, so a finished poll counted as a response and the 120-second check could practically never trip. In 2026.12.0 that line was deleted (core PR #191339) and the timestamp is now written only by the device-reply handler, which also subscribes to the new Response.DATA callback. A unit that keeps accepting polls but never sends a state frame now looks exactly like what it is: silent. UPDATE_INTERVAL is 60 seconds and MAX_EXPECTED_RESPONSE_TIME_INTERVAL is twice that, so the first warning arrives at the first poll after 120 seconds without a reply.
  - q: "Does 2026.12.1 or 2026.12.2 fix the Gree coordinator warning?"
    a: >-
      No. Neither patch release contains a Gree entry: 2026.12.1 (December 7) carries the Solar-Log library bump to solarlog_cli 0.7.4 and 2026.12.2 (December 10) is the critical security release plus assorted fixes. greeclimate stays at 4.3.1 and issue #196763 is still open. 2026.12.2 is worth installing anyway, because it replaces orjson with meteorjson after Trail of Bits disclosed critical vulnerabilities, and Nabu Casa disabled Home Assistant Link remote access for 2026.12.1 and older as a precaution.
  - q: "Should I roll back to 2026.11.3 to stop the unavailable entities?"
    a: >-
      Rollback is the wrong first move, because the log line is usually a true report about the device rather than a fault in Core, and the supported way back costs data. Home Assistant's own documentation says installing an earlier version without a backup "doesn't undo the changes that the newer version made to your data", and restoring a backup also rolls the database back to that moment. Reloading the config entry re-refreshes a coordinator that never retried, and waiting for "Fetching ... data recovered" tells you whether the unit came back. Reserve rollback for a traced integration regression with no fix version, and no earlier than the last security patch.
draft: false
---

**Short answer:** Your air conditioner did not get slower; Home Assistant 2026.12 changed what counts as proof that it is alive. The Gree coordinator now resets its response-freshness clock only when the unit actually sends a reply, so a unit that accepts polls but answers nothing crosses the 120-second threshold, logs `took an unusually long time to respond`, and after two windows raises `is unresponsive for too long and now unavailable`. Two other coordinator paths produce the same unavailable entities from unrelated causes — an unhandled library exception, and a retry that was never scheduled — and each needs a different fix.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if a Gree mini-split or portable unit is on Core 2026.12.0 through 2026.12.2 and a climate entity flipped to unavailable while the unit still answered the app; if you run any coordinator-based integration whose first background refresh failed during startup (Home Connect is the filed case), because a coordinator with no <code>update_interval</code> does not retry; or if you are reading your logs properly for the first time this month, because 2026.12 moved the first unreachable failure from <code>error</code> to <code>info</code> as <code>UpdateFailedUnreachable</code>. <strong>Also exposed, silently:</strong> an entity added to an existing Gree coordinator, because the new listener pushes cached data before the first real reply, so a value on the card is not evidence of life. <strong>Not this problem:</strong> Zigbee devices dropping off a ConBee II after an update (that is the <a href="/blog/home-assistant-conbee-ii-zigbee-devices-stop-responding-keepalive-fix/">keep-alive 0x0025 regression</a>), a database that keeps growing instead of answering (the <a href="/blog/home-assistant-recorder-database-too-large-sqlite-mariadb/">recorder size post</a>), and an entity that stays unavailable after <code>Authentication failed while fetching</code> (that is a token, and the repair notice starts the reauth flow).</p>
</div>

**Verified against 2026-12-15:** Core tags `2026.11.3` and `2026.12.0` sources `homeassistant/helpers/update_coordinator.py`, `components/gree/coordinator.py`, `components/gree/const.py`, `components/home_connect/coordinator.py` and the three integration manifests; core PRs #191339, #196834, #196933, #188683; issues #196763, #196882, #196587; the 2026.12, 2026.12.1 and 2026.12.2 changelogs; the contributors' post on `UpdateFailedUnreachable`; the 2026.12.2 security notice; the official common-tasks page for `ha core` and downgrades.

## Match the line, then change one thing

Each row is a different cause with a different fix. The middle column is the code that wrote the line, because the same word "unavailable" comes from four different places.

| What you see | Written by | What actually happened | What to do |
| :--- | :--- | :--- | :--- |
| `WARNING … Device gree-office took an unusually long time to respond, 0:02:59.946293 seconds` | `components/gree/coordinator.py`, freshness check | Polls are being accepted, but no reply frame has arrived for 120 s or more | Check the unit's Wi-Fi module and its IR receiver state. The clock resets on the next reply, so do not reload yet |
| `ERROR … Device gree-office is unresponsive for too long and now unavailable` | same, after `_error_count` reaches `MAX_ERRORS` (2) | Two freshness windows missed in a row; the entity goes unavailable | Wait for `Fetching gree-office data recovered`. If it never comes, reload the config entry |
| `ERROR … Device gree-office at 192.168.x.x is unavailable, could not send update request` | same, on `DeviceTimeoutError` twice | The UDP request itself failed — wrong IP, VLAN, or sleeping module | Fix reachability; nothing in Core will retry around a dead route |
| `INFO … gree-office is unavailable: …` | `helpers/update_coordinator.py` via `UpdateFailedUnreachable` | The integration declared the device unreachable on purpose; new info-level path in 2026.12 | Treat it as a reachability problem, not a regression. Its absence proves nothing |
| `ERROR … Error fetching … data: … ConnectTimeout:` and then silence | an integration's own `UpdateFailed` | Startup refresh failed once; if that coordinator has no `update_interval`, nothing retries | Reload the config entry. The retry fix is draft PR #196933 |
| `ERROR … Unexpected error fetching … data` plus a traceback | the generic `except Exception` in `_async_refresh` | An exception outside the transport list — usually a library bug | Read the last traceback frame, then compare that library's version (Solar-Log 0.7.3 is the worked example below) |

![Isometric illustration of a single ribbon of light leaving a small terminal box and splitting into three paths across a clean floor, ending at a wall air conditioner, a solar inverter and a washing machine](/images/home-assistant-2026-12-unresponsive-for-too-long-coordinator-1.jpg)

## What 2026.12 changed, in three diffs

None of this is a slowdown in the device. All of it is inside `DataUpdateCoordinator` and the integrations that build on it, and every claim below is a line you can read in the tag itself.

### 1. The freshness clock now advances on replies, not on polls

Gree keeps its own clock rather than trusting the coordinator's. Comparing `components/gree/coordinator.py` between the two tags, the whole behavioural change is one deleted line:

```diff
     def device_state_updated(self, *args: Any) -> None:
-        """Handle device state updates."""
+        """Publish a device reply and reset response freshness."""
         _LOGGER.debug("Device state updated: %s", json_dumps(args))
         self._error_count = 0
         self._last_response_time = utcnow()
@@
-        self._last_response_time = utcnow()
         return copy.deepcopy(self.device.raw_properties)
```

In 2026.11.3 the last line stamped `_last_response_time` at the end of every successful update, so "time since last response" was really "time since the last poll finished" and could never grow past one interval. In 2026.12.0 only a device callback moves that timestamp, and the handler is now subscribed to two response types instead of one:

```python
# 2026.12.0, DeviceDataUpdateCoordinator.__init__
self.device.add_handler(Response.RESULT, self.device_state_updated)
self.device.add_handler(Response.DATA, self.device_state_updated)
```

The thresholds come from `const.py`, and they are the numbers you see in the log:

```python
# homeassistant/components/gree/const.py, 2026.12.0
UPDATE_INTERVAL = 60
MAX_EXPECTED_RESPONSE_TIME_INTERVAL = UPDATE_INTERVAL * 2
MAX_ERRORS = 2
```

The check only runs on a poll that returned without raising, so the first warning lands on the first poll after the 120-second threshold — one interval late, which is why the filed report shows `0:02:59.946293` rather than a flat two minutes. And that value is a `timedelta` printed with a literal `seconds` after it: `0:02:59.946293` is two minutes and 59.9 seconds, not two minutes of "946293 seconds".

![Isometric illustration of two glass clocks side by side, the left one wound by a spinning ring of arrows, the right one wound by a single arc of light from a wall air conditioner](/images/home-assistant-2026-12-unresponsive-for-too-long-coordinator-2.jpg)

### 2. A threshold breach now raises every time, not just once

The same diff removes a guard in both `UpdateFailed` sites:

```diff
-            if self.last_update_success and self._error_count >= MAX_ERRORS:
+            if self._error_count >= MAX_ERRORS:
                 raise UpdateFailed(
                     f"Device {self.name} is unresponsive for"
                     " too long and now unavailable"
                 )
```

Through 2026.11.3 that guard meant the exception was raised only while the coordinator still believed it was healthy. Once it had failed, the condition was false, `_async_update_data` returned the last snapshot it had, and `_async_refresh` read that return as success — logging `Fetching gree-office data recovered` for a unit that had not said a word. What you got was flapping: unavailable, then available with stale data, then unavailable again, with a recovery line in between that was not a recovery. From 2026.12.0 the update keeps failing until a reply actually arrives, so the entity stays unavailable for as long as the silence lasts. If your dashboard used to show a frozen temperature where it now shows `unavailable`, that is the change you are seeing.

### 3. The first unreachable failure moved from error to info

This is coordinator-wide, so it renames lines across many integrations at once. The contributors' post announcing it says it plainly: `UpdateFailedUnreachable` is a subclass of `UpdateFailed`, entities become unavailable, the coordinator retries at the next interval, `retry_after` still works, and only the log differs — the first failure is logged once at `info` as `<name> is unavailable: <message>`. The code is four lines in `_async_refresh`:

```python
if self.last_update_success:
    if log_failures and isinstance(err, UpdateFailedUnreachable):
        self.logger.info("%s is unavailable: %s", self.name, err)
    elif log_failures:
        self.logger.error("Error fetching %s data: %s", self.name, err)
```

So the level is decided by the exception class the integration chose, not by the coordinator. Home Connect is a compact example: it raises `UpdateFailedUnreachable` with `translation_key="appliance_disconnected"` when the appliance reports itself gone, and a plain `UpdateFailed` with `translation_key="fetch_api_error"` when the fetch itself fails. Those two produce an info line and an error line for the same appliance. Anyone grepping for `ERROR` after 2026.12 is now missing part of the picture.

### 4. The retry that never runs

The path that catches people is not an exception at all. When a refresh fails, the retry is scheduled in `_async_refresh`'s `finally` block, and that call does nothing for a coordinator that never polls:

```python
# helpers/update_coordinator.py, 2026.12.0
def _schedule_refresh(self) -> None:
    """Schedule a refresh."""
    if self._update_interval_seconds is None:
        return
```

Event-driven coordinators such as Home Connect's run with `update_interval=None`, so a single `ConnectTimeout` during startup leaves the appliance with no refresh scheduled and no recovery path except a `CONNECTED` or `PAIRED` event — and an appliance that simply stays online and idle sends neither. Issue #196882 documents 22 entities stuck unavailable for 25 minutes until a manual reload, and the reporter hit it again on 2026.12.2. Draft PR #196933 sets a five-minute interval only while the coordinator is failing; it was still a draft awaiting CLA and code-owner review on 2026-12-13.

## Confirm the path in four steps

The names in the log come from the coordinator's `name`, so a Gree entry prints `gree-<device name>` and a failed fetch prints that same prefix.

```bash
# 1. Which Core build you are actually on (the UI shows the same under Settings > About)
ha core info

# 2. Watch the coordinator's own timing line while it polls:
#    "Finished fetching <name> data in 3.412 seconds (success: False)"
ha core logs | grep -F "Finished fetching"
```

If step 2 prints nothing for the integration you care about, the coordinator is not polling at all — go to step 4 before you look at the device. `ha core logs` needs the SSH & Web Terminal app; from the UI, Settings > System > Logs shows the same lines.

```yaml
# 3. configuration.yaml — raise only the two loggers you need, restart once
logger:
  default: warning
  logs:
    homeassistant.helpers.update_coordinator: debug
    homeassistant.components.gree: debug
```

The coordinator's debug line gives you the elapsed time and the success flag for every single refresh, which separates "poll takes 40 seconds" from "poll returns instantly and nothing came back". The Gree debug line prints the payload of each device callback, so you can count replies instead of guessing.

```bash
# 4. Re-refresh one entry without restarting anything: Settings > Devices & services
#    > <integration> > three-dot menu > Reload. Then look for the recovery line.
ha core logs | grep -F "recovered"
```

`Fetching <name> data recovered` is logged at `info` the moment a failing coordinator succeeds again, and it is the only clean proof that a reload or a device fix worked. Reloading before you have read the freshness warnings throws that evidence away, because a reload re-registers the listeners and restarts the clock.

![Isometric illustration of a dashboard slab with a winding waveform carved as a physical groove and a magnifying glass hovering over it](/images/home-assistant-2026-12-unresponsive-for-too-long-coordinator-3.jpg)

## Version matrix, so you stop guessing

| Core build | greeclimate | Gree freshness clock | solarlog_cli | Relevant fix in this build |
| :--- | :--- | :--- | :--- | :--- |
| 2026.11.3 | 3.5.2 | Stamped at the end of every poll, so the 120 s check effectively never fires | 0.7.1 | — |
| 2026.12.0 (Dec 2) | 4.3.1 | Stamped only by device replies; threshold breach always raises | 0.7.3 | gree PR #191339 and the `UpdateFailedUnreachable` coordinator change |
| 2026.12.1 (Dec 7) | 4.3.1 | unchanged | 0.7.4 | Solar-Log fix (#196834); no Gree entry |
| 2026.12.2 (Dec 10) | 4.3.1 | unchanged | 0.7.4 | orjson replaced by meteorjson (#197772); no Gree entry |

Two readings of that table matter. First, there is no Gree fix in either patch release, so upgrading to stop the warning will not work — but upgrading to 2026.12.2 is still the right move for the security content. Second, the Solar-Log row explains why one reporter's entities came back on 2026.12.1 and another's did not need to: the fix was a library bump, not a change in the integration's logic.

![Isometric illustration of four silver plates of increasing height forming a staircase, each step holding a small glass sphere, one cracked and one glowing amber](/images/home-assistant-2026-12-unresponsive-for-too-long-coordinator-4.jpg)

## When the freshness clock is not your problem

### Solar-Log: a library exception, fixed in 2026.12.1

`solarlog_cli` 0.7.3, pulled in by the 2026.12.0 development cycle, calls `get_device_last_event()` for every device and reads `events[0]` without checking whether the list is empty. On a Solar-Log unit that returns `{"0":[]}`, the first refresh dies like this and setup retries forever:

```text
ERROR (MainThread) [homeassistant.components.solarlog.coordinator] Unexpected error fetching SolarLogDevices data
Traceback (most recent call last):
  File "/usr/src/homeassistant/homeassistant/helpers/update_coordinator.py", line 507, in _async_refresh
  File "/usr/src/homeassistant/homeassistant/components/solarlog/coordinator.py", line 157, in _async_update_data
  File "/usr/local/lib/python3.14/site-packages/solarlog_cli/solarlog_connector.py", line 209, in update_inverter_data
  File "/usr/local/lib/python3.14/site-packages/solarlog_cli/solarlog_client.py", line 331, in get_device_last_event
    start=datetime.fromtimestamp(events[0][0]),
IndexError: list index out of range
```

`IndexError` is not a `SolarLog*` exception, so it lands in the generic handler and the whole integration fails over data it does not even use yet. 0.7.4 returns `None` for an empty event list, and the same reporter confirmed normal setup of all six inverters on 2026.12.1 and 2026.12.2. This is what a real regression looks like: a traceback, a version to name, and a release that closes it.

### Home Connect: one failed refresh, no retry scheduled

The opposite failure — nothing wrong in the device, nothing thrown by the library, and still no recovery:

```text
2026-12-05 23:34:32 ERROR [homeassistant.components.home_connect.coordinator] Error fetching 01JZ5…GJ43-385050390125000416-001 data: Error obtaining data from the API: ConnectTimeout:
```

After that single line, every entity of that appliance stayed unavailable, including the diagnostic connectivity sensor, because `HomeConnectConnectivityBinarySensor.available` returns `coordinator.last_update_success`. Reloading the entry brought all of them back within seconds. If your symptom is "one appliance, one entry, silence after startup", reload first and read the code second.

![Isometric illustration of a circular refresh knob on a silver panel being turned back anticlockwise, in front of a stack of sealed archive boxes with a padlocked drawer](/images/home-assistant-2026-12-unresponsive-for-too-long-coordinator-5.jpg)

## Rollback, and what it costs

The documented path is a restore, not a version bump. Home Assistant's own note on downgrading says installing an earlier version without a backup "doesn't undo the changes that the newer version made to your data… An earlier version can't read the new format. Your history then stops recording, and some integrations don't load." With that on the table, the sequence below is the one that keeps you recoverable:

```bash
# 1. Back up first — a partial backup is enough to come back to this exact build
ha core update --version 2026.11.3 --backup

# 2. Or take the UI route: Settings > Tools > Actions > "Install update",
#    target the Home Assistant Core update entity, set Version, turn Backup on

# 3. Confirm what you are running afterwards, do not assume the restart took
ha core info
```

What rollback does not fix: the air conditioner that stopped sending replies. You have moved the measurement back to "time since last poll", which is why the warning disappears, while the unit stays silent and your dashboard shows whatever snapshot Core last received. In 2026.11.3's code that snapshot is exactly what the entity will keep presenting.

Two costs are worth naming before you type that command. 2026.12.2 is the critical security release: it replaces `orjson` with `meteorjson` after Trail of Bits disclosed vulnerabilities that allow arbitrary code execution when serializing untrusted data, and as a precaution Nabu Casa disabled Home Assistant Link remote access for 2026.12.1 and older. Rolling back to 2026.11.3 lands you in the group that the security notice asks to update "as soon as possible", and away from home your remote access is off. If a Gree entity going unavailable is the only symptom, reload the entry, correct the device, and stay on 2026.12.2.

## Traps, and what each one costs

| Trap | What actually happens | What to do instead |
| :--- | :--- | :--- |
| Reading `0:02:59.946293` as seconds | It is a `timedelta` with the word `seconds` appended by the format string | Read it as hours:minutes:seconds — 2 min 59.9 s |
| Reloading the instant the warning appears | The clock restarts, so you cannot tell whether a reply ever arrived | Wait for `recovered`, then reload only if it never comes |
| Rolling back to 2026.11.3 to silence the line | Gives up the orjson fix and Link remote access; the unit is still silent | Stay on 2026.12.2, reload, fix the device |
| Expecting an `ERROR` for every unavailable device | `UpdateFailedUnreachable` logs the first failure at `info` on purpose | Grep for `is unavailable:` as well as `Error fetching` |
| Grepping only for `gree` | The coordinator line carries the entry name, not always the domain | Search `Finished fetching` and `recovered` too |
| Treating `Unexpected error fetching` as a network fault | It is the generic handler; the cause is in the last traceback frame | Name the library and its version before changing config |
| Assuming no log means a healthy integration | `_schedule_refresh()` exits early when the interval is `None` or polling is disabled for the entry | Check the integration's system options and step 2 of the commands |
| Waiting for a Gree fix in a patch release | No Gree entry in 2026.12.1 or 2026.12.2; #196763 is open | Track the issue, not the version number |
| Trusting a value on a newly added entity | The new `async_add_listener` pushes cached data before any reply | Verify with the debug payload, not the card |
| Restoring a pre-2026.12 backup to "go back" | Returns the database to that moment; later changes are lost | Back up before updating, and treat restore as data loss |
| Assuming `retry_after` fixes a dead route | It only reschedules a coordinator that has an interval | Fix reachability, or reload after the event arrives |

![Isometric illustration of a wall air conditioner and a hub cube joined by a solid continuous arc of light with a calm pulse ring around the unit](/images/home-assistant-2026-12-unresponsive-for-too-long-coordinator-6.jpg)

## Frequently asked

**Why did 2026.12 start logging this for my Gree AC?**
The coordinator used to stamp the last response time at the end of every update, so a completed poll counted as a response and `MAX_EXPECTED_RESPONSE_TIME_INTERVAL` could never be reached. Core PR #191339 deleted that line and subscribed the handler to `Response.DATA` as well as `Response.RESULT`. What you are seeing is the first build that can tell a unit that answers from a unit that only accepts.

**Is `is unresponsive for too long and now unavailable` worth a bug report?**
Only if the unit demonstrably answers. Turn on the gree debug logger, watch for `Device state updated` payloads while the warning fires, and compare the module's RSSI or its own app. If callbacks are arriving and the warning still appears, that belongs in #196763. If nothing arrives, the report belongs to your network, not to Core.

**Does reloading the entry fix it?**
It resets the coordinator and re-subscribes the listeners, which clears a stuck `last_update_success` immediately — that is what fixed the Home Connect appliance. It does not make a silent unit reply, so if the warning returns within two intervals, the device or its route is the problem. Check the last successful reply time before you decide, and if you are chasing an unavailable entity of a different family, start from the <a href="/blog/home-assistant-conbee-ii-zigbee-devices-stop-responding-keepalive-fix/">Zigbee keep-alive post</a> or the <a href="/blog/home-assistant-recorder-database-too-large-sqlite-mariadb/">recorder post</a> instead.
