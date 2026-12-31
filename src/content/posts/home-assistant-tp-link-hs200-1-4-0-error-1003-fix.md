---
title: 'TP-Link Kasa HS200 (FW 1.4.0) "TRANSPORT_UNKNOWN_CREDENTIALS_ERROR (1003)" Fix in Home Assistant'
description: "Fix Kasa HS200 firmware 1.4.0 error 1003 in Home Assistant: the AES /app handshake returns TRANSPORT_UNKNOWN_CREDENTIALS_ERROR before login. Update to 1.4.1."
pubDate: 2026-12-31
updatedDate: 2026-12-31
category: "Home Assistant"
tags:
  - home-assistant
  - tp-link
  - kasa
  - troubleshooting
  - firmware
testedVersion: "Home Assistant 2026.11–2026.12 / Kasa HS200 HW 5.26 FW 1.4.0–1.4.1"
heroImage: "/images/home-assistant-tp-link-hs200-1-4-0-error-1003-fix.jpg"
heroImageAlt: "Isometric illustration of a brushed silver wall light switch on a white plinth linked to a silver server tower by a curved glass pipe of glowing mint cubes, pinched shut by a frosted amber ring with a silver key lying below"
faq:
  - q: "Why does a Kasa HS200 on firmware 1.4.0 fail in Home Assistant with TRANSPORT_UNKNOWN_CREDENTIALS_ERROR (1003)?"
    a: >-
      Because firmware 1.4.0 Build 260910 Rel.183540 moved the HS200 off KLAP onto an AES/TPAP encryption scheme that the bundled python-kasa in Home Assistant cannot complete. In issue #196813, a python-kasa user probed five affected HS200(US) switches on hardware 5.26: the old KLAP handshake on HTTP port 80 now answers with a plain "200 OK" HTML page, and the SMART + AesTransport handshake on http://<ip>/app returns {"error_code": 1003} on the key-exchange request itself, before any login payload is sent and identically with no credentials at all. That is why the error names credentials even though your password is correct. With Third-Party Compatibility ON you get "Unable to authenticate: Unable to complete handshake: <ip>: TRANSPORT_UNKNOWN_CREDENTIALS_ERROR(1003)"; with it OFF you get "Connection error: Device <ip> (SMART.KASASWITCH) uses unsupported encryption type TPAP, enabling third-party compatibility in the official app may help". Password changes, a factory reset, adding by IP and restarting Home Assistant do not fix it on 1.4.0 because the rejection happens before authentication.
  - q: "Does updating the HS200 to firmware 1.4.1 fix error 1003 in Home Assistant?"
    a: >-
      Yes — three reporters confirmed it in #196813 on 2026-12-27. maximcote11-creator reported firmware 1.4.1 Build 261204 Rel.101613, hardware 5.26, Third-Party Compatibility ON in the Tapo app: after updating in the Tapo app, adding the switch by IP address with the TP-Link account credentials worked, with on/off control and automations normal. HelloMihai wrote "1.4.1 fixed it" after reauthenticating with the Tapo/Kasa login, working even over the Apple HomeKit bridge. DRallred found the new firmware already installed, reauthenticated, and it worked. Keep Third-Party Compatibility enabled in the Tapo app (Tapo Lab > Third-Party Compatibility) or Kasa app (Settings > Third-Party Compatibility) and then reauthenticate the TP-Link Smart Home entry or add the switch by IP. If 1.4.1 is not offered in your app yet, one reporter emailed support.usa@tp-link.com with the model number, hardware version, firmware version and MAC address and had the device updated from TP-Link's side.
  - q: "Can I fix error 1003 by changing my password, factory resetting the switch, or updating Home Assistant Core?"
    a: >-
      No. The issue reporter already tried Third-Party Compatibility on and off in both apps, a letters-and-numbers-only TP-Link password, a factory reset and re-add in the Tapo app, a full Home Assistant restart, and adding the switch by IP; none of them worked on 1.4.0, because the AES handshake returns 1003 before any password is checked. Home Assistant Core does not carry a fix either: the tplink integration pins python-kasa[speedups]==0.13.0 in both 2026.12.0 and 2026.12.4, and #196813 was still open on 2026-12-31. The working path is the device side: update the HS200 to firmware 1.4.1 Build 261204 Rel.101613 or later, keep Third-Party Compatibility ON, and then reauthenticate or re-add. For working switches that still run an older KLAP firmware such as 1.1.4, Home Assistant's integration documentation suggests disabling automatic firmware updates so they stay that way.
