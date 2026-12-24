---
title: 'Proxmox VE 9.2–9.3 Cross-Node Kubernetes & VXLAN Breaks: Disable VirtIO host_tunnel (Bug #7627)'
description: 'Proxmox VE 9.2–9.3.1 breaks cross-node Kubernetes and VXLAN traffic: QEMU 10.2 enables VirtIO host_tunnel. Set host-tunnel=0 or use machine 11.0+pve1.'
pubDate: 2026-12-25
updatedDate: 2026-12-25
category: "Proxmox"
tags:
  - proxmox
  - virtio-net
  - kubernetes
  - vxlan
  - qemu
testedVersion: "Proxmox VE 9.2 – 9.3.1 (QEMU 10.2 – 11.1, qemu-server 9.2.24)"
heroImage: "/images/proxmox-ve-9-2-9-3-kubernetes-vxlan-virtio-host-tunnel-fix.jpg"
heroImageAlt: "Isometric illustration of two brushed silver server towers on white plinths linked by a transparent glass pipe, where a stream of glowing mint-green glass cubes is stopped by a frosty amber ring gate and turns amber and cracked beyond it"
faq:
  - q: "Does switching from i440fx to q35 fix this?"
    a: >-
      No. The feature is negotiated from the machine version and QEMU, not the chipset: q35 VMs on machine version 10.2 or 11.0 enable host_tunnel by default exactly like i440fx VMs, and q35 users in the Proxmox forum thread hit the same failure (their workaround was pc-q35-10.1). On either chipset you still need host-tunnel=0 on the VirtIO NIC, a machine version of 11.0+pve1 or newer on qemu-server 9.2.13 or later, or a pin to 10.1 (pc-i440fx-10.1 or pc-q35-10.1). Changing i440fx to q35 also changes the virtual hardware layout, so it is a migration, not a fix.
  - q: "Why did it break again after live migrating on PVE 9.3.1?"
    a: >-
      Because of the +pve0 version-guard bug fixed in qemu-server 9.2.13. Commit 41734ab8 added host_tunnel=off for machine version 11.0+pve1 and newer, but its check used min_version() instead of the version guard, so the required +pve1 revision was never recorded. A VM started with an unversioned machine type on QEMU 11.0 got host_tunnel=off at boot while its machine type was recorded as +pve0; live migration, resuming from a snapshot with RAM, and hibernation reuse that recorded machine type, for which the NIC is generated without host_tunnel=off. Dominik Csapak's patch (commit 9ee57db5, qemu-server 9.2.13, 2026-10-20) passes the version guard to print_netdevice_full so +pve1 is recorded. VMs that are already running keep the old recorded revision across migrations until they are stopped and started again; host-tunnel=0 on netX does not depend on the recorded revision.
  - q: "Should I use --args csum=off instead of host-tunnel=0?"
    a: >-
      No. The June 2026 community workaround qm set <vmid> --args '-global virtio-net-pci.host_tunnel_csum=off -global virtio-net-pci.csum=off' predates the official option in qemu-server 9.1.18 (2026-06-27). It works only because csum=off disables TX checksum offload, and Fiona Ebner's qemu-devel report notes that turning off host_tunnel_csum without turning off host_tunnel does not help; -global also applies to every virtio-net-pci device and bypasses PVE's NIC schema. host-tunnel=0 on the specific netX is the supported per-NIC equivalent documented in qm.conf(5), and it leaves the other checksum offloads alone.
sources:
  - title: "pve-devel: fix #7627 net: virtio: disable host_tunnel feature again with 11.0+pve1 (Fiona Ebner, 2026-06-26)"
    url: "https://lore.proxmox.com/pve-devel/20260626120701.116793-1-f.ebner@proxmox.com/T/"
  - title: "pve-devel: applied qemu-server commits 41734ab8 & c180ff75 (Thomas Lamprecht, 2026-06-27)"
    url: "https://lore.proxmox.com/pve-devel/178257732497.780914.8130354276611073655.b4-ty@b4/"
  - title: "pve-devel: net: use version guard for the machine version checks of NICs (Dominik Csapak, 2026-10-15)"
    url: "https://lore.proxmox.com/pve-devel/20261015075428.572882-4-d.csapak@proxmox.com/"
  - title: "Linux netdev: virtio_net: do not allow tunnel csum offload for non GSO packets (Paolo Abeni, 2026-06-11)"
    url: "https://lore.kernel.org/netdev/6c3b6c47fb05c100f384630dc48f3975cf37b67a.1781195144.git.pabeni@redhat.com/"
  - title: "Proxmox Forum: Kubernetes overlay networking breaks when upgrading from PVE 9.1 to PVE 9.2.3 (thread 183963)"
    url: "https://forum.proxmox.com/threads/kubernetes-overlay-networking-breaks-when-upgrading-from-pve-9-1-to-pve-9-2-3.183963/"
draft: false
---

