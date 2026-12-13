---
title: 'Immich 413 Request Entity Too Large: client_max_body_size on Nginx, NPM, Traefik, Caddy and Cloudflare'
description: 'Immich 413 is not Immich: its upload handler sets no limit. Compare the real body caps in nginx, NPM, Traefik, Caddy, Apache and Cloudflare, then find the hop.'
pubDate: 2026-12-13
updatedDate: 2026-12-13
category: "Immich"
tags:
  - immich
  - nginx
  - reverse-proxy
  - cloudflare
  - upload
testedVersion: "Immich v3.4.2 (stable), v4.0.0-rc.1; nginx 1.28 – 1.30.9; Nginx Proxy Manager 2.9.22 – 2.17.1; Traefik v3.8.2; Caddy v2.11.9; Apache HTTP Server 2.4.54+"
heroImage: "/images/immich-upload-413-proxy-body-size-limits.jpg"
heroImageAlt: "Isometric illustration of a ceramic phone sending a large cube toward a server cabinet through three glass gate frames, the narrowest edged in red"
faq:
  - q: "Does Immich have a maximum upload size setting?"
    a: >-
      No. In v3.4.2 the upload interceptor builds a multer instance with a fileFilter and a custom storage handler and passes no limits object, so there is no fileSize ceiling on the upload path, and the environment-variable reference has no upload-size entry. The only ceilings are the ones the proxies, the CDN and the reverse proxy in front of port 2283 impose, which is why the Immich documentation asks that your reverse proxy allow big enough uploads.
  - q: "Why does an upload fail with 413 from the phone app but work over the LAN?"
    a: >-
      Because the phone was uploading through a public hostname that passes Cloudflare or a proxy, and the LAN path went straight to port 2283 where nothing caps the body. A proxied Cloudflare hostname is limited to 100 MB on Free and Pro and 200 MB on Business, and a Cloudflare Tunnel hostname is proxied the same way. Immich's mobile app accepts several server URLs, so a LAN address for uploads and the public address for everything else is a supported workaround.
  - q: "I set client_max_body_size 0 in Nginx Proxy Manager and now large videos fail with 500 instead of 413. Why?"
    a: >-
      Because you removed the size check and kept the buffering. nginx writes a request body it buffers to a temporary file, and proxy_buffering keeps whole upstream responses on disk, so a multi-gigabyte upload can end in a write failure or a truncated exchange rather than a clean rejection. Nginx Proxy Manager users reported exactly that around 1.5 GB and fixed it by adding proxy_request_buffering off and proxy_buffering off next to the size directive.
sources:
  - title: "Immich Docs — Reverse Proxy (nginx, Caddy, Apache, Traefik examples)"
    url: "https://docs.immich.app/administration/reverse-proxy/"
  - title: "Immich Docs — Environment Variables (ports: IMMICH_PORT 2283)"
    url: "https://docs.immich.app/install/environment-variables/"
  - title: "immich-app/immich v3.4.2 — server/src/middleware/file-upload.interceptor.ts (multer without limits)"
    url: "https://github.com/immich-app/immich/blob/v3.4.2/server/src/middleware/file-upload.interceptor.ts"
  - title: "nginx documentation — ngx_http_core_module: client_max_body_size (default 1m, 0 disables)"
    url: "https://nginx.org/en/docs/http/ngx_http_core_module.html#client_max_body_size"
  - title: "NginxProxyManager/nginx-proxy-manager v2.17.1 — docker/rootfs/etc/nginx/nginx.conf (client_max_body_size 2000m)"
    url: "https://github.com/NginxProxyManager/nginx-proxy-manager/blob/v2.17.1/docker/rootfs/etc/nginx/nginx.conf"
  - title: "NginxProxyManager/nginx-proxy-manager #914 — 413 Request Entity Too Large (open since 2021)"
    url: "https://github.com/NginxProxyManager/nginx-proxy-manager/issues/914"
  - title: "Cloudflare Support — Error 413: plan upload limits and Maximum Upload Size"
    url: "https://developers.cloudflare.com/support/troubleshooting/http-status-codes/4xx-client-error/error-413/"
  - title: "Traefik documentation — HTTP Buffering middleware (maxRequestBodyBytes, default 0)"
    url: "https://doc.traefik.io/traefik/middlewares/http/buffering/"
  - title: "Caddy documentation — request_body directive (max_size, 413)"
    url: "https://caddyserver.com/docs/caddyfile/directives/request_body"
  - title: "Apache HTTP Server 2.4 — core: LimitRequestBody (default 1073741824 since 2.4.54)"
    url: "https://httpd.apache.org/docs/2.4/mod/core.html#limitrequestbody"
  - title: "immich-app/immich #23620 — mobile 413 Payload Too Large through cloudflared"
    url: "https://github.com/immich-app/immich/issues/23620"
