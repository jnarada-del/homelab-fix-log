---
title: 'SmartThings "subscription required" & "API quota exceeded" in Home Assistant 2026.12: Fix & Local Options'
description: 'Home Assistant 2026.12 SmartThings fails with API Plan required, quota exceeded, or subscription required. Map each error to its cause, fix setup, or go local.'
pubDate: 2026-12-27
updatedDate: 2026-12-27
category: "Home Assistant"
tags:
  - home-assistant
  - smartthings
  - samsung
  - api-quota
  - local-control
testedVersion: "Home Assistant Core 2026.12.0 – 2026.12.3 (SmartThings API Developer Plan cutoff Dec 15, 2026)"
heroImage: "/images/home-assistant-smartthings-subscription-required-api-quota-fix.jpg"
heroImageAlt: "Isometric illustration of a brushed silver server tower on a white plinth sending glowing mint cubes through a glass pipe pinched shut by a frosted amber ring plug, while a lower glass pipe loops around it to a silver washing machine and a small air conditioner"
faq:
  - q: 'Why does Home Assistant 2026.12 say "SmartThings subscription required" or "SmartThings API Plan required"?'
    a: >-
      Both strings come from the SmartThings integration shipped in Home Assistant 2026.12 (homeassistant/components/smartthings, read at tag 2026.12.3), and both are triggered by an HTTP 403 from SmartThings, which pysmartthings 4.1.0 raises as SmartThingsForbiddenError. During setup, a 403 while Home Assistant lists or creates its own SmartThings app from your Personal Access Token, or reads your locations after Samsung sign-in, stops the flow with "SmartThings API Plan required. Please subscribe to a plan before setting up this integration and ensure your Personal Access token has 'application' scopes enabled." On an entry that is already set up, a 403 during device fetch or event subscription becomes a reauthentication failure, and the repair issue reads "SmartThings subscription required. Reconnect your SmartThings account to restore access." The usual cause is no active SmartThings API Developer Plan (required since 2026-12-15) or a PAT created without the Applications scopes. But open issue #197575 (26 comments as of 2026-12-27) shows a subscriber with an active Developer Plan and about 100 API calls a day getting the same string after a router reboot or a Home Assistant restart, so confirm your plan status and usage in the Developer Center before you assume the subscription is missing.
  - q: "Is SmartThings still free in Home Assistant 2026.12, and which countries can buy the Developer Plan?"
    a: >-
      For this integration, no. SmartThings says free API access ended on November 3, 2026, and from December 15, 2026 a paid plan is required for all Home Assistant users, including people in countries where the Developer Plan is not sold. For individual users the plan is the Developer Plan: $4.99/month in the US before tax, 100,000 total API calls per month, up to 10 installed apps (the SmartThings notice says up to 10 OAuth apps), near real-time events over SSE and webhooks, an API usage dashboard, and personal household locations only. At launch SmartThings listed the Developer Plan in the United States, Korea, Belgium, France, Germany, Italy, the Netherlands, Poland and the United Kingdom, with availability subject to change. The Business plan is usage-based, with volume tiers starting at 1 million API calls per month, and is not limited to specific countries subject to local laws. The SmartThings phone app, in-app routines and local Edge drivers stay free; only direct cloud API access is paid.
  - q: "Can I avoid the SmartThings subscription by downgrading Home Assistant or switching to LocalThings?"
    a: >-
      Downgrading Home Assistant does not work. The cutoff is on SmartThings' side: from December 15, 2026 it deactivated API keys and paused automated calls at the gateway level for API Access Apps without a paid plan, and it said the December 15 date applies to all Home Assistant users, including countries where the Developer Plan is unavailable. Running an older Core version or restoring a pre-2026.12 backup only brings back the old Home Assistant Link integration, which SmartThings now rejects. The local alternative depends on the device. LocalThings (mbillow/localthings, MIT, 2,168 stars on 2026-12-27) controls Samsung appliances such as washers, dryers, refrigerators and air conditioners over your LAN using OCF with CoAP over DTLS, and installs as a custom integration from the built-in Marketplace (Home Assistant 2026.11 and newer, formerly HACS) or by copying custom_components/localthings into your config folder. Samsung Tizen TVs and The Frame can run locally through SamsungTV Smart and Art Mode, and ducted or multi-split Samsung air conditioners have a community ESP32 plus RS-485 path on the F1/F2 bus (ESPhome Samsung HVAC Bus, NASA protocol). Each has limits: some appliances require a pre-shared key or a device token, older cloud-only Samsung Wi-Fi boards (68:3A:48:...) expose no local port, and none of these restore SmartThings-only features.