**Short answer:** After QEMU 10.2 arrived in Proxmox VE 9.2 (`pve-qemu-kvm 10.2.x`), and again on PVE 9.3.1 for VMs started before the `+pve1` revision was recorded, Kubernetes overlay traffic between VMs on different Proxmox nodes breaks when the physical NIC cannot do UDP tunnel offload: encapsulated packets reach the wire with bad inner and outer checksums and are dropped. QEMU 10.2 began exposing four VirtIO UDP-tunnel offload features and turns them on based only on `vhost-net` and guest support, while a `virtio_net` bug in the guest kernel sends UDP-tunneled, non-GSO TCP packets with checksum offload still set. Disable the feature per NIC with `host-tunnel=0` on the VirtIO `netX` and cold start the VM, or run machine version `11.0+pve1` or newer with qemu-server 9.2.13+ on every node.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are exposed</strong> if VMs on different Proxmox VE nodes run Kubernetes — Talos Linux with Cilium or Flannel (with or without kube-proxy), K3s with its built-in Flannel, and OKD 4.21 with OVN-Kubernetes and Geneve are all in the reports — cross-node Pod and Service CIDR traffic stopped after the PVE 9.1 → 9.2.3 upgrade or on 9.3.1, live-migrating the VMs onto one physical node makes the overlay work again, and the physical NIC behind <code>vmbr0</code> reports <code>tx-udp_tnl-segmentation: off [fixed]</code> and <code>tx-udp_tnl-csum-segmentation: off [fixed]</code> in <code>ethtool -k</code>. <strong>Unaffected:</strong> traffic between VMs on the same physical node (it crosses only the bridge and never reaches a physical NIC), hosts whose physical NIC reports both <code>tx-udp_tnl*</code> features as <code>on</code>, and machine versions 10.1 or older, which never expose the feature. <strong>Not this bug:</strong> the <a href="/blog/intel-e1000e-detected-hardware-unit-hang-proxmox-tso-offload-fix/">e1000e "Detected Hardware Unit Hang" on Proxmox VE 9</a> (a hardware TSO offload hang inside the e1000e driver), the <a href="/blog/r8169-netdev-watchdog-rtl-rxtx-empty-cond-vlan-reorder-hdr-fix/">r8169 NETDEV WATCHDOG on 802.1Q VLAN interfaces</a>, and a <a href="/blog/proxmox-lxc-docker-permission-denied/">permission denied from Docker in an unprivileged LXC</a> — each is a different layer.</p>
</div>

**Verified against the pve-devel patch threads, the Linux netdev patch, Bugzilla #7627 and Proxmox forum thread #183963 (2026-12-25):** the forum thread was opened on 2026-05-30 by `joelvdvoort` after upgrading a three-node cluster from PVE 9.1 to 9.2.3 and reproduces with Talos + Cilium with and without kube-proxy, Talos + Flannel, and K3s with its built-in Flannel; `eugene-bg` reported the same split between 9.2.3 and a working 9.1.6 cluster. Fiona Ebner's patch series v2 (`20260626120701.116793-1-f.ebner@proxmox.com`, 2026-06-26) was applied by Thomas Lamprecht on 2026-06-27 as commits `41734ab8` and `c180ff75`, and shipped in qemu-server 9.1.18. Paolo Abeni's guest-kernel fix (`6c3b6c47fb05c100f384630dc48f3975cf37b67a.1781195144.git.pabeni@redhat.com`, 2026-06-11) carries `Fixes: 56a06bd40fab`. Dominik Csapak's version-guard follow-up (`20261015075428.572882-4-d.csapak@proxmox.com`, 2026-10-15) was applied on 2026-10-20 as commit `9ee57db5` and shipped in qemu-server 9.2.13. Page 2 of the forum thread records the failure resurfacing on 2026-12-18: `elias.steiner` on Proxmox VE 9.3.1 with `pve-qemu-kvm 11.1.3-4`, `qemu-server 9.2.24` and kernel `7.0.14-33-pve`, OKD 4.21 with OVN-Kubernetes (Geneve), default i440fx machine type (no `machine:` line in `qm config 108`), resolved by disabling TX checksum offload inside the VMs.

## Which row is your overlay failure?

Match your case to a row first. Rows 1, 3 and 4 are not failures; rows 2 and 5 are the same bug at two different points in the VM's life.

