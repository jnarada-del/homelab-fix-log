---
title: 'Home Assistant Volvo Integration Reauth Loop: 12-Hour 400 vs 403 Token Refresh (#199268)'
description: "Home Assistant 2026.12.3 Volvo reauth loop: the 12-hour 400 Bad Request is Volvo's session limit; the separate 403 Forbidden refresh error is transient."
pubDate: 2026-12-29
updatedDate: 2026-12-29
category: "Home Assistant"
tags:
  - home-assistant
  - volvo
  - oauth
  - token-refresh
  - troubleshooting
testedVersion: "Home Assistant Core 2026.12.0 – 2026.12.4 (volvo integration, PR #198253, volvocarsapi 0.6.0)"
heroImage: "/images/home-assistant-volvo-reauth-12-hour-400-bad-request-403-forbidden.jpg"
heroImageAlt: "Isometric illustration of a brushed silver compact SUV on a white plinth connected by a curved glass pipe of glowing mint cubes to a silver server tower, with a frosted amber ring pinching the pipe, a small glass hourglass above, and a silver token cube with a mint ring in front"
faq:
  - q: "Why does Home Assistant ask to reauthenticate the Volvo integration every 12 hours on 2026.12.3?"
    a: >-
      Because the refresh token you received is tied to a short Volvo ID session, not a 90-day one. Volvo's authorisation documentation sets the default session to a 60-minute idle timeout with a 12-hour maximum lifetime, while a "Remember me" session gets a 90-day idle timeout and a 180-day maximum. When no valid Remember me session is carried through the sign-in, the token refresh succeeds with refresh_expires_in: 3600 for about 11 hours, then that value counts down to a few seconds and the next refresh returns HTTP 400 Bad Request at exactly 12 hours after sign-in. Home Assistant maps that 400 to OAuth2TokenRequestReauthError, all four coordinators fail with Bad Request, and only a new Volvo sign-in starts a new session. Reloading the config entry fails at setup with the same ('Bad Request', 'token refresh') error. This is the 12-hour case in open issue #199268, and the integration cannot fix it because Volvo refuses offline_access.
  - q: "How do I tell the 403 Forbidden case from the 12-hour 400 Bad Request case?"
    a: >-
      Read the two tokens in the error and the timing. The 12-hour case produces ('Bad Request', 'token refresh') and Request [token refresh] error: Bad Request exactly 12 hours after sign-in, with refresh_expires_in dropping from 3600 to 0 in the debug log. The 403 case produces Request [token refresh] error: Forbidden or could not authenticate: ('Forbidden', 'token refresh'), usually in a nightly window around 01:30–01:45 UTC, and the refresh token is still valid: reloading the config entry an hour or more later restores all entities without a new sign-in. Since 2026.12.3, PR #198253 treats a 403 as transient for 10 minutes (logging Token refresh forbidden, retrying on the next update and raising Unable to update data), so you only see the reauth repair when the 403 lasts longer than that window. Reloading while the 403 is still active fails with Forbidden; reloading after it passes works.
  - q: "Do ticking Remember me, using a custom Volvo developer app, or upgrading to 2026.12.4 fix the 12-hour limit?"
    a: >-
      Not reliably. Ticking Remember me only yields the 90-day session when the Volvo sign-in form actually appears with that checkbox; reporters show that an existing Volvo ID browser session, or the Americas sign-in path through auth.us.volvocars.com, returns refresh_expires_in: 3600 even with the box ticked. A custom published Volvo developer app produced the same 3600 value for a US account in #199371, and Home Assistant's own documentation warns that custom application credentials have a limited grant period. Adding the offline_access scope does not work either: Volvo rejects it with invalid_scope, as the integration's code owner notes in #199268. Home Assistant Core 2026.12.4 (published 2026-12-28T19:50:05Z) contains no Volvo changes: api.py is identical to 2026.12.3, and #199268 was still open on 2026-12-29 while the code owner waits for a reply from Volvo after the holidays.