sources:
  - title: "home-assistant/core issue #196813 — TP-Link: HS200 firmware 1.4.0 fails with TRANSPORT_UNKNOWN_CREDENTIALS_ERROR (1003) (opened 2026-12-05T12:26:39Z by maximcote11-creator; open; 18 comments; updated 2026-12-27T20:30:44Z; label integration: tplink; fetched 2026-12-31)"
    url: "https://github.com/home-assistant/core/issues/196813"
  - title: "home-assistant/core issue #157193 — Tapo P110 not supported after TPAP encryption update (Firmware 1.4.0) (opened 2025-11-24T18:39:30Z; open; 25 comments; updated 2026-12-22T00:29:47Z; fetched 2026-12-31)"
    url: "https://github.com/home-assistant/core/issues/157193"
  - title: "Home Assistant — TP-Link Smart Home integration documentation (Third-party compatibility: Tapo Lab > Third-Party Compatibility or Settings > Third-Party Compatibility; Subnets and discovery: add by IP with a static IP; Data updates: polled every 5 seconds; automatic firmware updates option; fetched 2026-12-31)"
    url: "https://www.home-assistant.io/integrations/tplink/"
  - title: "home-assistant/core — homeassistant/components/tplink/manifest.json at 2026.12.4 (requirements: python-kasa[speedups]==0.13.0, identical to 2026.12.0; fetched 2026-12-31)"
    url: "https://github.com/home-assistant/core/blob/2026.12.4/homeassistant/components/tplink/manifest.json"
draft: false
---

**Short answer:** On a **Kasa HS200 (US), hardware 5.26** that auto-updated to firmware **1.4.0 Build 260910 Rel.183540**, Home Assistant's built-in TP-Link Smart Home integration fails to authenticate with `TRANSPORT_UNKNOWN_CREDENTIALS_ERROR(1003)`. The firmware replaced KLAP with an AES/TPAP encryption scheme: the python-kasa probes posted in **home-assistant/core#196813** show the AES key-exchange handshake on `:80/app` returning `{"error_code": 1003}` **before any login payload is sent**, so the error is not about your password. The fix reported on 2026-12-27 is **firmware 1.4.1 Build 261204 Rel.101613 or later**, with **Third-Party Compatibility ON**, followed by reauthenticating the TP-Link Smart Home entry or adding the switch by IP address.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are on this page</strong> if you have a <strong>Kasa HS200(US)</strong> — including the 3-pack <code>HS200P3</code> — at hardware version <strong>5.26</strong> on firmware <strong>1.4.0 Build 260910 Rel.183540</strong> (installed by automatic update) and Home Assistant logs either <code>Unable to authenticate: Unable to complete handshake: &lt;ip&gt;: TRANSPORT_UNKNOWN_CREDENTIALS_ERROR(1003) (error_code=TRANSPORT_UNKNOWN_CREDENTIALS_ERROR)</code> with Third-Party Compatibility ON, or <code>Connection error: Device &lt;ip&gt; (SMART.KASASWITCH) uses unsupported encryption type TPAP, enabling third-party compatibility in the official app may help</code> with it OFF. The switch still works in the Kasa and Tapo apps and in Google Home. <strong>Not this problem:</strong> HS200s on older firmware such as <code>1.1.4</code>, or any HS200 still on KLAP, which keep working (one reporter had 22 of 27 HS200s unaffected); a switch on another subnet that simply is not discovered; and Tapo devices such as the P110 on TPAP firmware, which are tracked separately in #157193.</p>
</div>

**Verified against 2026-12-31:** Home Assistant core issue `#196813` (opened 2026-12-05T12:26:39Z by maximcote11-creator, **open**, 18 comments, updated 2026-12-27T20:30:44Z, label `integration: tplink`) and its comments by jbordat-jb, fammkmshop-create, DRallred, Veritas505, northwestsupra, hammmatk, pabohoney1, BrenTeck, HelloMihai and maximcote11-creator; issue `#157193` for Tapo P110 (opened 2025-11-24T18:39:30Z, **open**, 25 comments, updated 2026-12-22T00:29:47Z); the Home Assistant TP-Link Smart Home integration documentation; and `homeassistant/components/tplink/manifest.json` at tags `2026.12.0` and `2026.12.4` (both pin `python-kasa[speedups]==0.13.0`). The firmware probe output was collected with python-kasa `0.11.0.1` from a separate PC on the same LAN, and the reporter's own setup was Home Assistant OS on core-2026.12.0 (Supervisor 2026.12.0, Operating System 18.4).