| Scenario | Machine version | What breaks | Recommended fix |
| :--- | :--- | :--- | :--- |
| Same-host traffic only — all cluster VMs sit on one physical node | Any (10.2+) | Nothing: the overlay traffic crosses the bridge and never reaches a physical NIC; migrating the VMs together restores pod and service connectivity (the forum's first isolation step) | Nothing to change — this confirms the physical NIC path is involved |
| PVE 9.2 / QEMU 10.2–11.0 with `+pve0` or an unversioned legacy machine type (the default for Linux guests) | 10.2 – 11.0 (`+pve0`) | `host_tunnel` is enabled by default for `virtio` NICs: cross-node VXLAN/Geneve traffic leaves with bad inner and outer checksums on NICs without `tx-udp_tnl*` | **Path 1:** `host-tunnel=0` on every VirtIO `netX`, then cold stop/start. **Path 2:** pin `pc-i440fx-10.1` / `pc-q35-10.1`, or record `11.0+pve1` on qemu-server 9.2.13+ |
| PVE 9.2–9.3.1 with `11.0+pve1` or newer recorded (includes Dominik Csapak's version-guard fix, qemu-server 9.2.13+) | ≥ 11.0+pve1 | Nothing: `host_tunnel=off` is added by default for VirtIO NICs; re-enable only with `host-tunnel=1` | Nothing to change — confirm the virtio-net line in `qm showcmd <vmid> --pretty` contains `host_tunnel=off` |
| Physical NIC WITH `tx-udp_tnl-csum-segmentation: on` (and `tx-udp_tnl-segmentation: on`) | Any (10.2+) | Nothing: the NIC computes the inner TCP checksum for the encapsulated packet itself (Fiona Ebner, 2026-06-02 forum reply) | No change — check the two `tx-udp_tnl*` lines in `ethtool -k <phys-nic>` before touching anything |
| Unversioned VM after a live migration, snapshot with RAM, or hibernation — the `+pve0` trap | Recorded `+pve0` (anything below 11.0+pve1) | The migration/resume regenerates the NIC from the recorded machine type, which is below 11.0+pve1, so `host_tunnel=off` drops out again and the overlay breaks again (Dominik Csapak's 2026-10-15 commit message) | Upgrade to qemu-server 9.2.13+ and cold stop/start the VM; until then `host-tunnel=0` on `netX` (Path 1) |

![Isometric illustration of four small white plinths in a two-by-two grid: two silver towers linked by a mint glass bridge, a silver network card with amber sockets blocking a mint cube stream, a silver toggle switch pushed down with mint cubes flowing through an open glass pipe, and a small silver VM cube on a rail carrying an amber tag plate](/images/proxmox-ve-9-2-9-3-kubernetes-vxlan-virtio-host-tunnel-fix-1.jpg)

## What actually fails: four VirtIO features enabled without asking the NIC

QEMU machine version 10.2 started exposing four new VirtIO network features:

    VIRTIO_NET_F_HOST_UDP_TUNNEL_GSO_CSUM
    VIRTIO_NET_F_HOST_UDP_TUNNEL_GSO
    VIRTIO_NET_F_GUEST_UDP_TUNNEL_GSO_CSUM
    VIRTIO_NET_F_GUEST_UDP_TUNNEL_GSO

Fiona Ebner's patch gives the mechanism in one paragraph: "The negotiation in QEMU does not consider the physical NIC, it just looks whether the vhost-net device and the guest both support it and then turns on the feature for the tap device." On the host side the tap device and bridge therefore show `tx-udp_tnl-segmentation: on` even when the physical NIC says `off [fixed]` — checking the tap, not the NIC, is how this bug gets missed.

What reaches the wire is the guest-kernel bug. The `virtio_net` driver exposes checksum offload for UDP-tunneled, TCP **non-GSO** packets. Per Paolo Abeni's patch, such packets reach the host as `CSUM_PARTIAL` with the `encapsulation` flag cleared, "as the virtio specification do not support this specific kind of offload". Hardware NICs with UDP tunnel TSO support — and drivers that read `skb->csum_start` / `skb->csum_offset` directly — still compute the checksum correctly, but otherwise "the packets reach the wire with bad csum on both the inner and outer transport header". The receiving pod or service drops the packet, which is why Talos, K3s and OKD all fail the same way regardless of CNI: Cilium, Flannel and OVN-Kubernetes all carry pod traffic inside UDP (VXLAN or Geneve) tunnels. It also explains the two isolation results in the thread: traffic between VMs on the same host never crosses a physical NIC, and Fiona Ebner's June 2 reply confirmed the failure only appears when the physical NIC lacks both `tx-udp_tnl*` features.

Proxmox's answer was to stop exposing the feature to the guest until guest kernels carry the fix. Commit `41734ab8` (`fix #7627: net: virtio: disable host_tunnel feature again with 11.0+pve1`) appends `,host_tunnel=off` to every VirtIO NIC when the machine version is `11.0+pve1` or newer, and `Machine.pm` records the revision `+pve1` with the note "Use host_tunnel=off by default for VirtIO NICs." Commit `c180ff75` (`virtio-net: expose host_tunnel option`) adds the per-NIC `host-tunnel` boolean so it can be switched either way deliberately. The `qm.conf(5)` description reads: "Enable host GSO over UDP tunnel offload (VirtIO only). Requires QEMU > 10.2 and guest and host kernel support. Disabled by default starting with machine version 11.0+pve1 to work around an issue with the virtio-net driver in guest kernels. With machine versions 10.2 and 11.0, this is enabled by default." The code keeps a FIXME to consider turning it back on in a future major release once most guest kernels include the fix, with a prominent notice in the upgrade guide.

### What `host-tunnel` does on each machine version

| Machine version | Default for `virtio` NICs | `host-tunnel=0` in `netX` | `host-tunnel=1` in `netX` |
| :--- | :--- | :--- | :--- |
| 10.1 and older | No feature (never exposed) | No effect | No effect |
| 10.2 – 11.0 (`+pve0`) | **Enabled** | Sends `host_tunnel=off` to QEMU — the Path 1 fix | Default (no change) |
| 11.0+pve1 and newer | **Disabled** (`host_tunnel=off`) | Default (no change) | Re-enables the feature explicitly — only with a physical NIC that has `tx-udp_tnl*` on |

The two spellings are easy to mix up: the PVE config option and `qm` argument is `host-tunnel` (hyphen), the QEMU device property it produces is `host_tunnel=off` (underscore). `qm config` shows the former; `qm showcmd` and the QEMU monitor show the latter.

![Isometric illustration of two white plinths side by side: on the left two silver server towers joined by a glass pipe frozen shut by an amber frost plug with mint cubes piling up behind it, on the right two small silver VM cubes stacked on a single tower with a smooth mint cube loop](/images/proxmox-ve-9-2-9-3-kubernetes-vxlan-virtio-host-tunnel-fix-2.jpg)

## Step 1: confirm it on your nodes (four checks)

Run these on each Proxmox node, or on the node hosting the affected VM.

```bash
# 1. PVE, QEMU, qemu-server and kernel versions on every node
pveversion -v | grep -E 'pve-manager|pve-qemu-kvm|qemu-server|pve-kernel'
```

Affected hosts report `pve-manager 9.2.x` with `pve-qemu-kvm 10.2.x`, or PVE 9.3.1 with `pve-qemu-kvm 11.1.3-4` and `qemu-server 9.2.24` as in the December 2026 forum report. `qemu-server 9.1.18` (2026-06-27) is the first package with the `host-tunnel` option and the `11.0+pve1` default; `qemu-server 9.2.13` (2026-10-20) is the first with the version-guard fix.

```bash
# 2. Does the physical NIC carry UDP tunnel offload? Use the NIC under vmbr0
ethtool -k <phys-nic> | grep udp_tnl
```

An affected host prints:

    tx-udp_tnl-segmentation: off [fixed]
    tx-udp_tnl-csum-segmentation: off [fixed]

If both lines say `on`, the NIC computes the inner checksum itself and this bug cannot bite — stop here (row 4 of the table). The `[fixed]` means the feature is not toggleable with `ethtool -K` on that NIC, which is why the workarounds have to move the offload elsewhere.

```bash
# 3. What QEMU will be given for the VM: the machine type and the virtio-net device
qm showcmd <vmid> --pretty | grep -E 'machine|virtio-net'
```

On an affected VM the device line ends with `host_mtu=1500` (or another MTU value) and has no `host_tunnel=off`. The machine line shows the recorded revision, for example `-machine 'hpet=off,type=pc+pve0'`. On a fixed VM the device line ends with `...,host_mtu=1500,host_tunnel=off'` and the machine line is `type=pc+pve1` (or the pinned `pc-i440fx-11.0+pve1` style).

```bash
# 4. The VM configuration: is the machine type pinned, and what does net0 carry?
qm config <vmid> | grep -E '^(machine|net[0-9]+):'
```

Linux guests normally have **no** `machine:` line — that is the unversioned "latest" machine type, and it is exactly the case where the `+pve0` recording bug appears. A line like `net0: virtio=06:95:8A:10:8D:36,bridge=vmbr0,tag=101` with no `host-tunnel=0` means nothing is disabling the feature for that NIC.

```bash
# 5. Optional: confirm the feature bit the guest negotiated (QEMU monitor)
qm monitor <vmid>
# qm> info virtio
# /machine/peripheral/net0/virtio-backend [virtio-net]
# qm> info virtio-status /machine/peripheral/net0/virtio-backend
```

Fiona Ebner's 2026-06-02 forum reply points to `VIRTIO_NET_F_HOST_UDP_TUNNEL_GSO_CSUM` in that output for QEMU 11.0. If the bit is present in `info virtio-status`, the guest and the tap are running with the feature enabled.

Two isolation tests from the same thread confirm the diagnosis before you change any config:

- Migrate every VM of the cluster onto one physical node. If cross-pod traffic comes back, the CNI is fine and the path through the physical NIC is the problem (`joelvdvoort`).
- Inside a guest, turn TX checksum offload off: `ethtool -K ens18 tx off` (`gaetanc`; `joelvdvoort` had no SSH on Talos and ran it from a privileged `nicolaka/netshoot` pod pinned to the node). Fiona Ebner's reproducer used `ethtool -K eth2 tx-checksum-ip-generic off`, and both change the result immediately. This is a diagnostic, and also a temporary workaround (Path 3).

![Isometric illustration of a large pale mint glass magnifier hovering over a brushed silver network interface card with two amber sockets on a white plinth, with a single cracked glass packet capsule and amber spark beneath it and three small silver module cubes beside it](/images/proxmox-ve-9-2-9-3-kubernetes-vxlan-virtio-host-tunnel-fix-3.jpg)

## The guest-kernel fix: `virtnet_features_check`

The real fix is in the guest kernel's `virtio_net` driver, which is outside Proxmox VE's control and arrives with each guest distribution's kernel. Paolo Abeni's `[PATCH v2 net] virtio_net: do not allow tunnel csum offload for non GSO packets` (2026-06-11) adds a `ndo_features_check` callback:

```c
static netdev_features_t virtnet_features_check(struct sk_buff *skb,
						struct net_device *dev,
						netdev_features_t features)
{
	/* Inner csum offload is only available for GSO packets. */
	if (skb->encapsulation &&
	    (!skb_is_gso(skb) || netif_needs_gso(skb, features)))
		return features & ~NETIF_F_CSUM_MASK;

	/* Passthru. */
	return features;
}
```

It replaces `.ndo_features_check = passthru_features_check` with `virtnet_features_check` in `virtnet_netdev`. The patch carries `Fixes: 56a06bd40fab ("virtio_net: enable gso over UDP tunnel support.")`, `Reported-by: Fiona Ebner <f.ebner@proxmox.com>`, `Tested-by: Fiona Ebner` and `Gabriel Goller`, `Acked-by: Michael S. Tsirkin`, and `Closes: https://bugzilla.proxmox.com/show_bug.cgi?id=7627`. With it, a non-GSO UDP-tunneled packet no longer leaves the guest with checksum offload set, so the inner checksum is computed before the packet goes on the wire, and the host NIC does not have to know about inner headers at all.

Until that fix is in most guest kernels, Proxmox keeps `host_tunnel` off by default from machine version `11.0+pve1` — which is why the host-side paths below are the practical fix today. The kernel patch is the long-term exit; it is not something you can switch on from the Proxmox host.

![Isometric illustration of a transparent glass cube on a white plinth with a mint pipeline inside, a tiny silver gripper lifting a clear flag plate off a packet capsule at the cube boundary, and the capsule turning amber-cracked as it passes a brushed silver network card gate](/images/proxmox-ve-9-2-9-3-kubernetes-vxlan-virtio-host-tunnel-fix-4.jpg)

## Path 1: set `host-tunnel=0` on every VirtIO `netX` (works on 10.2 and 11.0)

Use this when the VM is on machine version 10.2 or 11.0 (`+pve0`), when it has no `machine:` line but `qm showcmd` lacks `host_tunnel=off`, or when you want the setting to survive live migrations regardless of the recorded revision. It needs qemu-server 9.1.18 or newer, the package that exposes the option.

```bash
# 0. Back up the VM config first; /etc/pve is shared across the cluster
cp /etc/pve/qemu-server/<vmid>.conf /root/vm-<vmid>.conf.bak

# 1. Read the current net0 line and keep every property in it
qm config <vmid> | grep '^net0:'
# e.g. net0: virtio=06:95:8A:10:8D:36,bridge=vmbr0,tag=101

# 2. Rewrite net0 with the same value plus host-tunnel=0
qm set <vmid> --net0 "virtio=06:95:8A:10:8D:36,bridge=vmbr0,tag=101,host-tunnel=0"

# 3. Cold stop and start — a reboot from inside the guest is not enough
qm shutdown <vmid> && qm start <vmid>

# 4. Confirm the generated device line now carries host_tunnel=off
qm showcmd <vmid> --pretty | grep virtio-net
```

If the VM has more than one VirtIO NIC, repeat step 2 for each `netX` that carries overlay traffic — or simply for every one of them; the OKD worker in the December 2026 report had both `net0` (`tag=101`) and `net1` (`tag=103`). `qm set <vmid> --net0` replaces the whole value, so leaving out `bridge=` or `tag=` silently drops them from the config.

After the cold start the generated device line ends with `...,host_mtu=1500,host_tunnel=off'` (the exact shape of the qemu-server test fixtures). If `host_tunnel=off` is still missing, either the VM did not come up from a fresh start or the node does not have the `host-tunnel` option yet — on an older qemu-server, `qm set` rejects the unknown key.

## Path 2: machine version `11.0+pve1` or newer — and the `+pve0` trap

Commit `41734ab8` makes `host_tunnel=off` the default for VirtIO NICs whenever the machine version is `11.0+pve1` or newer, and `Machine.pm` records `+pve1` with the description "Use host_tunnel=off by default for VirtIO NICs." For a Linux VM with no `machine:` line, the "latest" machine type resolves to QEMU's current version plus the newest PVE revision its features need — that is how an unversioned VM is supposed to end up at `11.0+pve1`.

The trap is that `41734ab8` checked `min_version($machine_version, 11, 0, 1)` directly, and `min_version()` does not record the PVE revision. Dominik Csapak's 2026-10-15 patch describes the consequence:

> So a guest started with an unversioned machine type on QEMU 11.0 got 'host_tunnel=off', but its machine type was recorded as '+pve0'. Migration, snapshots and hibernation then use that recorded machine type, for which the NIC is generated without 'host_tunnel=off'.

The fix (`9ee57db5`, applied 2026-10-20, first in qemu-server 9.2.13) passes the `$version_guard` into `print_netdevice_full` so the `+pve1` revision is recorded where the feature decision is made; its test fixture for an unversioned 11.0 machine changes from `-machine 'hpet=off,type=pc+pve0'` to `type=pc+pve1`. The 9.2.13 changelog adds the part that matters after the upgrade:

> Affected VMs that are already running keep the previously recorded version, also across migrations, until they are stopped and started again.

That is exactly what the 2026-12-18 forum report looks like: OKD 4.21 (OVN-Kubernetes, Geneve) on PVE 9.3.1, `pve-qemu-kvm 11.1.3-4`, `qemu-server 9.2.24`, kernel `7.0.14-33-pve`, VM with the default i440fx machine type and no `machine:` line; disabling TX checksum offload inside the VMs restored pod traffic, and Fiona Ebner's first reply pointed to machine version `11.0+pve1` or newer as the expected fix. On qemu-server 9.2.13 or newer, a cold stop and start of the VM records `+pve1`, and the default `host_tunnel=off` then survives the next live migration, snapshot with RAM or hibernation. Until a VM gets that cold start, Path 1 (`host-tunnel=0` on `netX`) is the setting that does not depend on the recorded revision.

### Pinning the older machine version 10.1

Before `11.0+pve1` was available, the workaround in the thread was to pin the VM to machine version 10.1 — the last version before QEMU 10.2 exposes the four features:

```bash
# 1. Pin the machine version, keeping the chipset family the VM already uses
qm set <vmid> --machine pc-i440fx-10.1    # i440fx VM (the default for Linux guests)
qm set <vmid> --machine pc-q35-10.1       # q35 VM

# 2. Cold stop and start for the machine type to take effect
qm shutdown <vmid> && qm start <vmid>

# 3. Confirm the machine line and the absence of host_tunnel=on
qm showcmd <vmid> --pretty | grep -E 'machine|virtio-net'
```

In the thread, `earzur` ran `qm set '{}' --machine pc-q35-10.1` across a q35-only cluster and warned to "take care to not break i440fx vms"; `alucard1238` and `wintix` fixed OKD clusters the same way on PVE 9.2.3 / `pve-qemu-kvm 11.0.0-4`. A machine version pin changes the virtual hardware definition, needs the cold start, and is the older option now: Path 1 or `11.0+pve1` is where Proxmox is steering users.

![Isometric illustration of a brushed silver server tower on a white plinth with an open glass pipe, a small mint-lit robot arm pushing a silver toggle lever down into a slot on a silver network module, the amber ring gate swinging open with mint cubes flowing through, and a small silver backup crate beside the tower](/images/proxmox-ve-9-2-9-3-kubernetes-vxlan-virtio-host-tunnel-fix-5.jpg)

## Path 3: temporary workarounds compared

| Workaround | Where it is applied | In the reports | Trade-off |
| :--- | :--- | :--- | :--- |
| `host-tunnel=0` on `netX` (Path 1) | PVE per-VM config, cold start | Official option, qemu-server 9.1.18+ | Per NIC, so repeat for every VirtIO NIC; no guest-side caveats; lives in the VM config so it stays across migrations |
| Guest `ethtool -K <iface> tx off` | Inside each guest VM | `gaetanc` (PVE 9.2.3, `sudo ethtool -K ens18 tx off`), `joelvdvoort` (Talos, privileged netshoot pod), Fiona Ebner's reproducer (`ethtool -K eth2 tx-checksum-ip-generic off`) | Disables all TX checksum offload inside the guest (CPU cost), must be applied on every node and again after OS upgrades; Talos has no SSH, so it needs a privileged pod or a machine config. NetworkManager persistence from the thread: `nmcli connection modify "ens18" ethtool.feature-tx off && nmcli connection up "ens18"` |
| `--args '-global virtio-net-pci.host_tunnel_csum=off -global virtio-net-pci.csum=off'` | PVE per-VM `args` | `gjrodenburg`, confirmed by `eugene-bg` (June 2026, before qemu-server 9.1.18) | `csum=off` turns off all TX checksum offload for every `virtio-net-pci` device, not only UDP tunnels; `host_tunnel_csum=off` alone does not help (Fiona Ebner, qemu-devel report); bypasses the NIC schema. Superseded by `host-tunnel=0` |
| Machine pin 10.1 (Path 2) | PVE per-VM `machine:` | `earzur`, `alucard1238`, `wintix` | Pins the virtual hardware to an older machine version; cold start needed; older option |
| Guest kernel with `virtnet_features_check` | Guest OS kernel | Upstream netdev patch, 2026-06-11 | The real fix, but it arrives with each guest distribution's kernel; nothing to set on the Proxmox host |

### Rollback

Every path changes the VM config under `/etc/pve/qemu-server/<vmid>.conf`, and `/etc/pve` is the cluster-wide `pmxcfs` — one backup copy covers all three paths.

```bash
# 1. Back up before any change (the copy lives on the node where you run it)
cp /etc/pve/qemu-server/<vmid>.conf /root/vm-<vmid>.conf.bak

# 2. Path 1 rollback: put the original net0 value back (omit host-tunnel=0)
qm set <vmid> --net0 "virtio=06:95:8A:10:8D:36,bridge=vmbr0,tag=101"

# 3. Path 2 rollback: return to the unversioned "latest" machine type
qm set <vmid> --machine pc        # i440fx
# qm set <vmid> --machine q35     # q35

# 4. Or restore the whole config with the VM stopped
qm stop <vmid>
cp /root/vm-<vmid>.conf.bak /etc/pve/qemu-server/<vmid>.conf
qm start <vmid>

# 5. Confirm the config is back
qm config <vmid> | grep -E '^(machine|net[0-9]+):'
```

If you used the legacy `--args` line, remove it with `qm set <vmid> --delete args`. Rolling back returns the VM to the configuration that failed unless the guest kernel already contains the `virtio_net` fix or the physical NIC supports UDP tunnel offload — treat it as returning to the previous state, not as a fix. On a fixed qemu-server 9.2.13+, removing the machine pin (`--machine pc` or `q35`) resolves an unversioned VM to `11.0+pve1` and keeps `host_tunnel=off`; it is the `host-tunnel=0` value that disappears when you rewrite `net0` without it.

## Ten pitfalls that waste an evening

| Pitfall | What it looks like | Why it misleads | Do this instead |
| :--- | :--- | :--- | :--- |
| Calling it fixed after moving all VMs onto one node | Overlay works again, so "it was the CNI" | Same-host traffic crosses only the bridge and never uses a physical NIC (Fiona Ebner: both VMs on the same host works) | Move a VM back to the other node and re-test, then fix the NIC path |
| Switching i440fx to q35 in the hope the newer chipset avoids it | Overlay breaks again after the machine type change | `host_tunnel` is enabled by default for machine versions 10.2 and 11.0 on both chipsets; q35 users in the thread hit the same failure and pinned `pc-q35-10.1` | `host-tunnel=0` on `netX`, `11.0+pve1` on qemu-server 9.2.13+, or pin `pc-q35-10.1` |
| A reboot from inside the guest after `qm set` | Guest comes up, overlay still broken | PVE generates the QEMU command line at VM start; a guest reboot keeps the running QEMU process and its devices | `qm shutdown <vmid> && qm start <vmid>` — a cold stop/start |
| Rewriting `--net0` without copying the old value | VM loses its MAC, bridge or VLAN tag after `qm set` | `qm set <vmid> --net0 ...` replaces the whole `net0` string | Read the `net0:` line from `qm config <vmid>` first and append `host-tunnel=0` to that exact string |
| Setting `host-tunnel=1` on a `11.0+pve1` VM | "Turn it back on for performance" | That explicitly re-enables the feature that breaks overlays on NICs without `tx-udp_tnl*` | Leave the default; set `1` only where the physical NIC has both `tx-udp_tnl*` features `on` |
| Checking after a live migration instead of a cold start | The VM looks fine, then breaks on the next migration | With the `+pve0` bug the recorded machine type, not the config, decides the NIC at migration; running VMs keep the old revision until stopped and started (9.2.13 changelog) | Upgrade to qemu-server 9.2.13+ and cold start, or use `host-tunnel=0` so the setting does not depend on the machine revision |
| Looking at the tap device or bridge instead of the physical NIC | `tx-udp_tnl-segmentation: on` on the tap, so the host "supports it" | QEMU turns the feature on for the tap device and the host kernel allows it, while the physical NIC says `off [fixed]`; the negotiation never checks the NIC | Run `ethtool -k <phys-nic>` on the NIC under `vmbr0` (Fiona Ebner, 2026-06-02) |
| Using only `host_tunnel_csum=off` | The `--args` workaround is trimmed to the csum flag | Fiona Ebner's qemu-devel report: "Turning off host_tunnel_csum without turning off host_tunnel does not help" | Use `host-tunnel=0` on the `netX` — the supported option |
| Keeping the legacy `--args '...csum=off'` line after upgrading qemu-server | Works, but every TX checksum offload disappears for all virtio-net-pci devices | `-global` is a QEMU-wide switch and `csum=off` disables far more than UDP tunnel offload; it predates the per-NIC option | `qm set <vmid> --delete args`, then `host-tunnel=0` per NIC |
| Expecting the host package update alone to fix VMs already running | qemu-server 9.2.13 / PVE 9.3.1 installed, the same VM still breaks after a migration | The `+pve1` revision is recorded only when the VM starts fresh; running VMs keep `+pve0` across migrations (9.2.13 changelog) | Cold stop and start each affected VM once after the upgrade; until then `host-tunnel=0` |

## Verified clean state

| Check | Command | Expected on a fixed VM |
| :--- | :--- | :--- |
| QEMU device line | `qm showcmd <vmid> --pretty`, virtio-net line | Ends with `host_tunnel=off` |
| PVE NIC option | `qm config <vmid>`, `netX:` line | `host-tunnel=0` present when using Path 1 |
| Machine version | `qm showcmd <vmid> --pretty`, machine line | `type=pc+pve1` (or `pc-i440fx-11.0+pve1` / `pc-q35-11.0+pve1`) with Path 2; `...-10.1` when pinned |
| Package level | `pveversion -v` | `qemu-server` 9.2.13 or newer on every node for the version-guard fix; 9.1.18 or newer for the `host-tunnel` option |
| Physical NIC | `ethtool -k <phys-nic>` | Not required once `host_tunnel=off`; both `tx-udp_tnl*` lines `on` means this host never needed the workaround |

```bash
# 1. Every VirtIO NIC the VM will start with carries host_tunnel=off
qm showcmd <vmid> --pretty | grep virtio-net

# 2. Machine type the current configuration resolves to
qm showcmd <vmid> --pretty | grep machine

# 3. Package versions the checks depend on
pveversion -v | grep -E 'pve-qemu-kvm|qemu-server'
```

The state to confirm before walking away: each VirtIO NIC line ends in `host_tunnel=off` (or the VM is pinned to 10.1), pod-to-pod traffic crosses nodes again, and the VM has been cold-started once since the qemu-server update so `+pve1` can be recorded. After the next live migration, check the same `qm showcmd` line on the target node — with the `+pve0` bug that is exactly where `host_tunnel=off` disappears.

![Isometric illustration of two brushed silver server towers on white plinths joined by a clear glass pipe full of glowing mint glass cubes, a small silver VM cube on a rail with two thin mint plates on top, a silver shield badge with a mint check block, and an amber capsule isolated in a small glass jar](/images/proxmox-ve-9-2-9-3-kubernetes-vxlan-virtio-host-tunnel-fix-6.jpg)

## FAQ

**Does switching from i440fx to q35 fix this?**
No. The feature is negotiated from the machine version and QEMU, not the chipset: q35 VMs on machine version 10.2 or 11.0 enable `host_tunnel` by default exactly like i440fx VMs, and q35 users in the Proxmox forum thread hit the same failure (their workaround was `pc-q35-10.1`). On either chipset you still need `host-tunnel=0` on the VirtIO NIC, a machine version of `11.0+pve1` or newer on qemu-server 9.2.13 or later, or a pin to 10.1 (`pc-i440fx-10.1` or `pc-q35-10.1`). Changing i440fx to q35 also changes the virtual hardware layout, so it is a migration, not a fix.

**Why did it break again after live migrating on PVE 9.3.1?**
Because of the `+pve0` version-guard bug fixed in qemu-server 9.2.13. Commit `41734ab8` added `host_tunnel=off` for machine version `11.0+pve1` and newer, but its check used `min_version()` instead of the version guard, so the required `+pve1` revision was never recorded. A VM started with an unversioned machine type on QEMU 11.0 got `host_tunnel=off` at boot while its machine type was recorded as `+pve0`; live migration, resuming from a snapshot with RAM, and hibernation reuse that recorded machine type, for which the NIC is generated without `host_tunnel=off`. Dominik Csapak's patch (commit `9ee57db5`, qemu-server 9.2.13, 2026-10-20) passes the version guard to `print_netdevice_full` so `+pve1` is recorded. VMs that are already running keep the old recorded revision across migrations until they are stopped and started again; `host-tunnel=0` on `netX` does not depend on the recorded revision.

**Should I use --args csum=off instead of host-tunnel=0?**
No. The June 2026 community workaround `qm set <vmid> --args '-global virtio-net-pci.host_tunnel_csum=off -global virtio-net-pci.csum=off'` predates the official option in qemu-server 9.1.18 (2026-06-27). It works only because `csum=off` disables TX checksum offload, and Fiona Ebner's qemu-devel report notes that turning off `host_tunnel_csum` without turning off `host_tunnel` does not help; `-global` also applies to every `virtio-net-pci` device and bypasses PVE's NIC schema. `host-tunnel=0` on the specific `netX` is the supported per-NIC equivalent documented in `qm.conf(5)`, and it leaves the other checksum offloads alone.

## Sources

- pve-devel: fix #7627 net: virtio: disable host_tunnel feature again with 11.0+pve1 (Fiona Ebner, 2026-06-26): https://lore.proxmox.com/pve-devel/20260626120701.116793-1-f.ebner@proxmox.com/T/
- pve-devel: applied qemu-server commits 41734ab8 & c180ff75 (Thomas Lamprecht, 2026-06-27): https://lore.proxmox.com/pve-devel/178257732497.780914.8130354276611073655.b4-ty@b4/
- pve-devel: net: use version guard for the machine version checks of NICs (Dominik Csapak, 2026-10-15): https://lore.proxmox.com/pve-devel/20261015075428.572882-4-d.csapak@proxmox.com/
- Linux netdev: virtio_net: do not allow tunnel csum offload for non GSO packets (Paolo Abeni, 2026-06-11): https://lore.kernel.org/netdev/6c3b6c47fb05c100f384630dc48f3975cf37b67a.1781195144.git.pabeni@redhat.com/
- Proxmox Forum: Kubernetes overlay networking breaks when upgrading from PVE 9.1 to PVE 9.2.3 (thread 183963): https://forum.proxmox.com/threads/kubernetes-overlay-networking-breaks-when-upgrading-from-pve-9-1-to-pve-9-2-3.183963/

## Related fixes

- [Proxmox category](/categories/proxmox/) — Proxmox VE 9 upgrade, networking and troubleshooting posts.
- [Intel e1000e "Detected Hardware Unit Hang" on Proxmox VE 9: Fix TSO Offload Drops on I219 and 82579](/blog/intel-e1000e-detected-hardware-unit-hang-proxmox-tso-offload-fix/) — the other Proxmox VE 9 NIC offload failure, inside the e1000e driver rather than in VirtIO.
- [r8169 NETDEV WATCHDOG & rtl_rxtx_empty_cond == 0: Fix 802.1Q VLAN reorder_hdr off, Not ASPM](/blog/r8169-netdev-watchdog-rtl-rxtx-empty-cond-vlan-reorder-hdr-fix/) — TX stalls on a Realtek physical NIC with VLAN tags, a different layer from this VirtIO checksum path.
- [Proxmox VE 9 LXC + Docker "permission denied": Match the Error String Before You Disable AppArmor](/blog/proxmox-lxc-docker-permission-denied/) — another Proxmox VE 9 upgrade issue, inside an unprivileged container.
- [Proxmox VE 9 RAIDZ Expansion with zpool attach: One Disk, One Feature Flag, Two Ways to Lose the Pool](/blog/proxmox-ve-9-raidz-expansion-zpool-attach/) — the storage-side Proxmox VE 9 change.
