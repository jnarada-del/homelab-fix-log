---
title: 'Docker 28–29 "docker-proxy" Drops UDP Broadcast Replies With EINVAL (#54502)'
description: "Docker 28.0.4 and 29.10.2 docker-proxy drops IPv4 255.255.255.255 UDP replies with EINVAL: the ipi_spec_dst root cause, PR #54511 status, and workarounds."
pubDate: 2026-12-28
updatedDate: 2026-12-28
category: "Docker"
tags:
  - docker
  - docker-proxy
  - udp
  - broadcast
  - networking
testedVersion: "Docker Engine 28.0.4 (6430e49) & 29.10.2 (d47b472), Linux AMD64/ARM64"
heroImage: "/images/docker-28-29-proxy-udp-broadcast-einval-ipi-spec-dst-fix.jpg"
heroImageAlt: "Isometric illustration of a brushed silver server on a white plinth feeding glowing mint cubes into a transparent glass pipe that fans out into several branches, while the single return pipe passes through a frosted amber ring where the cubes pile up, and one clear side loop carries a mint cube around the amber ring"
faq:
  - q: "Does disabling IPv6 or updating to Docker 29.10.2 fix the EINVAL?"
    a: >-
      No. The failure is IPv4-only: IPv6 has no broadcast address, and PR #54511 leaves IPv6 unchanged (replies to multicast were not looked at either). Updating does not help either. After a maintainer noted that Docker 28.0 is EOL, the reporter reproduced the same result on Docker Engine 29.10.2 (build d47b472) on native AMD64 and ARM64: the backend received all 30 broadcasts, docker-proxy tried to reply from 255.255.255.255, and Linux rejected all 30 sends per architecture with EINVAL, while unicast passed 30/30. moby/moby master's cmd/docker-proxy/udp_proxy_linux.go, read on 2026-12-28, still returns the packet-header destination (cm.Dst) and never reads ipi_spec_dst, so the fix exists only as open PR #54511.
  - q: "Is moby/moby#54511 already merged?"
    a: >-
      No. As of 2026-12-28, PR #54511 (opened 2026-12-23 22:47 UTC by firasmosbehi) is open and not merged, with no reviews and only the meta/ai-assisted label. The author's 2026-12-24 comment asks maintainers to set a milestone and the impact/changelog label, and to re-run failing Windows graphdriver test jobs (a Go runtime crash "unsafe.Slice: len out of range" and a timeout in TestWaitNonBlocked), noting the PR only changes cmd/docker-proxy/*_linux*.go. The reporter ran the harness on Docker Engine 29.10.2 on native AMD64 and ARM64: the base proxy gave 0/30 broadcast replies and 9/24 correct mixed-destination sources; commit 3350a4b restored 30/30 broadcasts but 15/24 mixed sources; commit 7cc49ab gave 30/30 broadcast, 24/24 mixed and 30/30 unicast with no EINVAL. Do not treat it as shipped.
  - q: "Will #54511 preserve the real LAN client IP for UniFi discovery allowlists?"
    a: >-
      No. With the #54511 proxy build, broadcast echoes come back to both clients, but the backend still sees both senders as the bridge gateway (172.18.0.1 in the test) with different proxy-assigned ports. The probes look identical to the service, so a source-IP allowlist can only accept both clients or reject both. That limitation is tracked separately as moby/moby#54512, an open feature request with no comments as of 2026-12-28. In the reporter's UniFi test with an allowlist of 192.0.2.2/32, unicast replies were 2/2 for Client A and 0/2 for Client B, while broadcast replies were 0/2 for both even after #54511. Host networking or macvlan/ipvlan are the documented ways to put the container directly on the LAN. A standalone upstream 24.0.2 UDP proxy test returned 2/2 broadcast echoes per client but also masked both IPs, and the reporter did not test the full Docker 24 daemon or Synology DSM networking.
sources:
  - title: "moby/moby#54502 — docker-proxy drops UDP replies to IPv4 limited broadcasts on Linux (opened 2026-12-23 by nazmasterx; open; labels kind/bug, area/networking/proxy, version/28.0; syscall trace, mixed-destination test, experimental patch)"
    url: "https://github.com/moby/moby/issues/54502"
  - title: "moby/moby#54511 — docker-proxy: fix replies to UDP broadcast datagrams (opened 2026-12-23 22:47 UTC by firasmosbehi; open, not merged as of 2026-12-28; commits 3350a4b and 7cc49ab; +130 −12 in 2 files)"
    url: "https://github.com/moby/moby/pull/54511"
  - title: "moby/moby#54512 — Preserve the client IP for IPv4 limited broadcasts to published UDP ports on Linux bridges (opened 2026-12-23 23:39 UTC by nazmasterx; open; 0 comments)"
    url: "https://github.com/moby/moby/issues/54512"
  - title: "moby/moby#48571 — cmd/docker-proxy: UDP: reply to clients with original daddr (akerouanton; created 2024-10-02, merged 2024-10-15 by thaJeztah; commit 6c6174b3; shipped in Docker Engine 28.0.0)"
    url: "https://github.com/moby/moby/pull/48571"
  - title: "moby/moby — cmd/docker-proxy/udp_proxy_linux.go at v28.0.4 (readDestFromCmsg returns cm.Dst; replyLoop uses ipv4.ControlMessage{Src: serverAddr})"
    url: "https://github.com/moby/moby/blob/v28.0.4/cmd/docker-proxy/udp_proxy_linux.go"
  - title: "moby/moby — cmd/docker-proxy/udp_proxy_linux.go on master (read 2026-12-28; still returns cm.Dst, no ipi_spec_dst handling)"
    url: "https://github.com/moby/moby/blob/master/cmd/docker-proxy/udp_proxy_linux.go"
  - title: "Docker Docs — dockerd reference (--userland-proxy: Use userland proxy for loopback traffic, default true; daemon.json uses the same option names)"
    url: "https://docs.docker.com/reference/cli/dockerd/"
  - title: "Docker Docs — Docker Engine 28 release notes (28.0.0, 2025-02-19, lists moby/moby#48571; 28.0.4, 2025-03-25)"
    url: "https://docs.docker.com/engine/release-notes/28/"
  - title: "Docker Docs — Docker Engine 29 release notes (29.10.2, 2026-12-10)"
    url: "https://docs.docker.com/engine/release-notes/29/"
  - title: "Docker Docs — Host network driver (container shares the host network namespace; port mapping is ignored; no NAT or userland proxy)"
    url: "https://docs.docker.com/engine/network/drivers/host/"
  - title: "Docker Docs — Macvlan network driver (own MAC address per container; host cannot talk to macvlan containers directly without a shim or a second bridge network)"
    url: "https://docs.docker.com/engine/network/drivers/macvlan/"
  - title: "Docker Docs — IPvlan network driver (L2 mode shares the parent MAC; containers cannot ping the underlying host interfaces)"
    url: "https://docs.docker.com/engine/network/drivers/ipvlan/"
  - title: "moby/moby#50652 — daemon/config: disable the userland proxy by default (akerouanton, opened 2025-08-06; open; describes userland-proxy: false trade-offs: br_netfilter required, IPv6 ::1 mappings impossible, source address mangling)"
    url: "https://github.com/moby/moby/pull/50652"
  - title: "Linux man-pages — in_pktinfo(2type): ipi_spec_dst is the preferred source address for replies; ipi_addr is the header destination address; they differ for broadcast or multicast packets"
    url: "https://man7.org/linux/man-pages/man2/in_pktinfo.2type.html"
  - title: "Docker Community Forums — Docker 28.x Not Forwarding Broadcast UDP to Containers (2025-07-04; single unanswered report about the inbound direction, backend receives 0; one reply suggests filing a moby issue)"
    url: "https://forums.docker.com/t/docker-28-x-not-forwarding-broadcast-udp-to-containers/148707"