sources:
  - title: "Home Assistant — Volvo integration documentation (account linking vs custom application credentials, \"Remember me\" up to three months, custom credentials limited grant period; fetched 2026-12-29)"
    url: "https://www.home-assistant.io/integrations/volvo/"
  - title: "Volvo Cars Developer Portal — Authorisation: Refresh the access token (session table: Default 60 min idle / 12 h max; Remember me 90 days idle / 180 days max; refresh token rotation enabled by default; fetched 2026-12-29)"
    url: "https://developer.volvocars.com/apis/docs/authorisation/"
  - title: "home-assistant/core issue #199268 — Volvo: 2026.12.3 still requires reauth (opened 2026-12-20T21:37:18Z by tgadams2; open; 59 comments; updated 2026-12-29T09:13:31Z)"
    url: "https://github.com/home-assistant/core/issues/199268"
  - title: "home-assistant/core PR #198253 — Retry transient token errors in Volvo integration (thomasddn; opened 2026-12-14T14:34:08Z; merged 2026-12-14T15:51:33Z; milestone 2026.12.3; commit 650caaf702a396dbe3a88cbb3ed2f5c7e7d539fa)"
    url: "https://github.com/home-assistant/core/pull/198253"
  - title: "home-assistant/core issue #199476 — Volvo: reauth still required after 403 on token refresh in 2026.12.3 (403 lasted > 10 min) (opened 2026-12-22T14:40:08Z; closed 2026-12-23T09:49:01Z as duplicate of #199268)"
    url: "https://github.com/home-assistant/core/issues/199476"
  - title: "home-assistant/core issue #199371 — Volvo: refresh token stays session-bound (refresh_expires_in 3600) with \"Remember me\" ticked, for both cloud linking and own app (opened 2026-12-21T20:36:19Z; closed 2026-12-21T21:35:57Z as duplicate of #199268)"
    url: "https://github.com/home-assistant/core/issues/199371"
  - title: "home-assistant/core issue #199242 — Volvo: refresh token is tied to the Volvo ID login session (no offline_access), so reauth is needed every 12 h (opened 2026-12-20T17:14:00Z; closed 2026-12-20T17:22:57Z as duplicate of #196604)"
    url: "https://github.com/home-assistant/core/issues/199242"
  - title: "home-assistant/core issue #196604 — Partial authentication failure (opened 2026-12-04T12:44:07Z; closed 2026-12-14T15:51:34Z by PR #198253; discussion continued in #199268)"
    url: "https://github.com/home-assistant/core/issues/196604"
  - title: "home-assistant/core issue #196331 — Volvo: transient 403 from Nabu Casa account-link token refresh triggers reauth, although next refresh succeeds (opened 2026-12-03T09:36:34Z; closed 2026-12-03T10:28:54Z)"
    url: "https://github.com/home-assistant/core/issues/196331"
  - title: "home-assistant/core issue #197895 — Volvo: transient 403 on cloud token refresh stops medium interval coordinator permanently and triggers reauth (opened 2026-12-11T15:51:23Z; closed 2026-12-19T21:59:56Z)"
    url: "https://github.com/home-assistant/core/issues/197895"
  - title: "homeassistant/components/volvo at tag 2026.12.3 (api.py TOKEN_REFRESH_FORBIDDEN_GRACE and VolvoOAuth2RefreshWrapper lines 28, 67-99, 101-118; coordinator.py lines 28-31 intervals and 136-150 pre-refresh; const.py DATA_REFRESH_FORBIDDEN; config_flow.py; manifest.json volvocarsapi==0.6.0)"
    url: "https://github.com/home-assistant/core/tree/2026.12.3/homeassistant/components/volvo"
  - title: "home-assistant/core — homeassistant/helpers/oauth2.py at 2026.12.3 (raise_mapped_token_error lines 101-120: 429 and 5xx -> OAuth2TokenRequestTransientError, 400-499 -> OAuth2TokenRequestReauthError)"
    url: "https://github.com/home-assistant/core/blob/2026.12.3/homeassistant/helpers/oauth2.py"
  - title: "home-assistant/core — homeassistant/helpers/config_entry_oauth2_flow.py at 2026.12.3 (AbstractOAuth2BaseImplementation.async_refresh_token lines 160-190; OAuth2Session.async_ensure_token_valid called from VolvoAuth.async_get_access_token)"
    url: "https://github.com/home-assistant/core/blob/2026.12.3/homeassistant/helpers/config_entry_oauth2_flow.py"
  - title: "NabuCasa/hass_nabucasa — hass_nabucasa/account_link.py (async_fetch_access_token POSTs to https://{cloud.account_link_server}/refresh_token/{service} with {\"refresh_token\": ...} and calls resp.raise_for_status())"
    url: "https://github.com/NabuCasa/hass-nabucasa/blob/main/hass_nabucasa/account_link.py"
  - title: "home-assistant/core release 2026.12.3 (published 2026-12-19T21:13:25Z; release notes: Retry transient token errors in Volvo integration, #198253)"
    url: "https://github.com/home-assistant/core/releases/tag/2026.12.3"
  - title: "home-assistant/core release 2026.12.4 (published 2026-12-28T19:50:05Z; no Volvo entries in the release notes; Volvo api.py identical to 2026.12.3)"
    url: "https://github.com/home-assistant/core/releases/tag/2026.12.4"
  - title: "home-assistant/core PR #200044 — Raise ConfigEntryNotReady during init failure for Volvo integration (merged 2026-12-27T17:13:59Z on dev; not in 2026.12.4; does not change token refresh)"
    url: "https://github.com/home-assistant/core/pull/200044"
  - title: "Home Assistant — Reload config entry action (homeassistant.reload_config_entry, entry_id parameter required in YAML; fetched 2026-12-29)"
    url: "https://www.home-assistant.io/actions/homeassistant.reload_config_entry/"
  - title: "trickyearlobe/go-volvo — CLI used in #199268 to measure how long a Volvo ID session lasts with your own developer application (UK test: Remember me gives 7776000, refresh after 36 h resets it)"
    url: "https://github.com/trickyearlobe/go-volvo"
draft: false
---

**Short answer:** On Home Assistant **2026.12.3** (and 2026.12.4), the Volvo integration shows two different token refresh failures that look alike in the log. The **12-hour reauth loop** ends in `('Bad Request', 'token refresh')`: the refresh token is tied to a Volvo ID session whose documented default maximum lifetime is **12 hours**, `refresh_expires_in` counts down from `3600` in the last hour, and only a new Volvo sign-in brings it back — a reload fails at setup with the same 400. The **sporadic `403 Forbidden`** is a transient refusal from the refresh endpoint (`https://account-link.nabucasa.com/refresh_token/volvo` for Home Assistant Cloud linking): since PR #198253 in 2026.12.3, the integration retries a 403 for **10 minutes** before asking for reauthentication, and when the 403 ends, reloading the config entry restores everything **without** a new sign-in. Issue **#199268** is still open (59 comments, updated 2026-12-29T09:13:31Z), and **2026.12.4 contains no Volvo changes**.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are on this page</strong> if you run the <code>volvo</code> integration on Home Assistant Core <strong>2026.12.0 – 2026.12.4</strong> (2026.12.4, published 2026-12-28T19:50:05Z, is the latest release on 2026-12-29) and one of these is true: the Volvo entry lands in <strong>Reauthentication required</strong> roughly every 12 hours to the second, with <code>('Bad Request', 'token refresh')</code> and <code>Authentication failed. Bad Request</code> from all four interval coordinators; you get a reauth repair at night, usually around 01:30–01:45 UTC, with <code>Token refresh forbidden, retrying on the next update</code> followed later by <code>('Forbidden', 'token refresh')</code>; or the log shows <code>Unable to update data</code> and an <code>AttributeError: 'NoneType' object has no attribute 'lower'</code> traceback that looks related but is not the cause. <strong>Not this problem:</strong> reauth caused by concurrent refresh races from two coordinators (closed as fixed by #198253), a wrong or unpublished custom Volvo app that cannot list vehicles, or a token that was revoked after changing your Volvo ID password — those produce their own setup errors.</p>
</div>

**Verified against 2026-12-29:** Home Assistant Core releases `2026.12.0` (published 2026-12-02T18:57:16Z), `2026.12.1` (2026-12-07T18:38:25Z), `2026.12.2` (2026-12-10T20:30:43Z), `2026.12.3` (2026-12-19T21:13:25Z) and `2026.12.4` (2026-12-28T19:50:05Z, the latest). Integration source read at tag `2026.12.3` and compared with `2026.12.4` and `dev`: `homeassistant/components/volvo/api.py` (identical in 2026.12.3 and 2026.12.4), `coordinator.py`, `const.py`, `config_flow.py`, `manifest.json` (`volvocarsapi==0.6.0`; `dev` is on `0.7.0`). Helper source read at tag `2026.12.3`: `homeassistant/helpers/oauth2.py`, `homeassistant/helpers/config_entry_oauth2_flow.py`. Library source read on `main`: `NabuCasa/hass_nabucasa` `hass_nabucasa/account_link.py`. Issues read through the GitHub API: `#199268` (opened 2026-12-20T21:37:18Z by tgadams2, **open**, 59 comments, updated 2026-12-29T09:13:31Z), `#199476`, `#199371`, `#199242`, `#196604`, `#196331`, `#197895`. Official documentation read on 2026-12-29: the Home Assistant Volvo integration page and Volvo's Authorisation page. The newest Volvo commit on `dev` is `013e56e6` (#200044, 2026-12-27, `ConfigEntryNotReady` when loading the vehicle or commands fails); it is **not** in 2026.12.4 and does not touch token refresh.

