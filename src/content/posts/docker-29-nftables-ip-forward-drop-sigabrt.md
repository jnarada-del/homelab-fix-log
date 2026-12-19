---
title: 'Docker 29 nftables Firewall Backend: Fix IPv4 Forwarding Errors, Dropped Ports, DOCKER-USER, and SIGABRT'
description: 'Docker 29 firewall-backend nftables fails with IPv4 forwarding disabled, drops published ports via iptables FORWARD, or crashes with SIGABRT before 29.6.'
pubDate: 2026-12-20
updatedDate: 2026-12-20
category: "Docker"
tags:
  - docker
  - docker-29
  - nftables
  - iptables
  - firewall
testedVersion: "Docker Engine 29.0.0 – 29.10.2 (firewall-backend: nftables experimental; libnftables crash fixed in 29.6.0; Swarm nftables added in 29.10.0)"
heroImage: "/images/docker-29-nftables-ip-forward-drop-sigabrt.jpg"
heroImageAlt: "Isometric illustration of a silver Docker daemon tower behind a glowing mint-green nftables lattice arch and an older silver gate with an amber shutter stuck down, with mint data cubes stopped at the amber shutter"
faq:
  - q: "Why does Docker 29 nftables start fine right after I switch but fail with IPv4 forwarding is disabled after a reboot?"
    a: >-
      Because the old iptables-mode daemon had already enabled forwarding on the host, so the switch itself works until the machine restarts. The nftables firewall backend never enables IP forwarding on its own (moby/moby#50646; Docker Engine 29.0.0 release notes: "nftables: Docker will not enable IP forwarding on the host"). After a reboot, if no other service re-enables it, the daemon fails while creating the default bridge with "failed to start daemon: Error initializing network controller: error creating default "bridge" network: IPv4 forwarding is disabled". Set both net.ipv4.ip_forward=1 and net.ipv6.conf.all.forwarding=1 persistently, for example in /etc/sysctl.d/99-sysctl.conf, and on a physical host with multiple NICs add firewall rules such as table inet no-ext-forwarding (or a firewalld zone) to stop forwarding between non-Docker interfaces. The --ip-forward=false option only silences the check; the docs note some bridge functionality including port forwarding may not work.
  - q: "Published ports time out under nftables and the daemon logs iptables chain FORWARD has policy DROP. Which layer is dropping the packets?"
    a: >-
      iptables is dropping them. When Docker ran with the iptables backend and enabled IP forwarding, it set the default policy of the iptables FORWARD chain to DROP unless --ip-forward-no-drop was used. After switching to nftables that policy stays until the host reboots, and Docker's documentation explains why it still matters: "An iptables chain with FORWARD policy DROP will drop packets that have been accepted by Docker's nftables rules, because the packet will be processed by the iptables chains as well as Docker's nftables chains." The daemon warns "WARN[...] Network traffic for published ports may be dropped, iptables chain FORWARD has policy DROP. ipv=ipv4". Check with iptables -L FORWARD and ip6tables -L FORWARD, then reset both with iptables -P FORWARD ACCEPT and ip6tables -P FORWARD ACCEPT. If your DOCKER-USER rules rely on the DROP policy, add explicit ACCEPT rules for Docker traffic instead of changing the policy.
  - q: "What fixes the dockerd SIGABRT FD_SETSIZE crash, and is nftables safe to use in Docker 29 now?"
    a: >-
      Upgrade to Docker Engine 29.6.0 or later. On Docker 29.0–29.5.x the default build linked libnftables, whose cgo path (nft_cgo_linux.go) uses select() and FD_SET() against glibc's fixed FD_SETSIZE of 1024; with a high LimitNOFILE and many containers (for example 90 or more running with concurrent docker compose up -d), netlink socket file descriptors reaching 1024 crash dockerd with "*** bit out of range 0 - FD_SETSIZE on fd_set ***: terminated" (moby/moby#52873). Docker Engine 29.6.0 (2026-06-18, moby/moby#52886) changed the default build to execute the nft command instead, and libnftables became an opt-in build tag. Below 29.6.0 the official workaround is to put "firewall-backend": "iptables" back. 29.7.2 added base-chain policy semicolon compatibility (moby/moby#53303) and 29.10.0 added experimental Swarm nftables support plus cleanup and port-mapping fixes (moby/moby#53125, #54031, #54129); 29.10.2 (2026-12-10) is the current release. The backend is still experimental, so keep the iptables fallback before you enable it on a host you cannot afford to lose.
sources:
  - title: "Docker Docs — Docker with nftables"
    url: "https://docs.docker.com/engine/network/firewall-nftables/"
  - title: "Docker Docs — Packet filtering and firewalls"
    url: "https://docs.docker.com/engine/network/packet-filtering-firewalls/"
  - title: "Docker Engine version 29 release notes"
    url: "https://docs.docker.com/engine/release-notes/29/"
  - title: "moby/moby#50646 — nftables: never enable IP forwarding on the host"
    url: "https://github.com/moby/moby/pull/50646"
  - title: "moby/moby#52873 — dockerd crashes with SIGABRT due to libnftables select() / FD_SETSIZE overflow when fd >= 1024"
    url: "https://github.com/moby/moby/issues/52873"
  - title: "moby/moby#52886 — daemon/libnetwork: make libnftables opt-in only"
    url: "https://github.com/moby/moby/pull/52886"
  - title: "moby/moby#53125 — Add nftables implementation of Swarm load balancing"
    url: "https://github.com/moby/moby/pull/53125"
draft: false
---

**Short answer:** Docker Engine 29.0.0 (2025-11-10) added an experimental `nftables` firewall backend (`"firewall-backend": "nftables"` in `/etc/docker/daemon.json`, or `--firewall-backend=nftables`), and unlike the iptables backend it never enables host IP forwarding itself — so the daemon stops at startup with `IPv4 forwarding is disabled` until `net.ipv4.ip_forward=1` and `net.ipv6.conf.all.forwarding=1` are set persistently. When you migrate an existing iptables host, a leftover iptables `FORWARD` policy of `DROP` keeps dropping published ports even though nftables accepts them (`WARN ... iptables chain FORWARD has policy DROP`), and Docker 29.0–29.5.x can crash `dockerd` with `*** bit out of range 0 - FD_SETSIZE on fd_set ***: terminated` once netlink socket file descriptors pass 1024 under a dense container load. Upgrade to **29.6.0+** (2026-06-18, `moby/moby#52886`) for the crash fix, and on 29.10.x do the remaining work: permanent forwarding, the iptables policy reset, and moving `DOCKER-USER` rules into your own nftables table (with `--bridge-accept-fwmark` if you need to override Docker's drop).

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if you set <code>"firewall-backend": "nftables"</code> or passed <code>--firewall-backend=nftables</code> on a Docker 29 host; if the daemon fails to start with <code>IPv4 forwarding is disabled</code>, especially after a reboot; if published ports time out while containers are running and the log shows <code>iptables chain FORWARD has policy DROP</code>; if <code>dockerd</code> crashed with <code>*** bit out of range 0 - FD_SETSIZE on fd_set ***: terminated</code> and <code>docker compose up -d</code> ended in <code>EOF</code> while containers sat in <code>Created</code> on 29.0–29.5.x with many containers; if your iptables <code>DOCKER-USER</code> rules stopped working after the switch or after a reboot; or if you run Swarm (blocked on nftables in 29.0–29.9) or upgraded from a Docker older than 28.0.1 and found leftover iptables rules. <strong>Also exposed, silently:</strong> anyone who added <code>--ip-forward=false</code> to get past the startup error, because the daemon now runs with port publishing broken; and anyone who accepted packets in their own nftables chain and assumed <code>accept</code> was final — another base chain can still drop the packet. <strong>Not this problem:</strong> an empty <code>docker images</code> list after 29 (that is the <a href="/blog/docker-29-containerd-image-store-docker-images-empty/">containerd image store switch</a>), <code>client version 1.24 is too old. Minimum supported API version is 1.44</code> (that is the <a href="/blog/docker-29-client-version-too-old-minimum-api-1-44-1-40/">minimum API version floor</a>), <code>permission denied</code> from Docker inside an unprivileged Proxmox LXC (the <a href="/blog/proxmox-lxc-docker-permission-denied/">AppArmor post</a>), and <code>413 Request Entity Too Large</code> behind a reverse proxy. Each is a different row below.</p>
</div>

**Verified against 2026-12-20:** Docker Engine 29 release notes for **29.0.0** (2025-11-10), **29.6.0** (2026-06-18), **29.7.2** (2026-08-05), **29.10.0** (2026-11-16) through **29.10.2** (2026-12-10); Docker Docs pages "Docker with nftables" and "Packet filtering and firewalls" (IP forwarding, iptables FORWARD policy, migrating DOCKER-USER, firewall mark, direct routing, `table inet no-ext-forwarding`, `table ip my-table` examples); `moby/moby` PR #50646 and issue #52873 with PR #52886, #53303, #53125, #54031, #54129; and the daemon configuration reference for `firewall-backend`, `bridge-accept-fwmark`, `ip-forward-no-drop` and `allow-direct-routing`.

## Which row is you?

Each row is a different layer of the same switch to the nftables firewall backend. Find the exact string you see and jump to its fix.

| Symptom / exact log | Layer | Why it happens | Primary fix |
| :--- | :--- | :--- | :--- |
| `failed to start daemon: Error initializing network controller: error creating default "bridge" network: IPv4 forwarding is disabled: check your host's firewalling and set sysctl net.ipv4.ip_forward=1, or disable this check using daemon option --ip-forward=false` | Host sysctl / daemon startup | The nftables backend never turns on IP forwarding (moby#50646); a host previously run with iptables still works until the first reboot, then fails | Set `net.ipv4.ip_forward=1` and `net.ipv6.conf.all.forwarding=1` persistently (`/etc/sysctl.d/99-sysctl.conf`), then reboot to prove it; add `table inet no-ext-forwarding` on a multi-NIC host |
| Published ports time out; daemon log `WARN[...] Network traffic for published ports may be dropped, iptables chain FORWARD has policy DROP. ipv=ipv4`; `iptables -L FORWARD` shows `policy DROP` | Legacy iptables layer | iptables-mode Docker set the `FORWARD` policy to `DROP` when it enabled forwarding (unless `--ip-forward-no-drop`); nftables accepts the packet, then iptables processes and drops it | `iptables -P FORWARD ACCEPT` and `ip6tables -P FORWARD ACCEPT` (or explicit iptables `ACCEPT` rules for Docker traffic; also cleared by a reboot) |
| `*** bit out of range 0 - FD_SETSIZE on fd_set ***: terminated` / `SIGABRT: abort`; `docker compose up -d` fails with `error during connect: Post "http://%2Fvar%2Frun%2Fdocker.sock/.../start": EOF`; containers stuck in `Created` | `dockerd` / libnftables cgo | Docker 29.0–29.5.x linked libnftables, whose `nft_cgo_linux.go` path uses `select()` + `FD_SET()`; glibc `FD_SETSIZE` is fixed at 1024, and with high `LimitNOFILE` and 90+ containers a netlink socket fd reaches 1024 | Upgrade to **29.6.0+** (default build executes `nft -f` instead of linking libnftables, moby#52886); below 29.6.0 set `"firewall-backend": "iptables"` as the official workaround |
| iptables `DOCKER-USER` rules silently ignored after a reboot; or an `ACCEPT` rule in your own nftables chain does not rescue a dropped packet | nftables ruleset / migration | nftables has no `DOCKER-USER` chain and the old iptables jump survives only until reboot; in nftables `accept` ends only its own base chain and Docker's `filter-FORWARD` can still `drop` | Recreate rules in your own table (for example `table ip my-table`); to override Docker's drop use `--bridge-accept-fwmark=1` and a forward chain at priority `filter - 1` or lower; direct routing needs `allow-direct-routing` or `com.docker.network.bridge.trusted_host_interfaces` |
| Swarm refuses nftables; leftover `DOCKER` chain/iptables rules after migrating from an old Docker; `rule exists` when publishing several host ports with `userland-proxy=false` | Version gaps | 29.0–29.9 blocked nftables in Swarm mode; upgrading from Docker < 28.0.1 left iptables residue; 29.10.0 fixed the duplicate hairpin masquerade rule | Upgrade to **29.10.0+** (Swarm nftables experimental, #53125; cleanup #54129; `rule exists` #54031); 29.10.2 (2026-12-10) is current |

![Isometric illustration of four white plinths, each showing one failure mode: an unlit valve on a network road, a mint lattice arch beside an amber port gate, a cracking silver daemon tower next to an overflowing card rack, and a detached silver gate beside a glowing mint road](/images/docker-29-nftables-ip-forward-drop-sigabrt-1.jpg)

## The nftables backend timeline inside Docker 29

The option arrived experimental in 29.0.0 and changed in three later releases. If you are below 29.6.0 on a host with many containers, the version is part of the diagnosis.

| Docker Engine | Date | nftables change | Effect on this problem |
| :--- | :--- | :--- | :--- |
| 29.0.0 | 2025-11-10 | Experimental nftables backend via the `firewall-backend` option; "nftables: Docker will not enable IP forwarding on the host" (moby/moby#50646) | IPv4 forwarding error at boot unless the sysctl is set; iptables FORWARD policy and DOCKER-USER differences begin |
| 29.6.0 | 2026-06-18 | "Mitigate a crash in libnftables when using nftables as the firewall backend by changing the default build option to execute the `nft` command instead"; libnftables becomes an opt-in build tag (moby/moby#52886) | Fixes the `SIGABRT` / `FD_SETSIZE` crash under high file-descriptor counts |
| 29.7.2 | 2026-08-05 | "Improve compatibility with more nftables releases by terminating base-chain policies with a semicolon" (moby/moby#53303) | Base-chain policy compatibility across nftables releases |
| 29.10.0 – 29.10.2 | 2026-11-16 – 2026-12-10 | "Engines using the nftables firewall backend can now join a Swarm. (Experimental)" (moby/moby#53125); duplicate hairpin masquerade rule fix with userland proxy disabled (moby/moby#54031); cleanup of iptables rules and empty `DOCKER` chain left after switching from a release older than 28.0.1 (moby/moby#54129) | First line where nftables works in Swarm mode and old iptables residue is cleaned up; 29.10.2 is the current release |

The release notes for 29.0.0 state the forwarding rule plainly: *"nftables: Docker will not enable IP forwarding on the host. If forwarding is needed by a bridge network, but not enabled, daemon startup or network creation will fail with an error. You must either enable forwarding and ensure firewall rules are in place to prevent unwanted forwarding between non-Docker interfaces. Or, use daemon option `--ip-forward=false` to disable the check, but some bridge network functionality including port forwarding may not work."* That single sentence is behind both the startup error and the silent breakage after setting `--ip-forward=false`.

## Four commands that say which row you are

```bash
# 1. Confirm the daemon is actually using the nftables backend
docker info --format '{{.FirewallBackend}}'
# nftables  -> the rows about IP forwarding, FORWARD policy and DOCKER-USER apply
# iptables  -> you are not on the nftables backend (the iptables FORWARD DROP row still explains dropped ports)

# 2. Check host forwarding — the nftables backend never turns this on for you
sysctl net.ipv4.ip_forward net.ipv6.conf.all.forwarding
# net.ipv4.ip_forward = 1
# net.ipv6.conf.all.forwarding = 1
# a 0 means the next boot or daemon start will fail with "IPv4 forwarding is disabled"

# 3. Check the legacy iptables FORWARD policy left behind by the iptables backend
sudo iptables -L FORWARD -n -v
sudo ip6tables -L FORWARD -n -v
# Chain FORWARD (policy DROP)   -> packets nftables accepted are dropped by iptables (row 2)
# Chain FORWARD (policy ACCEPT) -> this is not your blocker

# 4. List nftables tables (Docker owns ip docker-bridges and ip6 docker-bridges)
sudo nft list tables
# table ip docker-bridges
# table ip6 docker-bridges
# -> Docker's nftables rules exist; do not edit them directly
```

Read step 1 like this: if it prints `nftables` and step 2 returns a `0`, you have found the boot failure. If steps 1 and 2 look fine but step 3 says `policy DROP`, iptables — not nftables — is dropping your published ports. Step 4 shows whether Docker's two tables actually exist beside any tables of your own; if `docker info` reports `nftables` and `docker-bridges` is missing, the daemon did not finish building its ruleset, so read its startup log before anything else.

## Fix 1 — enable IP forwarding permanently (and block unwanted forwarding)

Docker will not set `net.ipv4.ip_forward` or `net.ipv6.conf.all.forwarding` for you with this backend. On a host that previously ran Docker with iptables, the sysctl is usually already `1` from the old daemon, which is why the migration appears to work — the documentation warns that after a reboot, if no other service re-enables forwarding, Docker will fail to start.

```bash
# 1. Back up any existing sysctl drop-in you are about to replace
sudo cp /etc/sysctl.d/99-sysctl.conf /etc/sysctl.d/99-sysctl.conf.bak 2>/dev/null || true

# 2. Set both sysctls persistently (the nftables backend will not do this for you)
echo 'net.ipv4.ip_forward=1' | sudo tee /etc/sysctl.d/99-sysctl.conf
echo 'net.ipv6.conf.all.forwarding=1' | sudo tee -a /etc/sysctl.d/99-sysctl.conf

# 3. Apply now without rebooting
sudo sysctl --system
sysctl net.ipv4.ip_forward net.ipv6.conf.all.forwarding
# net.ipv4.ip_forward = 1
# net.ipv6.conf.all.forwarding = 1

# 4. Reboot once to prove it survives (the classic migration trap)
sudo reboot
# after the reboot:
systemctl is-active docker
# active   (not "failed to start daemon: ... IPv4 forwarding is disabled")
```

The documentation names `/etc/sysctl.d/99-sysctl.conf` as the file systemd hosts can use through `systemd-sysctl`; the exact file name is yours to choose, but it has to be read at boot, not only typed into a running shell. Docker checks both sysctls: setting only IPv4 leaves IPv6 bridge networks and IPv6 port publishing broken.

**On a physical host with more than one NIC, block non-Docker forwarding.** The warning in the docs is explicit: when enabling IP forwarding, make sure you have firewall rules to block unwanted forwarding between non-Docker interfaces. The documented example blocks traffic between `eth0` and `eth1` in both directions:

```bash
# 5. Block forwarding between non-Docker interfaces (docs example; rename to your interfaces)
sudo nft -f - <<'EOF'
table inet no-ext-forwarding {
	chain no-ext-forwarding {
		type filter hook forward priority filter; policy accept;
		iifname "eth0" oifname "eth1" drop
		iifname "eth1" oifname "eth0" drop
	}
}
EOF

# 6. Verify the table is loaded
sudo nft list table inet no-ext-forwarding
```

Load that table from your distro's nftables configuration at boot (for example by including it in `/etc/nftables.conf` and enabling the nftables service). If the host runs `firewalld`, you can use it instead: Docker puts bridge interfaces such as `docker0` in a firewalld zone called `docker` and creates a forwarding policy called `docker-forwarding` that accepts forwarding from `ANY` to the `docker` zone. If the machine is a VM with a single network interface and no other forwarding software, there is probably nothing unwanted to block — but a router or multi-NIC host needs step 5.

Do not use `--ip-forward=false` to silence the error unless you mean to turn off Docker forwarding. The release note says some bridge network functionality including port forwarding may not work, and the daemon passes the check the docs describe because the kernel is still not forwarding.

![Isometric illustration of a large mint-green rotary valve in the middle of a white network road between two silver network towers, with a small white fence blocking two side roads and a small daemon tower waiting behind the valve](/images/docker-29-nftables-ip-forward-drop-sigabrt-2.jpg)

## Fix 2 — clear the leftover iptables FORWARD policy DROP

This row does not belong to nftables, but it appears exactly when you migrate from iptables. When Docker is using iptables and it enables IP forwarding, it sets the default policy of the iptables `FORWARD` chain to `DROP` (unless `--ip-forward-no-drop` is set). The nftables backend does not create a default drop policy, but it also does not clear the iptables one you already have, and the documentation describes the result: *"An iptables chain with `FORWARD` policy `DROP` will drop packets that have been accepted by Docker's nftables rules, because the packet will be processed by the iptables chains as well as Docker's nftables chains."*

The daemon tells you in its log:

```text
WARN[...] Network traffic for published ports may be dropped, iptables chain FORWARD has policy DROP. ipv=ipv4
```

```bash
# 1. Confirm the legacy policy for both address families
sudo iptables -L FORWARD
sudo ip6tables -L FORWARD
# Chain FORWARD (policy DROP)   -> iptables is dropping nftables-accepted packets
# Chain FORWARD (policy ACCEPT) -> already fine

# 2. Reset the policy to ACCEPT (the documented fix)
sudo iptables -P FORWARD ACCEPT
sudo ip6tables -P FORWARD ACCEPT

# 3. Confirm the policy is gone
sudo iptables -L FORWARD | head -1
sudo ip6tables -L FORWARD | head -1
# Chain FORWARD (policy ACCEPT)
# Chain FORWARD (policy ACCEPT)

# 4. Test a published port from another machine on the network
curl -sS --max-time 5 -o /dev/null -w '%{http_code}\n' http://<host-ip>:<published-port>/
# 200 (or your app's status) instead of a timeout
```

Two caveats from the documentation. First, the `DROP` policy set by the old daemon would be removed on a reboot anyway — this is a migration cleanup, not a permanent host design. Second, *"to keep using rules in `DOCKER-USER` that rely on the chain having policy `DROP`, you must add explicit `ACCEPT` rules for Docker related traffic."* If you had a `DOCKER-USER` whitelist that depended on the default `DROP` in iptables, decide before you lower the policy: either replace that filter inside your own nftables table (Fix 4) or add explicit iptables `ACCEPT` rules for Docker traffic. On a host you intend to keep on the iptables backend in the future, `"ip-forward-no-drop": true` in `/etc/docker/daemon.json` (or `--ip-forward-no-drop`) stops Docker from lowering the policy.

![Isometric illustration of a glowing mint-green lattice arch on one side of a white slab and an older silver gate with a lowered amber shutter on the other, while a silver wrench lifts the shutter to release a mint data cube](/images/docker-29-nftables-ip-forward-drop-sigabrt-3.jpg)

## Fix 3 — SIGABRT at FD 1024: upgrade to 29.6.0+ or revert to iptables

Docker 29.0–29.5.x default builds were dynamically linked against `libnftables`. The cgo path in `nft_cgo_linux.go` used `select()` and `FD_SET()`, and glibc fixes `FD_SETSIZE` at 1024 at compile time. On a host with a high `LimitNOFILE` and many containers — issue `moby/moby#52873` describes 90 or more running containers with concurrent `docker compose up -d` — the netlink socket file descriptors reach 1024 and `dockerd` aborts:

```text
*** bit out of range 0 - FD_SETSIZE on fd_set ***: terminated
SIGABRT: abort
```

While the daemon is dying, the client side shows `error during connect: Post "http://%2Fvar%2Frun%2Fdocker.sock/.../start": EOF`, and containers that were being started stay in the `Created` state. Raising `LimitNOFILE` does not help: the limit is the glibc `select()` set size, not the process file-descriptor limit.

Docker Engine **29.6.0** (2026-06-18) resolved it in `moby/moby#52886`: *"Mitigate a crash in libnftables when using nftables as the firewall backend by changing the default build option to execute the `nft` command instead. Users building dockerd from source can opt into linking against libnftables by building with the `libnftables` build tag."* Since then the default path runs the `nft` binary (`nft_exec_linux.go`), so the `select()` limit no longer applies — and the nftables userspace tool must be installed on the host.

```bash
# 1. Check the Engine version and the active backend
docker version --format '{{.Server.Version}}'
docker info --format '{{.FirewallBackend}}'
# 29.5.x + nftables -> inside the SIGABRT window
# 29.6.0 or newer  -> default nft path is fixed

# 2. Look for the crash signature in the daemon journal (systemd hosts)
journalctl -u docker --since today --no-pager | grep -E 'FD_SETSIZE|SIGABRT|bit out of range'
# *** bit out of range 0 - FD_SETSIZE on fd_set ***: terminated
# SIGABRT: abort

# 3a. Upgrade the Engine to 29.6.0 or later (Debian/Ubuntu package names shown)
sudo apt update && sudo apt install docker-ce docker-ce-cli containerd.io
docker version --format '{{.Server.Version}}'
# 29.6.0 or newer

# 3b. If you must stay below 29.6.0, revert the firewall backend to iptables (official workaround)
sudo cp /etc/docker/daemon.json /etc/docker/daemon.json.bak 2>/dev/null || true
# edit /etc/docker/daemon.json so the key reads: "firewall-backend": "iptables"
python3 -m json.tool /etc/docker/daemon.json > /dev/null && echo "JSON OK"
sudo systemctl restart docker
docker info --format '{{.FirewallBackend}}'
# iptables

# 4. After the upgrade, confirm the backend is still nftables and no crash repeats
docker info --format '{{.FirewallBackend}}'
# nftables
journalctl -u docker --since "5 min ago" --no-pager | grep -c FD_SETSIZE
# 0
```

If you build `dockerd` yourself from source, do not pass the `libnftables` build tag unless you intentionally want the old path back. On a package install the switch in 29.6.0 happened in the default build, so the upgrade is the whole fix.

![Isometric illustration of a silver daemon tower beside a narrow silver rack overflowing with white cards, fed by a dense block of mint container cubes, while a smooth mint-green pipe bypasses the rack to a calm glowing core](/images/docker-29-nftables-ip-forward-drop-sigabrt-4.jpg)

## Fix 4 — DOCKER-USER is gone: use your own table, and know why `accept` is not final

With bridge networks, Docker creates two nftables tables, `ip docker-bridges` and `ip6 docker-bridges`. The documentation says: *"Do not modify Docker's tables directly as the modifications are likely to be lost, Docker expects to have full ownership of its tables."* There is also no `DOCKER-USER` chain in the nftables mode: when you start the daemon with nftables after running with iptables, Docker does not remove the old iptables jump from `FORWARD` to `DOCKER-USER`, so those rules keep running until the jump is removed or the host reboots — and after that the daemon never re-adds the jump, so they are ignored. Rules that drop traffic usually still work; what stops working is the **`ACCEPT` override**:

- In nftables, *"an 'accept' rule is not final. It terminates processing for its base chain, but the accepted packet will still be processed by other base chains, which may drop it."* The other base chain here is Docker's `filter-FORWARD` in `docker-bridges`.
- To override Docker's `drop` rule, select a firewall mark not already used on your host and give it to the daemon with `--bridge-accept-fwmark` (for example `--bridge-accept-fwmark=1`, or a mask such as `--bridge-accept-fwmark=0x1/0x3`). Then set that mark in your own chain instead of accepting — and the chain must run *before* Docker's: a `filter` / `forward` chain needs priority `filter - 1` or lower.
- **Direct routing to a container IP does not work with the mark.** Packets addressed to the container's own address (rather than a published host port) are dropped by a rule in the `raw-PREROUTING` chain of the `docker-bridges` tables. That chain runs at the `prerouting` hook before your forward rules, and a `drop` is final, so `--bridge-accept-fwmark` cannot help. To allow direct-routed access to a container's published ports, use the network option `com.docker.network.bridge.trusted_host_interfaces`, or the daemon option `allow-direct-routing`; unpublished ports stay protected.

```bash
# 1. See what Docker owns — never edit these tables
sudo nft list tables
# table ip docker-bridges
# table ip6 docker-bridges

# 2. Recreate a DOCKER-USER-style filter in your own table (docs example, adapted)
#    Replace ext_if with the host's external interface and the subnet with your allowed source
sudo nft -f - <<'EOF'
table ip my-table {
	chain my-filter-forward {
		type filter hook forward priority filter; policy accept;
		iifname "ext_if" oifname "br-*" ip saddr != 192.0.2.0/24 counter drop
	}
}
EOF

# 3. For an ACCEPT override, mark the packet before Docker's chains run
#    daemon.json: { "firewall-backend": "nftables", "bridge-accept-fwmark": 1 }
sudo nft -f - <<'EOF'
table ip my-fwmark {
	chain mark-forward {
		type filter hook forward priority filter - 1; policy accept;
		iifname "ext_if" oifname "br-*" ip saddr 192.0.2.0/24 meta mark set 1 accept
	}
}
EOF

# 4. Allow direct-routed access only where it is needed (per network, network option)
docker network create \
  --opt com.docker.network.bridge.trusted_host_interfaces=eth0 \
  my-net

# 5. Verify your table exists beside Docker's tables
sudo nft list table ip my-table
sudo nft list tables
# table ip docker-bridges
# table ip6 docker-bridges
# table ip my-table
# table ip my-fwmark
```

The docs also show a bare source check (`iifname "ext_if" ip saddr != 192.0.2.0/24 counter drop`) and a `br-*` name check for Docker's user-defined bridge interfaces; pick the one that matches your rule. If other host services use IP forwarding and are reached by different external hosts, add specific matches instead of one broad drop. When you switch a host from iptables, remove or flush the old `DOCKER-USER` rules after you recreate them in nftables so that the rule set has one clear source of truth after the next reboot.

![Isometric illustration of a glowing mint firewall lattice sealed inside a transparent glass case, a separate small silver table with its own filter fence beside it, and a mint data cube carrying an amber tag riding an elevated white arch over the case to a silver server block](/images/docker-29-nftables-ip-forward-drop-sigabrt-5.jpg)

## Verification

```bash
# 1. Backend and daemon health
docker info --format 'backend={{.FirewallBackend}}'
systemctl is-active docker
# backend=nftables
# active

# 2. Forwarding is set for both families (run this again after a reboot)
sysctl -n net.ipv4.ip_forward net.ipv6.conf.all.forwarding
# 1
# 1

# 3. No legacy iptables DROP policy remains
sudo iptables -L FORWARD -n | head -1
sudo ip6tables -L FORWARD -n | head -1
# Chain FORWARD (policy ACCEPT)
# Chain FORWARD (policy ACCEPT)

# 4. Docker's nftables tables are present, with your own tables beside them
sudo nft list tables
# table ip docker-bridges
# table ip6 docker-bridges
# table ip my-table

# 5. A published port answers from outside the host
curl -sS --max-time 5 -o /dev/null -w '%{http_code}\n' http://<host-ip>:<published-port>/
# 200, 301 or 302 — anything except a timeout

# 6. No migration warning and no crash signature in the journal
journalctl -u docker --since "1 hour ago" --no-pager \
  | grep -E 'FORWARD has policy DROP|FD_SETSIZE|SIGABRT'
# no output
```

An empty result from step 6, combined with `policy ACCEPT` in step 3 and `1` / `1` in step 2 after a reboot, means the three layers — sysctl, iptables and nftables — now agree. If step 5 times out anyway, go back to step 3 of the diagnostic block: a firewall or Docker table you did not expect is filtering before your rule runs.

![Isometric illustration of four ascending white platforms with a silver daemon tower on each step, from a cracked amber-tinted tower at the bottom to a gleaming mint-green tower at the top, linked by steady glowing mint pipelines to a clean gateway arch](/images/docker-29-nftables-ip-forward-drop-sigabrt-6.jpg)

## Rollback, backups, and what each change costs

| Change | How to undo (with backup) | What it costs while applied |
| :--- | :--- | :--- |
| `net.ipv4.ip_forward=1` / `net.ipv6.conf.all.forwarding=1` in `/etc/sysctl.d/99-sysctl.conf` | `sudo cp /etc/sysctl.d/99-sysctl.conf /etc/sysctl.d/99-sysctl.conf.bak` before editing; restore the `.bak` (or delete the two lines), run `sudo sysctl --system` | Turning forwarding back off stops the nftables daemon from starting at boot (`IPv4 forwarding is disabled`); leaving it on without the multi-NIC drop rules reopens routing between the host's non-Docker interfaces |
| `table inet no-ext-forwarding` | `sudo nft list table inet no-ext-forwarding > no-ext-forwarding.bak.nft`; `sudo nft delete table inet no-ext-forwarding` (or remove it from `/etc/nftables.conf`) | Without it, the host forwards packets between non-Docker interfaces; remove only if the host really is a router and should forward |
| `iptables -P FORWARD ACCEPT` / `ip6tables -P FORWARD ACCEPT` | No file to back up; the policy returns on reboot unless your firewall saves it — re-apply the old policy if you must, or better, add explicit iptables `ACCEPT` rules for Docker traffic and keep the `DROP` policy | Host loses the default-drop policy on forwarded packets outside Docker; any iptables rule or `DOCKER-USER` chain that depended on policy `DROP` stops filtering |
| `"firewall-backend": "nftables"` in `/etc/docker/daemon.json` | `sudo cp /etc/docker/daemon.json /etc/docker/daemon.json.bak` before editing; change the key back to `"iptables"` or remove it, check with `python3 -m json.tool`, then `sudo systemctl restart docker` | On 29.0–29.5.x you stay inside the libnftables `SIGABRT` window; on 29.6+ the nftables mode still depends on the `nft` command and uses Docker's `docker-bridges` tables; each restart stops containers without a restart policy |
| Any `table ip my-table` / `my-fwmark` rules and `--bridge-accept-fwmark` | `sudo nft list table ip my-table > my-table.bak.nft`; delete or rename the table, reload your saved ruleset, and remove `bridge-accept-fwmark` from `daemon.json` before `systemctl restart docker` | A wrong rule over-blocks traffic or opens external access; a firewall mark that collides with another host service changes policy for the wrong packets; the mark never affects direct-routed container-IP traffic (that needs `trusted_host_interfaces` or `allow-direct-routing`) |
| Docker Engine upgrade to 29.6.0+ / 29.10.x | Pin the previous package version or image tag and reinstall, then restart the daemon; there is no supported in-place downgrade path | You lose the security fixes of the newer 29.x line while pinned; the restart interrupts running containers, so do it in a maintenance window |

The old daemon never told you it was relying on two different firewall engines at once; that is the main cost here. Enabling `firewall-backend: nftables` on 29.10.x works only after all three layers agree after a reboot — sysctl, the legacy iptables `FORWARD` policy, and your own nftables rules replacing `DOCKER-USER`. The backend is still labeled experimental in the 29 release line, so write down the exact `firewall-backend` value you set and keep the `"iptables"` fallback in your notes; the documented behavior can still change between releases.

## Ten things that waste a week

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Assuming the nftables backend enables IP forwarding like iptables did | The switch works, then the first reboot ends in `failed to start daemon: ... IPv4 forwarding is disabled` | `moby/moby#50646` makes the nftables backend never turn forwarding on. Set the sysctl persistently and reboot to test, not just `sysctl -w` in a live shell |
| Fixing only IPv4 forwarding | IPv4 bridges work, IPv6 bridge networks or IPv6 port publishing do not | Docker's docs require both `net.ipv4.ip_forward=1` and `net.ipv6.conf.all.forwarding=1`; set both lines |
| Leaving `iptables -P FORWARD DROP` in place | `WARN ... iptables chain FORWARD has policy DROP. ipv=ipv4`; `nft list ruleset` shows accept rules yet clients time out | A forwarded packet is processed by both the iptables and nftables chains; nftables accepting it does not save it from iptables. Run `iptables -P FORWARD ACCEPT` and `ip6tables -P FORWARD ACCEPT` |
| Using `--ip-forward=false` to silence the error | Central daemon starts cleanly, but publishing ports and bridge-to-bridge traffic stop working | The option disables only the check. The 29.0.0 release note says some bridge network functionality including port forwarding may not work |
| Staying on 29.0–29.5.x with nftables on a dense host | `*** bit out of range 0 - FD_SETSIZE on fd_set ***: terminated`, `SIGABRT: abort`, `docker compose up -d` ends in `EOF`, containers stuck in `Created` | The libnftables cgo path reaches glibc's fixed `FD_SETSIZE` 1024 when netlink fds pass 1024. Upgrade to 29.6.0+ (`moby/moby#52886`) or revert to `"firewall-backend": "iptables"` |
| Raising `LimitNOFILE` to "fix" the SIGABRT | Crash continues at the same container count | `select()` / `FD_SET()` is limited by glibc's compile-time `FD_SETSIZE` (1024), not by the process's file-descriptor limit. Only the 29.6.0 build change (or going back to the iptables backend) removes the ceiling |
| Editing Docker's `docker-bridges` tables directly | Rules disappear or conflict after a daemon restart or upgrade | Docker says it expects full ownership of `ip docker-bridges` and `ip6 docker-bridges`. Put rules in your own tables instead |
| Moving a `DOCKER-USER` ACCEPT rule into your own nftables chain without a firewall mark | Your chain accepts the packet and it is still dropped | In nftables `accept` terminates only the current base chain; Docker's `filter-FORWARD` can drop it next. Use `--bridge-accept-fwmark=1` plus a chain at priority `filter - 1` or lower |
| Expecting the firewall mark to allow direct routing to a container IP | Published ports work, but packets sent to the container's own address still disappear | `raw-PREROUTING` in `docker-bridges` drops them at the prerouting hook, before your forward chain runs and before Docker's filter rules. Use `com.docker.network.bridge.trusted_host_interfaces` or `allow-direct-routing` |
| Enabling nftables on Swarm in 29.0–29.9, or switching after an upgrade from Docker < 28.0.1 | The daemon refuses nftables in Swarm mode, or old iptables rules and an empty `DOCKER` chain remain | Swarm nftables is experimental from 29.10.0 (`moby/moby#53125`); `moby/moby#54129` cleans up rules left by a release older than 28.0.1; `moby/moby#54031` fixed the `rule exists` error with `userland-proxy=false` and multiple host ports |

## FAQ

**Why does Docker 29 nftables start fine right after I switch but fail with IPv4 forwarding is disabled after a reboot?**
Because the old iptables-mode daemon had already enabled forwarding on the host, so the switch itself works until the machine restarts. The nftables firewall backend never enables IP forwarding on its own (moby/moby#50646; Docker Engine 29.0.0 release notes: "nftables: Docker will not enable IP forwarding on the host"). After a reboot, if no other service re-enables it, the daemon fails while creating the default bridge with "failed to start daemon: Error initializing network controller: error creating default "bridge" network: IPv4 forwarding is disabled". Set both `net.ipv4.ip_forward=1` and `net.ipv6.conf.all.forwarding=1` persistently, for example in `/etc/sysctl.d/99-sysctl.conf`, and on a physical host with multiple NICs add firewall rules such as `table inet no-ext-forwarding` (or a firewalld zone) to stop forwarding between non-Docker interfaces. The `--ip-forward=false` option only silences the check; the docs note some bridge functionality including port forwarding may not work.

**Published ports time out under nftables and the daemon logs iptables chain FORWARD has policy DROP. Which layer is dropping the packets?**
iptables is dropping them. When Docker ran with the iptables backend and enabled IP forwarding, it set the default policy of the iptables `FORWARD` chain to `DROP` unless `--ip-forward-no-drop` was used. After switching to nftables that policy stays until the host reboots, and Docker's documentation explains why it still matters: "An iptables chain with `FORWARD` policy `DROP` will drop packets that have been accepted by Docker's nftables rules, because the packet will be processed by the iptables chains as well as Docker's nftables chains." The daemon warns "WARN[...] Network traffic for published ports may be dropped, iptables chain FORWARD has policy DROP. ipv=ipv4". Check with `iptables -L FORWARD` and `ip6tables -L FORWARD`, then reset both with `iptables -P FORWARD ACCEPT` and `ip6tables -P FORWARD ACCEPT`. If your DOCKER-USER rules rely on the DROP policy, add explicit ACCEPT rules for Docker traffic instead of changing the policy.

**What fixes the dockerd SIGABRT FD_SETSIZE crash, and is nftables safe to use in Docker 29 now?**
Upgrade to Docker Engine 29.6.0 or later. On Docker 29.0–29.5.x the default build linked libnftables, whose cgo path (`nft_cgo_linux.go`) uses `select()` and `FD_SET()` against glibc's fixed `FD_SETSIZE` of 1024; with a high `LimitNOFILE` and many containers (for example 90 or more running with concurrent `docker compose up -d`), netlink socket file descriptors reaching 1024 crash `dockerd` with "*** bit out of range 0 - FD_SETSIZE on fd_set ***: terminated" (moby/moby#52873). Docker Engine 29.6.0 (2026-06-18, moby/moby#52886) changed the default build to execute the `nft` command instead, and libnftables became an opt-in build tag. Below 29.6.0 the official workaround is to put `"firewall-backend": "iptables"` back. 29.7.2 added base-chain policy semicolon compatibility (moby/moby#53303) and 29.10.0 added experimental Swarm nftables support plus cleanup and port-mapping fixes (moby/moby#53125, #54031, #54129); 29.10.2 (2026-12-10) is the current release. The backend is still experimental, so keep the iptables fallback before you enable it on a host you cannot afford to lose.

## Sources

- Docker Docs — Docker with nftables (nftables tables `ip docker-bridges` / `ip6 docker-bridges`, no `DOCKER-USER` chain, migrating from iptables, IP forwarding, iptables `FORWARD` policy, firewall mark, direct routing, `table inet no-ext-forwarding` and `table ip my-table` examples): https://docs.docker.com/engine/network/firewall-nftables/
- Docker Docs — Packet filtering and firewalls (`firewall-backend` option, `ip-forward-no-drop`, firewalld `docker` zone and `docker-forwarding` policy): https://docs.docker.com/engine/network/packet-filtering-firewalls/
- Docker Docs — Docker Engine version 29 release notes (29.0.0 2025-11-10 "nftables: Docker will not enable IP forwarding on the host"; 29.6.0 2026-06-18 libnftables crash mitigation; 29.7.2 2026-08-05 semicolon compatibility; 29.10.0 2026-11-16 Swarm nftables and fixes through 29.10.2 2026-12-10): https://docs.docker.com/engine/release-notes/29/
- Docker Docs — `dockerd` daemon configuration reference (`firewall-backend`, `bridge-accept-fwmark`, `allow-direct-routing`, `ip-forward-no-drop`): https://docs.docker.com/reference/cli/dockerd/
- Docker Docs — Port publishing and mapping, "Direct routing to containers in bridge networks": https://docs.docker.com/engine/network/port-publishing/#direct-routing-to-containers-in-bridge-networks
- moby/moby#50646 — "nftables: never enable IP forwarding on the host": https://github.com/moby/moby/pull/50646
- moby/moby#52873 — "dockerd crashes with SIGABRT due to libnftables `select()` / `FD_SETSIZE` overflow when fd >= 1024": https://github.com/moby/moby/issues/52873
- moby/moby#52886 — "daemon/libnetwork: make libnftables opt-in only" (merged 2026-06-16; 29.6.0): https://github.com/moby/moby/pull/52886
- moby/moby#53303 — "d/libn/i/nftables: add trailing semicolon" (29.7.2): https://github.com/moby/moby/pull/53303
- moby/moby#53125 — "Add nftables implementation of Swarm load balancing" (29.10.0): https://github.com/moby/moby/pull/53125
- moby/moby#54031 — "nftabler: allow duplicate hairpin masquerade rules" (29.10.0): https://github.com/moby/moby/pull/54031
- moby/moby#54129 — "libnetwork/d/bridge: fix cleanup of 27.x iptables" (29.10.0): https://github.com/moby/moby/pull/54129