sources:
  - title: "Home Assistant — SmartThings integration documentation (Prerequisites, Migrating from the Home Assistant Link login, Reauthenticating, Troubleshooting: SmartThings API Plan required / SmartThings API quota exceeded / Setup fails after the API Access App credentials were regenerated; fetched 2026-12-27)"
    url: "https://www.home-assistant.io/integrations/smartthings/"
  - title: "SmartThings Community — Changes to the SmartThings integration for Home Assistant: what's happening and what you need to do (SmartThings, 2026-11-04; key dates Nov 4 / Dec 2 / Dec 15, migration steps, country availability and API metering watch-outs)"
    url: "https://community.smartthings.com/t/changes-to-the-smartthings-integration-for-home-assistant-what-s-happening-and-what-you-need-to-do/311942"
  - title: "SmartThings Blog — SmartThings API Additional Details for Developers and Business Partners (2026-10-30; free access through Nov 3, Nov 4 to Dec 15 window, Dec 15 gateway pause, Developer quota 100,000 calls/month and 10 active app installs, Business not country-limited)"
    url: "https://blog.smartthings.com/smartthings-updates/smartthings-api-additional-details-for-developers-and-business-partners/"
  - title: "SmartThings Developers — SmartThings API Plans (Developer $4.99/mo, 100,000 total API calls/month, up to 10 installed apps, personal household locations only; Business usage-based with volume tiers starting at 1M calls/month; fetched 2026-12-27)"
    url: "https://developer.smartthings.com/smartthingsapi"
  - title: "SmartThings Community — A New Enhanced SmartThings API Experience, page 15 (TapioX 2026-11-04 and SmartThings staff Andrew_Bartlett 2026-11-14: Developer Plan available in the United States, Korea, Belgium, France, Germany, Italy, the Netherlands, Poland and the United Kingdom)"
    url: "https://community.smartthings.com/t/a-new-enhanced-smartthings-api-experience/309947?page=15"
  - title: "home-assistant/core issue #197575 — SmartThings: integration loses authentication after internet outage or Home Assistant restart, reauth with \"SmartThings subscription required\" (opened 2026-12-09T19:50:57Z by MeisterEder-ux; open; 26 comments; updated 2026-12-23T02:39:29Z; assignee joostlek; no linked pull request)"
    url: "https://github.com/home-assistant/core/issues/197575"
  - title: "home-assistant/core issue #199316 — SmartThings: quota exceeded (402) keeps retrying every 10 min (opened 2026-12-21T11:34:18Z by Callumpy; open; 5 comments; updated 2026-12-26T16:53:43Z; Core 2026.12.3, pysmartthings 4.1.0)"
    url: "https://github.com/home-assistant/core/issues/199316"
  - title: "home-assistant/core issue #199351 — SmartThings PAT setup fails: authorize URL requests w:installedapps, SmartThings returns invalid_scope (opened 2026-12-21T16:28:49Z by dharvey8898; open; 3 comments; updated 2026-12-23T10:02:02Z; Core 2026.12.2)"
    url: "https://github.com/home-assistant/core/issues/199351"
  - title: "home-assistant/core — homeassistant/components/smartthings at tag 2026.12.3 (strings.json lines 8, 15, 1165-1166, 1177-1180; __init__.py lines 133-139, 185-190, 315-325; config_flow.py lines 122-155, 156-245, 248-262, 308-360; const.py line 35 REQUESTED_SCOPES; manifest.json pysmartthings==4.1.0)"
    url: "https://github.com/home-assistant/core/tree/2026.12.3/homeassistant/components/smartthings"
  - title: "pySmartThings/pysmartthings v4.1.0 — src/pysmartthings/smartthings.py (HTTP mapping lines 173-197: 402 Quota exceeded, 403 Forbidden, 429 Rate limit; create_subscription lines 510-548; _internal_subscribe lines 595-665 with \"SSE read timeout, closing connection and restarting\" at 633; subscribe loop lines 667-720) and const.py (SSE_READ_TIMEOUT = 120)"
    url: "https://github.com/pySmartThings/pysmartthings/blob/v4.1.0/src/pysmartthings/smartthings.py"
  - title: "Home Assistant 2026.12 release notes blog (2026-12-02; backward-incompatible change: new SmartThings setups require a PAT with the application scopes on an account with an active API plan, PR #191668)"
    url: "https://www.home-assistant.io/blog/2026/12/02/release-202612/"
  - title: "home-assistant/core releases — 2026.12.0 (published 2026-12-02T18:57:16Z), 2026.12.1 (2026-12-07T18:38:25Z), 2026.12.2 (2026-12-10T20:30:43Z), 2026.12.3 (2026-12-19T21:13:25Z)"
    url: "https://github.com/home-assistant/core/releases/tag/2026.12.3"
  - title: "Home Assistant 2026.12 full changelog (SmartThings entries including pysmartthings 4.1.0 bump #193130, stop the event stream before deleting its subscription #193516, PAT-based app provisioning #191668)"
    url: "https://www.home-assistant.io/changelogs/core-2026.12/"
  - title: "mbillow/localthings README (fetched 2026-12-27; MIT; 2,168 stars; install from HACS default list or copy custom_components/localthings; supported appliances; PSK and AC14K_M certificate options; TCP 8888 device tokens; keep appliances registered in SmartThings; energy counter note; OCF credential needed for TV support)"
    url: "https://github.com/mbillow/localthings"
  - title: "TheFab21/ha-samsungtv-smart README — SamsungTV Smart and Art Mode (Samsung Tizen TVs and The Frame; local IP Control JSON-RPC and TV quick-settings channel; installed via the Marketplace as a custom repository, HACS before 2026.11; fetched 2026-12-27)"
    url: "https://github.com/TheFab21/ha-samsungtv-smart"
  - title: "omerfaruk-aran/esphome_samsung_hvac_bus and Discussion #82 (ESPHome component for Samsung HVAC on the F1/F2 bus, NASA and NonNASA protocols; 2026-08-19 comment reports M5Stack ATOM Lite + ATOM RS-485 Base on a NASA multi-split, one ESP32 for four indoor units)"
    url: "https://github.com/omerfaruk-aran/esphome_samsung_hvac_bus/discussions/82"
  - title: "LionelDerBoven/samsung-hvac-local README (F1/F2 terminal block also carries mains voltage L/N, switch off the breaker; NASA protocol only)"
    url: "https://github.com/LionelDerBoven/samsung-hvac-local"
  - title: "Home Assistant 2026.2 release notes — Add-ons are now called Apps (renamed in 2026.2)"
    url: "https://www.home-assistant.io/blog/2026/02/04/release-20262"
  - title: "Home Assistant 2026.11 release notes — HACS becomes the built-in Marketplace under Settings > Marketplace (same catalog, hacs/default)"
    url: "https://www.home-assistant.io/blog/2026/11/04/release-202611/"
  - title: "Home Assistant Contributor docs — Create and share a repository (an app repository needs repository.yaml at the root) and Home Assistant docs — Installing and managing apps (Settings > Apps > Install app > menu > Repositories)"
    url: "https://contributors.home-assistant.io/apps/guides/repository/"
  - title: "Home Assistant Marketplace integration docs (the Marketplace replaces HACS from 2026.11 and reads the same catalog)"
    url: "https://www.home-assistant.io/integrations/marketplace/"
draft: false
---