## Which failure is yours?

Two error tokens, one timing pattern and one very similar repair card. Read the exact string and the clock before you touch anything: the rows have different causes and only one of them recovers by reloading.

| What you see | Exact log string / error | Actual cause | What to do |
| :--- | :--- | :--- | :--- |
| Reauth repair roughly every **12 hours to the second** after signing in, on 2026.12.2 and 2026.12.3 alike (US, Canada, EU, UK, own app or cloud linking) | `Authentication failed while fetching Volvo … coordinator data: Authentication failed. Bad Request`; `Config entry 'Volvo …' for volvo integration could not authenticate: ('Bad Request', 'token refresh')`; `Request [token refresh] error: Bad Request`; debug `refresh_expires_in: 3600` then a countdown (e.g. `3346` → `3`) and `expires_in: 16, refresh_expires_in: 16` just before the 400 | The refresh token is session-bound (no `offline_access`). Volvo's default session has a **12-hour maximum lifetime**; a valid "Remember me" session would be 90 days idle / 180 days max. Americas sign-ins and existing browser sessions get the short session even with the box ticked | **Nothing client-side fixes it.** A new Volvo sign-in (fresh private window, tick **Remember me** if the form shows it) starts a new 12-hour clock. Reloading during the ended session fails at setup with the same 400. On Americas accounts, treat a 12-hour reauth as the current ceiling until Volvo changes the session — see #199268 |
| Reauth repair **at night** (many reports between 01:30 and 01:45 UTC) every few days or weeks; entities may recover by themselves or after a restart | First `Token refresh forbidden, retrying on the next update` (debug, `homeassistant.components.volvo.api`), then `Error fetching Volvo … coordinator data: Unable to update data`, then after 10 minutes `Authentication failed. Forbidden` / `could not authenticate: ('Forbidden', 'token refresh')` / `Request [token refresh] error: Forbidden` | A **transient 403 Forbidden** from the token refresh endpoint (Nabu Casa account-link for cloud linking, Volvo's token endpoint for a custom app). The refresh token stays valid. PR #198253 in 2026.12.3 retries a 403 as transient for **10 minutes** (`TOKEN_REFRESH_FORBIDDEN_GRACE`), then asks for reauth | **Wait for the window to pass, then reload the config entry.** Reporters recovered at 03:08 (30 min), 04:00 (70 min after failure) and 12 h 45 min later, all without a new sign-in. If a reload still logs `('Forbidden', 'token refresh')`, wait longer. A reauth that "goes straight through" without a login screen often does not reset the 12-hour session either |
| Brief unavailability, `Unable to update data` only, **no repair card** | `Token refresh forbidden, retrying on the next update`; `Error fetching Volvo … coordinator data: Unable to update data`; no `could not authenticate` line; coordinators log `success: True` again minutes later | A 403 shorter than the 10-minute grace window, mapped to `OAuth2TokenRequestTransientError` → `VolvoApiException` → `UpdateFailed` by #198253 | No action. This is 2026.12.3 working as designed (one reporter saw a single 403 at 00:16:38 and a successful refresh 3 seconds later). If the same burst crosses 10 minutes, it becomes the row above |
| `AttributeError: 'NoneType' object has no attribute 'lower'` in the same log paste | Traceback ending at `homeassistant/components/volvo/sensor.py` line 86, `_charging_power_status_value`: `if status.lower() in _CHARGING_POWER_STATUS_OPTIONS:` | A **separate sensor bug** when the charging power status field arrives as `None` during a failed update; it does not cause the token to fail | Ignore it for diagnosis. Fix the auth path first; the `AttributeError` appears in #199268 pastes next to `Unable to update data` and `Forbidden` and is not evidence of a refresh problem |
| After reauth or reconfigure you are asked for an **API key**, or setup fails with `cannot_load_vehicles` / `Unable to retrieve vehicles` | Config flow form `api_key`; log `Unable to retrieve vehicles`; reporter still gets no cars after creating a new application | **Custom Volvo developer app** issue: a new/reconfigured app may need to be **published** and match the API key/scopes; Home Assistant's docs also warn custom credentials have a limited grant period | Confirm the app is published and its API key and scopes match what you paste (HA docs: publish the app, add `https://my.home-assistant.io/redirect/oauth`, select all scopes). This is separate from the 12-hour session bug; one report of the deviation appeared on 2026-12-28 (#199268, aprice30) and is not confirmed as a general Volvo change |

![Isometric illustration of a brushed silver compact car on the left and a silver server tower on the right linked by two glass pipes: the upper pipe is pinched by a frosted amber ring with a small hourglass, the lower pipe is blocked by a frosted amber gate beside a silver wrench and a curved retry arrow](/images/home-assistant-volvo-reauth-12-hour-400-bad-request-403-forbidden-1.jpg)

## What #199268 actually records

The thread opened on **2026-12-20** as "Volvo: 2026.12.3 still requires reauth". Within three days it split into the two cases above after the code owner, `@thomasddn`, asked reporters to confirm three things: install 2026.12.3, tick "Remember me", and count whether reauth happens **every** 12 h. These are the timestamps and values posted in the thread (reporter-local times as written).

| When (2026) | Reporter / setup | What the log or measurement showed |
| :--- | :--- | :--- |
| 12-17 07:06:52 → 19:06:59 EST; 12-18 08:08:45 → 20:08:57; 12-19 17:06:48 → 12-20 05:06:53 (on 2026.12.3) | tgadams2 — HAOS, cloud linking, US Volvo ID | Signed in → car unavailable **12 h 0 min** each time; `400 Bad Request` from `account-link.nabucasa.com/refresh_token/volvo`; reload fails at setup, "only a new sign-in brings it back" |
| 12-22 04:56 sign-in → 16:55:50 EST | tgadams2 — debug log for `homeassistant.components.volvo`, `volvocarsapi`, `hass_nabucasa.account_link` | Refresh from 05:01 to 15:54 returns `expires_in: 300, refresh_expires_in: 3600` every time. From 16:00 it counts down: `3346`, `3042`, `2739`, `2437` … At 16:55:33 three refreshes return `expires_in: 16, refresh_expires_in: 16`; at **16:55:50** the next refresh returns `400 Bad Request`. Scope: `openid` plus API scopes, no `offline_access` |
| 12-23 08:07:53 → 20:08:01 CST | thrunkmo — US, 2026.12.3, cloud linking | `08:12:59` 300/`3600`; `08:18:00` 300/`3600`; `19:59:07` 300/`524`; `20:03:59` 232/`232`; `20:08:01` `400 Bad Request`. Reload does not recover |
| 12-28 10:40 → 22:40:58 (CET) | Gnunievs — cloud linking | `refresh_expires_in` stays `3600` until 21:39, then `3374` at 21:44:31, `3` at 22:40:42, **400 at 22:40:58** — 12 hours after sign-in |
| 12-22 07:27 → 19:27 (CET) | RonRoozendaal — Netherlands, cloud linking, "Remember me" ticked | Fails with `('Bad Request', 'token refresh')` at exactly 12 h, although the stored token reports `refresh_expires_in: 7776000`. Reload does not help |
| 12-23 02:30:06 / 02:30:16 / 02:39:16 +01:00 | thomasddn — account linking set up around 12-22 10:00 +01:00 | Own instance hit the **403** case, not 400, more than 12 h after linking; "Weird stuff, but I'm going after it" |
| 12-23 02:33:09 → 04:00:01 +01:00 | ingo-k — Germany, cloud linking, signed in 12-22 07:48 CET | 00:16:38 single 403, next refresh 3 s later succeeds. 02:33:09 403 on every attempt; 02:48:10 reload fails with `('Forbidden', 'token refresh')`; **04:00:01** reload succeeds with `Token refreshed` and all coordinators `success: True`, no browser sign-in (70 minutes after failure) |
| 12-23 02:38 → 03:08 local | grzegorz-krzyzak — EU, 2026.12.3 | 403 for ~10 minutes → auth failure. Reloads at 02:49, 02:52, 02:57 still return 403; **03:08** refresh succeeds with the same refresh token |
| Night of 12-22, 01:25–02:01 CET | svdtoorren — NL, two cars, patched integration with a **30-minute** grace (not stock) | Car A: 403 for 25 min (1503 s) then self-recovered. Car B: 403 at least 30 min → reauth at 01:55; next refresh succeeded at 02:01 (2173 s). Next night's longest streak: 13 min (776 s). All 403 responses had no `Retry-After` or rate-limit headers |
| 12-28 21:05 → 12-29 10:02 CET | webwude — Austria, cloud linking, 2026.12.3, HA OS 18.4 | Previous sign-in lasted about **5.5 days** (so this is the 403 case, not 12 h). 21:05:04 coordinators fail; 21:07:46 HA restart; **21:11:19 all entities back without a new sign-in**; 21:16:25 fail again; 21:26:26 reauth repair (10 minutes after first failure); reload at 10:02 on 12-29 restores everything **12 h 45 min later, no sign-in** |
| 12-19 → 12-28 | trickyearlobe (UK, own published app, outside HA) and mattbaylisFL (US, own published app, outside HA) | UK: "Remember me" form appears only when the browser has **no** Volvo ID session — existing session → `3600`; forced form without box → `3600`; fresh browser + ticked box → `7776000`, and a refresh **36 h later** succeeded and reset it to `7776000`. US: with ticked box, 12-02 returned `7776000`, but from 12-13 onward **`3600` every time**, measured twice ending 12 h after sign-in. `offline_access` refused with `invalid_scope` |

![Isometric illustration of a brushed silver compact car on a white plinth beside a tall glass circular dial with no markings, glowing mint cubes flowing around it and turning frosted amber as they drop into a small glass bowl, with a frosted amber ring on the floor](/images/home-assistant-volvo-reauth-12-hour-400-bad-request-403-forbidden-2.jpg)

## Why the 12-hour 400 happens

The clock is Volvo's, and the integration is only reading the end of it.

### The session lifetime is documented — and the default is exactly 12 hours

Volvo's **Authorisation** documentation for the refresh endpoint says refresh token rotation is enabled by default and gives this table (read 2026-12-29):

| Session type | Idle timeout | Maximum lifetime |
| :--- | :--- | :--- |
| Default (no "Remember me") | 60 minutes | **12 hours** |
| "Remember me" | 90 days | 180 days |

"The idle timeout is the longest the grant can go without being refreshed. The maximum lifetime is the longest the grant can live, even if refreshed continuously." That matches the debug logs to the second: `refresh_expires_in` sits at `3600` for about 11 hours, then counts down once the session's maximum lifetime comes within an hour, and the first refresh after the 12-hour mark gets **400 Bad Request**. Home Assistant's own Volvo page tells users: "If the sign-in page shows Remember me, select it. This keeps you signed in for up to three months." The 12-hour loop is what you get when that Remember me session was not actually issued.

### Why Remember me is sometimes ignored

Two independent reporters reproduced the short session without Home Assistant in the loop:

- **Americas accounts:** `mattbaylisFL` (US Volvo ID, own published app) saw `refresh_expires_in: 7776000` on 2026-12-02 with Remember me ticked, but from 2026-12-13 onward the same ID and app returned `3600` whatever was ticked. Volvo's sign-in now starts with "Choose where to sign in"; the Americas path goes to a second Keycloak at `auth.us.volvocars.com`, which brokers back to `auth.volvocars.com`. His reading, not confirmed by Volvo: the broker session does not carry Remember me, so it gets the ordinary one-hour idle / 12-hour maximum. Two scheduled measurements (refresh every 20 min) ended **exactly 12 h after sign-in**, on 12-15 and 12-21. Sending the browser straight to `auth.us.volvocars.com` returned "Client not found"; choosing "All other countries" with a US ID was refused.
- **An existing Volvo ID browser session:** `trickyearlobe` (UK, own published app, CLI against `auth.volvocars.com`) found that the **Remember me checkbox only appears when the browser has no Volvo ID session**. If you are already signed in to Volvo ID in that browser, sign-in and reauth go straight through and return `3600`; forcing `prompt=login` shows a form but no Remember me box. Fully close the browser or use a private window, sign in with the box ticked → `7776000`.

`offline_access`, the OAuth scope designed for exactly this, is **not available**: the code owner wrote "We can't use `offline_access`, it's not allowed", and both external testers measured Volvo rejecting it with `invalid_scope` (2026-12-02 and 2026-12-13). Home Assistant's config flow (`config_flow.py`, `async_generate_authorize_url`) requests `get_volvoid_server(client_id).all_scopes`, which is `openid` plus the API scopes, not `offline_access`.

### What this means for the 400 in the log

When the session ends, the Nabu Casa account-link endpoint (or Volvo's token endpoint for a custom app) returns **400 Bad Request**. The traceback lands in `oauth2.raise_mapped_token_error` (`homeassistant/helpers/oauth2.py` lines 101-120 at 2026.12.3):

- `400 <= err.status <= 499` → `OAuth2TokenRequestReauthError`
- `429` or `5xx` → `OAuth2TokenRequestTransientError`

The Volvo wrapper only softens **403** (next section). A 400 keeps its `OAuth2TokenRequestReauthError`, `VolvoAuth.async_get_access_token` lets it through, and `coordinator.py` `_async_update_data` turns it into `ConfigEntryAuthFailed` (lines 136-150) → the entry stops polling and a reauth repair opens. Every one of the four coordinators runs the same pre-refresh call, which is why the log shows `Bad Request` from all four: fast (1 min), medium (2 min), slow (15 min) and very slow (30 min) intervals (`coordinator.py` lines 28-31).

![Isometric illustration of a brushed silver console with two glass chutes: the left chute has a slightly open frosted amber door with glowing mint cubes queueing and a looping silver arrow above, the right chute has a closed silver gate with one cracked amber cube in front, and a small silver token cube with a glowing mint ring sits on the console](/images/home-assistant-volvo-reauth-12-hour-400-bad-request-403-forbidden-3.jpg)

## How the integration maps 400 and 403

The whole 2026.12.3 Volvo auth change is one wrapper class and a 10-minute timer (`homeassistant/components/volvo/api.py` at 2026.12.3):

```text
# api.py (2026.12.3) — VolvoOAuth2RefreshWrapper, lines 28 and 67-99
TOKEN_REFRESH_FORBIDDEN_GRACE = timedelta(minutes=10)

try:
    new_token = await self._implementation.async_refresh_token(token)
except OAuth2TokenRequestReauthError as err:
    if err.status != HTTPStatus.FORBIDDEN:
        raise                                   # 400 -> reauth immediately
    now = time.time()
    forbidden = self._forbidden_since.get(self._entry_id)
    if forbidden is None or forbidden[0] != token["refresh_token"]:
        forbidden = (token["refresh_token"], now)
        self._forbidden_since[self._entry_id] = forbidden
    if now - forbidden[1] >= TOKEN_REFRESH_FORBIDDEN_GRACE.total_seconds():
        raise                                   # > 10 min of 403 -> reauth
    _LOGGER.debug("Token refresh forbidden, retrying on the next update")
    raise OAuth2TokenRequestTransientError(..., status=err.status, ...) from err

self._forbidden_since.pop(self._entry_id, None)  # success clears the timer
_LOGGER.debug("Token refreshed: %s", async_redact_data(new_token, _TO_REDACT))
```

Four details matter when you read the logs:

1. **Only 403 gets the grace.** The `if err.status != HTTPStatus.FORBIDDEN: raise` line passes a 400 straight through. That is why the 12-hour case behaves exactly like 2026.12.2: no retry, immediate reauth.
2. **The timer is per config entry and keyed on the refresh token, kept in `hass.data`.** `const.py` says `DATA_REFRESH_FORBIDDEN`: "Per entry, the forbidden refresh token and when it was first forbidden. Kept in hass.data so it survives setup retries." A config-entry reload does not reset the 10 minutes for the same token; a successful refresh removes the entry.
3. **A transient 403 becomes `Unable to update data`, not an auth error.** `VolvoAuth.async_get_access_token` catches `OAuth2TokenRequestTransientError` and raises `VolvoApiException(err.message, "token refresh", status=err.status)` (`api.py` line 114-118). In `coordinator.py` that is caught as `VolvoApiException` → `UpdateFailed` (line 146), which is the plain `Unable to update data` line. Once the grace expires, the original `OAuth2TokenRequestReauthError` surfaces: `VolvoAuthException` → `ConfigEntryAuthFailed` → `Authentication failed. Forbidden` and the repair.
4. **Nothing auto-clears a reauth that became unnecessary.** Reporters showed the token working again while the repair stayed open: Scholdan received a fresh 5-minute access token at 08:15 UTC but the reauth flow remained; ingo-k's 04:00:01 reload cleared it; webwude's 12-29 reload both restored entities and removed the repair. On `ConfigEntryAuthFailed`, `DataUpdateCoordinator` stops scheduling updates, so the integration does not notice on its own that the 403 window has passed. A reload (or restart) is what makes it try again.

For Home Assistant Cloud linking, the request goes through `hass_nabucasa/account_link.py` `async_fetch_access_token`: it POSTs `{"refresh_token": ...}` to `https://{cloud.account_link_server}/refresh_token/{service}` — in the tracebacks, `https://account-link.nabucasa.com/refresh_token/volvo` — and calls `resp.raise_for_status()`. Any 4xx from that proxy becomes `ClientResponseError` and is then mapped by `raise_mapped_token_error`: 403 and 400 both arrive as `OAuth2TokenRequestReauthError`, and only the Volvo wrapper distinguishes them. The same endpoint/proxy is why the 403 has no `Retry-After` header and returns identical headers on every retry.

### Current upstream state (2026-12-29)

- **2026.12.3** (2026-12-19) contains PR #198253, "Retry transient token errors in Volvo integration" (`650caaf7`). The release notes list that one Volvo entry.
- **2026.12.4** (2026-12-28) has **no Volvo entries**. `homeassistant/components/volvo/api.py` at 2026.12.4 is byte-identical to 2026.12.3; `manifest.json` still pins `volvocarsapi==0.6.0`.
- **`dev`** is ahead: `volvocarsapi` 0.7.0 (#198010, 2026-12-12) and #200044 (`013e56e6`, merged 2026-12-27) which raises `ConfigEntryNotReady` when loading the vehicle or supported commands fails with `VolvoApiException`. #200044 is not a token-refresh fix and is not in 2026.12.4.
- **No fix for the 12-hour 400 is planned in the integration.** Thomas wrote to Volvo about the region/session behavior on 2026-12-25 and said on 2026-12-27 he would wait for Volvo's answer after the holidays before adding workarounds; a contributor's offered config-flow warning that checks `refresh_expires_in` and advises a private window on short sessions is on hold for the same reason.
- **#199268 remains open** with the 403 and 400 reports still arriving on 2026-12-28 and 2026-12-29.

## Diagnose with debug logging and the log

### 1. Enable the right loggers

`configuration.yaml`:

```yaml
logger:
  default: warning
  logs:
    homeassistant.components.volvo: debug
    volvocarsapi: debug
    hass_nabucasa.account_link: debug
```

`homeassistant.components.volvo` covers `volvo.api` and `volvo.coordinator`, where the `Token refreshed: {...}` and `Token refresh forbidden, retrying on the next update` lines are logged. Restart or reload after saving, and keep it on for a full night and one complete 12-hour cycle after a sign-in.

### 2. Read the evidence from the log

```bash
# 1. Which Core build is running (2026.12.3 and 2026.12.4 share the same Volvo auth code)
ha core info | grep -E '^\s*(version|version_latest):'

# 2. The exact reauth signature and how many times it fired
ha core logs | grep -cE "could not authenticate: \('(Bad Request|Forbidden)', 'token refresh'\)"

# 3. Which one it was: 400 (session ended) or 403 (transient refresh refusal)
ha core logs | grep -E "\[(homeassistant\.components\.volvo\.api|volvocarsapi\.api|hass_nabucasa\.account_link)\]|Request \[token refresh\] error" | tail -n 30

# 4. Watch refresh_expires_in: 3600 = short session, 7776000 = 90-day Remember me, 16 -> next call is 400
ha core logs | grep -o "'refresh_expires_in': [0-9]*" | tail -n 10
```

If command 4 shows `3600` immediately after sign-in, you have the 12-hour session and should expect row 1 of the decision table about 12 hours later. If it shows `7776000`, the 400 should not happen from the session; a failure at night is more likely the 403 case — verify with command 3 for `Request [token refresh] error: Forbidden` and `Token refresh forbidden, retrying on the next update`.

### 3. Find the entry id and reload just Volvo

Reloading only the Volvo entry is the clean way to recover from the 403 case. In Developer Tools → Template, get the entry id from any Volvo entity:

```jinja
{{ config_entry_id('sensor.<your_volvo_odometer_entity>') }}
```

Then run the official action (YAML needs `entry_id`; the target form is deprecated since 2026.10):

```yaml
action: homeassistant.reload_config_entry
data:
  entry_id: "<volvo config entry id>"
```

![Isometric illustration of a brushed silver diagnostic console with three glass gauge cylinders on top — one frosted amber and two glowing mint — a large silver magnifying glass over a generic unbranded silver compact car, a silver wrench and a blank parchment scroll on a white plinth](/images/home-assistant-volvo-reauth-12-hour-400-bad-request-403-forbidden-4.jpg)

## Recovery: what works for each case

### 12-hour 400 Bad Request: start a real new session

There is no integration-side switch that extends the session. What reporters did to get a fresh **Remember me** session:

1. **Use a private window or fully close the browser** before opening the reauth link. `trickyearlobe` showed the Remember me box only appears when the browser has no Volvo ID session; an existing session sends you straight through with `3600`.
2. **Tick Remember me** on the Volvo form. HA's own docs say it keeps you signed in for up to three months.
3. **After sign-in, confirm with the debug log** (command 4) that the next `Token refreshed` line shows `refresh_expires_in: 7776000`. If it still shows `3600`, the sign-in did not get a long session — on Americas accounts this is currently consistent with `#199268` (the US path through `auth.us.volvocars.com` returned `3600` for every tester), and another sign-in will not change it.
4. **Do not bother reloading while the 400 is active.** Setup calls `api.async_get_access_token()`, which gets the same 400 → `ConfigEntryAuthFailed`, and the log repeats `('Bad Request', 'token refresh')`. Only a new sign-in replaces the session-bound refresh token.
5. **A reauth that "goes straight through" without a login form** (several reporters saw the Nabu Casa "you are linked" page with no Volvo login) clears the repair for a while but does not necessarily create a new Volvo session; if the 12-hour clock did not reset, treat it as the 403 recovery path, not a session fix.

### 403 Forbidden: wait out the window, then reload

The refresh token survived every 403 in the thread. The pattern that worked:

1. When the repair appears, **check the time**. If it is in the 01:30–01:45 UTC window and the error is `Forbidden`, the token is probably still valid.
2. **Wait 30–70 minutes** (reports: 13 min, 20 min, 25 min, ~43 min, 70 min) and run `homeassistant.reload_config_entry`.
3. **If the reload still logs `('Forbidden', 'token refresh')`**, wait longer and reload again. Reporters recovered 12 h 45 min later without a sign-in.
4. **If the entries come back but the repair stays**, reload once more or restart Home Assistant; the repair is not auto-cleared when the token starts working again. Do **not** rush a reauth if a reload is still possible — several reporters re-signed in during a transient 403 and lost the long session for nothing.
5. Several reporters automated the reload while entities were unavailable (hourly or every 15–30 minutes; one retried at 10, 20 and 30 minutes). That is a **community workaround, not an upstream fix**: a reload during the 403 still fails, and the automation only helps once the outage ends before Home Assistant escalates to a permanent repair. It also does not help the 12-hour 400.

### Rollback and recovery reality

- **Downgrading does not fix the 400.** The 12-hour limit is Volvo's session lifetime; 2026.12.2 and older have the same token flow without the 403 grace, so a downgrade only makes the 403 case worse (any brief 403 goes straight to reauth, as in #196331 and #197895).
- **Restoring a Home Assistant backup does not extend a Volvo session.** The refresh token inside the backup is the same session-bound token; it will still get a 400 after the 12-hour mark.
- **A backup before changes** is still worth taking: **Settings → System → Backups → Create backup** (or `ha backups new`). The diagnostic steps here only add a `logger:` block and reload an entry; nothing writes to the Volvo account.
- **`2026.12.4` is not a rollback target for this.** It is the newest release and carries no Volvo changes; do not upgrade expecting a fix.

![Isometric illustration of a generic unbranded brushed silver compact car on the left and a silver server tower on the right joined by a closed loop of glowing mint cubes, passing through an open frosted glass gate with a large circular silver refresh arrow above and a glowing mint shield with a check mark beside the car](/images/home-assistant-volvo-reauth-12-hour-400-bad-request-403-forbidden-5.jpg)

## Ten pitfalls that waste an evening

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Treating `Unable to update data` as the root cause | "The coordinator can't fetch data, so the integration is broken" | Since #198253 that line is the **transient 403** path (`UpdateFailed` from `VolvoApiException`). The reauth decision happens separately when the grace expires and the log says `could not authenticate`. Read for `Request [token refresh] error` first |
| Assuming a ticked Remember me guarantees 90 days | "I ticked the box, so it must be Volvo's bug" | The box is only rendered when there is no existing Volvo ID browser session; the Americas broker path returned `3600` even with it ticked (tgadams2's own screenshots, mattbaylisFL's curl). Confirm `refresh_expires_in: 7776000` in the debug log, not the checkbox |
| Switching to a custom Volvo developer app to escape the 12-hour limit | "Cloud linking caps it, my own app won't" | A US account with its own published app still got `refresh_expires_in: 3600` (#199371). HA's docs also warn custom credentials have a limited grant period. You inherit the same Volvo session rules plus app publishing duties |
| Adding `offline_access` to the scope | "Use the OAuth scope meant for this" | Volvo refuses it with `invalid_scope` (two external measurements, 2026-12-02 and 2026-12-13); the code owner says it is not allowed. The integration requests `openid` plus API scopes only |
| Reloading the config entry to fix the 12-hour 400 | "Reload worked for someone else" | Reload re-runs setup, which requests a token from the same ended session and fails with `('Bad Request', 'token refresh')`. Only a new sign-in replaces the token |
| Reloading immediately when 403s appear | "Reload failed with Forbidden, so the token is dead" | While the 403 window is active, reload fails too (ingo-k 02:48, grzegorz 02:49–02:57). The token stays valid; wait and reload again |
| Treating a reload automation as a fix | "My hourly reload keeps it alive, so it's solved" | It is a workaround that only fires once the transient 403 ends; it hides the underlying missing backoff and self-heal and does nothing for 12-hour sessions. Report it as a workaround if you comment on #199268 |
| Blaming the `AttributeError: 'NoneType' object has no attribute 'lower'` traceback | "The sensor crashed, that's why auth failed" | It is `sensor.py` `_charging_power_status_value` receiving `None` during a failed update (VendisF, 12-22). It rides on the same outage; it does not cause the token to fail |
| Taking `refresh_expires_in: 7776000` in a stored token as proof the session is valid | "The token says 90 days, why did it 400 at 12 hours?" | RonRoozendaal and Scholdan both saw `7776000` while failing at 12 h. The value shown can be the metadata from an earlier token/proxy response; the actual broker session is what expires |
| Expecting 2026.12.4 to fix it | "A new patch is out, update and done" | 2026.12.4 (2026-12-28) lists no Volvo entries and its Volvo `api.py` is identical to 2026.12.3. The only newer Volvo commit on `dev`, #200044, fixes `ConfigEntryNotReady` during vehicle/command loading, not token refresh |

## Verify the fix

| Check | Where / command | Pass condition |
| :--- | :--- | :--- |
| You know which Core and which auth code you are on | `ha core info` (command 1) | `2026.12.3` or `2026.12.4` — both contain #198253 and the same Volvo auth code |
| You know which failure you have | Commands 2 and 3 | `Bad Request` ≈ 12 h after sign-in → session limit; `Forbidden` in a nightly window → transient 403 |
| The new session is actually long-lived | Command 4 right after sign-in | `refresh_expires_in: 7776000`. `3600` means the sign-in only got the 12-hour default session |
| The 403 recovered without signing in | After waiting, run `homeassistant.reload_config_entry` (command 3) | No new `could not authenticate` line; coordinator logs `success: True`; repair card disappears |
| Entities are back | Developer Tools → States: lock, odometer, battery sensors | Values update on the next coordinator tick (fast 1 min, medium 2 min, slow 15 min, very slow 30 min) |
| No repeating auth loop after 24 h | Commands 2 and 3 again after a day | Count from command 2 does not grow; no new `Token refresh forbidden` burst |
| For a custom app: setup lists vehicles | Settings → Devices & services → Add integration (or Reconfigure) | Vehicle list loads; no `Unable to retrieve vehicles` / `cannot_load_vehicles`; app is published with the callback URL and scopes from HA's docs |

![Isometric illustration of three white plinths side by side: a glass hourglass with a frosted amber ring, an open frosted glass gate with a curved silver undo arrow, and a glowing mint shield with a silver padlock beside a tiny silver car inside a closed loop of glowing mint cubes](/images/home-assistant-volvo-reauth-12-hour-400-bad-request-403-forbidden-6.jpg)

## FAQ

**Why does Home Assistant ask to reauthenticate the Volvo integration every 12 hours on 2026.12.3?**
Because the refresh token you received is tied to a short Volvo ID session, not a 90-day one. Volvo's authorisation documentation sets the default session to a 60-minute idle timeout with a 12-hour maximum lifetime, while a "Remember me" session gets a 90-day idle timeout and a 180-day maximum. When no valid Remember me session is carried through the sign-in, the token refresh succeeds with `refresh_expires_in: 3600` for about 11 hours, then that value counts down to a few seconds and the next refresh returns HTTP **400 Bad Request** at exactly 12 hours after sign-in. Home Assistant maps that 400 to `OAuth2TokenRequestReauthError`, all four coordinators fail with `Bad Request`, and only a new Volvo sign-in starts a new session. Reloading the config entry fails at setup with the same `('Bad Request', 'token refresh')` error. This is the 12-hour case in open issue #199268, and the integration cannot fix it because Volvo refuses `offline_access`.

**How do I tell the 403 Forbidden case from the 12-hour 400 Bad Request case?**
Read the two tokens in the error and the timing. The 12-hour case produces `('Bad Request', 'token refresh')` and `Request [token refresh] error: Bad Request` exactly 12 hours after sign-in, with `refresh_expires_in` dropping from `3600` to `0` in the debug log. The 403 case produces `Request [token refresh] error: Forbidden` or `could not authenticate: ('Forbidden', 'token refresh')`, usually in a nightly window around 01:30–01:45 UTC, and the refresh token is still valid: reloading the config entry an hour or more later restores all entities without a new sign-in. Since 2026.12.3, PR #198253 treats a 403 as transient for 10 minutes (logging `Token refresh forbidden, retrying on the next update` and raising `Unable to update data`), so you only see the reauth repair when the 403 lasts longer than that window. Reloading while the 403 is still active fails with `Forbidden`; reloading after it passes works.

**Do ticking Remember me, using a custom Volvo developer app, or upgrading to 2026.12.4 fix the 12-hour limit?**
Not reliably. Ticking Remember me only yields the 90-day session when the Volvo sign-in form actually appears with that checkbox; reporters show that an existing Volvo ID browser session, or the Americas sign-in path through `auth.us.volvocars.com`, returns `refresh_expires_in: 3600` even with the box ticked. A custom published Volvo developer app produced the same `3600` value for a US account in #199371, and Home Assistant's own documentation warns that custom application credentials have a limited grant period. Adding the `offline_access` scope does not work either: Volvo rejects it with `invalid_scope`, as the integration's code owner notes in #199268. Home Assistant Core **2026.12.4** (published 2026-12-28T19:50:05Z) contains no Volvo changes: `api.py` is identical to 2026.12.3, and #199268 was still open on 2026-12-29 while the code owner waits for a reply from Volvo after the holidays.

## Sources

- Home Assistant — Volvo integration documentation (account linking vs custom application credentials; "If the sign-in page shows Remember me, select it. This keeps you signed in for up to three months"; custom credentials limited grant period; fetched 2026-12-29): https://www.home-assistant.io/integrations/volvo/
- Volvo Cars Developer Portal — Authorisation: Refresh the access token (Default 60 min idle / 12 h max; Remember me 90 days idle / 180 days max; refresh token rotation enabled by default; fetched 2026-12-29): https://developer.volvocars.com/apis/docs/authorisation/
- home-assistant/core issue #199268 — Volvo: 2026.12.3 still requires reauth (opened 2026-12-20T21:37:18Z by tgadams2; open; 59 comments; updated 2026-12-29T09:13:31Z): https://github.com/home-assistant/core/issues/199268
- home-assistant/core PR #198253 — Retry transient token errors in Volvo integration (thomasddn; opened 2026-12-14T14:34:08Z; merged 2026-12-14T15:51:33Z; milestone 2026.12.3; commit 650caaf702a396dbe3a88cbb3ed2f5c7e7d539fa): https://github.com/home-assistant/core/pull/198253
- home-assistant/core issue #199476 — Volvo: reauth still required after 403 on token refresh in 2026.12.3 (403 lasted > 10 min) (opened 2026-12-22T14:40:08Z; closed 2026-12-23T09:49:01Z as duplicate of #199268): https://github.com/home-assistant/core/issues/199476
- home-assistant/core issue #199371 — Volvo: refresh token stays session-bound (refresh_expires_in 3600) with "Remember me" ticked, for both cloud linking and own app (opened 2026-12-21T20:36:19Z; closed 2026-12-21T21:35:57Z as duplicate of #199268): https://github.com/home-assistant/core/issues/199371
- home-assistant/core issue #199242 — Volvo: refresh token is tied to the Volvo ID login session (no offline_access), so reauth is needed every 12 h (opened 2026-12-20T17:14:00Z; closed 2026-12-20T17:22:57Z as duplicate of #196604): https://github.com/home-assistant/core/issues/199242
- home-assistant/core issue #196604 — Partial authentication failure (opened 2026-12-04T12:44:07Z; closed 2026-12-14T15:51:34Z by PR #198253; discussion continued in #199268): https://github.com/home-assistant/core/issues/196604
- home-assistant/core issue #196331 — Volvo: transient 403 from Nabu Casa account-link token refresh triggers reauth, although next refresh succeeds (opened 2026-12-03T09:36:34Z; closed 2026-12-03T10:28:54Z): https://github.com/home-assistant/core/issues/196331
- home-assistant/core issue #197895 — Volvo: transient 403 on cloud token refresh stops medium interval coordinator permanently and triggers reauth (opened 2026-12-11T15:51:23Z; closed 2026-12-19T21:59:56Z): https://github.com/home-assistant/core/issues/197895
- `homeassistant/components/volvo` at tag 2026.12.3 (`api.py` lines 28, 67-99, 101-118; `coordinator.py` lines 28-31 and 136-150; `const.py` `DATA_REFRESH_FORBIDDEN`; `config_flow.py`; `manifest.json` `volvocarsapi==0.6.0`): https://github.com/home-assistant/core/tree/2026.12.3/homeassistant/components/volvo
- `homeassistant/helpers/oauth2.py` at 2026.12.3 (`raise_mapped_token_error` lines 101-120: 429 and 5xx → `OAuth2TokenRequestTransientError`, 400–499 → `OAuth2TokenRequestReauthError`): https://github.com/home-assistant/core/blob/2026.12.3/homeassistant/helpers/oauth2.py
- `homeassistant/helpers/config_entry_oauth2_flow.py` at 2026.12.3 (`AbstractOAuth2BaseImplementation.async_refresh_token` lines 160-190; `OAuth2Session.async_ensure_token_valid`): https://github.com/home-assistant/core/blob/2026.12.3/homeassistant/helpers/config_entry_oauth2_flow.py
- NabuCasa/hass_nabucasa — `hass_nabucasa/account_link.py` (`async_fetch_access_token` POSTs to `https://{cloud.account_link_server}/refresh_token/{service}` and calls `resp.raise_for_status()`): https://github.com/NabuCasa/hass-nabucasa/blob/main/hass_nabucasa/account_link.py
- home-assistant/core release 2026.12.3 (published 2026-12-19T21:13:25Z; release notes list "Retry transient token errors in Volvo integration", #198253): https://github.com/home-assistant/core/releases/tag/2026.12.3
- home-assistant/core release 2026.12.4 (published 2026-12-28T19:50:05Z; no Volvo entries; Volvo `api.py` identical to 2026.12.3): https://github.com/home-assistant/core/releases/tag/2026.12.4
- home-assistant/core PR #200044 — Raise `ConfigEntryNotReady` during init failure for Volvo integration (merged 2026-12-27T17:13:59Z on `dev`; not in 2026.12.4; does not change token refresh): https://github.com/home-assistant/core/pull/200044
- Home Assistant — Reload config entry action (`homeassistant.reload_config_entry`, `entry_id` required in YAML; fetched 2026-12-29): https://www.home-assistant.io/actions/homeassistant.reload_config_entry/
- trickyearlobe/go-volvo — CLI used in #199268 to measure how long a Volvo ID session lasts with your own developer application (UK test: Remember me gives `7776000`, refresh after 36 h resets it): https://github.com/trickyearlobe/go-volvo

## Related fixes

- [Home Assistant category](/categories/home-assistant/) — every Home Assistant troubleshooting post on this site.
- [Home Assistant 2026.12.3 Backup and Recorder Fixes: Subdir -shm SIGBUS, 8 GiB Decrypt, Lock Stuck](/blog/home-assistant-2026-12-3-backup-recorder-sigbus-8gb-decrypt-fix/) — what 2026.12.3 did change, and why the Volvo reauth loop is not on that list.
- [Home Assistant 2026.12 "is unresponsive for too long and now unavailable": Three Code Paths, One Message](/blog/home-assistant-2026-12-unresponsive-for-too-long-coordinator/) — how to read coordinator failure lines in the same log without blaming the wrong integration.
- [Home Assistant 2026.12.2 "Failed to parse METADATA file": What ha supervisor repair Actually Clears](/blog/home-assistant-2026-12-2-failed-to-parse-metadata-supervisor-repair/) — another 2026.12.x failure where the repair card points at a different layer than the symptom suggests.
- [SmartThings "subscription required" & "API quota exceeded" in Home Assistant 2026.12: Fix & Local Options](/blog/home-assistant-smartthings-subscription-required-api-quota-fix/) — another 2026.12 cloud-integration auth failure where the exact error string decides the fix.