draft: false
---

**Short answer:** In Immich v3.4.2 the upload handler builds a multer instance with a `fileFilter` and a custom `storage`, and passes no `limits` object; the environment reference has no upload-size variable either. So a 413 never comes from Immich itself — it comes from the first hop in front of port 2283 that has a smaller ceiling: nginx at **1 MB** by default (Nginx Proxy Manager already ships `2000m`), Apache at **1 GiB** since 2.4.54, Cloudflare at **100 MB** on Free and Pro. Raise that one number and leave the app alone.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if any hop in front of Immich still runs nginx's stock <code>client_max_body_size 1m</code> — a hand-written server block, a bare nginx container, a NAS package. You are exposed in a different place if the public hostname is <em>proxied through Cloudflare</em> (orange cloud or a Tunnel): 100 MB on Free and Pro, 200 MB on Business, and no setting on your server changes it. Apache 2.4.54+ is a third, quieter exposure at 1 GiB. <strong>Not this:</strong> an upload that dies at 60 seconds with <code>499</code> is a Traefik read timeout, and one that reaches 100% and then returns <code>500</code> is proxy buffering hitting disk, not a body limit — neither is fixed by <code>client_max_body_size</code>. <strong>Also not this:</strong> a 413 on a JSON API call that carries no media has a different ceiling again, and none of the numbers in this article apply to it.</p>
</div>

**Verified against 2026-12-13:** Immich's current stable is **v3.4.2** (2026-11-18) with **v4.0.0-rc.1** (2026-12-07) as the only newer tag; no v4 final exists yet. The proxy numbers below come from nginx stable **1.30.9** / mainline 1.31.11, Nginx Proxy Manager **v2.17.1** (2026-11-19), Traefik **v3.8.2** (2026-12-10) and Caddy **v2.11.9** (2026-11-05). Cloudflare's limits are the plan table on its own Error 413 page, and Apache's default is the 2.4 core reference.

## Match the number to the hop before you change anything

Every layer reports the same status code and a different sentence in its log, so start from the size that fails rather than from a config file you have not read.

| Where the upload stops | What you see | Default that decided it | Change |
| :--- | :--- | :--- | :--- |
| About **1 MB**, instantly, before the progress bar moves | HTML page `413 Request Entity Too Large`, response header `Server: nginx`, error log line `client intended to send too large body: … bytes` | nginx `client_max_body_size 1m` | Set an explicit size in the `server` block (or `0` for no check) and reload |
| About **2 GB** through Nginx Proxy Manager | The same nginx 413, in `/data/logs/proxy-host-<id>_error.log` | NPM's own `client_max_body_size 2000m` in its `nginx.conf` | Advanced tab: `client_max_body_size 0;` plus `proxy_request_buffering off;` |
| About **100 MB** (Free/Pro) or **200 MB** (Business) on a public hostname | 413 with `cf-ray` in the headers, and no matching upload line in the origin's access log | Cloudflare's plan maximum upload size | DNS-only record, a LAN URL for uploads, or a higher plan |
| About **1 GiB** behind Apache 2.4.54 or newer | Apache 413; `LimitRequestBody` is unset in the vhost | Apache's new default `LimitRequestBody 1073741824` | Raise it, or `LimitRequestBody 0` |
| At **60 seconds**, with `499` instead of `413` | Traefik access log shows 499; the app logs a cancelled upload | Traefik entrypoint `respondingTimeouts.readTimeout` default `60s` | Raise `readTimeout`/`idleTimeout` to 600s |
| 413 only on routers that list a `buffering` middleware | 413 from Traefik itself, no nginx and no `cf-ray` | `maxRequestBodyBytes` you (or a chart) added | `0` to disable, or raise it |
| 413 only where a Caddyfile has `request_body { max_size … }` | Caddy 413, immediate when `Content-Length` is larger | That directive — Caddy has no default cap | Remove or raise `max_size` |
| Works on `http://host:2283`, fails on the public name | Two different answers for the same file | One of the hops above | Bisect the hops, as in the last section |