**Short answer:** Since **December 15, 2026**, the SmartThings integration in Home Assistant **2026.12** requires a paid SmartThings API **Developer Plan** ($4.99/month in the US before tax, 100,000 API calls per month) and a **24-hour Personal Access Token** during setup. Three error strings look alike but are not the same problem: `SmartThings API Plan required` (an HTTP 403 at setup — no active plan, or a PAT created without the Applications scopes); `SmartThings API quota exceeded` (HTTP 402 — no plan or the monthly call limit is spent, and Home Assistant keeps retrying setup); and `SmartThings subscription required. Reconnect your SmartThings account to restore access.` (an HTTP 403 on an existing entry — usually a lapsed plan, but in open issue **#197575** subscribers with an active Developer Plan and about 100 calls a day get it after a router reboot or Home Assistant restart, and the only recovery reported so far is removing and re-adding the integration with a fresh PAT). **Downgrading Home Assistant cannot undo the cutoff**, because SmartThings paused calls for unpaid API Access Apps at its gateway; if you do not want the plan, LocalThings (appliances), SamsungTV Smart and Art Mode (TVs) and a community ESP32 + RS-485 ESPHome path (ducted AC) are the local options.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are on this page</strong> if you run Home Assistant Core <strong>2026.12.0 – 2026.12.3</strong> (the latest release on 2026-12-27) with the <code>smartthings</code> integration and one of these is true: setup stops with <code>SmartThings API Plan required…</code> or <code>SmartThings API quota exceeded…</code>; the SmartThings card sits under <strong>Attention required</strong> with an <strong>Authentication expired</strong> repair issue and the log says <code>Config entry '…' for smartthings integration could not authenticate: SmartThings subscription required. Reconnect your SmartThings account to restore access.</code>; you already pay for the Developer Plan and the error returns after a router reboot or a Home Assistant restart (issue #197575); or the Samsung sign-in after the PAT step ends at My Home Assistant with <code>error=invalid_scope&amp;error_description=w:installedapps</code> (issue #199351). <strong>Not this problem:</strong> the SmartThings phone app, in-app routines and local Edge drivers, which stay free; a TV you control locally with SamsungTV Smart and Art Mode; or an <code>Invalid Personal Access Token…</code> message on a brand-new setup (the token expired or was mistyped — generate a new 24-hour PAT and re-run setup). Firmware and device-capability gaps in the SmartThings app are also separate.</p>
</div>

**Verified against 2026-12-27:** Home Assistant Core releases `2026.12.0` (published 2026-12-02T18:57:16Z), `2026.12.1` (2026-12-07T18:38:25Z), `2026.12.2` (2026-12-10T20:30:43Z) and `2026.12.3` (2026-12-19T21:13:25Z, the latest release at the time of writing). Integration source read at tag `2026.12.3`: `homeassistant/components/smartthings/` (`manifest.json` pins `pysmartthings==4.1.0`; `strings.json`, `__init__.py`, `config_flow.py`, `const.py`). Library source read at `pysmartthings` tag `v4.1.0`: `src/pysmartthings/smartthings.py`, `const.py`. Issues read through the GitHub API: `#197575` (opened 2026-12-09T19:50:57Z by MeisterEder-ux, **open**, 26 comments, updated 2026-12-23T02:39:29Z, assignee joostlek, no linked pull request), `#199316` (opened 2026-12-21T11:34:18Z by Callumpy, **open**, 5 comments — 2 of them bot — updated 2026-12-26T16:53:43Z), `#199351` (opened 2026-12-21T16:28:49Z by dharvey8898, **open**, 3 comments — 2 bot — updated 2026-12-23T10:02:02Z). The newest `smartthings` commit on `dev` is `0c12a50d` (2026-12-21, description lighting, #196914); none touch authentication or quota handling. Official documentation read on 2026-12-27: the Home Assistant SmartThings page, the SmartThings community announcement of 2026-11-04, the SmartThings blog post of 2026-10-30 and the plan page. LocalThings, SamsungTV Smart and ESPHome Samsung HVAC Bus read from their READMEs on 2026-12-27.

## Which row is you?

Four strings, three HTTP codes, one very similar repair message. Read the exact error string first — the rows have different fixes, and only one of them is a bug you have to wait out.

| Symptom / error string | Actual cause | Account / plan status | What to do |
| :--- | :--- | :--- | :--- |
| Setup stops: `SmartThings API Plan required. Please subscribe to a plan before setting up this integration and ensure your Personal Access token has 'application' scopes enabled.` | HTTP **403** → `SmartThingsForbiddenError` raised while Home Assistant provisions its own SmartThings app from the PAT (`_provision_app()`: list apps, create app or regenerate OAuth) or while `get_locations()` runs after Samsung sign-in (`config_flow.py` lines 122–155, 248–262) | No active SmartThings API plan, **or** a PAT created without the Applications scopes (the flow requests `r:installedapps:*` and `w:installedapps:*` in addition to device, location, scene, rule and SSE scopes) | Confirm the Developer Plan is active in the Developer Center, generate a fresh 24-hour PAT with all **Applications** scopes (command 5), and run **Add Integration → SmartThings** again. If the plan is active and the PAT is new but you land on `invalid_scope`, see row 4 |
| Setup stops, entities fail, or a repair stays while Home Assistant keeps retrying: `SmartThings API quota exceeded. SmartThings requires an active API plan with remaining API usage quotas to access the SmartThings APIs. Visit the SmartThings Developer Center to manage your plans: https://developer.smartthings.com/console/service-integrations/manage-plans` | HTTP **402** → `SmartThingsQuotaExceededError` (pysmartthings `smartthings.py` line 178). `_quota_exceeded_not_ready()` (`__init__.py` lines 133–139) returns a retryable `ConfigEntryNotReady`; issue #199316 reports retries about every 10 minutes and says the quota did not reset for over 22 hours, with each retry costing another API call | No plan, **or** an active plan whose 100,000 calls/month are used up | Open Developer Center → Service Integrations dashboard and check usage and plan (command 4). If the quota is spent: wait for it to reset (Home Assistant's docs say it retries setup by itself — reload the entry if it still fails once quota is back), or change plan. Issue #199316's reporters disabled the integration by hand to stop the retry loop until quota returned |
| Repair issue **Authentication expired**; log: `Config entry '<location>' for smartthings integration could not authenticate: SmartThings subscription required. Reconnect your SmartThings account to restore access.` | HTTP **403** → `SmartThingsForbiddenError` → `ConfigEntryAuthFailed(translation_key="entitlement_required")` during device fetch (`__init__.py` lines 187–190) or subscription create/delete; or the SSE stream's reconnect is rejected and `_async_subscribe()` calls `entry.async_start_reauth_if_available()` (lines 315–325). SmartThings returns 403 when there is no active plan — **or**, per open issue #197575, after an internet interruption or Home Assistant restart even while a Developer Plan is paid and usage is about 100 calls/day | Normally **no active plan**. If the plan is active and the error appeared right after a router reboot, internet drop or HA restart, it is **#197575** | Check the plan and usage first (command 4). If the plan is active: select **Reconfigure → Reconnect with the existing app** (no new PAT needed). In #197575 that reconnect still produced the error and only deleting the entry and adding it again with a new PAT worked — for one to two days, until the next outage or restart. No upstream fix as of 2026-12-27 |
| After the PAT step and Samsung sign-in you are redirected to `https://my.home-assistant.io/redirect/oauth/?error=invalid_scope&error_description=w:installedapps&state=…`, My Home Assistant shows **Account linking rejected**, and the flow stays on the `auth` step | Open issue #199351: the authorize URL built by the 2026.12 flow asks for `REQUESTED_SCOPES` = base `SCOPES` + `r:installedapps:*` + `w:installedapps:*` (`const.py` line 35), and SmartThings refuses to grant `w:installedapps` to the per-user app the PAT just created | Plan active, PAT accepted, SmartThings app already created — the failure is at Samsung's consent screen, not billing | Known 2026.12 bug, open in #199351 with no linked pull request as of 2026-12-27 (`const.py` line 35 is unchanged in 2026.12.3). The reporter's workaround is opening the same authorize URL (same `state`, same `client_id`) with both `installedapps` scopes removed; treat that as an unofficial workaround. Otherwise wait for a fix, or use a local option in the meantime |
| An entry created in 2026.11 or earlier with the **Home Assistant Link / Home Assistant Cloud** login stops working after December 15 with quota or subscription errors, or **Reconfigure** asks for a PAT immediately | The old cloud login can no longer be configured in 2026.12, and an existing cloud entry keeps working only until it needs reauthentication; after the December 15 cutoff, unpaid API Access Apps are paused at SmartThings' gateway. A new flow for the same location aborts with `already_configured` while the old entry still exists | Old `auth_implementation: cloud` entry, no active paid plan | Generate a 24-hour PAT with the Applications scopes, **delete the old entry**, then add SmartThings again (device IDs are saved in automations and repopulate). Entity IDs can be restored from the deleted-entities registry, as the #199351 reporter notes |

![Isometric illustration of four glass vials on a brushed silver console on a white plinth: a frosted amber plug, glowing mint cubes, cracked amber cubes, and a silver card, with a small silver robot arm pointing at them](/images/home-assistant-smartthings-subscription-required-api-quota-fix-1.jpg)

## What changed on November 4, December 2 and December 15

The cutover was announced on 2026-11-04 and took effect in three steps. Everything below is from the SmartThings announcement, the SmartThings blog post of 2026-10-30, and the Home Assistant 2026.12 release notes.

| Date (2026) | What happened | What it means for Home Assistant |
| :--- | :--- | :--- |
| **November 3** | Last day of free SmartThings API access (SmartThings blog) | From the next day, API Access Apps need a plan to keep running after the transition window |
| **November 4** | SmartThings API **Developer** and **Business** plans released. Without a plan, app owners could no longer create new apps or edit existing ones; already-installed integrations kept working in the window | You could subscribe early, but Home Assistant 2026.11 and older still used the old integration |
| **December 2** | Home Assistant **2026.12.0** ships (GitHub release published 2026-12-02T18:57:16Z): new SmartThings integration. New setups can no longer use the Home Assistant Cloud (now Home Assistant Link) login; they need a PAT with the `application` scopes on an account with an active API plan, and Home Assistant uses it to create its own SmartThings app (PR #191668). The old integration can no longer be configured | Update, then remove the existing SmartThings integration and add it again with a 24-hour PAT before December 15 |
| **December 15** | Paid **Developer Plan required** for all Home Assistant users, including users in countries where the Developer Plan is not available. Without a paid plan, API keys are deactivated and automated calls are paused at the gateway level (SmartThings blog); the SmartThings notice says the current (old) integration will no longer work after this date | An old-style entry stops working; a 2026.12 entry with no plan hits the 402 quota error or the 403 plan/subscription error |
| **December 19** | Home Assistant **2026.12.3** published (2026-12-19T21:13:25Z) — the latest release as of 2026-12-27. The last SmartThings change on `dev` is #196914 (2026-12-21, light color modes) | Upgrading patch releases does not change #197575, #199316 or #199351 |

### Plan comparison: Developer vs Business vs the free part of SmartThings

| | API **Developer** plan | API **Business** plan | SmartThings app / local |
| :--- | :--- | :--- | :--- |
| Who it is for | Individual developers building apps or integrations for their own home | Companies delivering services to end users | Everyone |
| Price | **$4.99/month** in the US, tax not included; "plan details, pricing, and availability are subject to change" | Usage-based; volume tiers starting at 1,000,000 API calls/month; contact partners@smartthings.com | Free |
| API calls | **100,000 total API calls/month per account** | Tiered by volume | — |
| Apps / installs | Up to **10 installed apps** (up to 10 OAuth apps per account per the community notice) | Business terms | — |
| Events | Near real-time events via **SSE** and webhooks | SSE and webhooks | — |
| Locations | Personal household locations only (multi-location or multi-hub homes fit under one subscription if combined traffic stays within the quota) | Business | — |
| Countries at launch | **United States, Korea, Belgium, France, Germany, Italy, the Netherlands, Poland, the United Kingdom**; "availability may expand over time" (SmartThings staff, 2026-11-14) | Not limited to specific countries, subject to applicable laws | — |
| Support | Standard SmartThings Support, API usage dashboard | Support and onboarding assistance | — |

The SmartThings phone app and in-app routines remain free, as do local Edge drivers, profiles and hub integrations; what became paid is **direct OAuth cloud API access**, which is exactly what the Home Assistant integration uses (`"connectivity": ["cloud"]` in `manifest.json`). If you live outside the nine Developer Plan countries, the SmartThings notice is blunt: the December 15 date applies to you too, and the suggested contact is developer support. The Business plan is the only paid route that is not country-limited.

![Isometric illustration of a brushed silver pump on a white plinth with branching glass pipes through a frosted amber valve and a round amber gauge, and a thin glass loop carrying glowing mint cubes back into the pump](/images/home-assistant-smartthings-subscription-required-api-quota-fix-2.jpg)

## How the three strings map to Home Assistant code

Every message in the decision table is a template in `homeassistant/components/smartthings/strings.json` (tag 2026.12.3), and each one is selected by the HTTP status that `pysmartthings` 4.1.0 maps in `smartthings.py`:

```json
// homeassistant/components/smartthings/strings.json — 2026.12.3 (abridged)
"config": {
  "error": {
    "entitlement_required": "SmartThings API Plan required. Please subscribe to a plan before setting up this integration and ensure your Personal Access token has 'application' scopes enabled."
  },
  "abort": {
    "quota_exceeded": "SmartThings API quota exceeded. SmartThings requires an active API plan with remaining API usage quotas to access the SmartThings APIs. Visit the SmartThings Developer Center to manage your plans: {manage_plans_url}"
  }
},
"exceptions": {
  "entitlement_required": { "message": "SmartThings subscription required. Reconnect your SmartThings account to restore access." },
  "quota_exceeded":     { "message": "SmartThings API quota exceeded. SmartThings requires an active API plan with remaining API usage quotas to access the SmartThings APIs. Visit the SmartThings Developer Center to manage your plans: {manage_plans_url}" }
}
```

```python
# pysmartthings v4.1.0 src/pysmartthings/smartthings.py (lines 173-197)
if response.status == 401: raise SmartThingsAuthenticationFailedError("Authentication failed with SmartThings")
if response.status == 402: raise SmartThingsQuotaExceededError("Quota exceeded")
if response.status == 403: raise SmartThingsForbiddenError("Forbidden")
if response.status == 418: raise SmartThingsBlockedError("SmartThings has flagged this client as problematic")
if response.status == 429: raise SmartThingsRateLimitError("Rate limit exceeded")
```

Home Assistant turns those exceptions into three different behaviours (`homeassistant/components/smartthings/__init__.py`, 2026.12.3). A **402** is treated as temporary and retried; a **403** during setup is treated as an authentication failure that asks you to reauthenticate; a **403** while subscribing to the event stream starts a reauthentication flow:

```python
# __init__.py — _async_fetch_devices() lines 185-190
except SmartThingsQuotaExceededError as err:   # HTTP 402
    raise _quota_exceeded_not_ready() from err  # ConfigEntryNotReady -> HA retries on its own backoff
except SmartThingsForbiddenError as err:        # HTTP 403
    raise ConfigEntryAuthFailed(
        translation_domain=DOMAIN, translation_key="entitlement_required"
    ) from err

# __init__.py — _async_subscribe() lines 315-325
try:
    await client.subscribe(entry.data[CONF_LOCATION_ID], subscription)
except (SmartThingsForbiddenError, SmartThingsAuthenticationFailedError):
    entry.async_start_reauth_if_available(hass)
```

So `SmartThings subscription required. Reconnect your SmartThings account to restore access.` is **not** a separate "you have no subscription" check — it is the localized message for any `SmartThingsForbiddenError` (HTTP 403) in those places. That is why the same text can appear for three different situations: a lapsed plan, a plan that was never bought, or a SmartThings-side rejection after a reconnect as in #197575.

### Where the #197575 trail comes from

The opening report of #197575 has the full sequence, with the network outage at 03:42 and the reauthentication at 18:17 (times UTC+1):

```text
03:42:59 ERROR runner.py: failed to receive on socket: [Errno 104] Connection reset
03:44:12 WARNING smartthings: SSE read timeout, closing connection and restarting
...
18:17:32 Config entry 'Mein Zuhause' for smartthings integration could not authenticate:
SmartThings subscription required. Reconnect your SmartThings account to restore access
```

`pysmartthings` 4.1.0 reads the SSE stream line by line with a 120-second timeout (`SSE_READ_TIMEOUT = 120` in `const.py`). When nothing arrives for 120 s it logs `SSE read timeout, closing connection and restarting` and returns; the reconnect loop in `subscribe()` (`smartthings.py` lines 667–720) then deletes the dead subscription and creates a new one with `POST v1/sse/subscriptions` (`create_subscription()`, lines 510–548). If that call returns **403**, `SmartThingsForbiddenError` is re-raised out of `client.subscribe()`, and Home Assistant's `_async_subscribe()` catches it and calls `entry.async_start_reauth_if_available(hass)` — which becomes the "Authentication expired" repair issue in the report. On a Home Assistant restart, `async_setup_entry()` runs `_async_replace_subscription()` (delete the old subscription ID from the config entry, then create a new one); a 403 there becomes `ConfigEntryAuthFailed` with the same message.

What the thread does **not** establish is why SmartThings answers 403 to a paying Developer Plan account in this path. MeisterEder-ux reports an active Developer Plan (4.99 EUR/month, active since early December), about 100 API calls per day and 517 calls in total, two Samsung air conditioners as climate entities, Home Assistant OS with Core 2026.12.1, Supervisor 2026.12.0 and OS 18.5. The error also appeared directly while reconnecting and re-adding, and every recovery needed the integration to be removed and added again with a new PAT, which then held for one to two days until the next outage or restart. Three other users (`Maz0nSwe`, `Snak3-J`, `assen425-coder`, 2026-12-17) added "same issue". No maintainer has posted a root cause or a fix in the thread, and no pull request is linked to #197575 as of 2026-12-27.

### The two other 2026.12 SmartThings bugs in the same thread

- **#199316 — 402 retry loop.** `Callumpy` (2026-12-21, Core 2026.12.3, pysmartthings 4.1.0) reports that a 402 raises a plain `ConfigEntryNotReady`, so Home Assistant retries on its normal backoff, up to about every 10 minutes; the quota did not reset for over 22 hours and each retry is another API call. The issue notes `SmartThingsRateLimitError` (HTTP 429) is not caught in `_async_fetch_devices()` either. `MrApplejuice` (2026-12-25) and `bxm156` (2026-12-26) confirmed they were hanging on the same issue and had disabled the integration to stop it. The code matches the report: `_quota_exceeded_not_ready()` returns `ConfigEntryNotReady` with no `retry_after`, and `_async_fetch_devices()` has no `except SmartThingsRateLimitError`.
- **#199351 — `invalid_scope` at Samsung sign-in.** `dharvey8898` (2026-12-21, Core 2026.12.2) reports that the PAT step succeeds and the per-user SmartThings app is created, but Samsung sign-in redirects to My Home Assistant with `error=invalid_scope&error_description=w:installedapps`. The flow asks for `REQUESTED_SCOPES = [*SCOPES, "r:installedapps:*", "w:installedapps:*"]` (`const.py` line 35) and SmartThings refuses to grant `w:installedapps` to the provisioned app. The reporter's workaround is to open the same authorize URL (same `state`, same `client_id`) with both `installedapps` scopes removed; `async_oauth_create_entry()` only requires the granted scopes to cover the base `SCOPES`, which does not include `installedapps`. The only other comment (`mattcharlton`, 2026-12-23) is a suggestion to check the paid plan, not a fix. The scope list is unchanged in 2026.12.3.

## Diagnose in six commands

Commands 1–3 need a shell on Home Assistant OS or Supervised (the **Terminal** app or SSH). Commands 4–6 are in the browser. Never paste a PAT, access token or client secret into a terminal, an issue or a forum post.

```bash
# 1. Confirm the Core version — 2026.12.x is where the PAT-based flow and the new error strings live.
ha core info | grep -iE '^\s*(version|version_latest):'
# Expected on 2026-12-27: version: 2026.12.3
```

```bash
# 2. Pull the exact SmartThings lines out of the Core log and classify them.
ha core logs | grep -iE 'smartthings|subscription required|API Plan required|API quota exceeded|SSE read timeout|Connection reset|invalid_scope' | tail -60
# Same lines without the CLI, if you have file access:
# grep -iE 'smartthings|subscription required|API Plan required|API quota exceeded|SSE read timeout|Connection reset' /config/home-assistant.log | tail -60
```

Read the output against the decision table: `API Plan required` → row 1; `API quota exceeded` → row 2; `subscription required` on an existing entry → row 3 (and check whether it starts right after a `Connection reset` and an `SSE read timeout` — that is the #197575 signature); `invalid_scope` → row 4.

```bash
# 3. Check which login your config entry uses — without printing any token values.
python3 - <<'PY'
import json
data = json.load(open('/config/.storage/core.config_entries'))['data']['entries']
for e in data:
    if e.get('domain') == 'smartthings':
        d = e.get('data', {})
        print(e['entry_id'], '|', e.get('title'), '| auth_implementation =', d.get('auth_implementation'),
              '| version', e.get('version'), e.get('minor_version'),
              '| keys:', sorted(d.keys()))
PY
# Old Home Assistant Link entry: auth_implementation = cloud
# 2026.12 entry: auth_implementation = smartthings_<app_id>, plus location_id and (when connected) subscription_id
```

```text
# 4. Check the plan and the monthly call count (browser, signed in with the same Samsung account).
#    Plans:      https://developer.smartthings.com/console/service-integrations/manage-plans
#    Usage:      Developer Center Console -> Service Integrations dashboard (API usage dashboard)
#    Pass:       an active Developer plan; calls well under 100,000 for the month; at most 10 installed apps.
```

```text
# 5. Generate a fresh PAT — only when setup or reauth asks for one.
#    https://account.smartthings.com/tokens  ->  Generate new token  ->  name it "Home Assistant"
#    ->  Authorized Scopes: select ALL Applications scopes  ->  Generate token  ->  copy it at once.
#    The token is shown once and expires after 24 hours, so paste it into the HA prompt right away.
#    Home Assistant only uses it during setup to create its own SmartThings app on your account.
```

```text
# 6. Reload or restart after a change.
#    Settings > Devices & services > SmartThings > three-dot menu > Reload  (after quota returns or after reauth)
#    Or from the CLI:  ha core restart
#    Reloading does not fix a 402 that is still out of quota or a 403 from SmartThings; check commands 2 and 4 first.
```

![Isometric illustration of a brushed silver terminal block of stacked glass trays holding many small mint and amber capsules on a white plinth, with a large round magnifying lens above and fine silver probes touching the trays](/images/home-assistant-smartthings-subscription-required-api-quota-fix-3.jpg)

## Fix path A: keep the plan and re-provision cleanly

Do these in order. Steps 1–2 are the choice between reauthenticating an existing 2026.12 entry and rebuilding it; steps 3–4 are the same either way.

1. **Confirm the Developer Plan is active.** Subscribe or check it at `https://developer.smartthings.com/console/service-integrations/manage-plans` with the same Samsung account your SmartThings location belongs to. If your country is not one of the nine listed above, the Developer Plan page will not sell you one; the SmartThings notice directs those users to developer support, and the December 15 cutoff still applies.
2. **Pick reauth or rebuild.**
   - **Existing 2026.12 entry that only says "Authentication expired":** open **Settings → Devices & services**, find SmartThings under **Attention required**, select **Reconfigure**. If Home Assistant already created its own app, you get two choices: **Reconnect with the existing app** (sign in to SmartThings again — no new PAT) or **Create a new app** (enter a new PAT and Home Assistant replaces the app). Choose the second if the app was deleted in SmartThings or reconnecting does not work. Select the **same location** you originally set up.
   - **Entry from the old Home Assistant Link / Cloud login, or a setup that never finished:** the SmartThings announcement recommends removing the existing SmartThings integration and adding it again. In **Settings → Devices & services → SmartThings → three-dot menu → Delete**, confirm. When Home Assistant asks about application credentials, choose **Remove** (or keep them only if you know they are still valid). Your automations survive: they store device IDs, which repopulate when the integration is added again. If a new setup aborts with `already_configured`, the old entry for the same location is still there — delete it first (#199351).
3. **Create the 24-hour PAT.** Go to `https://account.smartthings.com/tokens`, sign in, choose **Generate new token**, name it `Home Assistant`, and under **Authorized Scopes** select **all Applications scopes**. Select **Generate token** and copy it immediately — it is shown once and expires after 24 hours. If setup fails with `Invalid Personal Access Token…`, the token expired or was mistyped; generate a new one.
4. **Add the integration.** **Settings → Devices & services → Add Integration → SmartThings** (or accept auto-discovery), paste the PAT, and let Home Assistant create its own SmartThings app named **Home Assistant** (the app name starts with `homeassistant.` in the source). Sign in to SmartThings when asked and select the same location. Home Assistant then fetches rooms, devices, status and scenes and opens the SSE subscription.
5. **If Samsung sign-in ends with `error=invalid_scope&error_description=w:installedapps`** and **Account linking rejected**, that is #199351, not a billing error. The reporter's workaround is to open the same authorize URL with the same `state` and `client_id`, removing both `installedapps` scopes; it is not an official procedure. Otherwise wait for a Home Assistant release that changes `REQUESTED_SCOPES` (unchanged in 2026.12.3).
6. **Verify, then watch for #197575.** Check the checklist at the end of this post. If the entry came up clean and later returns to **Attention expired** with `SSE read timeout` → `subscription required` right after a router reboot or restart, you are in the open #197575 bug: try Reconfigure → Reconnect with the existing app; if that fails as in the report, the only recovery reported is deleting the entry and adding it again with a new PAT, which lasted one to two days. Nothing in 2026.12.3 fixes it as of 2026-12-27.
7. **If the quota error is the one you have (row 2),** stop the retry loop first: disable the SmartThings integration in **Settings → Devices & services** (the two #199316 users did this) until the quota resets or you change plan. After quota is available again, re-enable or reload the entry; the Home Assistant docs say Home Assistant retries setup by itself, and to reload it if it still does not load once quota is back.

![Isometric illustration of a brushed silver turnstile gate on a white plinth with a silver hand inserting a token card, a large glass hourglass filled with glowing mint sand beside it, and a frosted amber ring on the floor](/images/home-assistant-smartthings-subscription-required-api-quota-fix-4.jpg)

## Rollback is not a fix: why downgrading Core fails

It is tempting to roll back to Home Assistant 2026.11 (or an earlier Core), where SmartThings still used the Home Assistant Cloud/Link login and needed no PAT. That does not bring the integration back:

- **The cutoff is server-side.** SmartThings' blog post says that from December 15, 2026, if an API Access App owner has not selected a paid plan, "active API keys will be deactivated, and automated calls made by those applications and downstream users of those applications will be paused at the gateway level." The dates "apply to all API Access Apps, including those owned by developers in countries where the Developer Plan is not available."
- **The old integration is gone for new setups.** Home Assistant 2026.12's backward-incompatible changes state that new SmartThings setups can no longer use the Home Assistant Cloud login and must create a PAT on an account with an active API plan; existing cloud entries are moved to this setup the next time they are reauthenticated. The SmartThings announcement adds that the current integration "will no longer work" with SmartThings after December 15.
- **A restored backup only restores the old rejection.** Bringing back a pre-2026.12 `.storage` or snapshot restores the old cloud entry; SmartThings still refuses its calls. It is not a bypass, and it also rolls back every other fix you took since the backup.

What you can legitimately roll back is a local misconfiguration: if a setup fails after you regenerated the API Access App's client ID and secret in SmartThings, the credential Home Assistant stored for that app is no longer valid. The documented fix is **Settings → Devices & services → three-dot menu → Application credentials → delete the SmartThings credential** (Home Assistant-created ones are named `Created <date and time>`) and set the integration up again — not a Core downgrade.

## Local options without the SmartThings cloud

If you will not pay for the plan, or you live where the Developer Plan is not sold, the local paths below cover different device families. They are maintained by the community unless noted; none of them restores SmartThings-only cloud features (SmartThings scenes, some appliance remote-start features, cloud-dependent energy counters on some boards).

| Option | What it covers | How it talks | Install | Main limits |
| :--- | :--- | :--- | :--- | :--- |
| **LocalThings** (`mbillow/localthings`, MIT, 2,168 stars on 2026-12-27) | Samsung **appliances** that expose a local interface: air conditioners (including multi-unit), air dresser, air monitor, air purifier, cooktop (some read-only), dehumidifier, dishwasher, dryer, EHS heat pump, microwave, oven, range and hood, refrigerator / kimchi refrigerator / wine cellar, robot vacuum (early support), soundbar, vacuum clean station, washer and washer-dryer, water purifier. Samsung TV support exists but "an existing OCF credential is required; most owners cannot acquire one yet" | Local network, OCF resources (`/oic/res`, `/oic/d`) with **CoAP over DTLS** and an X.509 client certificate; push via CoAP Observe, otherwise polls every 30 seconds; "after setup, LocalThings never contacts Samsung's servers" (the first appliance added contacts Samsung once to read a public identifier, with no account or login) | Home Assistant 2026.11+: **Settings → Marketplace** (the built-in successor to HACS) → Integrations → search **LocalThings** → Install. Home Assistant 2026.10 or older: HACS → Integrations → search LocalThings → Download. No HACS: copy `custom_components/localthings/` into your config's `custom_components/` folder and restart. Then **Settings → Devices & services → Add Integration → LocalThings** and enter the appliance's IP address | Some appliances refuse the automatic certificate and want a **pre-shared key** that LocalThings "can't obtain for you" (the `system-ac` AC Wi-Fi Kit is the report in #197575) or the public `AC14K_M` CA certificate; appliances from about 2018–2022 on TCP 8888 (e.g. WW6500 / WW9000HE washers, TP6X air conditioners) ask for a **device token**; older Samsung Wi-Fi boards (`68:3A:48:…`) are **cloud-only** — an outbound connection with no local listening port, per a #197575 comment; a Family Hub fridge was reported to require a token; keep appliances registered in SmartThings or they reset Wi-Fi settings; appliances accept one connection at a time; some washers/dryers stop counting energy while offline (DA_WM_TP2_20_COMMON board, e.g. WW80T654ALX, DV80T6220LX) |
| **SamsungTV Smart and Art Mode** (`TheFab21/ha-samsungtv-smart`, maintained fork of `ollo69/ha-samsungtv-smart`) | Samsung **Tizen TVs** and **The Frame**: media player, volume, mute, input, sound mode, channel, casting, Wake-on-LAN, remote keys, app launcher, on-screen notifications, picture mode; on a Frame: Art Mode artwork upload, mattes, slideshow, brightness and colour temperature | Local WebSocket plus Samsung's local **IP Control** (JSON-RPC) and the TV's quick-settings channel; SmartThings/OAuth2 remains optional | Installed through the **Marketplace as a custom repository** (it is not in the default catalog), including 2026.12; HACS on 2026.10 or older. Requires Home Assistant 2025.6.0 or newer | TVs only — it does not cover fridges, washers or air conditioners. With IP Control alongside, a Frame "works day to day without SmartThings" per the maintainer; the TV's OCF credential (needed by LocalThings' TV support) is a different thing and most owners cannot obtain it |
| **ESPHome Samsung HVAC Bus** (`omerfaruk-aran/esphome_samsung_hvac_bus`) — *community-discussed hardware path, verify wiring* | Samsung **HVAC** units that talk on the **F1/F2 bus** (also called R1/R2), including ducted and multi-split systems. **NASA** protocol for newer models, **NonNASA** for older ones | An **ESP32 + RS-485 transceiver** tapped into the F1/F2 bus (typically 9600 baud, even parity) running an ESPHome external component; Home Assistant talks to the ESP32 through the ESPHome integration | Hardware build: flash the component with ESPHome, then add the ESP32 in Home Assistant. No paid plan and no cloud account | DIY hardware, not an official Samsung or Home Assistant integration. The terminal block also carries mains voltage (L/N) on some units — switch off the breaker before working on it (per the samsung-hvac-local README); RS-485 polarity matters and wrong wiring can raise errors on existing controllers (per that README), and one Discussion #82 commenter saw C1.01 bus communication errors on the indoor units until addresses were set in the ESPHome configuration; ducted units may have no swing louvres or humidity sensor, so some entities stay dead. The #197575 commenter who proposed it for two AC071RNMDKG ducted units asked about parallel wiring with a Wi-Fi kit and wall controllers; a 2026-08-19 report in Discussion #82 says one ESP32 on a M5Stack ATOM Lite + ATOM RS-485 Base worked with a NASA multi-split of four indoor units, and other 2026 comments report NASA success on ducted ACs. Treat all of it as community evidence, not a supported procedure |

### The "not a valid app repository" trap when installing LocalThings

In the #197575 thread, `imwildemike` tried to install LocalThings and got:

```text
https://github.com/mbillow/localthings.git is not a valid app repository
```

`antoweb` suggested dropping the `.git` suffix, and `imwildemike` replied on 2026-12-23 that the same message appeared without it. The suffix is not the problem; the dialog is. That message comes from the **app store's repository** dialog — **Settings → Apps → Install app → three-dot menu → Repositories → Add** (Home Assistant renamed add-ons to **Apps** in 2026.2). To accept a custom app repository, the Supervisor requires a `repository.yaml` at the root of the repository; a repository without one is rejected with exactly "is not a valid app repository". LocalThings is a **custom integration** (`custom_components/localthings/`), has no `repository.yaml`, and therefore can never be added there, with or without `.git`.

The correct install path for LocalThings, from its README, adjusted for the 2026.11+ menu names:

1. Home Assistant **2026.11 or newer**: **Settings → Marketplace**. HACS became the built-in Marketplace in 2026.11 and reads the same catalog (`hacs/default`) LocalThings says it is in, so no custom repository is needed. Search **LocalThings** under Integrations and install it.
2. Home Assistant **2026.10 or older**: **HACS → Integrations → search LocalThings → Download**.
3. Without either: copy `custom_components/localthings/` into the `custom_components/` folder of your Home Assistant configuration and restart Home Assistant.
4. **Settings → Devices & services → Add Integration → LocalThings**, enter the appliance's IP address, and let LocalThings read its type and model. For the first appliance it contacts Samsung's servers once for a public identifier — no account, no login.

A few points from the README that belong in your decision, not in a surprise later: appliances from about 2022 onward usually work, with some earlier washers, air conditioners and wall ovens on the older TCP 8888 interface; about half of Samsung appliances report a Wi-Fi MAC address, so DHCP discovery follows their IP changes only for those (others need **Reconfigure** with the new IP); and if the same appliance shows up as a duplicate or empty subdevice, untick that slot under **Configure → Subdevices**. Keep the appliance registered in SmartThings: if you remove it from SmartThings, it resets its network settings the next time it reaches Samsung's servers and drops off Wi-Fi until it is set up in the app again — even if you block its internet access most of the time.

![Isometric illustration of three white plinths side by side: a silver washing machine linked by a glowing mint glass loop to a small router, a slim silver TV with a mint glow around its frame, and a small mint circuit board wired to a silver ducted air conditioner](/images/home-assistant-smartthings-subscription-required-api-quota-fix-5.jpg)

## Ten pitfalls that waste an evening

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Reading `SmartThings subscription required` as proof the plan is missing | "It says subscription required, so my Developer Plan must not be active" | The string is the translation for **any** HTTP 403 at device fetch, subscription create or SSE reconnect. In #197575 a paying subscriber with about 100 calls/day gets it after a router reboot or HA restart. Check the plan and usage before assuming anything |
| Downgrading Core or restoring a pre-2026.12 backup to get the old integration | "2026.11 worked without a plan, so I'll go back" | SmartThings deactivated unpaid API Access App keys and paused calls at its gateway on December 15, including for countries without the Developer Plan. An old version or backup only restores a cloud entry that is now rejected |
| Reusing a PAT from the first attempt | Setup fails with `Invalid Personal Access Token…` | PATs expire after **24 hours** and are shown once. Home Assistant uses the PAT only during setup. Generate a new one right before you paste it |
| Creating the PAT without all **Applications** scopes | Setup stops with `SmartThings API Plan required…` even though you just paid | The same message covers "no plan" and "bad PAT scopes", and the flow additionally requests `r:installedapps:*` and `w:installedapps:*`. Select all Applications scopes at token creation |
| Starting a new setup while the old cloud entry still exists | The flow aborts with `already_configured` and nothing happens | The unique ID is the SmartThings `location_id`; an old Home Assistant Link entry for the same location blocks the new one (#199351 reporter hit this). Delete the old entry first, then add the integration |
| Leaving Home Assistant to retry a 402 quota error | Logs keep showing `quota exceeded` every few minutes; quota never recovers | Issue #199316: 402 returns a retryable `ConfigEntryNotReady`, retries ran about every 10 minutes, the quota did not reset for over 22 hours, and each retry is another call. Disable the integration until quota is back or you change plan; reload it afterwards |
| Treating `invalid_scope w:installedapps` as a billing problem | "Account linking rejected, so my plan isn't active" | The PAT step already succeeded and the SmartThings app was created. This is #199351 — the flow's `REQUESTED_SCOPES` asks for a scope SmartThings refuses. Check `const.py` line 35 on your version; 2026.12.3 still has it |
| Regenerating the API Access App's client ID and secret in SmartThings | Sign-in loops or setup fails after you changed the app in the console | Home Assistant's stored application credential for that app is now invalid. Delete the `Created …` SmartThings credential under **Application credentials** and set the integration up again (official docs) |
| Adding LocalThings as an app repository in **Settings → Apps** | `https://github.com/mbillow/localthings.git is not a valid app repository` | That dialog only accepts app repositories with a `repository.yaml` at the root. LocalThings is a custom integration: use **Settings → Marketplace** (2026.11+), HACS (2026.10 and older) or copy `custom_components/localthings/`. Dropping `.git` does not change the error |
| Removing the appliance from SmartThings after moving to LocalThings | It works, then the appliance drops off Wi-Fi after a while | LocalThings' README: removing an appliance from SmartThings makes it reset its network settings the next time it reaches Samsung's servers, even if its internet access is blocked most of the time. Keep it registered. Also check the hardware: older boards (`68:3A:48:…`) have no local port at all, and some appliances want a PSK or device token |

## Verify the fix

| Check | Command / where | Pass condition |
| :--- | :--- | :--- |
| Core version is known | `ha core info \| grep -iE '^\s*(version\|version_latest):'` (command 1) | `version: 2026.12.x` (2026.12.3 is latest on 2026-12-27) |
| No new plan or entitlement errors after reauth | `ha core logs \| grep -icE 'subscription required\|API Plan required'` (command 2) | Count stays flat after the fix; if lines continue, check whether they follow a reboot or restart — that is the #197575 signature |
| No new quota errors | `ha core logs \| grep -ic 'API quota exceeded'` | Count stays flat; if not, check the Developer Center usage against 100,000/month |
| Config entry is no longer the old cloud login | `.storage/core.config_entries` script (command 3) | `auth_implementation = smartthings_<app_id>`, not `cloud`; `location_id` present; `subscription_id` present once connected |
| Plan is active and inside quota | Developer Center → Service Integrations → manage plans and API usage dashboard | Active Developer plan; monthly calls well below 100,000; installed apps at most 10 |
| Home Assistant's own SmartThings app exists | Developer Center / SmartThings app: an app named **Home Assistant** (app name `homeassistant.…`) | One app for this integration; its ID matches the suffix of `auth_implementation` |
| Devices and automations respond | Toggle a switch or change a setpoint in Home Assistant; watch the log | State changes arrive over SSE without errors; automations trigger on the existing device IDs |
| Repairs stay clean after a restart | `ha core restart`, then **Settings → System → Repairs** and command 2 | No SmartThings authentication repair reappears; if it does right after a restart, you are on #197575 — report it there |
| LocalThings (if that is your path) | **Settings → Devices & services → LocalThings**: toggle a control, then check again after a Home Assistant restart | Entity state follows the appliance on the LAN; LocalThings makes no calls to Samsung after the first-appliance identifier read |

![Isometric illustration of a brushed silver server tower on a white plinth inside a closed glass loop of glowing mint cubes connected to a small silver washing machine and air conditioner, with a mint check shield badge, a broken amber ring on the floor, and a tall glass gauge pillar filled with mint glow](/images/home-assistant-smartthings-subscription-required-api-quota-fix-6.jpg)

## FAQ

**Why does Home Assistant 2026.12 say "SmartThings subscription required" or "SmartThings API Plan required"?**
Both strings come from the SmartThings integration shipped in Home Assistant 2026.12 (`homeassistant/components/smartthings`, read at tag 2026.12.3), and both are triggered by an HTTP 403 from SmartThings, which `pysmartthings` 4.1.0 raises as `SmartThingsForbiddenError`. During setup, a 403 while Home Assistant lists or creates its own SmartThings app from your Personal Access Token, or reads your locations after Samsung sign-in, stops the flow with `SmartThings API Plan required. Please subscribe to a plan before setting up this integration and ensure your Personal Access token has 'application' scopes enabled.` On an entry that is already set up, a 403 during device fetch or event subscription becomes a reauthentication failure, and the repair issue reads `SmartThings subscription required. Reconnect your SmartThings account to restore access.` The usual cause is no active SmartThings API Developer Plan (required since 2026-12-15) or a PAT created without the Applications scopes. But open issue #197575 (26 comments as of 2026-12-27) shows a subscriber with an active Developer Plan and about 100 API calls a day getting the same string after a router reboot or a Home Assistant restart, so confirm your plan status and usage in the Developer Center before you assume the subscription is missing.

**Is SmartThings still free in Home Assistant 2026.12, and which countries can buy the Developer Plan?**
For this integration, no. SmartThings says free API access ended on November 3, 2026, and from December 15, 2026 a paid plan is required for all Home Assistant users, including people in countries where the Developer Plan is not sold. For individual users the plan is the Developer Plan: $4.99/month in the US before tax, 100,000 total API calls per month, up to 10 installed apps (the SmartThings notice says up to 10 OAuth apps), near real-time events over SSE and webhooks, an API usage dashboard, and personal household locations only. At launch SmartThings listed the Developer Plan in the United States, Korea, Belgium, France, Germany, Italy, the Netherlands, Poland and the United Kingdom, with availability subject to change. The Business plan is usage-based, with volume tiers starting at 1 million API calls per month, and is not limited to specific countries subject to local laws. The SmartThings phone app, in-app routines and local Edge drivers stay free; only direct cloud API access is paid.

**Can I avoid the SmartThings subscription by downgrading Home Assistant or switching to LocalThings?**
Downgrading Home Assistant does not work. The cutoff is on SmartThings' side: from December 15, 2026 it deactivated API keys and paused automated calls at the gateway level for API Access Apps without a paid plan, and it said the December 15 date applies to all Home Assistant users, including countries where the Developer Plan is unavailable. Running an older Core version or restoring a pre-2026.12 backup only brings back the old Home Assistant Link integration, which SmartThings now rejects. The local alternative depends on the device. LocalThings (`mbillow/localthings`, MIT, 2,168 stars on 2026-12-27) controls Samsung appliances such as washers, dryers, refrigerators and air conditioners over your LAN using OCF with CoAP over DTLS, and installs as a custom integration from the built-in Marketplace (Home Assistant 2026.11 and newer, formerly HACS) or by copying `custom_components/localthings` into your config folder. Samsung Tizen TVs and The Frame can run locally through SamsungTV Smart and Art Mode, and ducted or multi-split Samsung air conditioners have a community ESP32 plus RS-485 path on the F1/F2 bus (ESPhome Samsung HVAC Bus, NASA protocol). Each has limits: some appliances require a pre-shared key or a device token, older cloud-only Samsung Wi-Fi boards (`68:3A:48:…`) expose no local port, and none of these restore SmartThings-only features.

## Sources

- Home Assistant — SmartThings integration documentation (Prerequisites, Migrating from the Home Assistant Link login, Reauthenticating, Troubleshooting: SmartThings API Plan required / SmartThings API quota exceeded / Setup fails after the API Access App credentials were regenerated; fetched 2026-12-27): https://www.home-assistant.io/integrations/smartthings/
- SmartThings Community — Changes to the SmartThings integration for Home Assistant: what's happening and what you need to do (SmartThings, 2026-11-04): https://community.smartthings.com/t/changes-to-the-smartthings-integration-for-home-assistant-what-s-happening-and-what-you-need-to-do/311942
- SmartThings Blog — SmartThings API Additional Details for Developers and Business Partners (2026-10-30): https://blog.smartthings.com/smartthings-updates/smartthings-api-additional-details-for-developers-and-business-partners/
- SmartThings Developers — SmartThings API Plans (Developer $4.99/mo, 100,000 calls/month, up to 10 installed apps, personal household locations only): https://developer.smartthings.com/smartthingsapi
- SmartThings Community — A New Enhanced SmartThings API Experience, page 15 (country list, 2026-11-04 and staff reply 2026-11-14): https://community.smartthings.com/t/a-new-enhanced-smartthings-api-experience/309947?page=15
- home-assistant/core issue #197575 (opened 2026-12-09T19:50:57Z by MeisterEder-ux; open; 26 comments; updated 2026-12-23T02:39:29Z; no linked pull request): https://github.com/home-assistant/core/issues/197575
- home-assistant/core issue #199316 (opened 2026-12-21T11:34:18Z by Callumpy; open; 5 comments; updated 2026-12-26T16:53:43Z): https://github.com/home-assistant/core/issues/199316
- home-assistant/core issue #199351 (opened 2026-12-21T16:28:49Z by dharvey8898; open; 3 comments; updated 2026-12-23T10:02:02Z): https://github.com/home-assistant/core/issues/199351
- `homeassistant/components/smartthings` at tag 2026.12.3 (`strings.json`, `__init__.py`, `config_flow.py`, `const.py`, `manifest.json` with `pysmartthings==4.1.0`): https://github.com/home-assistant/core/tree/2026.12.3/homeassistant/components/smartthings
- `pysmartthings` v4.1.0 `src/pysmartthings/smartthings.py` (HTTP mapping lines 173–197; `create_subscription` 510–548; `_internal_subscribe` 595–665 with "SSE read timeout, closing connection and restarting" at line 633; `subscribe` loop 667–720) and `const.py` (`SSE_READ_TIMEOUT = 120`): https://github.com/pySmartThings/pysmartthings/blob/v4.1.0/src/pysmartthings/smartthings.py
- Home Assistant 2026.12 release notes (2026-12-02; backward-incompatible SmartThings change, PR #191668): https://www.home-assistant.io/blog/2026/12/02/release-202612/
- Home Assistant Core releases 2026.12.0 (2026-12-02T18:57:16Z) through 2026.12.3 (2026-12-19T21:13:25Z): https://github.com/home-assistant/core/releases/tag/2026.12.3
- Home Assistant 2026.12 full changelog (SmartThings entries, including pysmartthings 4.1.0 #193130 and event stream cleanup #193516): https://www.home-assistant.io/changelogs/core-2026.12/
- mbillow/localthings README (fetched 2026-12-27; MIT; 2,168 stars): https://github.com/mbillow/localthings
- TheFab21/ha-samsungtv-smart README (SamsungTV Smart and Art Mode; fetched 2026-12-27): https://github.com/TheFab21/ha-samsungtv-smart
- omerfaruk-aran/esphome_samsung_hvac_bus (ESPHome component for Samsung HVAC on the F1/F2 bus; NASA and NonNASA): https://github.com/omerfaruk-aran/esphome_samsung_hvac_bus
- omerfaruk-aran/esphome_samsung_hvac_bus Discussion #82 (2026-08-19 NASA multi-split report, M5Stack ATOM Lite + ATOM RS-485 Base): https://github.com/omerfaruk-aran/esphome_samsung_hvac_bus/discussions/82
- LionelDerBoven/samsung-hvac-local README (mains voltage on the F1/F2 terminal block; switch off the breaker; NASA protocol only): https://github.com/LionelDerBoven/samsung-hvac-local
- Home Assistant 2026.2 release notes — Add-ons are now called Apps: https://www.home-assistant.io/blog/2026/02/04/release-20262
- Home Assistant 2026.11 release notes — HACS becomes the built-in Marketplace: https://www.home-assistant.io/blog/2026/11/04/release-202611/
- Home Assistant Contributor docs — Create and share a repository (repository.yaml at the root): https://contributors.home-assistant.io/apps/guides/repository/
- Home Assistant docs — Installing and managing apps (Settings > Apps > Install app > menu > Repositories): https://www.home-assistant.io/common-tasks/os/apps/
- Home Assistant Marketplace integration docs: https://www.home-assistant.io/integrations/marketplace/

## Related fixes

- [Home Assistant category](/categories/home-assistant/) — every Home Assistant troubleshooting post on this site.
- [Home Assistant 2026.12.2 "Failed to parse METADATA file": What ha supervisor repair Actually Clears](/blog/home-assistant-2026-12-2-failed-to-parse-metadata-supervisor-repair/) — another 2026.12.x failure where a damaged Supervisor-side file, not the integration, is the cause.
- [Home Assistant 2026.12.3 Backup and Recorder Fixes: Subdir -shm SIGBUS, 8 GiB Decrypt, Lock Stuck](/blog/home-assistant-2026-12-3-backup-recorder-sigbus-8gb-decrypt-fix/) — what 2026.12.3 actually changed, and why upgrading to it does not touch the SmartThings reauth issue.
- [Home Assistant 2026.12 Recorder Database Too Large: Find the Entity, Then Make the File Shrink](/blog/home-assistant-recorder-database-too-large-sqlite-mariadb/) — a database fix you can do while you are between SmartThings re-adds.
- [ConBee II Zigbee Devices Stop Responding After Home Assistant 2026.10: The 0x0025 Keep-Alive Fix in 2026.12](/blog/home-assistant-conbee-ii-zigbee-devices-stop-responding-keepalive-fix/) — the local Zigbee path for devices that never needed Samsung's cloud in the first place.
