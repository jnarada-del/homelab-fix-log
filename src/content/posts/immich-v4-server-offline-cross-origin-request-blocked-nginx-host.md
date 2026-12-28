---
title: 'Immich v4.0.0 "Server Offline" & "Cross-origin request blocked": Nginx $http_host Fix (#34222)'
description: 'Fix Immich v4.0.0 "Server Offline" and "Cross-origin request blocked" with nginx: move all proxy_set_header lines into location / and use Host $http_host.'
pubDate: 2026-12-29
updatedDate: 2026-12-29
category: "Immich"
tags:
  - immich
  - reverse-proxy
  - nginx
  - websocket
  - v4
testedVersion: "Immich v4.0.0 – v4.0.1 (PR #33288); Nginx, SWAG, Netbird Reverse Proxy"
heroImage: "/images/immich-v4-server-offline-cross-origin-request-blocked-nginx-host.jpg"
heroImageAlt: "Isometric illustration of a brushed silver server tower sending glowing mint cubes through a translucent glass pipe to a silver proxy cube ringed in amber, with a second glass pipe carrying cubes onward to a flat silver browser window panel"
faq:
  - q: "Why does Immich v4.0.0 show Server Offline and Version Unknown behind nginx?"
    a: >-
      Immich v4.0.0 (PR #33288, merged 2026-11-23) rejects state-changing requests and WebSocket handshakes that authenticate with the session cookie when the Origin header does not match the Host header the server received. The nginx example in Immich's reverse-proxy documentation sets Host, X-Real-IP, X-Forwarded-For and X-Forwarded-Proto in the server {} block but sets Upgrade and Connection inside location / {}. In nginx, defining any proxy_set_header in a child block cancels inheritance of every proxy_set_header from the parent level, so Host falls back to the default $proxy_host - the backend address and port, such as 172.18.1.50:2283 in issue #34222 - and the check logs Blocked cross-origin request: origin=https://photos.example.com, host=172.18.1.50:2283, sec-fetch-site=undefined before throwing ForbiddenException: Cross-origin request blocked. The web UI gets both the online indicator and the version from its Socket.IO websocket (path /api/socket.io, transports ['websocket']), so the sidebar shows Server Offline and Unknown while REST browsing still works. Move all six proxy_set_header lines into location / and use Host $http_host.
  - q: "I changed Host to $http_host and still get Cross-origin request blocked - what is missing?"
    a: >-
      Three things to check, in order. First, $http_host must be inside the same location block as the other forwarded headers: if Host is moved but X-Real-IP, X-Forwarded-For, X-Forwarded-Proto, Upgrade and Connection stay in server {}, inheritance is still cut and the remaining headers are dropped. Second, $host strips a non-default port. Nginx's $host returns the validated host name without the :port, while the browser's Origin header (and Immich's new URL(origin).host comparison) keeps the port, so https://photos.example.com:8443 against host photos.example.com fails; $http_host forwards the raw Host header including the port. Third, check what the browser sent: on WebSocket handshakes the log often shows sec-fetch-site=undefined, which triggers the Origin-vs-Host fallback, and a Sec-Fetch-Site value of same-site or cross-site is blocked even with a perfect Host header because Immich only allows same-origin and none. Serve Immich from a single origin at the root path; sub-path hosting is not supported.
  - q: "Is this fixed in v4.0.1, or can I just restore helmet.json or downgrade?"
    a: >-
      No server-side change shipped in v4.0.1 (published 2026-12-21): server/src/utils/request.ts is identical at v4.0.0 and v4.0.1, and the check is doing what PR #33288 intended. Editing or restoring server/helmet.json does not help - helmet is not involved in the cross-origin block (one reporter in #34222 replaced his custom helmet file with the default and the error stayed; the PR only added referrerPolicy same-origin to helmet.json). The fix is the nginx documentation example: as of 2026-12-29 the main-branch reverse-proxy.md still sets Host at server level and Upgrade/Connection in location /; PR #34581 (approved by a collaborator on 2026-12-28) and PR #34596 (opened 2026-12-28) are open, and an earlier PR #34455 was closed without merging. Downgrading to v3.4.3 would avoid the check because v3.4.3 has no isCrossOriginRequest function, but Immich states that downgrades are not supported, and the v4 upgrade to PostgreSQL 19 makes the way back a restore, not a tag swap.
sources:
  - title: "immich-app/immich issue #34222 — v4.0.0 Upgrade - Server Offline Unknown reported... (dohlin, opened 2026-12-18T15:28:16Z, open, 17 comments, label good first issue; scarab714's log and nginx fix, corombb's Netbird Pass Host Header, FrostBird347/steve4835/lukasulc's $host to $http_host, bo0tzz's 2026-12-21 reply)"
    url: "https://github.com/immich-app/immich/issues/34222"
  - title: "immich-app/immich issue #34333 — \"Server Offline Unknown\" error in Chromium Browsers (jameskimmel, opened 2026-12-21T07:48:05Z; converted to a discussion by mmomjian on 2026-12-21T11:22:05Z; same nginx layout with Host $http_host at server level and Upgrade/Connection in location /)"
    url: "https://github.com/immich-app/immich/issues/34333"
  - title: "immich-app/immich PR #33288 — fix(server): reject cross-origin requests that use the session cookie (bo0tzz, merged 2026-11-23T20:23:42Z, commit 66ea13fc7c12354d025286523736cbd10317e065; adds isCrossOriginRequest, changes docs Host $host to $http_host, adds referrerPolicy same-origin to helmet.json)"
    url: "https://github.com/immich-app/immich/pull/33288"
  - title: "immich-app/immich PR #34581 — docs: move nginx proxy_set_header directives into location block (Sunil0517, opened 2026-12-28T06:32:00Z, open; approved by collaborator mmomjian 2026-12-28T11:11:56Z)"
    url: "https://github.com/immich-app/immich/pull/34581"
  - title: "immich-app/immich PR #34596 — Fix nginx reverse proxy example in docs (fishy, opened 2026-12-28T17:37:44Z, open, no reviews)"
    url: "https://github.com/immich-app/immich/pull/34596"
  - title: "immich-app/immich PR #34455 — docs: move nginx proxy_set_header directives into location block (Sunil0517, opened 2026-12-23T05:48:44Z, closed without merge 2026-12-23T13:23:22Z)"
    url: "https://github.com/immich-app/immich/pull/34455"
  - title: "Immich documentation — Reverse proxy (nginx example: Host $http_host in server {}, Upgrade and Connection in location / {}; Apache example includes ProxyPreserveHost On; sub-path not supported)"
    url: "https://docs.immich.app/administration/reverse-proxy/"
  - title: "Immich documentation — Upgrading (\"Downgrading to an earlier version, even within the same minor version, is not supported.\")"
    url: "https://docs.immich.app/install/upgrading/"
  - title: "immich-app/immich — server/src/utils/request.ts at v4.0.0 and v4.0.1 (isCrossOriginRequest, SAFE_METHODS; function absent at v3.4.3)"
    url: "https://github.com/immich-app/immich/blob/v4.0.1/server/src/utils/request.ts"
  - title: "immich-app/immich — server/src/services/auth.service.ts at v4.0.0 (validate: !explicitSession && isCrossOriginRequest(headers, method), log line and ForbiddenException)"
    url: "https://github.com/immich-app/immich/blob/v4.0.0/server/src/services/auth.service.ts"
  - title: "immich-app/immich — web/src/lib/stores/websocket.ts (io({ path: '/api/socket.io', transports: ['websocket'] }); connected and on_server_version)"
    url: "https://github.com/immich-app/immich/blob/v4.0.0/web/src/lib/stores/websocket.ts"
  - title: "immich-app/immich — web/src/lib/components/shared-components/side-bar/ServerStatus.svelte (sidebar shows server_offline and unknown when $connected is false)"
    url: "https://github.com/immich-app/immich/blob/v4.0.0/web/src/lib/components/shared-components/side-bar/ServerStatus.svelte"
  - title: "Immich v4.0.0 release (published 2026-12-18T14:12:14Z; lists PR #33288 under Security) and v4.0.1 release (published 2026-12-21T18:21:58Z; no cross-origin change)"
    url: "https://github.com/immich-app/immich/releases/tag/v4.0.0"
  - title: "nginx documentation — ngx_http_proxy_module, proxy_set_header (default Host $proxy_host; inherited only if no proxy_set_header is defined at the current level)"
    url: "https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_set_header"
  - title: "nginx documentation — WebSocket proxying (Upgrade and Connection are hop-by-hop headers and must be set explicitly)"
    url: "https://nginx.org/en/docs/http/websocket.html"
  - title: "nginx documentation — ngx_http_core_module variables ($host) and nginx source ngx_http_request.c / ngx_http_variables.c (r->headers_in.server is the validated host with the port cut at ':')"
    url: "https://nginx.org/en/docs/http/ngx_http_core_module.html#var_host"
  - title: "MDN — Sec-Fetch-Site header (same-origin, same-site, cross-site, none; only sent to potentially trustworthy URLs)"
    url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Sec-Fetch-Site"
draft: false
---

**Short answer:** In Immich **v4.0.0** and **v4.0.1**, session-cookie requests are rejected when the browser's `Origin` does not match the `Host` header the server received (PR `#33288`), and the nginx example in Immich's own reverse-proxy docs still splits `proxy_set_header` between `server {}` and `location / {}`. In nginx, defining **any** `proxy_set_header` inside `location /` cancels inheritance of **all** `proxy_set_header` lines from the parent block, so `Host` falls back to the default `$proxy_host` — `172.18.1.50:2283` in issue `#34222` — the Socket.IO websocket handshake fails with `ForbiddenException: Cross-origin request blocked`, and the sidebar shows **Server Offline** and version **Unknown** while photos still load. Move all six `proxy_set_header` lines into the same `location /` block and set `Host $http_host` (not `$host`, which drops a non-default port). Issue `#34222` was still open on 2026-12-29, no server-side change shipped in v4.0.1, and the docs fix is still in two open pull requests (`#34581` approved, `#34596`).

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are on this page</strong> if you run Immich <strong>v4.0.0</strong> or <strong>v4.0.1</strong> behind a reverse proxy, the web UI sidebar shows <code>Server Offline</code> and version <code>Unknown</code> while browsing and API calls still work, and <code>docker logs immich_server</code> contains <code>Blocked cross-origin request: origin=..., host=..., sec-fetch-site=...</code> followed by <code>Websocket connection error: ForbiddenException: Cross-origin request blocked</code>. In the reported cases the <code>host=</code> value was the backend address (<code>172.18.1.50:2283</code>) because the nginx config copied the docs example; others had <code>Host $host</code> in a config with a non-standard port; two ran Netbird Reverse Proxy; one used an ASUSTOR App Central install that exposes no nginx config. <strong>Not this problem:</strong> Immich v3.4.3 and earlier — <code>isCrossOriginRequest</code> does not exist in v3.4.3 (<code>request.ts</code> at tag <code>v3.4.3</code>); accessing Immich directly by IP and port, which bypasses the proxy (as the original reporter in #34222 noted); API-key or bearer-token clients, which never enter the cookie branch; a slow or failing upload with <code>413 Request Entity Too Large</code> (<a href="/blog/immich-upload-413-request-entity-too-large-proxy-body-size/">the 413 proxy limit post</a>); and the v4 database upgrade failures (<a href="/blog/immich-v4-postgres-14-to-19-vectorchord-upgrade-fix/">the Postgres 14 to 19 post</a>).</p>
</div>

**Verified against 2026-12-29:** Releases `v4.0.0` (published 2026-12-18T14:12:14Z), `v4.0.1` (2026-12-21T18:21:58Z) and `v3.4.3` (2026-12-16T17:30:38Z). Issue `#34222` (opened 2026-12-18T15:28:16Z by `dohlin`, state **open**, 17 comments, label `good first issue`, last update 2026-12-23T23:46:01Z) and `#34333` (opened 2026-12-21T07:48:05Z by `jameskimmel`, converted to a discussion by `mmomjian` at 2026-12-21T11:22:05Z). PR `#33288` merged 2026-11-23T20:23:42Z (commit `66ea13fc7c12354d025286523736cbd10317e065`). Doc PRs `#34455` (closed unmerged 2026-12-23T13:23:22Z), `#34581` (open, approved by collaborator `mmomjian` 2026-12-28T11:11:56Z) and `#34596` (open 2026-12-28T17:37:44Z, no reviews). Source read at tags `v4.0.0`, `v4.0.1`, `v3.4.3` and `main`: `server/src/utils/request.ts`, `server/src/services/auth.service.ts`, `web/src/lib/stores/websocket.ts`, `web/src/lib/components/shared-components/side-bar/ServerStatus.svelte`, and `docs/docs/administration/reverse-proxy.md` on `main` (headers still split: `Host $http_host` in `server {}`, `Upgrade`/`Connection` in `location / {}`). Nginx docs and source (`ngx_http_variables.c`, `ngx_http_request.c`), MDN `Sec-Fetch-Site`, and the Immich Upgrading page were read the same day.

## Which row is you?

Read the `Blocked cross-origin request` line first — `origin`, `host` and `sec-fetch-site` identify the branch. Only the first two rows are fixed by the nginx config change; the others need a different action.

| What you see (UI + log) | Why it happens | Fix | Watch out |
| :--- | :--- | :--- | :--- |
| Sidebar `Server Offline` / `Unknown`, photos still load; log `WARN [Api:AuthService] Blocked cross-origin request: origin=https://photos.example.com, host=172.18.1.50:2283, sec-fetch-site=undefined` then `ERROR [Api:WebsocketRepository] Websocket connection error: ForbiddenException: Cross-origin request blocked`; nginx config copied from the Immich docs (`Host` in `server {}`, `Upgrade`/`Connection` in `location /`) | A `proxy_set_header` inside `location /` cancels inheritance of all `proxy_set_header` from `server {}`; `Host` reverts to the default `$proxy_host` (backend IP:2283) | Move all six `proxy_set_header` lines into `location /`; keep `Host $http_host` (fix block below) | Deleting only `Upgrade`/`Connection` restores `Host` inheritance but breaks the websocket — the web client uses `transports: ['websocket']` only |
| Log shows `host=photos.example.com` (no port) while you browse `https://photos.example.com:8443` (or any non-default port) | `$host` strips the `:port`; the browser's `Origin` still carries it; Immich compares `new URL(origin).host !== host` | Change `Host $host` to `Host $http_host` | On default 443/80 the port is in neither value, so `$host` can match; the failure is specific to non-standard ports |
| `POST` / `PATCH` / `DELETE` from the browser returns `403 Cross-origin request blocked` while `GET` pages work | State-changing cookie requests are checked when `Sec-Fetch-Site` is missing (falls back to `Origin` vs `Host`) or is `same-site` / `cross-site` | Same nginx fix | `GET`, `HEAD` and `OPTIONS` are skipped unless the request is a websocket upgrade; API keys and bearer tokens skip the cookie check |
| Netbird Reverse Proxy in front; same log with a backend host value | Netbird is not forwarding the client's `Host` header | Enable `Pass Host Header` on the proxy (`corombb`, confirmed by `memo-mv2k`) | Nginx and Netbird are the only proxy setups confirmed in `#34222`; docs also list Caddy, Apache (`ProxyPreserveHost On`) and Traefik examples but no reports for them appear in the thread |
| ASUSTOR AS5404T with the Immich App Central package (`stenknz`), access by direct NAS IP over HTTPS in Chrome: `Server Offline` / `Unknown`; no nginx config to edit | The packaged proxy doesn't preserve the client `Host` | No confirmed workaround in `#34222` as of 2026-12-29 (the comment was unanswered); wait for a package update or raise it with the package maintainer | Don't count on a version downgrade — Immich does not support downgrades |
| Page and API on different origins (iframe, sibling subdomain): `Sec-Fetch-Site: same-site` is blocked even with a correct `Host` | `isCrossOriginRequest` allows only `same-origin` and `none` | Serve Immich from one origin at the root path (docs: sub-path hosting is not supported) | No proxy header can turn a cross-origin page into a same-origin one; use a single hostname |

![Isometric illustration of a silver browser panel on the left, a silver proxy cube ringed in amber in the middle and a dim grey server tower on the right, with glowing mint cubes stopped at the amber ring and the glass pipe to the server pinched shut](/images/immich-v4-server-offline-cross-origin-request-blocked-nginx-host-1.jpg)

## What is failing: one rejected websocket drives the sidebar

"Server Offline" and "Version Unknown" are not two failures — they are one component reading one store. In the web client, `ServerStatus.svelte` imports `serverVersion` and `connected` from `websocketStore`; when `$connected` is false it renders `server_offline` and `unknown` (`web/src/lib/components/shared-components/side-bar/ServerStatus.svelte`). The store connects with Socket.IO over **websocket only** (`web/src/lib/stores/websocket.ts`, v4.0.0):

```ts
const websocket: Socket<Events> = io({
  path: '/api/socket.io',
  transports: ['websocket'],
  reconnection: true,
  forceNew: true,
  autoConnect: false,
});
```

`connected` flips to `true` on the `connect` event, and the displayed version comes from the `on_server_version` event over the same socket. So if the handshake is rejected, both the dot turns red and the version disappears — while REST `GET` requests keep loading photos.

The rejection comes from `isCrossOriginRequest()` in `server/src/utils/request.ts` (v4.0.0 and v4.0.1), called from `AuthService.validate()` only when the session came from the **cookie**:

```ts
// server/src/services/auth.service.ts, v4.0.0
if (session) {
  if (!explicitSession && isCrossOriginRequest(headers, method)) {
    this.logger.warn(
      `Blocked cross-origin request: origin=${headers.origin}, host=${headers.host}, sec-fetch-site=${headers['sec-fetch-site']}`,
    );
    throw new ForbiddenException('Cross-origin request blocked');
  }

  return this.validateSession(session, headers, !!explicitSession);
}
```

The function itself is 20 lines (v4.0.0 = v4.0.1 = main on 2026-12-29):

```ts
// server/src/utils/request.ts
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const isCrossOriginRequest = (headers: IncomingHttpHeaders, method?: string): boolean => {
  const isWebsocket = headers.upgrade?.toLowerCase() === 'websocket';
  if (method && SAFE_METHODS.has(method) && !isWebsocket) {
    return false;
  }

  const site = headers['sec-fetch-site'];
  if (site) {
    return site !== 'same-origin' && site !== 'none';
  }

  const { origin, host } = headers;
  if (!origin) {
    return false;
  }

  return !URL.canParse(origin) || new URL(origin).host !== host;
};
```

Three consequences follow directly from those lines:

1. **GET is free, websocket handshakes are not.** `GET /api/server/ping`, photo lists and thumbnails skip the check because the method is in `SAFE_METHODS` and the request has no `Upgrade: websocket` header. The Socket.IO handshake is a `GET` **with** `upgrade: websocket`, so the skip does not apply and the request is evaluated.
2. **`Sec-Fetch-Site` wins when present.** `same-origin` and `none` pass; `same-site` and `cross-site` fail immediately, without looking at `Host`. MDN documents `same-site` as "same site, including the scheme" — a sibling subdomain counts as same-site, not same-origin.
3. **When `Sec-Fetch-Site` is absent, `Origin` and `Host` must match exactly, port included.** The WebSocket handshake in the `#34222` log carries `sec-fetch-site=undefined` (the field was not sent), so the fallback ran: `origin=https://photos.example.com` against `host=172.18.1.50:2283` → mismatch → 403.

That exact log line, posted by `scarab714` on 2026-12-18, is the signature of the bug:

```text
[Nest] 25 - 12/18/2026, 5:55:01 PM LOG [Api:WebsocketRepository] Websocket Connect: 4fXq4P1_BwcNHQ3tAAAG
[Nest] 25 - 12/18/2026, 5:55:01 PM WARN [Api:AuthService] Blocked cross-origin request: origin=https://photos.example.com, host=172.18.1.50:2283, sec-fetch-site=undefined
[Nest] 25 - 12/18/2026, 5:55:01 PM ERROR [Api:WebsocketRepository] Websocket connection error: ForbiddenException: Cross-origin request blocked
ForbiddenException: Cross-origin request blocked
    at AuthService.validate (file:///usr/src/app/server/dist/services/auth.service.js:214:23)
    at AuthService.authenticate (file:///usr/src/app/server/dist/services/auth.service.js:179:36)
    at WebsocketRepository.authFn (file:///usr/src/app/server/dist/app.module.js:106:79)
    at WebsocketRepository.authenticate (file:///usr/src/app/server/dist/repositories/websocket.repository.js:87:21)
    at WebsocketRepository.handleConnection (file:///usr/src/app/server/dist/repositories/websocket.repository.js:53:37)
[Nest] 25 - 12/18/2026, 5:55:01 PM LOG [Api:WebsocketRepository] Websocket Disconnect: 4fXq4P1_BwcNHQ3tAAAG
```

The header on the first line (`host=172.18.1.50:2283`) is the whole clue: the backend address, not the public hostname. The same check is wired into the maintenance-mode worker (`MaintenanceWorkerService.authenticate`), and `app.module.ts` passes the request method into websocket authentication along both `/api/socket.io` and `/api/futo-backups/socket.io`. It runs **only** when the session came from the cookie: `x-immich-user-token`, `x-immich-session-token`, the `sessionKey` query parameter and `Authorization: Bearer` set `explicitSession`, and the `x-api-key` branch is checked after the session branch — which is why the mobile app with a bearer token and API-key scripts keep working.

This is not a side effect of the PostgreSQL 19 default or the new helmet defaults: `dohlin` (the original reporter) had already been running PostgreSQL 19 for weeks, and PR `#33288` is listed under **Security** in the v4.0.0 release notes. The reference list in the PR's test file (`auth.service.spec.ts`) is the clearest statement of intent:

| Request (session cookie) | `sec-fetch-site` | `origin` vs `host` | Result |
| :--- | :--- | :--- | :--- |
| `POST` from same site | `same-origin` | — | Allowed |
| `POST` after direct navigation | `none` | — | Allowed |
| `POST` `same-site` (sibling subdomain) | `same-site` | — | **Blocked** |
| `DELETE` `cross-site` | `cross-site` | — | **Blocked** |
| `POST` with no fetch metadata, mismatch | missing | `https://blog.immich.cloud` vs `immich.cloud` | **Blocked** |
| `POST` other port | missing | `https://immich.cloud:8080` vs `immich.cloud:2283` | **Blocked** |
| `POST` opaque origin | missing | `null` vs `immich.cloud` | **Blocked** |
| `POST` matching origin | missing | `https://immich.cloud` vs `immich.cloud` | Allowed |
| `POST` with no browser headers at all | missing | missing | Allowed |
| `POST` `cross-site` with `Authorization: Bearer` | `cross-site` | — | Allowed (not a cookie session) |
| WebSocket handshake, same origin | missing | `https://immich.cloud` vs `immich.cloud` | Allowed |
| WebSocket handshake, other origin | missing | `https://blog.immich.cloud` vs `immich.cloud` | **Blocked** |

![Isometric illustration of a tall white plinth with four glass capsules on top and thin tubes running down, sliced by an amber translucent barrier with a single mint cube stopped at it, beside a grey tray and a silver block holding two glass capsules](/images/immich-v4-server-offline-cross-origin-request-blocked-nginx-host-2.jpg)

## Why nginx sends `Host: 172.18.1.50:2283`: the `proxy_set_header` inheritance rule

Nginx documents the rule in one sentence under `proxy_set_header`:

> "These directives are inherited from the previous configuration level if and only if there are no `proxy_set_header` directives defined on the current level."

And its default, when nothing is set at the active level, is not the client's header:

```nginx
proxy_set_header Host $proxy_host;
proxy_set_header Connection close;
```

Now look at the nginx example in Immich's reverse-proxy documentation as it exists on `main` on 2026-12-29:

```nginx
server {
    server_name <public_url>;
    ...
    # Set headers
    proxy_set_header Host              $http_host;      # server {} level
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    ...
    location / {
        proxy_pass http://<backend_url>:2283;
        proxy_set_header   Upgrade    $http_upgrade;    # any proxy_set_header here...
        proxy_set_header   Connection "upgrade";        # ...cancels all four above
    }
}
```

Because `location /` contains two `proxy_set_header` directives, nginx inherits **none** of the four from `server {}`. `Host`, `X-Real-IP`, `X-Forwarded-For` and `X-Forwarded-Proto` are all dropped, and `Host` reverts to the default `$proxy_host` — the name and port from `proxy_pass`, which is `172.18.1.50:2283` in the log above. Before v4.0.0 nothing compared `Host` with `Origin`, so this config worked for years; PR `#33288` (merged 2026-11-23, shipped in v4.0.0 and not in v3.4.3) made it fail. That PR did touch the docs example — it changed `Host $host` to `Host $http_host` — but left the four headers in `server {}`, so the inheritance trap stayed in place.

The thread shows the partial fix and why it misleads: `dohlin` had the two `Upgrade`/`Connection` lines in `location /` on SWAG and reported that removing them made the version show again. Removing them does restore inheritance of `Host` — because the location block then has no `proxy_set_header` at all — but it also stops nginx from forwarding the hop-by-hop `Upgrade` and `Connection` headers (nginx's WebSocket proxying page says they "are not passed from a client to proxied server" unless set explicitly). The Immich web client requests `transports: ['websocket']` only, so the handshake breaks in the other direction. `scarab714` posted the complete fix — all six lines inside `location /` — and `bo0tzz` replied on 2026-12-21: "I finally understand the issue here properly, a PR with @scarab714's suggestion would be welcome!"

## `$host` vs `$http_host`: the port the `Origin` still carries

Even with correct placement, the variable matters. Nginx defines `$host` as:

> "in this order of precedence: host name from the request line, or host name from the 'Host' request header field, or the server name matching a request"

In nginx's source, `$host` returns `r->headers_in.server`, which `ngx_http_validate_host()` fills with the host **cut at the colon** (`host_len = i` on `case ':'`). `$http_host` is different: it is the raw request header field (`$http_<name>`), exactly as the client sent it — port included.

Immich compares `new URL(origin).host !== host`. `URL.host` includes a port when it is not the default for the scheme. So on a non-standard port:

- Browser on `https://photos.example.com:8443` sends `Origin: https://photos.example.com:8443` and `Host: photos.example.com:8443`.
- `Host $host` sends `photos.example.com` (no port) → `new URL(origin).host !== host` → **blocked**.
- `Host $http_host` sends `photos.example.com:8443` → match → allowed.

Three separate reporters in `#34222` landed on the same one-line change: `FrostBird347` ("I realised that I had `proxy_set_header Host $host` instead of `$http_host` and upon changing it to that the proxy works"), `steve4835` ("I fixed the issue by changing this one config line as well"), and `lukasulc` (who also had to move all the other headers into the `location` block). On default ports the browser omits the port from `Origin`, which is why a `$host` config can pass for `https://photos.example.com` and still fail for a port-mapped URL. The docs example shipped `Host $host` before PR `#33288` and `$http_host` after it — which is why `lukasulc` "assumed that the documentation had it like that at some point".

![Isometric illustration of two parallel glass pipes on white plinths: the left pipe has a silver clamp slicing a copper spacer off a mint cube before an amber ring stops it, while the right pipe carries the cube and copper spacer together through a glowing mint ring](/images/immich-v4-server-offline-cross-origin-request-blocked-nginx-host-3.jpg)

## Diagnose before you touch the config

```bash
# 1. Find the failing line and read host= and sec-fetch-site=
docker logs immich_server 2>&1 | grep -E "Blocked cross-origin request|Websocket connection error"

# 2. Confirm the server image (v3.4.3 has no isCrossOriginRequest; v4.0.0 and v4.0.1 do)
docker inspect immich_server --format '{{.Config.Image}}'

# 3. Dump nginx's effective config and look at WHERE proxy_set_header lines sit
sudo nginx -T 2>/dev/null | grep -nE "server_name|location |proxy_set_header|proxy_pass"

# 4. SWAG or nginx in Docker: the same dump from inside the container
docker exec swag nginx -T 2>/dev/null | grep -nE "server_name|location |proxy_set_header|proxy_pass"

# 5. GET is a safe method and skips the check, so REST answers while the websocket fails
curl -s https://photos.example.com/api/server/ping
#   expected: {"res":"pong"} - proving the server itself is up

# 6. Browser: DevTools -> Network -> WS -> /api/socket.io/?EIO=4&transport=websocket
#    status 403 (not 101 Switching Protocols) confirms the rejected handshake
```

Read line 1 as a pointer: `host=` equal to a backend IP/port and line 3 showing `proxy_set_header` inside a `location` block is the inheritance failure. `host=` equal to your public hostname **without** a port while the browser address bar shows a port is the `$host` failure. In both cases line 5 returns `pong` — if the server process were down or restarting, the REST call would fail too.

![Isometric illustration of a brushed silver diagnostic console with three glass indicator tubes (one amber, two mint) and a large magnifying glass over a small silver server tower, with a silver wrench and a blank curled paper scroll on a white plinth](/images/immich-v4-server-offline-cross-origin-request-blocked-nginx-host-4.jpg)

## Fix the proxy config

### nginx (the docs example, fixed)

```nginx
server {
    server_name photos.example.com;

    client_max_body_size 50000M;
    proxy_request_buffering off;
    client_body_buffer_size 1024k;

    # Not affected by the inheritance rule - only proxy_set_header is special
    proxy_http_version 1.1;
    proxy_redirect     off;
    proxy_read_timeout 600s;
    proxy_send_timeout 600s;
    send_timeout       600s;

    location / {
        proxy_pass http://127.0.0.1:2283;   # use your Immich host if the proxy is remote

        # 1. Forward the client's original Host, including any non-default port
        proxy_set_header Host              $http_host;
        # 2. Put the other forwarded headers in the SAME block: one
        #    proxy_set_header here cancels every one at server level
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        # 3. Keep the WebSocket upgrade: the web client uses transports: ['websocket'] only
        proxy_set_header Upgrade           $http_upgrade;
        proxy_set_header Connection        "upgrade";
    }
}
```

If any of the six lines is left in `server {}`, the location block's `proxy_set_header` still cuts it off — move all six. Then test and reload, backing up the file first:

```bash
# 1. Back up the site config before editing (adjust the path to your file)
sudo cp /etc/nginx/conf.d/immich.conf /etc/nginx/conf.d/immich.conf.bak

# 2. Test syntax, then reload without dropping connections
sudo nginx -t && sudo nginx -s reload

# 3. SWAG / nginx inside Docker: same two commands inside the container
docker exec swag nginx -t && docker exec swag nginx -s reload
```

### SWAG (the nginx container used by the original reporter)

`dohlin` runs the nginx **SWAG** container. SWAG is nginx, so the change is the same: edit the Immich proxy config inside the SWAG `config` volume, move all six `proxy_set_header` lines into the `location /` block with `Host $http_host`, then run the container's `nginx -t` and `nginx -s reload` (step 3 above; adjust `swag` to your container name). `memo-mv2k` confirmed that this layout fixed the issue on the same day.

### Netbird Reverse Proxy

`corombb` reported the same failure behind Netbird Reverse Proxy and fixed it by enabling **`Pass Host Header`** on the proxy; `memo-mv2k` confirmed that it worked for them too. No nginx edit is involved on that path.

### Other proxies

The `#34222` thread contains confirmed fixes only for nginx/SWAG and Netbird Reverse Proxy. The Immich docs also list Caddy, Apache and Traefik examples; the Apache example already includes `ProxyPreserveHost On` (whose job is to send the client's `Host` header upstream), and the Caddy and Traefik examples show no host-rewriting directive. If you use one of them and see the same `Blocked cross-origin request` line, the rule is the same: the backend must receive the client's original `Host` header, port included. No reports for those proxies appear in `#34222` as of 2026-12-29.

## Verify the fix

```bash
# 1. Reload the web UI and watch the server log: no new "Blocked cross-origin request" lines
docker logs -f --since 1m immich_server 2>&1 | grep -E "Blocked cross-origin|Websocket (Connect|Disconnect)"

# 2. DevTools -> Network -> WS: /api/socket.io/?EIO=4&transport=websocket returns 101 Switching Protocols
# 3. Sidebar: green dot with Server Online and a version number instead of Server Offline / Unknown
# 4. Run one state-changing action from the UI (star an asset, edit a tag): 2xx/204 instead of 403
```

A quick check without the browser is to compare what your proxy now sends upstream: if the log line in step 1 still appears, its `host=` field tells you exactly what the backend received (`photos.example.com:8443` is correct; `172.18.1.50:2283` or a portless hostname is not).

![Isometric illustration of a silver browser panel and a tall silver server tower connected through a small silver proxy cube by a glass pipe of glowing mint cubes, with a glowing mint ring gate on the proxy and a mint check shield floating above it](/images/immich-v4-server-offline-cross-origin-request-blocked-nginx-host-5.jpg)

## Roll back, and why you should not disable the check

The nginx change is easy to undo:

```bash
# 1. Restore the previous config and reload
sudo cp /etc/nginx/conf.d/immich.conf.bak /etc/nginx/conf.d/immich.conf
sudo nginx -t && sudo nginx -s reload
```

Rolling back the **config** puts you back on v4.0.0/v4.0.1 with the old header split, so `Server Offline` returns — restore only if the new config caused a different problem. Rolling back **Immich** is not a supported fix: the Upgrading page states, "Downgrading to an earlier version, even within the same minor version, is not supported." Functionally, v3.4.3 does not contain `isCrossOriginRequest`, so the check disappears there, but v4 also introduced the PostgreSQL 19 default: after migrating, the way back is a database restore (see <a href="/blog/immich-v4-postgres-14-to-19-vectorchord-upgrade-fix/">the Postgres 14 to 19 post</a>), not a tag swap. Take a backup with the official backup-and-restore procedure before attempting anything like that.

**Don't try to switch the check off.** It is the session-cookie CSRF guard added on purpose in PR `#33288`: state-changing requests and websocket handshakes authenticated by a cookie are rejected unless the browser says `same-origin`/`none` or the `Origin` matches `Host`. There is no setting to disable it, and `server/helmet.json` is not part of this code path — the maintainer's early guess in the thread ("that will be the helmetfile changes") was wrong; `FrostBird347` replaced his custom helmet file with the default and the error persisted. The same PR only added `referrerPolicy: { "policy": "same-origin" }` to `helmet.json`. API-key and bearer-token clients are unaffected by the cookie branch, but the web UI authenticates with the cookie, so the proxy must forward the right `Host`.

## Ten pitfalls that cost a day

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Copying the Immich docs nginx example verbatim | `Server Offline` / `Unknown` right after the v4.0.0 upgrade | The docs on `main` still set `Host` in `server {}` and `Upgrade`/`Connection` in `location /` (2026-12-29). `#34581` (approved 2026-12-28) and `#34596` (open 2026-12-28) move all headers into the location block; neither was merged on 2026-12-29 |
| Deleting only `Upgrade`/`Connection` from `location /` | Version shows again, as `dohlin` saw — but the live connection is flaky or dead | Removing them restores `Host` inheritance but stops nginx from passing hop-by-hop upgrade headers; the web client uses `transports: ['websocket']` only, with no long-polling fallback |
| Keeping `Host $host` | Still blocked even with the layout fixed | `$host` drops the port (`r->headers_in.server`, cut at `:`); `new URL(origin).host` keeps a non-default port. Use `$http_host` |
| Moving `Host` into `location /` but leaving `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto` in `server {}` | The 403 is gone; access logs show the proxy IP and `http` instead of the client's IP and scheme | The inheritance rule drops **all** `proxy_set_header` from the parent once the child defines one. Move all six |
| Using `Host $host:$proxy_port` (nginx's generic pattern) | Still blocked | That sends the upstream port (`2283`), not the public port in the browser's `Origin` |
| Restoring or editing `server/helmet.json`, or chasing CSP | No change at all | Helmet does not implement the cross-origin check — `isCrossOriginRequest` is in `AuthService.validate`. One reporter tested the default helmet file and it did not help |
| Thinking `sec-fetch-site=undefined` means the browser is too old for the check | You go looking for a browser problem | A missing `Sec-Fetch-Site` makes Immich fall back to comparing `Origin` with `Host`, which is exactly the path the websocket handshake took in the reported log. Also, MDN notes the header is only sent to potentially trustworthy URLs |
| Expecting v4.0.1 to include a server fix | You upgrade and the sidebar stays offline | `server/src/utils/request.ts` and the call in `auth.service.ts` are identical at v4.0.0 and v4.0.1; the v4.0.1 release notes list no cross-origin change |
| Serving Immich from a sub-path, an iframe, or a sibling subdomain | Even with a perfect `Host` header, requests are blocked | `isCrossOriginRequest` allows only `same-origin` and `none`; `same-site` is blocked too, and the docs state sub-path hosting is not supported |
| Waiting for a server patch because `#34222` is labeled `good first issue` | Nothing changes | The maintainer asked for a docs PR, not a code change. Meanwhile the working config is the one in this post |

![Isometric illustration of three white plinths: scissors cutting a glass pipe beside an amber ring, a silver toolbox with an amber curved return arrow, and a mint shield with a padlock beside a glass loop of mint cubes around a silver cube](/images/immich-v4-server-offline-cross-origin-request-blocked-nginx-host-6.jpg)

## FAQ

**Why does Immich v4.0.0 show Server Offline and Version Unknown behind nginx?**
Immich v4.0.0 (PR `#33288`, merged 2026-11-23) rejects state-changing requests and WebSocket handshakes that authenticate with the session cookie when the `Origin` header does not match the `Host` header the server received. The nginx example in Immich's reverse-proxy documentation sets `Host`, `X-Real-IP`, `X-Forwarded-For` and `X-Forwarded-Proto` in the `server {}` block but sets `Upgrade` and `Connection` inside `location / {}`. In nginx, defining any `proxy_set_header` in a child block cancels inheritance of every `proxy_set_header` from the parent level, so `Host` falls back to the default `$proxy_host` — the backend address and port, such as `172.18.1.50:2283` in issue `#34222` — and the check logs `Blocked cross-origin request: origin=https://photos.example.com, host=172.18.1.50:2283, sec-fetch-site=undefined` before throwing `ForbiddenException: Cross-origin request blocked`. The web UI gets both the online indicator and the version from its Socket.IO websocket (path `/api/socket.io`, `transports ['websocket']`), so the sidebar shows Server Offline and Unknown while REST browsing still works. Move all six `proxy_set_header` lines into `location /` and use `Host $http_host`.

**I changed Host to `$http_host` and still get Cross-origin request blocked — what is missing?**
Three things to check, in order. First, `$http_host` must be inside the same `location` block as the other forwarded headers: if `Host` is moved but `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`, `Upgrade` and `Connection` stay in `server {}`, inheritance is still cut and the remaining headers are dropped. Second, `$host` strips a non-default port. Nginx's `$host` returns the validated host name without the `:port`, while the browser's `Origin` header (and Immich's `new URL(origin).host` comparison) keeps the port, so `https://photos.example.com:8443` against host `photos.example.com` fails; `$http_host` forwards the raw `Host` header including the port. Third, check what the browser sent: on WebSocket handshakes the log often shows `sec-fetch-site=undefined`, which triggers the `Origin`-vs-`Host` fallback, and a `Sec-Fetch-Site` value of `same-site` or `cross-site` is blocked even with a perfect `Host` header because Immich only allows `same-origin` and `none`. Serve Immich from a single origin at the root path; sub-path hosting is not supported.

**Is this fixed in v4.0.1, or can I just restore `helmet.json` or downgrade?**
No server-side change shipped in v4.0.1 (published 2026-12-21): `server/src/utils/request.ts` is identical at v4.0.0 and v4.0.1, and the check is doing what PR `#33288` intended. Editing or restoring `server/helmet.json` does not help — helmet is not involved in the cross-origin block (one reporter in `#34222` replaced his custom helmet file with the default and the error stayed; the PR only added `referrerPolicy: same-origin` to `helmet.json`). The fix is the nginx documentation example: as of 2026-12-29 the main-branch `reverse-proxy.md` still sets `Host` at server level and `Upgrade`/`Connection` in `location /`; PR `#34581` (approved by a collaborator on 2026-12-28) and PR `#34596` (opened 2026-12-28) are open, and an earlier PR `#34455` was closed without merging. Downgrading to v3.4.3 would avoid the check because v3.4.3 has no `isCrossOriginRequest` function, but Immich states that downgrades are not supported, and the v4 upgrade to PostgreSQL 19 makes the way back a restore, not a tag swap.

## Sources

- immich-app/immich issue `#34222` — `v4.0.0 Upgrade - Server Offline Unknown reported...` (dohlin, opened 2026-12-18T15:28:16Z, open, 17 comments; scarab714's log and fix at 18:10:55Z, corombb's Netbird `Pass Host Header`, memo-mv2k confirmation, FrostBird347/steve4835/lukasulc `$host` → `$http_host`, stenknz ASUSTOR report, bo0tzz reply 2026-12-21T13:29:27Z): https://github.com/immich-app/immich/issues/34222
- immich-app/immich issue `#34333` — `"Server Offline Unknown" error in Chromium Browsers` (jameskimmel, opened 2026-12-21T07:48:05Z, converted to discussion by mmomjian 11:22:05Z; same nginx layout with `Host $http_host` at server level and `Upgrade`/`Connection` in `location /`): https://github.com/immich-app/immich/issues/34333
- immich-app/immich PR `#33288` — `fix(server): reject cross-origin requests that use the session cookie` (bo0tzz, merged 2026-11-23T20:23:42Z, commit `66ea13fc7c12354d025286523736cbd10317e065`; adds `isCrossOriginRequest`, changes docs `Host $host` → `$http_host`, adds `referrerPolicy` to `helmet.json`): https://github.com/immich-app/immich/pull/33288
- immich-app/immich PR `#34581` — `docs: move nginx proxy_set_header directives into location block` (Sunil0517, opened 2026-12-28T06:32:00Z, open; approved by collaborator mmomjian 2026-12-28T11:11:56Z): https://github.com/immich-app/immich/pull/34581
- immich-app/immich PR `#34596` — `Fix nginx reverse proxy example in docs` (fishy, opened 2026-12-28T17:37:44Z, open, no reviews): https://github.com/immich-app/immich/pull/34596
- immich-app/immich PR `#34455` — `docs: move nginx proxy_set_header directives into location block` (Sunil0517, opened 2026-12-23T05:48:44Z, closed without merge 2026-12-23T13:23:22Z): https://github.com/immich-app/immich/pull/34455
- Immich documentation — Reverse proxy (nginx example with `Host $http_host` in `server {}` and `Upgrade`/`Connection` in `location / {}`; Apache example includes `ProxyPreserveHost On`; Caddy and Traefik examples; sub-path not supported): https://docs.immich.app/administration/reverse-proxy/
- Immich documentation — Upgrading ("Downgrading to an earlier version, even within the same minor version, is not supported."): https://docs.immich.app/install/upgrading/
- immich-app/immich — `server/src/utils/request.ts` at v4.0.1 (identical at v4.0.0; `SAFE_METHODS`, `isCrossOriginRequest`; absent at v3.4.3): https://github.com/immich-app/immich/blob/v4.0.1/server/src/utils/request.ts
- immich-app/immich — `server/src/services/auth.service.ts` at v4.0.0 (`validate`: `!explicitSession && isCrossOriginRequest(headers, method)`, warning line, `ForbiddenException('Cross-origin request blocked')`): https://github.com/immich-app/immich/blob/v4.0.0/server/src/services/auth.service.ts
- immich-app/immich — `server/src/maintenance/maintenance-worker.service.ts` at v4.0.0 (same check in maintenance mode): https://github.com/immich-app/immich/blob/v4.0.0/server/src/maintenance/maintenance-worker.service.ts
- immich-app/immich — `web/src/lib/stores/websocket.ts` at v4.0.0 (`io({ path: '/api/socket.io', transports: ['websocket'] })`, `connected`, `on_server_version`): https://github.com/immich-app/immich/blob/v4.0.0/web/src/lib/stores/websocket.ts
- immich-app/immich — `web/src/lib/components/shared-components/side-bar/ServerStatus.svelte` at v4.0.0 (`server_offline` and `unknown` when `$connected` is false): https://github.com/immich-app/immich/blob/v4.0.0/web/src/lib/components/shared-components/side-bar/ServerStatus.svelte
- immich-app/immich release `v4.0.0` (published 2026-12-18T14:12:14Z; lists PR `#33288` under Security) and release `v4.0.1` (published 2026-12-21T18:21:58Z; no cross-origin change): https://github.com/immich-app/immich/releases/tag/v4.0.0
- nginx documentation — `ngx_http_proxy_module`, `proxy_set_header` (default `Host $proxy_host`; inherited "if and only if there are no `proxy_set_header` directives defined on the current level"): https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_set_header
- nginx documentation — WebSocket proxying (`Upgrade` and `Connection` are hop-by-hop headers and must be passed explicitly): https://nginx.org/en/docs/http/websocket.html
- nginx documentation — `ngx_http_core_module` variables (`$host` precedence) and nginx source `ngx_http_request.c` / `ngx_http_variables.c` (`r->headers_in.server` is the validated host with the port cut at `:`): https://nginx.org/en/docs/http/ngx_http_core_module.html#var_host
- MDN — `Sec-Fetch-Site` header (`same-origin`, `same-site`, `cross-site`, `none`; only sent to potentially trustworthy URLs): https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Sec-Fetch-Site

## Related fixes

- [Immich category](/categories/immich/) — all Immich troubleshooting posts.
- [Immich Upload Failed 413 Request Entity Too Large: nginx `client_max_body_size` and Proxy Limits](/blog/immich-upload-413-request-entity-too-large-proxy-body-size/) — the other reverse-proxy failure in Immich, where the limit is the body size rather than the `Host` header.
- [Immich v4.0 "Output stream closed" in AssetGenerateThumbnails: Why Jobs Fail After Upgrade (#34314)](/blog/immich-v4-output-stream-closed-thumbnail-job-failures-fix/) — another v4.0.0/v4.0.1 regression that has no server fix in v4.0.1.
- [Immich v4.0.0 PostgreSQL 14 to 19 Upgrade Fixes: vectors Missing, VectorChord 0.3, 19.tmp Permissions](/blog/immich-v4-postgres-14-to-19-vectorchord-upgrade-fix/) — why rolling the server back to v3.4.3 after v4 is a restore, not a tag swap.
- [Immich External Library Permission Denied: Photos Not Showing](/blog/immich-external-library-permission-denied-photos-not-showing/) — a storage-side "server is up but the UI is empty" case, not a websocket issue.