draft: false
---

**Short answer:** On Docker Engine **28.0.4** (`6430e49`) and **29.10.2** (`d47b472`) with the default userland proxy enabled, a bridge container publishing `-p 0.0.0.0:10001:10002/udp` receives every IPv4 limited broadcast sent to `255.255.255.255:10001` — the backend logged **30/30** on both AMD64 and ARM64 — but the client receives **0/30** replies, while ordinary unicast passes **30/30**. `docker-proxy` takes the datagram's packet-header destination (`ipi_addr=255.255.255.255`) and passes it back as the reply source in `IP_PKTINFO`'s `ipi_spec_dst`, and Linux rejects every `sendmsg` with `-1 EINVAL (Invalid argument)`. The regression came from PR **#48571** (merged 2024-10-15, shipped in Docker Engine 28.0.0); the two-commit fix, PR **#54511**, is **open and not merged as of 2026-12-28**, and its reporter-verified build restores **30/30** broadcast replies, **24/24** mixed-destination source addresses and **30/30** unicast with zero `EINVAL`, though the backend still sees the bridge gateway IP instead of the client (#54512).

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are on this page</strong> if you run Linux Docker Engine <strong>28.0.0 or later</strong> (the report tests <strong>28.0.4</strong>, build <code>6430e49</code>, and <strong>29.10.2</strong>, build <code>d47b472</code>, on Ubuntu 24.04.5 LTS, Linux 7.0.0-1020-azure, AMD64 and ARM64), publish a UDP port from a bridge-network container with the default <code>--userland-proxy=true</code> (for example <code>-p 0.0.0.0:10001:10002/udp</code>), and a LAN client sends a limited broadcast to <code>255.255.255.255</code> that reaches the backend (its log shows the request) but gets no reply. Ordinary unicast in the same setup passes 30/30. <strong>Unaffected or not this bug:</strong> unicast traffic (30/30 on every proxy build in the report); IPv6 (PR #54511 leaves IPv6 unchanged — there is no IPv6 broadcast, and multicast was not examined); Engine 27.x and older (they predate #48571, which the Docker Engine 28 release notes list under 28.0.0); and a container that never receives the broadcast at all (that is a different direction — see the note below the decision table). <strong>Not this bug either:</strong> <a href="/blog/docker-29-nftables-ip-forward-drop-sigabrt/">Docker 29 nftables forwarding drops and SIGABRT</a>, <a href="/blog/docker-29-containerd-image-store-docker-images-empty/">an empty <code>docker images</code> after the image-store switch</a>, <a href="/blog/docker-29-client-version-too-old-minimum-api-1-44-1-40/">the API 1.44 minimum client version error</a>, and <a href="/blog/dockerd-29-sigsegv-daemon-json-max-count-log-opts/">a dockerd 29 SIGSEGV from <code>max-count</code> in <code>daemon.json</code></a>.</p>
</div>

**Verified against 2026-12-28:** moby/moby#54502 (opened 2026-12-23 13:26 UTC by `nazmasterx`; open; labels `kind/bug`, `area/networking/proxy`, `version/28.0`; 4 comments) and moby/moby#54512 (opened 2026-12-23 23:39 UTC by `nazmasterx`; open; 0 comments), both read from the GitHub API on 2026-12-28. PR #54511 (opened 2026-12-23 22:47 UTC by `firasmosbehi`; **open, not merged**; mergeable; 2 commits `3350a4b` and `7cc49ab`; label `meta/ai-assisted`; 2 comments; no reviews) also read from the API the same day. PR #48571 (created 2024-10-02, merged 2024-10-15 by `thaJeztah`). Docker Engine release notes: 28.0.0 (2025-02-19) lists #48571; 28.0.4 (2025-03-25); 29.10.2 (2026-12-10). `cmd/docker-proxy/udp_proxy_linux.go` read from the `v28.0.4` tag and from `master` on 2026-12-28. The `dockerd` reference lists `--userland-proxy` with default `true`.

## Which row is your UDP broadcast failure?

Match the symptom to a row before touching a firewall or a network driver. Only rows 1 and 2 are the `docker-proxy` reply path fixed by PR #54511; row 3 is the separate source-IP limit that PR #54511 does not fix.

| Symptom / error string | Actual cause | Fix status (2026-12-28) | What to do |
| :--- | :--- | :--- | :--- |
| Linux bridge container, `-p 0.0.0.0:10001:10002/udp`, default userland proxy. A LAN client sends `SO_BROADCAST` to `255.255.255.255:10001`; backend log shows **30/30** received, client gets **0/30** replies; unicast **30/30**. Engine 28.0.4 (`6430e49`) or 29.10.2 (`d47b472`), AMD64 and ARM64 | `docker-proxy` replies with `ipi_spec_dst=255.255.255.255`, the received datagram's header destination (`ipi_addr`). Linux rejects every `sendmsg` with `EINVAL`. Regression from #48571, which shipped in Docker Engine 28.0.0 | **No merged fix.** #54502 open; PR #54511 open, not merged (opened 2026-12-23 22:47 UTC) | Confirm with `strace` on the proxy (commands 3–5). Wait for #54511 or pick a mitigation from the comparison table. Do not chase firewall rules when the syscall itself returns `EINVAL` |
| One client socket alternates a limited broadcast, the primary host address and a secondary host address through the same published UDP port. Replies arrive for all of them, but many carry the wrong source address (stock proxy: **9/24** expected; `ipi_spec_dst`-only build: **15/24**) | Second bug: `connTrackKey` holds only the client IP and port plus replying IP is absent, so the first datagram's chosen reply address is reused for every later destination from that socket | Fixed only by the second commit `7cc49ab` in PR #54511 (open, not merged) | If you build or test a patched proxy, take both commits and keep `TestUDPReplyAddressPerDestination` |
| After a #54511 proxy build: broadcast echo replies arrive, but the backend sees **both** LAN clients as the bridge gateway `172.18.0.1` with different proxy-assigned ports. A source-IP allowlist accepts both or rejects both (for example UniFi discovery) | The proxy opens a new flow to the backend from the bridge gateway. Preserving the sender IP for proxied broadcasts is outside #54502 and #54511 | **Not fixed by #54511.** Tracked as #54512 (open `kind/feature`, 0 comments) | If the service needs the real client IP, use host networking or macvlan/ipvlan, or switch the app to unicast where it supports it |
| Same broadcast test but the backend receives **0** of the broadcasts (while #54502 reports 30/30 reached the backend) | Not the #54502 reply path. The report says the echo server received every broadcast; an unresolved Docker Community Forums thread (2025-07-04) describes the inbound direction failing on 28.0.4, but it has no confirmed moby issue or fix | Not covered by #54502, #54511 or #54512 | Check bridge/DNAT forwarding and any firewall before blaming `docker-proxy`; treat the forum report as unconfirmed |
| "Is my older Engine affected?" — 27.x or earlier, or 28.0.x | #48571 (the change that introduced `IP_PKTINFO` reply-from-original-destination) first appears in the Docker Engine 28.0.0 release notes (2025-02-19). #54502 was reported and re-tested only on 28.0.4 and 29.10.2 | No runtime data for 27.x in the thread | Do not cite #54502 as a 27.x bug. The affected boundary documented in the sources starts at 28.0.0 |

![Isometric illustration of a brushed silver server tower on a white plinth sending glowing mint cubes into a transparent glass pipe that splits toward several small silver boxes, with a frosted amber ring blocking the single return pipe on the right](/images/docker-28-29-proxy-udp-broadcast-einval-ipi-spec-dst-fix-1.jpg)

## Where the `EINVAL` comes from: `ipi_addr` vs `ipi_spec_dst`

The reporter ran a UDP echo server inside a bridge container with the userland proxy enabled, published `-p 0.0.0.0:10001:10002/udp`, and sent `01 00 00 00` from a second host on the link using a fresh socket with `SO_BROADCAST` set. The backend logged every datagram. Tracing `recvmsg` and `sendmsg` on the IPv4 `docker-proxy` process the daemon launched showed the whole failure in two lines:

```text
# Stock docker-proxy on 28.0.4 and 29.10.2 (strace from #54502, abbreviated)
recvmsg(... ipi_spec_dst=192.0.2.1, ipi_addr=255.255.255.255 ...) = 4
sendmsg(... ipi_spec_dst=255.255.255.255 ...) = -1 EINVAL (Invalid argument)

# With the ipi_spec_dst reply (the experimental fix in #54502; PR #54511's 3350a4b does the same)
sendmsg(... ipi_spec_dst=192.0.2.1 ...) = 4
```

The Linux `in_pktinfo` structure has two different fields for exactly this reason: `.ipi_spec_dst` is "the preferred source address for replies to the given packet", while `.ipi_addr` is "the destination address in the packet header". They are "usually the same, but can differ for broadcast or multicast packets". For a limited broadcast the header destination is `255.255.255.255` — not a valid source address — while `ipi_spec_dst` is the local address (`192.0.2.1` in the trace) that can actually be used to reply.

The proxy was not always built this way. The code in `cmd/docker-proxy/udp_proxy_linux.go` at `v28.0.4` takes the destination straight from the control message and later uses it as the reply source:

```go
// moby/moby v28.0.4 — cmd/docker-proxy/udp_proxy_linux.go (abridged)
func readDestFromCmsg(oob []byte, ipVer ipVersion) (_ net.IP, err error) {
    // ...
    if ipVer == ip4 {
        cm := &ipv4.ControlMessage{}
        if err := cm.Parse(oob); err != nil {
            return nil, err
        }
        return cm.Dst, nil   // ipi_addr — 255.255.255.255 for a limited broadcast
    }
    // ...
}

// replyLoop builds the outgoing control message with that address as the source:
if proxy.ipVer == ip4 {
    cm := &ipv4.ControlMessage{Src: serverAddr}
    oob = cm.Marshal()
}
// ...
written, _, err := proxy.listener.WriteMsgUDP(readBuf[i:read], oob, clientAddr)
if err != nil {
    return   // no log line; the flow entry is removed on return
}
```

That `cm.Dst` path is what **PR #48571** ("cmd/docker-proxy: UDP: reply to clients with original daddr") introduced. Its rationale was valid for unicast on a multihomed host (every Docker host is multihomed, with `eth0` plus `docker0`): the kernel's heuristic for picking a UDP reply source can choose an address that does not match what the client sent to, so the client drops the reply and returns ICMP Port Unreachable. #48571 enabled `IP_PKTINFO` on the proxy socket, extracted the original destination address for each new conntrack entry, and passed a control message with that address on each reply. For unicast, that address is the one the client used and everything works (30/30). For a limited broadcast, `ipi_addr` is `255.255.255.255`, which Linux refuses as a source in `sendmsg`, so all 30 sends per architecture came back `EINVAL`. The maintainer comment on #11998 (2025-01-06) said #48571 "will be released in v28.0", and the 28.0.0 release notes list it as "UDP ports published by a container are now reliably accessible by containers on other networks, via the host's public IP address."

![Isometric illustration of a brushed silver console on a white plinth with a glass pipe junction, a frosted amber ring on the outgoing pipe and a small silver valve lever turning a glowing mint cube toward a clear glass loop](/images/docker-28-29-proxy-udp-broadcast-einval-ipi-spec-dst-fix-2.jpg)

## Confirmed versions and architectures

The reporter re-tested after the maintainer (`thaJeztah`) noted that Docker 28.0 is EOL and asked whether the current 29.x line reproduces it. It does: both versions fail identically on both native runner architectures, and a clean build of `v28.0.4` reproduced it as well.

| Version (build) | Runner, OS, kernel | Backend receives broadcast | Client receives reply | Unicast | `sendmsg` result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Docker Engine 28.0.4 (`6430e49`), docker-proxy 28.0.4 | Native AMD64; Ubuntu 24.04.5 LTS; Linux 7.0.0-1020-azure | 30/30 | **0/30** | 30/30 | 30/30 sends rejected with `EINVAL` |
| Docker Engine 28.0.4 (`6430e49`), docker-proxy 28.0.4 | Native ARM64; same OS and kernel | 30/30 | **0/30** | 30/30 | 30/30 sends rejected with `EINVAL` |
| Docker Engine 29.10.2 (`d47b472`) | Native AMD64; same lab image | 30/30 | **0/30** | 30/30 | 30/30 sends rejected with `EINVAL` |
| Docker Engine 29.10.2 (`d47b472`) | Native ARM64; same lab image | 30/30 | **0/30** | 30/30 | 30/30 sends rejected with `EINVAL` |

The lab ran in GitHub Actions on native runners: separate network namespaces, two virtual links, three client IPv4 addresses, and a default bridge with the userland proxy enabled. Each client sent ten probes per published-port case. The reporter verified the running executable and its parent process before attaching `strace`. Runtime results in #54502 are for 28.0.4; the 29.10.2 result comes from the follow-up comment and the PR #54511 harness. The reported lab configuration, not every distribution or kernel, is what these numbers cover.

## Two bugs, two commits: what PR #54511 changes

The first commit, `3350a4b` ("docker-proxy: reply to UDP broadcasts from a local address"), replaces `readDestFromCmsg` with `readReplyAddrFromCmsg` and adds `readSpecDst`, which reads `ipi_spec_dst` with `golang.org/x/sys/unix` because `golang.org/x/net/ipv4.ControlMessage` does not expose it:

```go
// PR #54511 commit 3350a4b — read ipi_spec_dst from the IP_PKTINFO control message
func readSpecDst(oob []byte) (net.IP, error) {
    msgs, err := unix.ParseSocketControlMessage(oob)
    if err != nil {
        return nil, err
    }
    for _, msg := range msgs {
        if msg.Header.Level == unix.IPPROTO_IP && msg.Header.Type == unix.IP_PKTINFO && len(msg.Data) >= unix.SizeofInet4Pktinfo {
            // struct in_pktinfo: ipi_ifindex, ipi_spec_dst, ipi_addr.
            return net.IP(slices.Clone(msg.Data[4:8])), nil
        }
    }
    return nil, nil
}
```

On its own, that fix gets broadcast replies back (30/30) but exposes the second bug. The UDP proxy's connection-tracking table is keyed only by the client's IP and port, so a client that uses one socket to send to several local addresses (broadcast plus primary and secondary unicast) reuses the flow created by its first datagram and receives every reply from that first address. The reporter's mixed-destination test saw the stock proxy return the expected source **9/24** times; the `ipi_spec_dst`-only build got **15/24**. The second commit, `7cc49ab` ("docker-proxy: track UDP flows per reply address"), adds the reply address to the key:

```go
// PR #54511 commit 7cc49ab — flow key includes the reply address
type connTrackKey struct {
    IPHigh uint64
    IPLow  uint64
    Port   int
    // Local is the address replies are sent from. A client using one socket to
    // send to several local addresses needs a flow for each of them.
    Local string
}
```

The PR adds two unit-level regression tests, `TestUDPBroadcastReply` (limited and subnet broadcast) and `TestUDPReplyAddressPerDestination`, and changes only `cmd/docker-proxy/udp_proxy_linux.go` and its test file (+130 −12 in 2 files). The full chain from the buggy code to both fixes, measured by the reporter's harness on Docker Engine 29.10.2 with the proxy built from each revision on native AMD64 and ARM64:

| Proxy build | Reply source | Limited-broadcast replies | Mixed-destination correct source | Unicast | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `#48571` stock (28.0.4 / 29.10.2) | header destination (`cm.Dst` = `255.255.255.255`) | **0/30** | **9/24** | 30/30 | 30/30 sends per architecture rejected with `EINVAL` |
| + commit `3350a4b` | `ipi_spec_dst` | **30/30** | **15/24** | 30/30 | broadcast fixed; mixed destinations still inherit the first reply address |
| + commit `7cc49ab` | `ipi_spec_dst`, reply IP in `connTrackKey` | **30/30** | **24/24** | 30/30 | no `EINVAL` reported; both architectures identical |

The mixed test used a second listener on port 10011 with the same proxy binary so unicast could not bypass the proxy through DNAT; each client alternated limited broadcast, primary and secondary unicast addresses in both orders, while the separate unicast control to secondary addresses passed 6/6 in every variant. The author's own test run used a `golang:1.27.5` linux/arm64 container: the new tests fail without their fix and pass with it, `-race` passes, the UDP tests passed 20 times in a row, and `golangci-lint` v2.15.0 reported no issues on `cmd/docker-proxy`. The author did not run integration tests or amd64; the reporter's AMD64 and ARM64 runs cover that gap for the harness, and the reporter also reported that the UDP race tests and 20 repeats of the new tests passed.

**Status of PR #54511 (2026-12-28):** open, not merged. It was opened 2026-12-23 22:47 UTC, is marked mergeable, and has no reviews. Its only label is `meta/ai-assisted`; the author states Claude Code wrote the code, tests and description, and the issue reporter credits ChatGPT Codex for the test harness, trace analysis and report draft. `validate-milestone` and `check-changelog` are red, along with a Windows graphdriver unit-test job and one graphdriver containerd integration-test job. In a comment on 2026-12-24 21:08 UTC the author asked a maintainer for a milestone and the `impact/changelog` label, attributed the two failed test jobs to a Go runtime crash (`unsafe.Slice: len out of range`) and a timeout in `TestWaitNonBlocked`, noted that the PR only touches `cmd/docker-proxy/*_linux*.go`, and asked for a re-run. There was no maintainer reply in the PR thread as of 2026-12-28. IPv6 is unchanged by the PR: it has no broadcast, and replies to multicast were not looked at.

![Isometric illustration of two brushed silver stepped gates on white plinths linked by a glass pipe of glowing mint cubes, with a frosted amber ring on the first gate and a clear mint ring on the second, plus a small glass column filled with mint cubes](/images/docker-28-29-proxy-udp-broadcast-einval-ipi-spec-dst-fix-3.jpg)

## The second limit: #54512 and the bridge gateway source IP

Even with a #54511 build, a proxied broadcast reaches the backend from the bridge gateway, not from the LAN client. The reporter files this separately as #54512 because it is a design limit, not the `EINVAL` bug. From the backend's perspective, unicast shows the real client IP; proxied broadcast shows the gateway for everyone.

| Observation (#54512; Engine 29.10.2, docker-proxy built from `7cc49ab`; UniFi listener on `10001:10002/udp` allows only `192.0.2.2/32`) | Client A | Client B |
| :--- | :--- | :--- |
| Unicast peer IP | 192.0.2.2 | 192.0.2.3 |
| Broadcast peer IP | 172.18.0.1 | 172.18.0.1 |
| Broadcast echo replies | 2/2 | 2/2 |
| Filtered UniFi unicast replies | 2/2 | 0/2 |
| Filtered UniFi broadcast replies | 0/2 | 0/2 |

| Question | #54502 (the `EINVAL` bug) | #54512 (the client-IP limit) |
| :--- | :--- | :--- |
| What it is | Bug report: client gets no reply to a limited broadcast on a published UDP port | Feature request: could a future release offer an opt-in way for a bridged UDP service to see the original sender IP and port on limited broadcasts? |
| State on 2026-12-28 | Open, `kind/bug`, `area/networking/proxy`, `version/28.0`; 4 comments | Open, `kind/feature`; 0 comments |
| What breaks | `docker-proxy` replies from `255.255.255.255`; Linux returns `EINVAL`; client receives 0/30 | Backend sees both clients as the bridge gateway `172.18.0.1` with different proxy ports; source-IP allowlists cannot tell clients apart |
| Does PR #54511 fix it? | Yes in the reporter's harness: 30/30 broadcast, 24/24 mixed, 30/30 unicast, no `EINVAL` | **No.** Probes are identical to the service, so an allowlist accepts both or rejects both |
| Unicast behavior | Already worked: 30/30 on stock builds | Real client IP is visible on unicast (192.0.2.2 and 192.0.2.3 in the test) |
| What to do about it | Track or apply PR #54511 | If you need the real sender IP, use `network_mode: host`, macvlan/ipvlan, or a unicast path where the application allows it |

Two comparisons from #54512 are worth keeping straight. In a separate Engine 28.0.4 test, a lab-only `tc` rule that rewrote the broadcast destination to the published host address before Docker handled it preserved the sender: Client A received 2/2 filtered UniFi replies and Client B 0/2; removing the rule returned both clients to 0/2. That is a lab demonstration, not a supported fix. And the reporter's Synology runs Docker 24.0.2: a standalone test of the upstream 24.0.2 UDP proxy returned 2/2 broadcast echoes per client while masking both IPs — the proxy alone was tested, not the full Docker 24 daemon or the Synology DSM networking path. In other words, #54511 restores replies; it does not restore the client IP on broadcast, and older proxy code masked the address too.

![Isometric illustration of two small glowing mint cubes entering a transparent glass tunnel wearing identical brushed silver visors, emerging as two matching silver cubes in front of a large brushed silver backend box](/images/docker-28-29-proxy-udp-broadcast-einval-ipi-spec-dst-fix-4.jpg)

## Diagnose it on your host

Run these on the Docker host. Steps 1–3 are read-only; step 4 needs `sudo` because `docker-proxy` runs as root. Have a second machine on the same LAN segment ready for step 5.

```bash
# 1. Pin the Engine version and build hash; the server side is what matters.
docker version --format '{{.Server.Version}} {{.Server.GitCommit}}' 2>/dev/null || docker version
# Reported values: 28.0.4 6430e49 and 29.10.2 d47b472 (Ubuntu 24.04.5 LTS, Linux 7.0.0-1020-azure).
# #48571 first shipped in Docker Engine 28.0.0 (2025-02-19) per the 28.x release notes.
```

```bash
# 2. Check whether the userland proxy has been disabled (default is true per the dockerd reference).
grep -n 'userland-proxy' /etc/docker/daemon.json 2>/dev/null \
  || echo 'no userland-proxy key in /etc/docker/daemon.json (default = true)'
# "userland-proxy": false means docker-proxy is not started for published ports, so #54502's path is not in play.
```

```bash
# 3. Find the docker-proxy process that owns the published UDP port.
sudo ss -ulpn | grep ':10001 '
pgrep -af 'docker-proxy.*-host-port 10001'
# Typical argv: docker-proxy -proto udp -host-ip 0.0.0.0 -host-port 10001 \
#   -container-ip 172.17.0.2 -container-port 10002
# If no docker-proxy process exists for 10001, you are on the NAT-only path (userland proxy disabled).
```

```bash
# 4. Trace recvmsg/sendmsg on that proxy while a LAN client sends one limited broadcast (step 5).
PROXY_PID=$(pgrep -f 'docker-proxy.*-host-port 10001' | head -n1)
sudo strace -f -p "$PROXY_PID" -e trace=recvmsg,sendmsg -s 256 2>&1 \
  | grep -E 'ipi_spec_dst|ipi_addr|EINVAL'
# Stock proxy (abbreviated from #54502):
#   recvmsg(... ipi_spec_dst=192.0.2.1, ipi_addr=255.255.255.255 ...) = 4
#   sendmsg(... ipi_spec_dst=255.255.255.255 ...) = -1 EINVAL (Invalid argument)
# A proxy replying from ipi_spec_dst (the #54502 experimental fix; PR #54511 commit 3350a4b):
#   sendmsg(... ipi_spec_dst=192.0.2.1 ...) = 4
```

```bash
# 5. Send the probe from a second host on the link: fresh socket, SO_BROADCAST, 4-byte payload.
python3 - <<'PY'
import socket
s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
s.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
s.settimeout(2)
s.sendto(b'\x01\x00\x00\x00', ('255.255.255.255', 10001))
try:
    print('reply:', s.recvfrom(64))
except TimeoutError:
    print('no reply')
PY
# "no reply" is the #54502 symptom. Compare with unicast to the host address:
#   s.sendto(b'\x01\x00\x00\x00', ('192.0.2.1', 10001))  -> 30/30 in the report.
```

```bash
# 6. See both legs on the host: LAN-side inbound (10001) and the backend leg to the container (10002).
sudo tcpdump -ni any 'udp and (port 10001 or port 10002)' -c 20 -vv
# In the report the backend received 30/30; if you see zero on the 10002 leg, you are not in #54502.
```

```bash
# 7. Watch the backend's namespace directly if the container has no packet tooling.
sudo nsenter -t "$(docker inspect -f '{{.State.Pid}}' <container>)" -n \
  tcpdump -ni any udp port 10002 -c 5 -vv
# Or simply read the application log inside the container: the report's echo server logged all 30 probes.
```

```bash
# 8. For reference, the published mapping as Docker sees it.
docker port <container> 10002/udp
# Expected: 0.0.0.0:10001
```

## Workarounds and what they actually preserve

There is no merged upstream change as of 2026-12-28. Before picking a row, note that "broadcast replies work" and "the backend sees the real client IP" are two different requirements: only the rows that take the port mapping out of the proxy's hands satisfy both.

| Option | Real LAN client IP at the backend? | Broadcast replies (evidence) | Scope and requirements | Homelab trade-offs |
| :--- | :--- | :--- | :--- | :--- |
| Wait for / track PR #54511 | Unicast: yes. Broadcast: no — still the bridge gateway (#54512) | Reporter harness: 30/30 broadcast, 24/24 mixed, 30/30 unicast, no `EINVAL`; **not merged** as of 2026-12-28 | Upstream only; no config change | Nothing to apply yet; check the PR state rather than upgrading and hoping. |
| Run a self-built `docker-proxy` from the PR #54511 branch (both commits) | Unicast: yes. Broadcast: no (gateway) | Author tests pass (unit, `-race`, 20 repeats, `golangci-lint`); reporter harness 30/30 and 24/24 | Unsupported: replacing the daemon's proxy binary by hand; the PR has not run integration tests or amd64 on the author's side (the reporter covered native AMD64/ARM64 with the harness); Engine package updates overwrite the file; IPv6 untouched | Only for a lab or a host you can babysit; keep a copy of the packaged binary so rollback is one `cp` away. |
| `"userland-proxy": false` in `/etc/docker/daemon.json` | The proxy process is gone; Docker's docs and PR #50652 describe the userland proxy as mangling the source address | **Not tested in #54502, #54511 or #54512.** The failing `sendmsg` lives in `docker-proxy`, so that code path does not run — but no result in these threads shows the NAT-only path delivering limited-broadcast replies | Daemon-wide; daemon restart required; IPv4 loopback goes through `route_localnet`; IPv6 `::1` port mappings do not work; `br_netfilter` is required for connections from other containers (PR #50652; 27.4.0 release notes); duplicating the option in `daemon.json` and on the command line makes the daemon fail to start | Cheap single-host experiment: back up `daemon.json`, restart, test a broadcast probe before relying on it. Restarting stops running containers. |
| `network_mode: host` | **Yes** — the container shares the host's network namespace; there is no NAT and no userland proxy | The app binds the port directly on the host; published ports are ignored with a warning ("Published ports are discarded when using host network mode") | Per container; cannot use `-p`; port conflicts become host-wide; the container loses network isolation. Docker Desktop needs 4.34+ with host networking enabled | Good for one LAN-discovery service (a controller or echo service) on a dedicated host; poor if the service must share ports 53/80/443 with others. |
| `macvlan` or `ipvlan` (L2) | **Yes** — the container has its own IP on the LAN and there is no port mapping | No proxy involved; the container is a direct LAN peer | New Docker network with `-o parent=<iface>`, subnet and gateway; macvlan needs a promiscuous-capable switch port and assigns a MAC per container; macvlan containers cannot talk to the host directly (Linux kernel restriction — add a host macvlan shim or a second bridge network); ipvlan L2 shares the parent MAC and containers cannot ping the underlying host interfaces; macvlan is not supported in rootless mode and many cloud providers block it | Clean fix if your router/switch allows extra MACs/IPs, but you manage IP addressing and lose the bridge's isolation habits. |
| Switch the application to unicast (point it at the host's IP instead of `255.255.255.255`) | **Yes** — unicast peer IP was 192.0.2.2 / 192.0.2.3 in the #54512 test and the allowlist filtered unicast 2/2 vs 0/2 | Not applicable — unicast already passes 30/30 on stock builds | Application configuration only; works only if the protocol or client lets you choose a unicast target | Zero infrastructure change; useless for protocols that hard-code the limited broadcast address. |
| Lab-only `tc` rewrite of the broadcast destination to the published host address | Yes in the #54512 test (Client A 2/2 filtered UniFi replies, B 0/2); removing the rule returned both to 0/2 | Not a fix; a demonstration | Host-specific packet mangling before Docker handles the packet; explicitly a lab-only rule in the report | Use to reproduce or study; do not ship as a production workaround. |

![Isometric illustration of four small white plinths on a light gray studio floor, each showing a different glass pipe arrangement: a silver box with its own glass plug into a network rail, a silver box spliced directly onto a rail, a bypass pipe around a frosted amber ring, and a clear mint ring with glowing mint cubes](/images/docker-28-29-proxy-udp-broadcast-einval-ipi-spec-dst-fix-5.jpg)

### Notes on the `userland-proxy: false` path

The `dockerd` reference lists `--userland-proxy` as "Use userland proxy for loopback traffic (default true)", and `daemon.json` accepts `"userland-proxy": false`. Because #54502's failure is inside the `docker-proxy` process (the `sendmsg` with `ipi_spec_dst=255.255.255.255`), disabling the proxy removes the process that returns `EINVAL`. That is a reasoned inference from the code, not a tested result: none of #54502, #54511 or #54512 reports a `--userland-proxy=false` run, and the rely-on-NAT path for broadcast replies is therefore unverified. The trade-offs are documented in the open PR #50652 ("daemon/config: disable the userland proxy by default"): with the proxy disabled, connections from other containers can be DNATed but `br_netfilter` is required, IPv4 loopback packets can be DNATed while IPv6 packets cannot (so a mapping to `::1` cannot work), and the proxy's source-address mangling goes away. Treat it as an experiment to validate with commands 4–6, not a guaranteed fix.

### Notes on host networking and macvlan/ipvlan

The Docker host network driver shares the host's network namespace, gives the container no IP of its own, ignores `-p`/`--publish` with a warning, and creates no NAT or userland proxy — so the LAN client's source IP arrives as itself and there is no `docker-proxy` to produce `EINVAL`. The macvlan driver assigns each container a MAC address so it appears as a physical interface on the network; the docs warn that macvlan containers cannot communicate with the host directly (a kernel restriction — connect them to a bridge network too, or create a macvlan interface on the host) and that networking equipment must handle promiscuous mode. IPvlan L2 is similar but shares the parent interface's MAC and notes that containers cannot ping the underlying host interfaces. None of these three setups appears in the #54502 test matrix; the statements above come from the Docker network-driver documentation.

## Verification checklist

| # | Check | Where | Pass looks like |
| :--- | :--- | :--- | :--- |
| 1 | Engine version and build are recorded | Command 1 | Server reports `28.0.4 6430e49` or `29.10.2 d47b472` (the two tested builds), or any 28.0.0+ build for the regression window per the 28 release notes |
| 2 | Publishing details are right | Command 8 | `docker port <container> 10002/udp` prints `0.0.0.0:10001`, matching the report's `-p 0.0.0.0:10001:10002/udp` |
| 3 | Userland proxy is active | Commands 2–3 | No `"userland-proxy": false` in `daemon.json` (default true), and `pgrep` shows a `docker-proxy` process with `-host-port 10001` |
| 4 | Backend receives the broadcast | Commands 6–7, or app log | Datagrams appear on UDP 10002 inside the container (the report logged 30/30) |
| 5 | Broadcast probe gets no reply | Command 5 | Client times out; the reply never arrives on UDP 10001 |
| 6 | Unicast probe gets a reply | Command 5, unicast variant | Reply arrives (report: 30/30) — proving the publish itself works |
| 7 | The syscall trace matches #54502 | Command 4 | `recvmsg(... ipi_addr=255.255.255.255 ...)` followed by `sendmsg(... ipi_spec_dst=255.255.255.255 ...) = -1 EINVAL` |
| 8 | After PR #54511 build or a mitigation | Commands 4–5 | Trace shows `sendmsg(... ipi_spec_dst=192.0.2.1 ...) = 4`, broadcast replies arrive, and unicast stays 30/30 |
| 9 | Mixed-destination regression (patched builds only) | `go test ./cmd/docker-proxy -run 'TestUDP(BroadcastReply\|ReplyAddressPerDestination)'` in a checkout of the PR branch | New tests pass with both commits; the harness showed 24/24 mixed sources and no `EINVAL` |

## Ten pitfalls that keep you chasing the wrong layer

| Pitfall | Why it misleads | What to check instead |
| :--- | :--- | :--- |
| "The container never received the broadcast" | In #54502 the backend received 30/30; the loss is on the reply leg. An inbound-forwarding problem looks similar from the client side but is a different failure | Confirm the backend log or the container-namespace capture (command 7) before touching networks |
| "Upgrading to Docker 29.10.2 will fix it" | The reporter re-tested 29.10.2 (`d47b472`) after the maintainer pointed out 28.0 is EOL: same 0/30 replies and 30/30 `EINVAL`; `master` still returns `cm.Dst` | Check PR #54511's state; a minor upgrade is not the fix |
| "Downgrade to 27.x or 28.0.0" | 28.0.4 is itself affected; the maintainer notes 28.0 is EOL; #48571, the regression source, first appears in the 28.0.0 release notes. The thread names no supported downgrade | Use a mitigation table row instead of a downgrade you cannot support |
| "Disable IPv6" | The failure is IPv4 limited broadcast (`255.255.255.255`); PR #54511 leaves IPv6 unchanged (no broadcast; multicast not examined). IPv6 settings do not touch the failing IPv4 `sendmsg` | Look at the `strace` lines: `ipi_spec_dst` is an IPv4 field |
| "It must be the firewall / nftables" | The trace shows Linux returning `EINVAL` from the `sendmsg` call itself, not a packet being dropped by a firewall backend or rule | If command 4 shows `EINVAL`, firewall work will not help; if it shows a successful send with no reply, then look at firewalls |
| "docker-proxy would log the error" | In `v28.0.4`, `replyLoop` returns on a `WriteMsgUDP` error without logging, and the conntrack entry is deleted; the daemon log can stay quiet | Attach `strace` (command 4); do not rely on grepping logs |
| "Just set `userland-proxy: false` — same fix" | #54502 tested `--userland-proxy=true` only. Disabling it changes loopback/hairpin handling daemon-wide, requires a restart, needs `br_netfilter` for other-container connections, and breaks IPv6 `::1` port mappings (PR #50652). Broadcast replies on that path are untested in the report | Try it as an experiment with commands 4–6 and keep the `daemon.json` backup |
| "Apply only the `ipi_spec_dst` change" | Commit `3350a4b` alone restores 30/30 broadcast replies but leaves mixed destinations at 15/24; commit `7cc49ab` (reply address in `connTrackKey`) is what reaches 24/24 | Take both commits; keep `TestUDPReplyAddressPerDestination` |
| "After #54511 the backend will see the real LAN client IP" | No: broadcast peer IP is the bridge gateway (`172.18.0.1`) for both clients. That is #54512, an open feature request with 0 comments | If the service uses a source-IP allowlist, plan for host networking or macvlan/ipvlan |
| "Unicast works, so the publish is fine" | Unicast passed 30/30 on every build, including the broken stock proxy. Only a `SO_BROADCAST` socket sending to `255.255.255.255` from a second host exercises the failing path | Run command 5 as written (fresh socket, `SO_BROADCAST`, limited broadcast) |

## Rollback

Nothing in this bug requires a destructive change, and no Engine downgrade is recommended by the report. If you try a mitigation, keep it reversible:

```bash
# A. Back up daemon.json before setting "userland-proxy": false, then restore it on rollback.
sudo cp /etc/docker/daemon.json /etc/docker/daemon.json.bak   # if the file exists
# ... edit, then: sudo systemctl restart docker
# Rollback:
sudo cp /etc/docker/daemon.json.bak /etc/docker/daemon.json && sudo systemctl restart docker
# Note: the option is a daemon setting, not a reload setting; a duplicate of the same option in
# daemon.json and as a command-line flag makes the daemon fail to start (dockerd reference).
```

```bash
# B. If you replaced docker-proxy with a self-built binary, record its path and keep the original.
ps -o args= -p "$(pgrep -f 'docker-proxy.*-host-port 10001' | head -n1)" | awk '{print $1}'
# Before replacing: sudo cp <path> <path>.orig
# Rollback:         sudo cp <path>.orig <path> && sudo systemctl restart docker
# Or reinstall the Docker Engine package that ships the binary; an Engine upgrade overwrites it anyway.
```

```bash
# C. If you moved the container to host networking, macvlan or ipvlan, put it back on the bridge
# network with its original -p 0.0.0.0:10001:10002/udp mapping (and remove the macvlan/ipvlan
# network only after its containers are disconnected).
```

Back up any data or configuration the container exposes before restarting the daemon, since a daemon restart stops running containers. If you changed only the proxy binary and not the daemon configuration, the rollback is the single `cp` in block B.

![Isometric illustration of a brushed silver shield with a glowing mint glass cube on a white plinth, a clear glass loop carrying mint cubes around a frosted amber ring, and a small brushed silver toolbox beside a curved silver return arrow](/images/docker-28-29-proxy-udp-broadcast-einval-ipi-spec-dst-fix-6.jpg)

## FAQ

**Does disabling IPv6 or updating to Docker 29.10.2 fix the `EINVAL`?**
No. The failure is IPv4-only: IPv6 has no broadcast address, and PR #54511 leaves IPv6 unchanged (replies to multicast were not looked at either). Updating does not help either. After a maintainer noted that Docker 28.0 is EOL, the reporter reproduced the same result on Docker Engine 29.10.2 (build `d47b472`) on native AMD64 and ARM64: the backend received all 30 broadcasts, `docker-proxy` tried to reply from `255.255.255.255`, and Linux rejected all 30 sends per architecture with `EINVAL`, while unicast passed 30/30. `moby/moby` master's `cmd/docker-proxy/udp_proxy_linux.go`, read on 2026-12-28, still returns the packet-header destination (`cm.Dst`) and never reads `ipi_spec_dst`, so the fix exists only as open PR #54511.

**Is `moby/moby#54511` already merged?**
No. As of 2026-12-28, PR #54511 (opened 2026-12-23 22:47 UTC by `firasmosbehi`) is open and not merged, with no reviews and only the `meta/ai-assisted` label. The author's 2026-12-24 comment asks maintainers to set a milestone and the `impact/changelog` label, and to re-run failing Windows graphdriver test jobs (a Go runtime crash `unsafe.Slice: len out of range` and a timeout in `TestWaitNonBlocked`), noting the PR only changes `cmd/docker-proxy/*_linux*.go`. The reporter ran the harness on Docker Engine 29.10.2 on native AMD64 and ARM64: the base proxy gave 0/30 broadcast replies and 9/24 correct mixed-destination sources; commit `3350a4b` restored 30/30 broadcasts but 15/24 mixed sources; commit `7cc49ab` gave 30/30 broadcast, 24/24 mixed and 30/30 unicast with no `EINVAL`. Do not treat it as shipped.

**Will `#54511` preserve the real LAN client IP for UniFi discovery allowlists?**
No. With the #54511 proxy build, broadcast echoes come back to both clients, but the backend still sees both senders as the bridge gateway (`172.18.0.1` in the test) with different proxy-assigned ports. The probes look identical to the service, so a source-IP allowlist can only accept both clients or reject both. That limitation is tracked separately as `moby/moby#54512`, an open feature request with no comments as of 2026-12-28. In the reporter's UniFi test with an allowlist of `192.0.2.2/32`, unicast replies were 2/2 for Client A and 0/2 for Client B, while broadcast replies were 0/2 for both even after #54511. Host networking or macvlan/ipvlan are the documented ways to put the container directly on the LAN. A standalone upstream 24.0.2 UDP proxy test returned 2/2 broadcast echoes per client but also masked both IPs, and the reporter did not test the full Docker 24 daemon or Synology DSM networking.

## Sources

- moby/moby#54502 — `docker-proxy drops UDP replies to IPv4 limited broadcasts on Linux` (opened 2026-12-23 by nazmasterx; open; syscall trace, mixed-destination test, lab configuration, experimental patch): https://github.com/moby/moby/issues/54502
- moby/moby#54511 — `docker-proxy: fix replies to UDP broadcast datagrams` (opened 2026-12-23 22:47 UTC by firasmosbehi; open, not merged as of 2026-12-28; commits `3350a4b` and `7cc49ab`; reporter verification comment): https://github.com/moby/moby/pull/54511
- moby/moby#54512 — `Preserve the client IP for IPv4 limited broadcasts to published UDP ports on Linux bridges` (opened 2026-12-23 23:39 UTC by nazmasterx; open; 0 comments): https://github.com/moby/moby/issues/54512
- moby/moby#48571 — `cmd/docker-proxy: UDP: reply to clients with original daddr` (akerouanton; created 2024-10-02, merged 2024-10-15; commit `6c6174b3`): https://github.com/moby/moby/pull/48571
- moby/moby — `cmd/docker-proxy/udp_proxy_linux.go` at `v28.0.4`: https://github.com/moby/moby/blob/v28.0.4/cmd/docker-proxy/udp_proxy_linux.go
- moby/moby — `cmd/docker-proxy/udp_proxy_linux.go` on `master` (read 2026-12-28): https://github.com/moby/moby/blob/master/cmd/docker-proxy/udp_proxy_linux.go
- moby/moby#50652 — `daemon/config: disable the userland proxy by default` (akerouanton, opened 2025-08-06; open): https://github.com/moby/moby/pull/50652
- Docker Docs — `dockerd` reference (`--userland-proxy`, default true): https://docs.docker.com/reference/cli/dockerd/
- Docker Docs — Docker Engine 28 release notes (`28.0.0` 2025-02-19 lists #48571; `28.0.4` 2025-03-25): https://docs.docker.com/engine/release-notes/28/
- Docker Docs — Docker Engine 29 release notes (`29.10.2` 2026-12-10): https://docs.docker.com/engine/release-notes/29/
- Docker Docs — Host network driver: https://docs.docker.com/engine/network/drivers/host/
- Docker Docs — Macvlan network driver: https://docs.docker.com/engine/network/drivers/macvlan/
- Docker Docs — IPvlan network driver: https://docs.docker.com/engine/network/drivers/ipvlan/
- Linux man-pages — `in_pktinfo(2type)`: https://man7.org/linux/man-pages/man2/in_pktinfo.2type.html
- Docker Community Forums — `Docker 28.x Not Forwarding Broadcast UDP to Containers` (2025-07-04; single report, one reply suggesting a moby issue): https://forums.docker.com/t/docker-28-x-not-forwarding-broadcast-udp-to-containers/148707

## Related fixes

- [Docker category](/categories/docker/) — every Docker troubleshooting post on this site.
- [Docker 29 nftables Firewall Backend: Fix IPv4 Forwarding Errors, Dropped Ports, DOCKER-USER, and SIGABRT](/blog/docker-29-nftables-ip-forward-drop-sigabrt/) — if you were about to blame the firewall backend for a UDP drop, start with that string-matching guide instead.
- [Docker 29 "docker images" Is Empty: containerd-snapshotter vs overlay2, and What Is Only Hidden](/blog/docker-29-containerd-image-store-docker-images-empty/) — another 28→29 change that breaks assumptions about what the daemon is doing under the hood.
- [Docker 29 "client version 1.24 is too old": Minimum API 1.44 vs 1.40, Traefik, Watchtower, and daemon.json](/blog/docker-29-client-version-too-old-minimum-api-1-44-1-40/) — when the failure is the client talking to the daemon rather than the daemon forwarding packets.
- [dockerd 29.1.3 SIGSEGV at Init When daemon.json Uses max-count: Use max-file, Avoid events.Close Crash](/blog/dockerd-29-sigsegv-daemon-json-max-count-log-opts/) — read before editing `daemon.json` for a mitigation here.
- [Docker 29.7–29.10 Swarm Task Stuck in "Preparing" Forever After Image Pull Timeout (#54463)](/blog/docker-29-7-swarm-task-stuck-preparing-pull-timeout-fix/) — a neighboring December 2026 moby report with the same "issue open, no merged fix" shape.