![Isometric illustration of a ceramic caliper measuring the narrow opening of a glass gate frame while three cubes of different sizes wait behind it](/images/immich-upload-413-proxy-body-size-limits-1.jpg)

## Immich has no upload ceiling to raise

Two pieces of evidence settle this, and they are the reason the rest of this page is about other people's defaults.

The upload path in `server/src/middleware/file-upload.interceptor.ts` at tag `v3.4.2` constructs multer like this — no `limits`, so no `fileSize` ceiling:

```ts
const instance = multer({
  fileFilter: this.fileFilter.bind(this),
  storage: {
    _handleFile: this.handleFile.bind(this),
    _removeFile: this.removeFile.bind(this),
  },
});
```

And the environment-variable reference lists no upload-size setting at all; the only port it documents is `IMMICH_PORT`, default `2283` (server) and `3003` (machine learning). The v3.4.2 `docker-compose.yml` publishes `'2283:2283'` on `immich-server` itself — there is no nginx container inside the stack that could cap a body before Express sees it.

That makes port 2283 a **reference measurement**: if a file uploads there but not through your hostname, the difference is entirely in the hops you added. If it fails on 2283 as well, stop reading this page and look at disk space, the `/data` volume, or the server log — a full volume produces a failed write, not a 413.

The client messages you will be matching against are not identical either. The web UI surfaces axios's text, `Request failed with status code 413` (immich-app/immich #4228, v1.79.1), while the mobile app wraps it as `TaskConnectionException, response code 413: Payload Too Large` (#23620, v2.2.2). Both mean "a hop in front refused this request", and neither names the hop.

## nginx: 1 MB, decided from the first header

nginx's own documentation is short: `client_max_body_size` defaults to **`1m`**, a request larger than the configured value is answered with `413 (Request Entity Too Large)`, and *"setting size to 0 disables checking of client request body size."* One megabyte is below almost every modern phone photo burst, so a stock server block fails a plain Immich upload — not just video.

The check is worth knowing because it explains the timing. In `ngx_http_core_module.c` the size is compared against the request's `Content-Length` **during the header phase**, before any body byte is read, and the request is finalised as `413`:

```c
if (r->headers_in.content_length_n != -1
    && !r->discard_body
    && clcf->client_max_body_size
    && clcf->client_max_body_size < r->headers_in.content_length_n)
{
    ngx_log_error(NGX_LOG_ERR, r->connection->log, 0,
                  "client intended to send too large body: %O bytes",
                  r->headers_in.content_length_n);
    …
    ngx_http_finalize_request(r, NGX_HTTP_REQUEST_ENTITY_TOO_LARGE);
```

Two consequences. First, the 413 arrives in milliseconds — if your failure takes a minute, it is not this. Second, chunked uploads have no `Content-Length` to compare and take the other path in `ngx_http_request_body.c`, which logs `client intended to send too large chunked body: %O+%O bytes` when the running total crosses the limit.

Immich's own reverse-proxy page already shows the fix, and the comments are the interesting part:

```nginx
server {
    server_name <public_url>;

    # allow large file uploads
    client_max_body_size 50000M;

    # disable buffering uploads to prevent OOM on reverse proxy server and make uploads twice as fast
    proxy_request_buffering off;

    # increase body buffer to avoid limiting upload speed
    client_body_buffer_size 1024k;

    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    proxy_http_version 1.1;
    proxy_redirect off;
    proxy_read_timeout 600s;
    proxy_send_timeout 600s;
    send_timeout 600s;

    location / {
        proxy_pass http://<backend_url>:2283;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

Apply it, test, and reload:

```bash
# 1. Work on a copy so a bad edit cannot take the site down
sudo cp /etc/nginx/sites-available/immich /root/immich.nginx.bak