## Which HS200 failure is yours?

One model, two error strings, one setting that swaps them. Read the exact line from the Home Assistant log and the firmware version in the Kasa or Tapo app before changing anything.

| What you see | Exact error / evidence | Firmware + setting | What to do |
| :--- | :--- | :--- | :--- |
| HS200(US) HW 5.26, firmware 1.4.0, **Third-Party Compatibility ON**; fails at setup or reauth | `Unable to authenticate: Unable to complete handshake: <ip>: TRANSPORT_UNKNOWN_CREDENTIALS_ERROR(1003) (error_code=TRANSPORT_UNKNOWN_CREDENTIALS_ERROR)` | **1.4.0 + ON** — the AES key-exchange handshake on `:80/app` returns `{"error_code": 1003}` before your password is sent | **Update the switch to firmware 1.4.1** in the Tapo or Kasa app, keep the toggle ON, then reauthenticate the entry or add the switch by IP (Steps 2–4). Passwords, factory reset and IP entry do not help on 1.4.0 |
| Same switch, firmware 1.4.0, **Third-Party Compatibility OFF** | `Connection error: Device <ip> (SMART.KASASWITCH) uses unsupported encryption type TPAP, enabling third-party compatibility in the official app may help` | **1.4.0 + OFF** — the toggle only changes the message: turning it on moves you to row 1 | This is the same firmware problem, not a toggle problem. Turn the toggle ON, then **update to 1.4.1** — one reporter watched the string swap when he toggled it on and off on the same switch |
| HS200 on older firmware such as `1.1.4`, or any HS200 still advertising KLAP | Discovery still shows KLAP; the switch works in Home Assistant as before (22 of one reporter's 27 HS200s) | **Pre-1.4.0 KLAP firmware** | Not affected. Home Assistant's documentation suggests disabling automatic firmware updates on older devices that do not require authentication, so a forced update cannot land |
| HS200(US) HW 5.26 on **firmware 1.4.1 Build 261204 Rel.101613**, Third-Party Compatibility ON | The `1003` line is gone after reauth or add-by-IP; on/off and automations work | **1.4.1 + ON** — confirmed by three reporters on 2026-12-27 | Reauthenticate the TP-Link Smart Home entry (or add the switch by IP with your TP-Link cloud username and password). One reporter confirmed it also works through the Apple HomeKit bridge |
| Switch is on the network but Home Assistant never finds it, or the entry keeps saying the host is unreachable | Automatic discovery finds nothing; entry points at a stale address | **Any firmware, different subnet** | The integration documentation says automatic discovery does not work across subnets: add the device by IP address and give it a static IP so the address does not change |
| A **Tapo P110** (or another Tapo) on TPAP firmware, not an HS200 | `Connection error: Unsupported device <ip> of type SMART.TAPOPLUG with encrypt_scheme EncryptionScheme(is_support_https=False, encrypt_type='TPAP', http_port=80, lv=2)` — #157193 | **Tapo TPAP firmware**, separate issue | Same TPAP wave, different device. Update that Tapo device too: a commenter on #157193 wrote on 2026-12-22 that firmware 1.4.1 fixed his connection. HS200 details stay in #196813 |

![Isometric illustration of a brushed silver console with four glass cylinders on a white plinth — two filled with glowing mint cubes and two capped in frosted amber — beside a small silver wall switch](/images/home-assistant-tp-link-hs200-1-4-0-error-1003-fix-1.jpg)

## Inside firmware 1.4.0: the handshake fails before your password is sent

The clearest evidence in #196813 is a set of probes posted on 2026-12-06 by **Veritas505**, who had **5 of 27 HS200(US)** switches break right after an automatic update to firmware 1.4.0 while the other 22, still on KLAP, kept working. All probes were run with **python-kasa 0.11.0.1** from a separate PC on the same LAN; the same reporter was running Home Assistant 2026.11.x with python-kasa 0.12.0.

**Raw discovery** (`kasa --target <ip> discover raw`) looked the same on all five affected switches:

```text
device_type: SMART.KASASWITCH
device_model: HS200(US)
mgt_encrypt_schm: {encrypt_type: AES, http_port: 80, is_support_https: false, lv: 2}
tpap_preferred: false
protocol_version: 1
factory_default: false
```

Before the update, the same switches advertised KLAP.

**Connection probe with no credentials** (`kasa --host <ip> --debug discover config`) showed where the connection actually stops:

```text
# KLAP v1/v2 over HTTP on :80 -> handshake1
#   gets an HTTP 200 with a plain "200 OK" HTML page: KLAP is no longer served

# SMART + AesTransport over HTTP on :80/app -> handshake request itself
#   returns {"error_code": 1003}

# HTTPS on :4433 and :443, and XOR on :9999
#   connection refused
```

Three consequences follow from that output:

1. **1003 is not about credentials.** The error comes back on the AES key-exchange request, before any login payload is sent, and it is identical with no credentials at all. The reporter's working password in the Kasa and Tapo apps is not the problem, and neither is anything stored on the Home Assistant side.
2. **Reauth, password changes and factory resets cannot fix it.** All of them only change what would be sent *after* the handshake, which never gets that far on 1.4.0. The issue reporter had already tried Third-Party Compatibility on and off in both apps, a letters-and-numbers-only password, a factory reset and re-add in the Tapo app, a full Home Assistant restart, and adding by IP address — none of them worked.
3. **The two error strings are the same failure seen from two sides of the toggle.** With Third-Party Compatibility off, the integration reports the scheme as `TPAP` and refuses: `uses unsupported encryption type TPAP`. With it on, the switch accepts the connection attempt and the AES handshake answers `{"error_code": 1003}`. One reporter toggled the setting on the same switch and watched the logged string change from one to the other, which confirms the toggle does not repair anything on 1.4.0.

Why the firmware breaks the handshake: the issue author linked it to the same TPAP encryption update as **#157193**, "Tapo P110 not supported after TPAP encryption update (Firmware 1.4.0)", opened 2025-11-24 and still open on 2026-12-31. That issue's reporter saw a Tapo P110 on firmware 1.4.0 Build 251020 Rel.161559 advertise `encrypt_type='TPAP'`; the HS200 1.4.0 raw discovery above still labels the scheme `AES` with `tpap_preferred: false`, but KLAP is gone and the AES handshake returns 1003. Home Assistant's tplink integration uses the bundled `python-kasa` (`python-kasa[speedups]==0.13.0` in both 2026.12.0 and 2026.12.4), and the issue author, on core-2026.12.0, reported that the bundled library does not support the new scheme yet.

![Isometric illustration of a silver wall switch and server tower on a white plinth with a glass pipe of mint cubes blocked at the switch by a frosted amber ring, an empty sealed glass tube branching off, a silver key and a magnifying glass in front](/images/home-assistant-tp-link-hs200-1-4-0-error-1003-fix-2.jpg)

## Fix the HS200 in five steps

### 1. Confirm the model, firmware, and which error you have

Read the firmware version in the Kasa or Tapo app device settings (this is where `1.4.0 Build 260910 Rel.183540` shows up). Then confirm from a machine on the same LAN what the switch is serving:

```text
# 1. Confirm what discovery reports: SMART.KASASWITCH, HS200(US), mgt_encrypt_schm
kasa --target <ip> discover raw

# 2. Probe the handshake without credentials: KLAP on :80 now returns plain
#    "200 OK" HTML, and the AES /app handshake returns {"error_code": 1003}
kasa --host <ip> --debug discover config
```

If command 2 ends at `{"error_code": 1003}` on the AES handshake, or the Home Assistant log contains `TRANSPORT_UNKNOWN_CREDENTIALS_ERROR(1003)` or `unsupported encryption type TPAP`, you are in rows 1–2 of the decision table and the rest of these steps apply. If `kasa --target <ip> discover raw` does not answer at all, the switch is on another subnet or blocked from your LAN — add it by IP with a static address as the integration documentation recommends, and check that your username is your TP-Link cloud username, which is your case-sensitive email address.

![Isometric illustration of a brushed silver diagnostic console with three glass cylinders — one amber, two mint — a magnifying glass over a small silver wall switch, a blank silver tablet and a wrench on a white plinth](/images/home-assistant-tp-link-hs200-1-4-0-error-1003-fix-3.jpg)

### 2. Update the switch firmware to 1.4.1 or later

Open the Tapo app (or the Kasa app) and check the firmware update for the HS200. The fixed version confirmed in #196813 on 2026-12-27 is:

```text
1.4.1 Build 261204 Rel.101613
```

- **maximcote11-creator** (2026-12-27): "fixed for me with firmware 1.4.1" — HS200 (US), hardware 5.26, previously 1.4.0 failing with error 1003, after updating the switch in the Tapo app.
- **HelloMihai** (2026-12-27): "1.4.1 fixed it... went into HA ... and reauthenticated with the tapo/kasa login... worked after even over the bridge to apple homekit".
- **DRallred** (2026-12-27): found the new firmware already installed when he got home, reauthenticated, and it worked.
- In #157193, **RocGod** wrote on 2026-12-22 that the 1.4.1 update fixed the Tapo connection too.

If 1.4.1 is not offered in your app, one path from the thread: **BrenTeck** (2026-12-14) emailed `support.usa@tp-link.com` with the model number, hardware version, firmware version and MAC address, and TP-Link updated the device from their end. He then blocked automatic updates on his devices where possible. The self-service path is the in-app update that the three 2026-12-27 reporters used.

### 3. Turn on Third-Party Compatibility

Home Assistant's TP-Link Smart Home documentation is explicit that some firmware versions require explicit activation of third-party integrations before they allow local access:

- **Tapo app:** Tapo Lab > Third-Party Compatibility
- **Kasa app:** Settings > Third-Party Compatibility

maximcote11-creator's working configuration was `Third-Party Compatibility: ON (Tapo app)`. Leave it ON after the firmware update — a switch left on 1.4.0 with the toggle OFF only swaps the error string, and keeping the toggle ON is part of the configuration that the 2026-12-27 reporters confirmed.

### 4. Reauthenticate the Home Assistant entry or add the switch by IP

Two ways that worked in the thread, both with the built-in **TP-Link Smart Home** integration (no custom component):

1. **Reauthenticate the existing entry.** Go to **Settings → Devices & services → TP-Link Smart Home**, open the entry's menu and choose **Reauthenticate**, then sign in with your TP-Link account. HelloMihai: "went into HA ... and reauthenticated with the tapo/kasa login... worked after even over the bridge to apple homekit". DRallred did the same and it worked.
2. **Add the switch by IP address.** maximcote11-creator: "After updating the switch in the Tapo app, I added it by IP address with my TP-Link account credentials, and it worked. On/off control and automations are working normally." The username is your TP-Link cloud username (your case-sensitive email); the documentation notes that a reported solution is making the first letter of that email upper-case.

If the entry was removed while the device was on 1.4.0, use the add-by-IP route. The documentation also says to remove any custom TP-Link/Tapo integrations that touch the same devices before troubleshooting.

![Isometric illustration of a silver wall switch receiving glowing mint cubes through a glass pipe from a small silver cloud, a blank silver slate slab beside it, and a silver toggle lever glowing mint on a white plinth](/images/home-assistant-tp-link-hs200-1-4-0-error-1003-fix-4.jpg)

### 5. Decide what to do about automatic firmware updates

Firmware 1.4.0 arrived by automatic update (Veritas505: each of the five affected switches "broke right after an auto-update to FW 1.4.0"), and on 1.4.1 automatic update is also what delivered the fix to DRallred. The integration documentation notes that the switch entity exposes configuration options including **automatic firmware updates**, and that for an older device that does not require authentication, you may consider disabling automatic firmware updates to keep it that way. That is the sensible split:

- **On 1.4.1 or later:** leave updates enabled so the next fix arrives on its own.
- **On a working older KLAP firmware (for example 1.1.4) and everything works:** consider turning automatic updates off in the Kasa/Tapo app, as the documentation suggests, so a forced 1.4.0-style update cannot land unattended.

## Rollback, prevention, and the support email path

There is no documented downgrade in the Kasa or Tapo app, so treat rollback as a support request rather than a menu. This is the realistic set of paths:

| Situation | What to do | What the thread actually shows |
| :--- | :--- | :--- |
| Stuck on firmware 1.4.0 and the app offers no 1.4.1 | Email **`support.usa@tp-link.com`** and include all four: **model number**, **hardware version** (5.26), **firmware version** (`1.4.0 Build 260910 Rel.183540`), and **MAC address** | BrenTeck (2026-12-14): "Giving them the model number, hardware version, firmware version and MAC address. They updated something their end and it all worked!" Relies on TP-Link's email team |
| You want to go back to the previous firmware | Ask through the same support address; do not expect an app downgrade | No downgrade path is described anywhere in #196813 or the integration docs; the fix is an upgrade to 1.4.1 |
| You have working HS200s on older firmware such as 1.1.4 and want to keep them that way | Disable automatic firmware updates on those units (the switch's automatic firmware update option, in the app or the entity configuration) | Home Assistant docs: for an older device that does not require authentication, "you may consider disabling automatic firmware updates to keep it that way." 22 of Veritas505's 27 HS200s stayed healthy on KLAP |
| You already updated to 1.4.1 and the entity still errors | Reauthenticate the entry (Step 4) or add by IP; verify Third-Party Compatibility is ON | All three 2026-12-27 reporters needed a reauth or a fresh add-by-IP after the firmware update — the firmware change alone did not refresh the stored credentials |
| A different TP-Link/Kasa/Tapo device fails with TPAP errors | Check that device's issue and firmware; do not apply HS200 steps blindly | #157193 tracks Tapo P110; RocGod reported 1.4.1 fixed it (2026-12-22). Different device, same TPAP wave |
| Before changing anything in Home Assistant | Take a backup: **Settings → System → Backups → Create backup** (or `ha backups new`) | The steps above only change one config entry and the switch firmware; a backup lets you restore the entry if you delete it while troubleshooting |

![Isometric illustration of a silver wall switch under a clear glass bell jar, a padlock on a short capped glass pipe, a silver arrow ring, a silver envelope tile and a glowing mint shield on a white plinth](/images/home-assistant-tp-link-hs200-1-4-0-error-1003-fix-5.jpg)

## Ten pitfalls that waste an evening

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Blaming your TP-Link password because the error says CREDENTIALS | "TRANSPORT_UNKNOWN_CREDENTIALS_ERROR — the password must be wrong" | The name is misleading here: the probe in #196813 gets `{"error_code": 1003}` on the AES key-exchange request before any login payload, identically with no credentials at all. Changing the password to letters and numbers only did not help the reporter |
| Toggling Third-Party Compatibility as the fix | Toggle OFF shows `unsupported encryption type TPAP`; toggle ON shows `TRANSPORT_UNKNOWN_CREDENTIALS_ERROR(1003)` | The toggle only changes which side of the handshake reports the failure. On 1.4.0 neither state authenticates; the toggle must be ON only after the 1.4.1 update |
| Factory reset and re-add in the Tapo app | "A clean setup will clear the bad state" | The issue reporter did exactly that on 1.4.0 and the handshake still returned 1003. The device firmware, not its pairing state, is what changed |
| Adding the switch by IP address while still on 1.4.0 | "Discovery is flaky, IP will bypass it" | Also tried by the reporter on 1.4.0, same 1003. Add-by-IP is what worked *after* 1.4.1, not instead of it |
| Restarting or downgrading Home Assistant | "HA updated around the same time, so HA broke it" | DRallred first noticed it around the 2026.11 upgrade but the affected switches were the ones on firmware 1.4.0; Veritas505 ran HA 2026.11.x with python-kasa 0.12.0 and the reporter ran core-2026.12.0, all with the same result. The trigger is the switch firmware |
| Reading `tpap_preferred: false` as "not TPAP, so innocent" | Raw discovery on 1.4.0 says `tpap_preferred: false` | The same discovery line shows `encrypt_type: AES`, KLAP is no longer served on `:80`, and the `TPAP` error string appears with the toggle off. The flag is not a clean bill of health for the new encryption scheme |
| Assuming 1.4.1 without Third-Party Compatibility is enough | "Updated firmware, still broken" or "forgot the toggle" | The reporter's working setup had Third-Party Compatibility ON in the Tapo app, and the docs say some firmware versions require explicit activation. Turn it on before reauthenticating |
| Treating reauth alone as the fix on 1.4.0 | Veritas505's EDIT 2026-12-21: "re-authenticate one of the devices and that fixed them all" | That EDIT does not say which firmware the switches were on or when the firmware changed — Veritas505 wrote he was "not sure how long it's actually been fixed". Use it as confirmation that reauth is the last step after a fix, not as proof that reauth repairs 1.4.0 |
| Expecting Home Assistant 2026.12 to fix it on the server side | "A core update will ship a new python-kasa" | `manifest.json` pins `python-kasa[speedups]==0.13.0` in both 2026.12.0 and 2026.12.4, and #196813 was still open on 2026-12-31. The reporters' working fix was the device firmware 1.4.1 |
| Assuming your HS200 is safe because only Tapo plugs were mentioned | "TPAP was a Tapo problem" | #196813 is the HS200(US) instance of the same TPAP encryption update and links directly to #157193. Check hardware 5.26 and firmware 1.4.0 in the app, not the model family's reputation |

## Verify the fix

| Check | Where / command | Pass condition |
| :--- | :--- | :--- |
| Switch is on the fixed firmware | Kasa or Tapo app device settings | `1.4.1 Build 261204 Rel.101613` or later, hardware 5.26, model HS200(US) |
| Third-Party Compatibility is ON | Tapo app: Tapo Lab > Third-Party Compatibility; Kasa app: Settings > Third-Party Compatibility | Toggle ON (the working setup reported by maximcote11-creator) |
| Discovery still identifies the switch | `kasa --target <ip> discover raw` | Reports `device_model: HS200(US)` and `device_type: SMART.KASASWITCH` |
| The handshake no longer returns 1003 | `kasa --host <ip> --debug discover config` | The AES `/app` handshake no longer answers `{"error_code": 1003}`; KLAP on `:80` is still gone, which is expected on 1.4.1 |
| Home Assistant entry authenticates | Settings → Devices & services → TP-Link Smart Home → Reauthenticate, or add by IP | No `TRANSPORT_UNKNOWN_CREDENTIALS_ERROR(1003)` and no `unsupported encryption type TPAP` in the log |
| The switch entity responds | Toggle the switch entity on and off in Home Assistant; run an automation | State changes immediately (the integration polls every 5 seconds locally, per the docs) and automations work — maximcote11-creator confirmed normal on/off and automations |
| Entry stays loaded | Wait a day, then reopen the integration page and the log | Entry remains loaded with no reauth repair and no repeating handshake error |

![Isometric illustration of a silver wall switch and server tower joined by an open glass pipe streaming glowing mint cubes through a slim mint ring, with a glowing mint shield and silver check mark beside the server](/images/home-assistant-tp-link-hs200-1-4-0-error-1003-fix-6.jpg)

## FAQ

**Why does a Kasa HS200 on firmware 1.4.0 fail in Home Assistant with TRANSPORT_UNKNOWN_CREDENTIALS_ERROR (1003)?**
Because firmware 1.4.0 Build 260910 Rel.183540 moved the HS200 off KLAP onto an AES/TPAP encryption scheme that the bundled python-kasa in Home Assistant cannot complete. In issue #196813, a python-kasa user probed five affected HS200(US) switches on hardware 5.26: the old KLAP handshake on HTTP port 80 now answers with a plain "200 OK" HTML page, and the SMART + AesTransport handshake on `http://<ip>/app` returns `{"error_code": 1003}` on the key-exchange request itself, before any login payload is sent and identically with no credentials at all. That is why the error names credentials even though your password is correct. With Third-Party Compatibility ON you get `Unable to authenticate: Unable to complete handshake: <ip>: TRANSPORT_UNKNOWN_CREDENTIALS_ERROR(1003)`; with it OFF you get `Connection error: Device <ip> (SMART.KASASWITCH) uses unsupported encryption type TPAP, enabling third-party compatibility in the official app may help`. Password changes, a factory reset, adding by IP and restarting Home Assistant do not fix it on 1.4.0 because the rejection happens before authentication.

**Does updating the HS200 to firmware 1.4.1 fix error 1003 in Home Assistant?**
Yes — three reporters confirmed it in #196813 on 2026-12-27. maximcote11-creator reported firmware 1.4.1 Build 261204 Rel.101613, hardware 5.26, Third-Party Compatibility ON in the Tapo app: after updating in the Tapo app, adding the switch by IP address with the TP-Link account credentials worked, with on/off control and automations normal. HelloMihai wrote "1.4.1 fixed it" after reauthenticating with the Tapo/Kasa login, working even over the Apple HomeKit bridge. DRallred found the new firmware already installed, reauthenticated, and it worked. Keep Third-Party Compatibility enabled in the Tapo app (Tapo Lab > Third-Party Compatibility) or Kasa app (Settings > Third-Party Compatibility) and then reauthenticate the TP-Link Smart Home entry or add the switch by IP. If 1.4.1 is not offered in your app yet, one reporter emailed support.usa@tp-link.com with the model number, hardware version, firmware version and MAC address and had the device updated from TP-Link's side.

**Can I fix error 1003 by changing my password, factory resetting the switch, or updating Home Assistant Core?**
No. The issue reporter already tried Third-Party Compatibility on and off in both apps, a letters-and-numbers-only TP-Link password, a factory reset and re-add in the Tapo app, a full Home Assistant restart, and adding the switch by IP; none of them worked on 1.4.0, because the AES handshake returns 1003 before any password is checked. Home Assistant Core does not carry a fix either: the tplink integration pins `python-kasa[speedups]==0.13.0` in both 2026.12.0 and 2026.12.4, and #196813 was still open on 2026-12-31. The working path is the device side: update the HS200 to firmware 1.4.1 Build 261204 Rel.101613 or later, keep Third-Party Compatibility ON, and then reauthenticate or re-add. For working switches that still run an older KLAP firmware such as 1.1.4, Home Assistant's integration documentation suggests disabling automatic firmware updates so they stay that way.

## Sources

- home-assistant/core issue #196813 — TP-Link: HS200 firmware 1.4.0 fails with TRANSPORT_UNKNOWN_CREDENTIALS_ERROR (1003) (opened 2026-12-05T12:26:39Z by maximcote11-creator; open; 18 comments; updated 2026-12-27T20:30:44Z; fetched 2026-12-31): https://github.com/home-assistant/core/issues/196813
- home-assistant/core issue #157193 — Tapo P110 not supported after TPAP encryption update (Firmware 1.4.0) (opened 2025-11-24T18:39:30Z; open; 25 comments; updated 2026-12-22T00:29:47Z; fetched 2026-12-31): https://github.com/home-assistant/core/issues/157193
- Home Assistant — TP-Link Smart Home integration documentation (Third-party compatibility: Tapo Lab > Third-Party Compatibility or Settings > Third-Party Compatibility; Subnets and discovery: add by IP with a static IP; Data updates: polled every 5 seconds; automatic firmware updates option; fetched 2026-12-31): https://www.home-assistant.io/integrations/tplink/
- home-assistant/core — `homeassistant/components/tplink/manifest.json` at 2026.12.4 (requirements: `python-kasa[speedups]==0.13.0`, identical to 2026.12.0; fetched 2026-12-31): https://github.com/home-assistant/core/blob/2026.12.4/homeassistant/components/tplink/manifest.json

## Related fixes

- [Home Assistant category](/categories/home-assistant/) — every Home Assistant troubleshooting post on this site.
- [Home Assistant Volvo Integration Reauth Loop: 12-Hour 400 vs 403 Token Refresh (#199268)](/blog/home-assistant-volvo-reauth-12-hour-400-bad-request-403-forbidden/) — another 2026.12 auth failure where the exact error string decides whether reauth or a new sign-in is the fix.
- [SmartThings "subscription required" & "API quota exceeded" in Home Assistant 2026.12](/blog/home-assistant-smartthings-subscription-required-api-quota-fix/) — another integration auth failure that looks like a credentials problem and is not.
- [Home Assistant 2026.12.3 Backup and Recorder Fixes: Subdir -shm SIGBUS, 8 GiB Decrypt, Lock Stuck](/blog/home-assistant-2026-12-3-backup-recorder-sigbus-8gb-decrypt-fix/) — what Core 2026.12.3 did change, and why a device firmware error 1003 is not on that list.
- [Home Assistant 2026.12.2 "Failed to parse METADATA file": What ha supervisor repair Actually Clears](/blog/home-assistant-2026-12-2-failed-to-parse-metadata-supervisor-repair/) — another 2026.12 failure where the repair card points at a different layer than the symptom suggests.