# 2. Put client_max_body_size in the server block that proxies 2283
sudo grep -n 'client_max_body_size' /etc/nginx/sites-enabled/*

# 3. Validate before reloading; a syntax error here is a site outage
sudo nginx -t

# 4. Reload, not restart, so open connections finish
sudo systemctl reload nginx
```

`nginx -t` printing `syntax is ok` / `test is successful` means the directive parsed; `grep` showing nothing means you edited a file nginx does not include. To confirm the new ceiling without uploading a real asset, send a body of known size to any path and look at the status code:

```bash
# 1. A sparse 300 MB probe file: no real data written
truncate -s 300M /tmp/probe.bin

# 2. Expect anything except 413 if the body cleared nginx (404 from Immich is fine)
curl -s -o /dev/null -w '%{http_code}\n' -X POST \
  --data-binary @/tmp/probe.bin -H 'Content-Type: application/octet-stream' \
  https://immich.example.com/api/server/ping
```

A `413` there means the body never reached Immich. A `404` or `401` means it did.

![Isometric illustration of a long wall of white blocks with one narrow red-glowing slot and a single cube far too large to pass](/images/immich-upload-413-proxy-body-size-limits-2.jpg)

## Nginx Proxy Manager: 2000m is already there

Most "NPM returns 413 on Immich" threads repeat the same advice — add `client_max_body_size` in the Advanced tab — without checking what NPM already sets. Its image ships an `http`-level directive in `docker/rootfs/etc/nginx/nginx.conf`:

```nginx
client_max_body_size          2000m;
```

I checked that line in tags **v2.9.22, v2.10.4, v2.11.3, v2.12.6 and v2.17.1**, so it is not a recent addition. NPM therefore accepts bodies up to **2 GB** out of the box. If a 30 MB photo or a 90 MB video fails through NPM, NPM is not the wall — something in front of it is.

Above 2 GB, the fix is the proxy host's Advanced tab, whose contents the template inserts at **server** level (`{{ advanced_config }}` sits inside the `server` block, before `location /`), so the directive is valid exactly where you paste it:

```nginx
client_max_body_size 0;
proxy_request_buffering off;
proxy_buffering off;
```

`0` removes the check. The other two lines matter because of what happens next: with buffering on, nginx stores the request body in a temporary file under `client_body_temp_path`, and in issue #914 an Immich user reported that `client_max_body_size 0` alone turned a 413 into a **500** at roughly 1.5 GB, and that adding `proxy_request_buffering off;` and `proxy_buffering off;` was what finally made it work. A 500 after a long upload is a different wall, and raising the size number again will not move it.

If you would rather keep a ceiling, set a size that fits your largest expected asset (`client_max_body_size 20g;`) instead of `0`. A finite number is the only thing standing between a runaway client and your disk.

## Cloudflare: the 100 MB that is not in any file on your box

Nothing you edit on the server can change this one. Cloudflare documents the ceiling per plan, with the response text `413 Request Entity Too Large`:

| Plan | Maximum request body |
| :--- | :--- |
| Free | 100 MB |
| Pro | 100 MB |
| Business | 200 MB |
| Enterprise | Up to 5 GB (self-serve on the zone's Network page) |

Two details from that page change the diagnosis. The **Maximum Upload Size** setting on the zone's Network page can be *lowered*, and Cloudflare says so plainly: *"Setting the limit below the size of an incoming request causes a 413."* So a 413 at 50 MB is possible on a plan whose table says 100 MB. And their own listed workarounds are exactly what Immich users end up doing: *smaller, separate requests*, *change your DNS record to DNS-only*, or *upgrade your plan*.

A **Cloudflare Tunnel** public hostname is not a way around it. Tunnel hostnames are proxied records, so the same plan limit applies; `cloudflared` has no upload-size option to raise. Issue #23620 is the clean example: on v2.2.2, through cloudflared on the Free plan, uploads above 100 MB returned `413: Payload Too Large`, the maintainer's answer was to check `client_max_body_size`, and the reporter's actual fix was to configure **multiple network URLs** in the app so that uploads from home went to the LAN address and bypassed Cloudflare entirely.

The trade-offs, in the order I would take them:

- **LAN URL for uploads, public URL for the rest.** Immich's mobile app supports several server URLs and switches by network; no exposure, no plan change. Remote uploads still hit the cap.
- **DNS-only (grey cloud) on the upload hostname.** Removes the cap and removes Cloudflare's protection from that name at the same time — your origin address becomes public DNS. Acceptable for a photo server you already expose by port, harmful if Cloudflare was the reason you had no open ports.
- **Tailscale/WireGuard for remote uploads.** Keeps the public name behind Cloudflare for browsing and sends big files over the tunnel instead.
- **A higher plan.** Business moves the line to 200 MB; Enterprise is the only tier where 5 GB is a setting rather than a sales conversation.

![Isometric illustration of a translucent glass cloud above a narrow tube that a large cube cannot fit through](/images/immich-upload-413-proxy-body-size-limits-3.jpg)

## Traefik and Caddy usually have no cap; Apache has a 1 GiB one

**Traefik** does not limit the request body at the entrypoint. Its entrypoint options include `http.maxHeaderBytes` (1 MB, headers only) and timeouts, but no body-size field; the only documented limiter is the **buffering** middleware, whose `maxRequestBodyBytes` defaults to `0` (unlimited) and which must be attached to the router. If yours answers 413, a middleware in the chain set that value — check the router in the dashboard before editing anything.

What Traefik does do by default is time out. Immich's documentation calls this out for its own example: the `respondingTimeouts` of an entrypoint default to `60s`, so *"videos stop uploading after 1 minute (Error Code 499)"* until you set `readTimeout` and `idleTimeout` to 600s. `499` is the client giving up, not a size refusal; raising `client_max_body_size` anywhere will not touch it.

**Caddy** is the same story with a different directive. `request_body { max_size <value> }` is opt-in, and its documented behaviour is a `413` — immediate when `Content-Length` is already larger, or on the read that crosses the limit otherwise. Immich's Caddy example is a bare `reverse_proxy http://:2283` with no `request_body`, so a stock Caddy install has nothing to raise; if your Caddyfile has the directive, that is your wall.

**Apache** is the one proxy in Immich's documentation that ships a cap. `LimitRequestBody` defaults to **`1073741824`** (1 GiB) in 2.4.54 and later — the reference notes that *"in Apache HTTP Server 2.4.53 and earlier, the default value was 0 (unlimited)"*, and `0` still means unlimited. Immich's Apache example contains `ProxyPass` and timeouts but no `LimitRequestBody`, so a 1.2 GB video on a current Apache returns 413 with nothing in the vhost to explain it:

```apache
# 1. Find out whether the vhost or the server config sets it
sudo grep -RIn 'LimitRequestBody' /etc/apache2 /etc/httpd 2>/dev/null

# 2. Raise it for this vhost only (0 disables the check)
#    LimitRequestBody 0

# 3. Validate and reload
apachectl configtest && apachectl graceful
```

![Isometric illustration of two gauge pedestals, the left one blocked by a red pin and the right one open with a cube sliding past](/images/immich-upload-413-proxy-body-size-limits-5.jpg)

## Find the hop in five commands

The order matters: prove the origin accepts the file, then walk outward. Every step below is read-only until the last one.

```bash
# 1. Something of the size that fails, without writing 300 MB to disk
truncate -s 300M /tmp/probe.bin

# 2. Public hostname: through every proxy and CDN in the path
curl -s -o /dev/null -D /tmp/h-public -w 'public %{http_code}\n' -X POST \
  --data-binary @/tmp/probe.bin -H 'Content-Type: application/octet-stream' \
  https://immich.example.com/api/server/ping

# 3. Origin port directly, on the LAN: no proxy, no CDN
curl -s -o /dev/null -D /tmp/h-origin -w 'origin %{http_code}\n' -X POST \
  --data-binary @/tmp/probe.bin -H 'Content-Type: application/octet-stream' \
  http://192.168.1.10:2283/api/server/ping

# 4. Which edge answered? cf-ray means Cloudflare handled the request
grep -iE '^(server|cf-ray):' /tmp/h-public /tmp/h-origin

# 5. Bypass the CDN but keep the hostname: point the name at the proxy itself
curl -s -o /dev/null -w 'proxy %{http_code}\n' -X POST \
  --data-binary @/tmp/probe.bin -H 'Content-Type: application/octet-stream' \
  --resolve immich.example.com:443:192.168.1.11 \
  https://immich.example.com/api/server/ping
```

Read the four results together: `origin` non-413 and `public` 413 means a hop is refusing; `proxy` 413 narrows it to nginx/NPM/Traefik/Caddy; `proxy` non-413 with `public` 413 moves the blame to Cloudflare. A `cf-ray` header alone does not prove Cloudflare refused the request — it also appears on a 413 that your origin produced and Cloudflare passed through — so compare with the origin result rather than trusting the header.

Then read the refusing layer's own log. For nginx and NPM, the string is the same one the source prints, and the error level outranks the `warn` level NPM writes at, so it lands in the file:

```bash
# nginx on the host
sudo tail -n 200 /var/log/nginx/error.log | grep 'too large body'

# Nginx Proxy Manager: one error log per proxy host
docker exec nginx-proxy-manager sh -c "grep -h 'too large body' /data/logs/proxy-host-*_error.log | tail"

# Traefik: which router and which middleware produced the 413
docker logs traefik --since 10m 2>&1 | grep -E '413|buffering'
```

Only after the size stops mattering should you upload a real file, and that test creates an asset:

```bash
# 1. Direct upload to the origin with an API key (Settings → API Keys)
curl -s -o /dev/null -w '%{http_code}\n' -X POST http://192.168.1.10:2283/api/assets \
  -H "x-api-key: $IMMICH_API_KEY" \
  -F 'assetData=@/tmp/big-test.mp4' \
  -F 'fileCreatedAt=2026-12-13T12:00:00.000Z' \
  -F 'fileModifiedAt=2026-12-13T12:00:00.000Z'

# 2. Same file, same client, public hostname — the only difference is the path
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://immich.example.com/api/assets \
  -H "x-api-key: $IMMICH_API_KEY" \
  -F 'assetData=@/tmp/big-test.mp4' \
  -F 'fileCreatedAt=2026-12-13T12:00:00.000Z' \
  -F 'fileModifiedAt=2026-12-13T12:00:00.000Z'
```

`201` means the asset was created; `200` means Immich recognised a duplicate (the second call usually does). Delete the test asset in the web UI when you are done.

![Isometric illustration of three platforms with a probe line arcing from a blank slab to a glass gate, and a plain cable running underneath straight to the server cabinet](/images/immich-upload-413-proxy-body-size-limits-4.jpg)

## Rollback: config is reversible, a grey cloud is not quite

Every fix above is a line in a file or a field in a panel, so keep a copy before you change it and the undo is one command.

```bash
# 1. Back up the file you are about to edit, with the date in the name
sudo cp /etc/nginx/sites-available/immich /root/immich.nginx.bak.$(date +%F)

# 2. Revert by restoring the copy and testing before reload
sudo cp /root/immich.nginx.bak.2026-12-13 /etc/nginx/sites-available/immich
sudo nginx -t && sudo systemctl reload nginx

# 3. Caddy and Traefik validate the same way
caddy validate --config /etc/caddy/Caddyfile
```

For Nginx Proxy Manager, the Advanced tab is the record: delete the block and save, and NPM regenerates the vhost from its template. For Cloudflare, re-enabling the proxy (orange cloud) restores the plan limit and the protection with it, but the DNS-only interval is not erasable — crawlers that found the origin address during that window keep it — and a plan upgrade is a billing change, not a toggle.

The one genuinely one-way change in this list is `client_max_body_size 0` on an internet-facing proxy with buffering still on: you have removed the only bound on a body that nginx will spool to disk. Prefer a finite value plus `proxy_request_buffering off;`.

![Isometric illustration of a cube passing freely through widened glass gates toward a glowing server cabinet along a lit path](/images/immich-upload-413-proxy-body-size-limits-6.jpg)

## Pitfalls that cost people an evening

| Pitfall | Why it bites | What to do instead |
| :--- | :--- | :--- |
| Adding `client_max_body_size` to a `location` that `proxy_pass` never reaches | The directive applies to the location that matched, not to the vhost | Put it in the `server` block, confirm with `nginx -t` and a probe |
| Reading a 413 as "the server is broken" | Immich has no size limit; the refusal is a hop that has one | Bisect: origin port first, then public, then the proxy |
| Setting `client_max_body_size 0` in NPM and stopping there | Unbounded buffered body; users report 500 at ~1.5 GB | Add `proxy_request_buffering off;` and `proxy_buffering off;`, or use a finite size |
| Blaming NPM for a 100 MB failure | NPM's image already sets `client_max_body_size 2000m` | Look at Cloudflare, then at any proxy between CF and NPM |
| Trusting `cf-ray` as proof Cloudflare refused | Origin 413s are forwarded with the same header | Compare against the origin-port result |
| Testing with the mobile app over cellular | You are measuring the CDN path, not the server | Test on the LAN, or set a LAN URL in the app |
| Chasing a `499` with body-size settings | It is a timeout: Traefik `readTimeout` defaults to 60s | Raise `respondingTimeouts.readTimeout`/`idleTimeout` |
| Editing the Immich container's nginx config | There is no nginx in the v3.4.2 stack; port 2283 is the server | Edit the proxy you added |
| Assuming Apache is unlimited | 2.4.54 changed `LimitRequestBody` default from 0 to 1 GiB | Check `LimitRequestBody` in the vhost |
| Leaving a `request_body { max_size }` from a hardening guide | Caddy honours it and answers 413 before the handler runs | Remove it for the Immich host, or raise it |
| Uploading through a Tunnel to test the Tunnel's limit | Tunnel hostnames are proxied, so the plan limit applies | Test over the LAN or over a VPN |

## Frequently asked questions

### Does Immich have a maximum upload size setting?

No. The v3.4.2 upload interceptor passes multer a `fileFilter` and a custom `storage` and no `limits`, and the environment reference has no upload-size variable. Any ceiling you hit belongs to a proxy, a CDN or Apache in front of port 2283.

### Why does an upload fail with 413 from the phone app but work over the LAN?

Because the phone was uploading through the public hostname, which passes Cloudflare or a proxy, while the LAN path went straight to `2283`. A proxied Cloudflare hostname is capped at 100 MB on Free and Pro and 200 MB on Business, and a Tunnel hostname is proxied the same way. Immich's app accepts several server URLs, so a LAN address for uploads is a supported workaround.

### I set client_max_body_size 0 in Nginx Proxy Manager and now large videos fail with 500 instead of 413. Why?

You removed the size check and kept the buffering. nginx spools a buffered body to a temporary file, so a multi-gigabyte upload can end in a write failure instead of a clean rejection — reported around 1.5 GB in NPM issue #914, fixed by adding `proxy_request_buffering off;` and `proxy_buffering off;`.

## Related fixes

- [Immich Postgres 14 → 16/18/19 with the `-upgrade` tag](/blog/immich-postgres-major-upgrade-tag/) — the same habit of checking the version before changing the image.
- [Immich v3 "could not access file $libdir/vectors"](/blog/immich-libdir-vectors-pgvecto-rs-vectorchord-wedge-fix/) — when the wall is inside Postgres rather than in front of it.
- [Immich smart search "Failed to load model"](/blog/immich-smart-search-model-download-failed/) — a failure that also hides in a container log while the UI shows a generic error.
- [Immich external library permission denied](/blog/immich-external-library-permission-denied-photos-not-showing/) — the other side of a media pipeline: reads that fail instead of writes.
