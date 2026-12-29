---
title: 'Proxmox VE 9.3 SDN BGP "loopback: invalid format": BgpPlugin.pm Fix & IPv6 Route-Map Caveat'
description: 'Proxmox VE 9.3.1 SDN BGP rejects a blank loopback: ''invalid format - invalid network interface name'' after libpve-network-perl 1.6.8. Workarounds and IPv6 fix.'
pubDate: 2026-12-30
updatedDate: 2026-12-30
category: "Proxmox"
tags:
  - proxmox
  - sdn
  - bgp
  - frr
  - networking
testedVersion: "Proxmox VE 9.3.1 (libpve-network-perl 1.6.8 – 1.6.16, pve-common 9.2.16)"
heroImage: "/images/proxmox-9-3-sdn-bgp-loopback-invalid-format-pve-iface-fix.jpg"
heroImageAlt: "Isometric illustration of a brushed silver server tower on a white plinth connected by a looping glass tube to a brushed silver network switch, a frosted amber ring on the tube with glowing mint cubes inside a clear bypass tube, and a small glass hourglass of mint sand beside the plinth"
faq:
  - q: "Is the blank-loopback error fixed in libpve-network-perl 1.6.16 or a later Proxmox VE 9.3 package?"
    a: >-
      No, not as of 2026-12-30. libpve-network-perl 1.6.16 (2026-12-14) is the newest version in the trixie pve-no-subscription repository, and src/PVE/Network/SDN/Controllers/BgpPlugin.pm on the pve-network master branch still declares loopback with format => 'pve-iface' and maxLength => 15 inside sub properties while sub options still lists loopback as optional. The last commit touching that file is 44fe83e54c (2026-11-19, fabrics), before the 2026-11-26 forum report. Proxmox developer Stefan Hanreich replied "This seems to be an oversight in a recent patch, I'll look into it!" in the thread, but no fix commit or changelog entry appeared through 1.6.16. Check dpkg -s libpve-network-perl and the loopback block in BgpPlugin.pm after each apt upgrade.
  - q: "Can I just leave the Loopback Interface field empty in the Proxmox Web UI?"
    a: >-
      No. The BGP controller form (www/manager6/sdn/controllers/BgpEdit.js) has an optional Loopback Interface text field with no allowBlank or skipEmptyText setting, so leaving it blank submits loopback as an empty string. Since libpve-network-perl 1.6.8 (commit 1b032267fe, 2026-10-30: "controllers: bgp: require a valid interface name for the loopback"), that value is checked against the pve-iface format, whose regex is ^[a-z][a-z0-9_]{1,20}([:\.]\d+)?\z (case-insensitive) in pve-common's JSONSchema.pm. The empty string does not match, so the API answers Parameter verification failed. (400) with loopback: invalid format - invalid network interface name ''. Either omit the loopback key entirely (pvesh create without --loopback, or delete the line from /etc/pve/sdn/controllers.cfg) or supply a real interface name such as dummy0.
  - q: "Does a loopback interface also set the source address for IPv6 BGP routes on Proxmox VE 9.3.1?"
    a: >-
      No. In BgpPlugin.pm, the if ($loopback) block in generate_frr_config creates only the IPv4 side: prefix_lists->{loopbacks_ips} with network 0.0.0.0/0, le 32, is_ipv6 => 0, route-map correct_src permit 1 with match ip address prefix-list loopbacks_ips and set src $ifaceip, and protocol_routemaps->{bgp}->{v4} = "correct_src". The FRR template (proxmox-ve-rs proxmox-frr-templates/templates/protocol_routemaps.jinja) can render an ipv6 protocol bgp route-map line when protocol_routemap.v6 is set, but the plugin never sets it. For IPv6-only setups, add an ipv6 prefix-list, route-map and ipv6 protocol bgp route-map statement in /etc/frr/frr.conf.local and re-apply the SDN configuration. Hanreich said in the thread that the Web UI route map feature should also make this achievable, but no concrete configuration was posted, and correct_src is a reserved route-map name.
sources:
  - title: "Proxmox Support Forum — Inconsistent requirements for loopback interface in SDN bgp controllers (new in 9.3)? (Burkhard Linke, 2026-11-26; shanreich reply: 'oversight in a recent patch, I'll look into it'; IPv4-only correct_src and frr.conf.local note; Web UI route map remark)"
    url: "https://forum.proxmox.com/threads/inconsistent-requirements-for-loopback-interface-in-sdn-bgp-controllers-new-in-9-3.187812/"
  - title: "pve-network master — src/PVE/Network/SDN/Controllers/BgpPlugin.pm (loopback property with format pve-iface and maxLength 15, no optional in properties; options loopback optional 1; generate_frr_config correct_src block is IPv4-only)"
    url: "https://github.com/proxmox/pve-network/blob/master/src/PVE/Network/SDN/Controllers/BgpPlugin.pm"
  - title: "pve-network commit 1b032267fe — security: bgp: fix loopback property format (Stefan Hanreich, 2026-10-30; adds format => 'pve-iface' and maxLength => 15)"
    url: "https://github.com/proxmox/pve-network/commit/1b032267fe0dedacc79f442a59228eed46ce2e6c"
  - title: "pve-network debian/changelog — libpve-network-perl 1.6.8 (2026-11-02, 'controllers: bgp: require a valid interface name for the loopback') through 1.6.16 (2026-12-14)"
    url: "https://github.com/proxmox/pve-network/blob/master/debian/changelog"
  - title: "Proxmox package index (trixie pve-no-subscription): pve-manager 9.3.1, libpve-network-perl 1.6.16, libpve-common-perl 9.2.16 (read 2026-12-30)"
    url: "http://download.proxmox.com/debian/pve/dists/trixie/pve-no-subscription/binary-amd64/Packages.gz"
  - title: "pve-common — src/PVE/JSONSchema.pm: register_format('pve-iface', pve_verify_iface) and its regex"
    url: "https://github.com/proxmox/pve-common/blob/master/src/PVE/JSONSchema.pm"
  - title: "pve-common — src/PVE/SectionConfig.pm: check_config, check_value, make_isolated_base_schema, createSchema/updateSchema"
    url: "https://github.com/proxmox/pve-common/blob/master/src/PVE/SectionConfig.pm"
  - title: "pve-manager — www/manager6/sdn/controllers/BgpEdit.js: Loopback Interface text field in advanced items (no skipEmptyText/allowBlank)"
    url: "https://github.com/proxmox/pve-manager/blob/master/www/manager6/sdn/controllers/BgpEdit.js"
  - title: "pve-network — src/PVE/API2/Network/SDN.pm: PUT /cluster/sdn (reload), POST /cluster/sdn/rollback, reloadnetworkall worker with --regenerate-frr"
    url: "https://github.com/proxmox/pve-network/blob/master/src/PVE/API2/Network/SDN.pm"
  - title: "pve-network — src/PVE/Network/SDN/Frr.pm: /etc/frr/frr.conf.local merge and frr-reload.py reload/restart fallback"
    url: "https://github.com/proxmox/pve-network/blob/master/src/PVE/Network/SDN/Frr.pm"
  - title: "pve-network — src/PVE/Network/SDN/Zones/Plugin.pm: find_local_ip_interface_peers() (reads /etc/network/interfaces address/address6)"
    url: "https://github.com/proxmox/pve-network/blob/master/src/PVE/Network/SDN/Zones/Plugin.pm"
  - title: "pve-network — src/PVE/Network/SDN/Controllers/Plugin.pm: get_router_id() zero-MAC check for IPv6 loopback interfaces"
    url: "https://github.com/proxmox/pve-network/blob/master/src/PVE/Network/SDN/Controllers/Plugin.pm"
  - title: "pve-network — src/PVE/Network/SDN/RouteMaps.pm: reserved route-map IDs (pve_*, MAP_VTEP_IN, MAP_VTEP_OUT, correct_src)"
    url: "https://github.com/proxmox/pve-network/blob/master/src/PVE/Network/SDN/RouteMaps.pm"
  - title: "Proxmox VE Documentation — Software-Defined Network (BGP controller options, Prefix Lists and Route Maps, frr.conf.local appended on top, ifreload -a note)"
    url: "https://pve.proxmox.com/pve-docs/chapter-pvesdn.html"
  - title: "proxmox-ve-rs — proxmox-frr-templates/templates/protocol_routemaps.jinja (renders ip protocol / ipv6 protocol route-map from protocol_routemap.v4 / .v6)"
    url: "https://github.com/proxmox/proxmox-ve-rs/blob/master/proxmox-frr-templates/templates/protocol_routemaps.jinja"
  - title: "FRR documentation — Zebra: ip protocol / ipv6 protocol route-map, set src ADDRESS (IPv6 example, address must exist on an interface, keep_addr_on_down)"
    url: "https://docs.frrouting.org/en/latest/zebra.html"
  - title: "FRR documentation — BGP: bgp disable-ebgp-connected-route-check, neighbor ebgp-multihop"
    url: "https://docs.frrouting.org/en/latest/bgp.html"
  - title: "Proxmox Support Forum — SDN: How is choice ce router-id/correct_src IP? (shanreich dummy interface layout with link-type dummy, 2024-12-20; local frr.conf.local route-map entries are appended, not replaced)"
    url: "https://forum.proxmox.com/threads/sdn-how-is-choice-ce-router-id-correct_src-ip.159255/"
  - title: "Proxmox Support Forum — SDN Loopback adapter address not read from /etc/network/interfaces.d/ (PVE parses only the main interfaces file, 2023-03-23)"
    url: "https://forum.proxmox.com/threads/sdn-loopback-adapter-address-not-read-from-etc-network-interfaces-d.124619/"
draft: false
---

**Short answer:** On Proxmox VE **9.3.1**, creating or editing a BGP SDN controller in the Web UI with the **Loopback Interface** field blank fails with `Parameter verification failed. (400)` and `loopback: invalid format - invalid network interface name ''`. The regression arrived in **`libpve-network-perl` 1.6.8** (2026-11-02): its security hardening added `format => 'pve-iface'` and `maxLength => 15` to `loopback` in `BgpPlugin.pm` `sub properties` (commit `1b032267fe`, 2026-10-30) while `sub options` still marks `loopback` optional — and the Web UI submits the blank field as an empty string, which the interface-name validator rejects. No fixed package was published as of **2026-12-30** (`libpve-network-perl` 1.6.16 is current, and `pve-network` master still carries the code). Work around it by omitting the `loopback` key entirely (CLI or `/etc/pve/sdn/controllers.cfg`), or by naming a real `dummy` interface; and if you need the loopback source address on IPv6, add an IPv6 protocol route map yourself, because the generated `correct_src` map is IPv4-only.

<div class="callout callout-info">
  <div class="callout-title">Who this hits</div>
  <p><strong>You are on this page</strong> if your node runs Proxmox VE <strong>9.3.1</strong> with <strong>libpve-network-perl 1.6.8 or newer</strong> (1.6.16 is the latest package on 2026-12-30) and one of these is true: the Web UI refuses to save a new BGP controller when <em>Loopback Interface</em> is left empty and shows <code>Parameter verification failed. (400)</code> / <code>loopback: invalid format - invalid network interface name ''</code>; a BGP controller that was saved on 9.2.x without a loopback can no longer be re-saved from the form; or you run an IPv6-only BGP setup with a loopback and expected the source address to be rewritten. <strong>Unaffected:</strong> a BGP controller that already exists in <code>/etc/pve/sdn/controllers.cfg</code> without a <code>loopback</code> line still loads and applies — only the form path that submits <code>''</code> fails; a controller whose loopback is a valid, non-empty interface name (up to 15 characters) saves normally; and CLI/API calls that omit the <code>loopback</code> parameter pass validation. <strong>Not this bug:</strong> <code>cannot configure a BGP controller while BGP fabric '&lt;id&gt;' exists: both target the default-VRF BGP router</code> (a separate coexistence check, row 6), and an eBGP session that never reaches <code>Established</code> for routing reasons — see <a href="/blog/proxmox-ve-9-2-9-3-kubernetes-vxlan-virtio-host-tunnel-fix/">VirtIO <code>host_tunnel</code></a> if VXLAN traffic breaks over a working session.</p>
</div>

**Verified against 2026-12-30:** the Proxmox Support Forum thread of 2026-11-26 (reporter Burkhard Linke on 9.3.1; Proxmox developer Stefan Hanreich, `shanreich`, replied the same day); `src/PVE/Network/SDN/Controllers/BgpPlugin.pm` on the `pve-network` master branch (last push 2026-12-14; last commit touching the file `44fe83e54c`, 2026-11-19) and commit `1b032267fe` (2026-10-30); `debian/changelog` entries for `libpve-network-perl` 1.6.8 (2026-11-02) through 1.6.16 (2026-12-14); the trixie `pve-no-subscription` package index read today (`pve-manager 9.3.1`, `libpve-network-perl 1.6.16`, `libpve-common-perl 9.2.16`); `pve-common` `JSONSchema.pm` and `SectionConfig.pm`; `pve-manager` `BgpEdit.js`; `pve-network` `API2/Network/SDN.pm`, `Frr.pm`, `Zones/Plugin.pm`, `Controllers/Plugin.pm` and `RouteMaps.pm`; the `proxmox-ve-rs` FRR templates; the Proxmox SDN documentation; and the FRR Zebra/BGP documentation. No Proxmox package containing a fix was found, and no `applied` patch for this issue was found on pve-devel as of 2026-12-30.

## Which row is your SDN BGP failure?

Six situations produce similar failures around the BGP controller form and its loopback. Match the exact string and the path you used to save the controller first; only row 1 is the blank-loopback regression.

| Symptom / scenario | Actual cause (exact token) | Immediate action | Permanent / caveat |
| :--- | :--- | :--- | :--- |
| Saving a BGP controller in the Web UI with **Loopback Interface** empty; PVE 9.3.1 with `libpve-network-perl` ≥ 1.6.8 | `Parameter verification failed. (400)` → `loopback: invalid format - invalid network interface name ''`. The form submits `loopback` as an empty string, and `format => 'pve-iface'` (commit `1b032267fe`, shipped in 1.6.8) rejects it. `sub options` still says `'loopback' => { optional => 1 }` | Save from the CLI without `--loopback` (Path B, command 7), or enter a real interface name such as `dummy0` (Path C) | No fixed package as of 2026-12-30 (`libpve-network-perl` 1.6.16 is current; `pve-network` master unchanged). Upstream called it "an oversight in a recent patch" on 2026-11-26 |
| A BGP controller created on 9.2.x without a loopback, now edited (any field) in the Web UI | Same 400 with `''`. The stored controller is valid because it has no `loopback` key; the blank form field re-submits `''` | Do not re-save from the form: use `pvesh set /cluster/sdn/controllers/<id>` for other changes, or edit `/etc/pve/sdn/controllers.cfg`, then apply (Path B) | Existing no-loopback configurations keep loading and applying; only the Web UI form path fails |
| `controllers.cfg` edited, or `pvesh create` used, with the `loopback` key omitted entirely | Passes — there is no value for the `pve-iface` check to validate, and `sub options` still marks `loopback` optional | Follow Path B and commit with `pvesh set /cluster/sdn` | Without a loopback, FRR gets no `network <ip>/32`, no `correct_src`, and no `bgp disable-ebgp-connected-route-check` (that line is emitted only when `loopback` and `ebgp` are both set) |
| A `dummy` interface used as the loopback with an IPv4 address | Accepted — `dummy0` matches `pve-iface`; FRR receives `network <ip>/32`, `bgp router-id <ip>`, the IPv4 `correct_src` map, and `bgp disable-ebgp-connected-route-check` with eBGP | Define the dummy in the main `/etc/network/interfaces` (not `interfaces.d`) and set it as Loopback (Path C) | The source-address rewrite covers IPv4 only; IPv6 routes are untouched (row 5) |
| IPv6-only loopback (`dummy0` with an IPv6 address) | The controller saves and advertises `network <ipv6>/128`, but `correct_src` and `loopbacks_ips` are generated for IPv4 only (`0.0.0.0/0 le 32`, `is_ipv6 => 0`, `protocol_routemaps->{bgp}->{v4}`) | Add an IPv6 prefix-list, route map and `ipv6 protocol bgp route-map` in `/etc/frr/frr.conf.local` (Path D), then re-apply the SDN configuration | Hanreich said the Web UI route map feature should also achieve this, but the thread posts no configuration; `correct_src` and `pve_*` are reserved route-map names |
| Adding a BGP controller on a node that already has a BGP fabric (or the reverse) | `cannot configure a BGP controller while BGP fabric '<id>' exists: both target the default-VRF BGP router` — raised by `BgpPlugin.pm` `on_update_hook` | Not this bug: pick either a BGP controller or a BGP fabric on that node | The message exists independently of the loopback field; do not chase the `pve-iface` error for this one |

![Isometric illustration of a brushed silver control console on a white plinth holding four small glass vials — one capped with a frosted amber plug, one holding a tiny silver switch, one holding a small silver cylinder module, one holding a half-mint half-amber glass sphere — with a brushed silver robotic arm and amber tip hovering above](/images/proxmox-9-3-sdn-bgp-loopback-invalid-format-pve-iface-fix-1.jpg)

## Why the blank loopback fails: `properties` vs `options` in BgpPlugin.pm

The BGP controller plugin declares the `loopback` option twice: once as an optional member of the section options, and once as a property with a type and validator. Until `libpve-network-perl` 1.6.8 the property was a plain string; the security hardening commit `1b032267fe` ("security: bgp: fix loopback property format", Stefan Hanreich, 2026-10-30, tested and reviewed by Gabriel Goller) added a format and a length cap because the value "accepted any string ... which includes whitespaces that are illegal in network interface names":

```perl
# src/PVE/Network/SDN/Controllers/BgpPlugin.pm — pve-network master, read 2026-12-30
sub properties {
    return {
        # ...
        loopback => {
            description => "Name of the loopback/dummy interface that provides the Router-IP.",
            type => 'string',
            format => 'pve-iface',     # added by 1b032267fe (2026-10-30)
            maxLength => 15,
        },
        node => get_standard_option('pve-node'),
    };
}

sub options {
    return {
        # ...
        'loopback' => { optional => 1 },
```

The `sub options` entry is still `'loopback' => { optional => 1 }`, so the option remains optional in the plugin metadata — but the property no longer accepts an empty value. The validator lives in `pve-common`'s `JSONSchema.pm`:

```perl
# src/PVE/JSONSchema.pm — pve-common master
register_format('pve-iface', \&pve_verify_iface);

sub pve_verify_iface {
    my ($id, $noerr) = @_;
    if ($id !~ m/^[a-z][a-z0-9_]{1,20}([:\.]\d+)?\z/i) {
        return undef if $noerr;
        die "invalid network interface name '$id'\n";
    }
    return $id;
}
```

An empty string matches nothing, so `check_prop` reports `invalid format - invalid network interface name ''`, and the REST layer wraps it as `Parameter verification failed. (400)`. The Web UI form makes this deterministic: in `pve-manager` `www/manager6/sdn/controllers/BgpEdit.js`, the Loopback Interface field is an ordinary text field in the advanced items with no `allowBlank: false` and no `skipEmptyText: true` (the route-map selectors beside it do set `skipEmptyText: true`):

```js
// www/manager6/sdn/controllers/BgpEdit.js — pve-manager master
{
    xtype: 'textfield',
    name: 'loopback',
    fieldLabel: gettext('Loopback Interface'),
},
```

So the form submits `loopback=""` whenever the field is left blank, and the new format rejects that string. Meanwhile a request that omits `loopback` entirely never runs the format check: the controller API (`POST /cluster/sdn/controllers`, `PUT /cluster/sdn/controllers/{controller}`) builds its parameter schema from the plugin via `SectionConfig` (`createSchema` / `updateSchema`), where `make_isolated_base_schema` copies `optional => 1` from `sub options`, but keeps `format => 'pve-iface'` on the property; a supplied value is validated, an absent key is not. `check_config` only iterates over keys present in the request (and the create/update handlers also pass `skipSchemaCheck = 1`). That is the whole inconsistency: **optional key, but not an optional empty string.**

The second half of the report is in `generate_frr_config`. When a loopback is set, the plugin advertises its address, derives the router-id from it, and generates a source-address rewrite — all IPv4-only:

```perl
# src/PVE/Network/SDN/Controllers/BgpPlugin.pm — generate_frr_config (master)
if ($loopback) {
    $config->{frr}->{prefix_lists}->{loopbacks_ips} = [{
        seq => 10,
        action => 'permit',
        network => '0.0.0.0/0',
        le => 32,
        is_ipv6 => 0,
    }];

    $config->{frr}->{protocol_routemaps}->{bgp}->{v4} = "correct_src";

    my $routemap = {
        matches => [{ key => 'ip address prefix-list', value => 'loopbacks_ips' }],
        sets    => [{ key => 'src', value => $ifaceip }],
        action  => "permit",
        seq     => 1,
    };
    push(@{ $config->{frr}->{routemaps}->{'correct_src'} }, $routemap);
}
```

The FRR template (`proxmox-ve-rs`, `proxmox-frr-templates/templates/protocol_routemaps.jinja`) is ready for both families — it renders `ip protocol {{ name }} route-map {{ v4 }}` when `v4` is set and `ipv6 protocol {{ name }} route-map {{ v6 }}` when `v6` is set — but `BgpPlugin.pm` never sets `v6`. In an IPv6-only setup, the loopback address is advertised as `network <ipv6>/128` under `ipv6 unicast`, yet the kernel's IPv6 BGP routes are installed without a preferred source address.

![Isometric illustration of two slightly misaligned brushed silver gear wheels on a white plinth — one with a square slot and one with a round peg — a frosted amber ring wedged between them, and a glowing mint cube hovering above a small empty frosted glass frame](/images/proxmox-9-3-sdn-bgp-loopback-invalid-format-pve-iface-fix-2.jpg)

### What changed, and what is still unfixed (2026-12-30)

| Version / source | What it says about `loopback` |
| :--- | :--- |
| `libpve-network-perl` before 1.6.8 (PVE 9.2.x and early 9.3) | `loopback` was `type => 'string'` with no `format`; a blank value from the form was accepted, and `format_config_line` never writes empty values to `controllers.cfg`, so no `loopback` line was stored |
| `libpve-network-perl` **1.6.8** (2026-11-02), commit `1b032267fe` (2026-10-30) | Changelog: "validate configuration values more strictly ... controllers: bgp: require a valid interface name for the loopback." Adds `format => 'pve-iface'` and `maxLength => 15` in `sub properties`; `sub options` unchanged (`'loopback' => { optional => 1 }`) |
| `libpve-network-perl` **1.6.11 – 1.6.16** (2026-11-21 – 2026-12-14), current in trixie pve-no-subscription | No change to `BgpPlugin.pm` after `44fe83e54c` (2026-11-19); the property still lacks its own `optional` flag and the `pve-iface` format is still applied to `''` |
| `proxmox/pve-network` master (last push 2026-12-14) | Same `loopback` property as 1.6.8. No fix commit, tag or branch change for this issue as of 2026-12-30 |
| Proxmox forum thread, 2026-11-26 | Burkhard Linke (9.3.1) reports the 400; Stefan Hanreich: "This seems to be an oversight in a recent patch, I'll look into it!" Linke adds that the loopback-generated source route map "only applies to ipv4. We use ipv6 only. This can be added in frr.conf.local manually". Hanreich: "It should also be achievable via the Web UI and the route map feature, although I agree we should do it out of the box." |

## Path A — Identify the state of your node

Run these read-only checks on the node running the BGP controller before changing anything.

```bash
# 1. Pin the packages that matter: the bug is in libpve-network-perl, not pve-manager.
pveversion -v | grep -E 'pve-manager|libpve-network-perl'
# pve-manager 9.3.1 with libpve-network-perl 1.6.8–1.6.16 is the affected combination; 1.6.16 is the latest on 2026-12-30.
```

```bash
# 2. Read the saved (pending) controller file and the applied controller list.
cat /etc/pve/sdn/controllers.cfg
pvesh get /cluster/sdn/controllers --running
# A bgp section with no "loopback" line is valid; if a loopback line exists, the interface name in it must be defined in /etc/network/interfaces.
```

```bash
# 3. Confirm the new validator is in your installed BgpPlugin.pm.
grep -n -A4 'loopback => {' /usr/share/perl5/PVE/Network/SDN/Controllers/BgpPlugin.pm
# Expect the properties block to show format => 'pve-iface' and maxLength => 15, and the options line to read 'loopback' => { optional => 1 },
```

```bash
# 4. See what FRR actually received from the last SDN apply.
vtysh -c "show running-config" | grep -nE 'loopbacks_ips|correct_src|protocol bgp route-map|^ network |router bgp|router-id|disable-ebgp'
# With an IPv4 loopback you see router-id = loopback IP, network <loopback>/32, route-map correct_src and "ip protocol bgp route-map correct_src" (never an ipv6 variant).
```

```bash
# 5. Check the BGP sessions themselves after any change.
vtysh -c "show bgp summary"
vtysh -c "show bgp l2vpn evpn summary"
# Peers should be Established; "Active" or "Connect" means the session is failing for a routing reason, not because of the loopback form check.
```

![Isometric illustration of a brushed silver diagnostic console on a white plinth with three round glass gauges — one amber and two mint — a large polished magnifying glass over a tiny brushed silver network switch, and a small silver wrench beside an empty glass scroll](/images/proxmox-9-3-sdn-bgp-loopback-invalid-format-pve-iface-fix-3.jpg)

## Path B — Configure BGP without a loopback (CLI or controllers.cfg)

If you do not need a loopback (for example, a plain eBGP peering to an upstream switch where the physical interface address is fine as the source), the goal is to save a controller that has **no `loopback` key at all** — either by creating it from the CLI without the parameter, or by deleting the line from the cluster-wide config file. Both bypass the empty-string `pve-iface` check; the Web UI does not.

```bash
# 6. Back up the SDN controller file before touching it.
cp -a /etc/pve/sdn/controllers.cfg /root/controllers.cfg.bak-$(date +%F)
# A copy on /root lets you restore the cluster-wide SDN controller config with one cp (see the rollback section).
```

```bash
# 7. Option B1 — create the BGP controller from the CLI with no --loopback argument at all.
#    Fill in your own node name, ASN and peer IP. The Web UI names the controller bgp<node>; same convention here.
pvesh create /cluster/sdn/controllers --type bgp --controller bgpnode1 --node node1 --asn 65000 --peers 192.0.2.1 --ebgp 1
# No loopback parameter is sent, so there is no value for pve-iface to reject; sub options still marks loopback optional.
```

```bash
# 8. Option B2 — for an existing controller, open /etc/pve/sdn/controllers.cfg (pmxcfs, root can edit it) and delete the loopback line.
#    The resulting bgp section looks like a 9.2-era controller:
bgp: bgpnode1
        asn 65000
        node node1
        peers 192.0.2.1
        ebgp 1
# The loopback key is absent entirely — that is the difference from the Web UI's rejected "loopback ''".
```

```bash
# 9. Commit the pending SDN configuration and reload network + FRR on every node.
pvesh set /cluster/sdn
# Same action as Apply in Datacenter -> SDN: PUT /cluster/sdn writes .running-config and runs pvesh set /nodes/<node>/network --regenerate-frr 1 on each node (task reloadnetworkall).
```

After the apply, confirm the generated router block carries no loopback residue:

```bash
# 10. Check the FRR config for the controller you just applied.
vtysh -c "show running-config" | sed -n '/^router bgp/,/^exit/p'
# Without a loopback: no "network <ip>/32" line, no "bgp disable-ebgp-connected-route-check", no correct_src/loopbacks_ips anywhere in the running config.
```

Two things to know before choosing Path B. First, `BgpPlugin.pm` writes `bgp disable-ebgp-connected-route-check` only when `$loopback && $ebgp`; a no-loopback eBGP controller does not get that router-level line, so if your peer is reached through the routing table rather than a connected subnet, compare the output of command 10 with what FRR needs (the BGP docs describe `bgp disable-ebgp-connected-route-check` and `neighbor PEER ebgp-multihop`) and add it to `/etc/frr/frr.conf.local` if the session or its routes stall. Second, without a loopback there is no source-address rewrite at all — the physical interface address is used as the source, which is what most single-uplink eBGP setups want anyway.

![Isometric illustration of a brushed silver server tower on a white plinth linked by a clean glass tube directly to a brushed silver network switch, glowing mint cubes flowing through the clear tube with a small open glass socket on the side, and a small silver terminal block with a key on a tiny tray](/images/proxmox-9-3-sdn-bgp-loopback-invalid-format-pve-iface-fix-4.jpg)

## Path C — Use a `dummy` interface as the loopback (IPv4 source rewrite works)

If you want the loopback behavior — a dedicated router IP advertised to BGP and used as the preferred source for IPv4 routes learned from BGP — give the controller a real interface name. A non-empty name like `dummy0` passes `pve-iface` and the Web UI accepts it; the Proxmox SDN developer has posted the layout used in practice:

```bash
# 11. Add a dummy interface to the MAIN /etc/network/interfaces file (SDN parses only this file; see the pitfalls table).
cat <<'EOF' >> /etc/network/interfaces
auto dummy0
iface dummy0 inet static
        link-type dummy
        address 10.255.0.11/32
EOF
ifreload -a
ip -br addr show dummy0
# dummy0 should be UP with 10.255.0.11/32; this is the layout Proxmox SDN developer Stefan Hanreich posted for loopback purposes.
```

```bash
# 12. Point the BGP controller at the dummy interface (CLI form; the Web UI field accepts dummy0 too), then apply.
pvesh set /cluster/sdn/controllers/bgpnode1 --loopback dummy0
pvesh set /cluster/sdn
# dummy0 is 6 characters and matches pve-iface, so the parameter passes; it is the blank string that fails.
```

```bash
# 13. Check the IPv4 source rewrite that the loopback now generates.
vtysh -c "show running-config" | grep -nE 'network 10\.255\.0\.11|router-id 10\.255\.0\.11|loopbacks_ips|correct_src|protocol bgp route-map|disable-ebgp'
ip route show proto bgp | head -5
# Expect network 10.255.0.11/32 in ipv4 unicast, route-map correct_src with "set src 10.255.0.11", "ip protocol bgp route-map correct_src",
# and "src 10.255.0.11" on BGP-installed IPv4 routes in the kernel.
```

Notes for Path C:

- **IPv4 vs IPv6.** With an IPv4 dummy address, `find_local_ip_interface_peers()` returns that address together with the interface, `get_router_id()` uses it directly as the router-id, and `generate_frr_config()` adds `network 10.255.0.11/32`, the IPv4 `correct_src` map and (with eBGP) `bgp disable-ebgp-connected-route-check`. With an IPv6 dummy (`iface dummy0 inet6 static` and an IPv6 `address`), the loopback `/128` is advertised under `ipv6 unicast`, the router-id is derived from the dummy's MAC address (the code hashes the last four bytes), and the `correct_src` block is still generated for IPv4 only — which is row 5 of the decision table and Path D below.
- **Do not use `lo` for an IPv6-only loopback.** `get_router_id()` returns an IPv4 `$ifaceip` unchanged, but for IPv6 it reads `/sys/class/net/<iface>/address` and dies when the MAC is all zeros: `Interface lo has a zero MAC address. Cannot derive a BGP router-id. Please use a dummy interface or assign an IPv4 address to lo.` A dummy interface has its own (non-zero) MAC, so it avoids this.
- **Where the dummy has to live.** SDN reads only the main `/etc/network/interfaces` through `PVE::INotify::read_file('interfaces')`; an interface defined only in `/etc/network/interfaces.d/` is invisible to `find_local_ip_interface_peers()`, as Proxmox staff confirmed on the forum in 2023.

![Isometric illustration of a brushed silver cylindrical network module with a glass core holding a glowing mint cube on a white plinth, linked by glass tubes carrying mint cubes to a brushed silver server tower and a silver network switch, with a small frosted amber ring around one connector](/images/proxmox-9-3-sdn-bgp-loopback-invalid-format-pve-iface-fix-5.jpg)

## Path D — IPv6-only: add the missing IPv6 source route map in frr.conf.local

For IPv6, the generated `correct_src` route map does not exist. The reported setup is the mirror image: a loopback (dummy) with an IPv6 address, peers over IPv6, and the expectation that BGP-installed IPv6 routes carry the loopback address as their preferred source. FRR documents exactly this mechanism in its Zebra chapter: `set src ADDRESS` inside a route map sets the preferred source address for matching routes when installing in the kernel, and the IPv6 example ends with `ipv6 protocol ospf6 route-map RM6` (for BGP you use `ipv6 protocol bgp route-map ...`). Proxmox appends `/etc/frr/frr.conf.local` on top of the generated configuration on every SDN apply, and the reporter noted that this file is where the IPv6 handling can be added manually.

```bash
# 14. On each node, add the IPv6 equivalent of correct_src to /etc/frr/frr.conf.local.
#     Use a new route-map name: correct_src is reserved and generated entries cannot be replaced (see pitfalls).
cat <<'EOF' >> /etc/frr/frr.conf.local
!
ipv6 prefix-list loopbacks_ips_v6 seq 10 permit any
!
route-map correct_src_v6 permit 1
 match ipv6 address prefix-list loopbacks_ips_v6
 set src 2001:db8::1
exit
!
ipv6 protocol bgp route-map correct_src_v6
EOF
# Replace 2001:db8::1 with the IPv6 address on your dummy/loopback interface; the docs example uses "permit any" for the all-prefixes v6 list.
```

```bash
# 15. Re-apply SDN so /etc/frr/frr.conf is regenerated with frr.conf.local merged and FRR is reloaded.
pvesh set /cluster/sdn
# Editing frr.conf.local alone changes nothing until the SDN apply regenerates /etc/frr/frr.conf and reloads FRR.
```

```bash
# 16. Verify the IPv6 map is rendered and the kernel routes carry the loopback source.
vtysh -c "show running-config" | grep -nE 'ipv6 prefix-list loopbacks_ips_v6|route-map correct_src_v6|ipv6 protocol bgp route-map'
ip -6 route show proto bgp | head -5
# Expect "ipv6 protocol bgp route-map correct_src_v6" and "src 2001:db8::1" on IPv6 routes learned from BGP.
```

Caveats for Path D:

- **The address must exist when the route is installed.** FRR's documentation warns that for both IPv4 and IPv6 the address has to exist on some interface when the route is getting installed, otherwise the kernel rejects the route. For IPv6 addresses that disappear when an interface goes down, FRR points to `net.ipv6.conf.all.keep_addr_on_down`.
- **The SDN route-map feature.** Hanreich said the task "should also be achievable via the Web UI and the route map feature", and SDN route maps do support a `set src` action (the `set` key enum in `RouteMaps.pm` includes `src`), while a BGP controller exposes Incoming Route Map / Outgoing Route Map (`route-map-in` / `route-map-out`) fields "selected from the route maps configured in the SDN". However, the forum thread posts no configuration for this, the controller only attaches those route maps to the BGP neighbor group, and the protocol-level line the automatic path emits for IPv4 (`protocol_routemaps->{bgp}->{v4}`) has no IPv6 counterpart in `BgpPlugin.pm`. Treat the UI route-map remark as a pointer, not a documented procedure; the `frr.conf.local` merge point above is the documented, verifiable route.
- **Reserved names.** `correct_src`, `MAP_VTEP_IN`, `MAP_VTEP_OUT` and any name starting with `pve_` are reserved by the SDN route-map schema; the UI rejects them as route-map IDs. That is why the IPv6 map above uses `correct_src_v6`.

![Isometric illustration of two parallel glass tubes on white plinths — the lower carrying glowing mint cubes with a silver arrow looping back along the tube, the upper carrying glowing violet cubes through a frosted glass gate beside a brushed silver shield with a mint check mark](/images/proxmox-9-3-sdn-bgp-loopback-invalid-format-pve-iface-fix-6.jpg)

## Rollback, reload, and what overwrites what

```bash
# 17. Restore the controller file you backed up in command 6, then apply again.
cp -a /root/controllers.cfg.bak-2026-12-30 /etc/pve/sdn/controllers.cfg
pvesh set /cluster/sdn

# 18. Or discard pending SDN edits instead of applying them (POST /cluster/sdn/rollback resets pending SDN config to the running config).
pvesh create /cluster/sdn/rollback
# Rollback rewrites zones, vnets, subnets, controllers, fabrics, route maps and prefix lists from the running configuration; it does not reload the network.
```

| Action | What it does | What to watch |
| :--- | :--- | :--- |
| `pvesh set /cluster/sdn` / Apply button | Commits pending SDN config, then on each node runs `pvesh set /nodes/<node>/network --regenerate-frr 1` (task `reloadnetworkall`). Regenerates `/etc/frr/frr.conf` with `frr.conf.local` merged and reloads FRR | This is the only normal way to regenerate FRR config and reload interfaces after an SDN edit |
| `ifreload -a` | Reloads `/etc/network/interfaces` from ifupdown2 on the node. Does not commit pending SDN config and does not regenerate `frr.conf` | The SDN docs say that if you change VRF interfaces in another way (for example `ifreload -a`), apply the SDN configuration again afterwards; a broken interfaces file can also cut your SSH session, so keep console access |
| `systemctl reload frr` | Reloads FRR from the existing `/etc/frr/frr.conf` only | It does not re-merge `frr.conf.local`; run the SDN apply first. SDN's own apply runs `/usr/lib/frr/frr-reload.py --stdout --reload /etc/frr/frr.conf` (from `frr-pythontools`) and falls back to `systemctl restart frr` if the reload fails |
| Editing `/etc/frr/frr.conf` directly | Changes live FRR config until the next SDN apply | The next apply regenerates the file from SDN state plus `frr.conf.local` and your edit is lost. Put local additions in `/etc/frr/frr.conf.local` |
| Editing `/usr/share/perl5/PVE/Network/SDN/Controllers/BgpPlugin.pm` | Loads on the next Perl process that reads it | A `libpve-network-perl` update overwrites it, and adding `optional => 1` alone would not make `''` pass `pve-iface` anyway. Check `dpkg -V libpve-network-perl`; reinstall with `apt --reinstall install libpve-network-perl` if you edited it |

## Ten pitfalls that waste an evening

| Pitfall | What it looks like | Why it misleads |
| :--- | :--- | :--- |
| Waiting for `apt upgrade` to fix the form | "This was reported in November, 1.6.16 must have it" | `libpve-network-perl` 1.6.16 (2026-12-14) is the newest package in trixie pve-no-subscription and `BgpPlugin.pm` has not changed since 2026-11-19; the properties block still omits `optional => 1` and still rejects `''`. Re-check `dpkg -s libpve-network-perl` and the `loopback` block after each upgrade |
| Leaving **Loopback Interface** blank in the Web UI | `Parameter verification failed. (400)` / `loopback: invalid format - invalid network interface name ''` | The form sends `loopback` as `''`; the format added in 1.6.8 rejects empty strings. Omitting the key (Path B) or naming a valid interface (Path C) is the way through |
| Typing the loopback **IP address** into the Loopback Interface field | The same `invalid network interface name '10.255.0.11'` error | The field expects an interface name ("Name of the loopback/dummy interface that provides the Router-IP"), not an address; `pve-iface` rejects an IPv4 address. Create `dummy0` with that /32 and enter `dummy0` |
| Defining the dummy interface in `/etc/network/interfaces.d/dummy` | `ip -br addr show dummy0` looks perfect, but FRR still uses another source or the router-id comes from the physical interface | SDN reads only the main `/etc/network/interfaces` (`PVE::INotify::read_file('interfaces')`); interfaces from the include directory are invisible to `find_local_ip_interface_peers()`. Proxmox staff confirmed this on the forum in 2023 |
| Using `lo` as the loopback for an IPv6-only setup | `Interface lo has a zero MAC address. Cannot derive a BGP router-id. Please use a dummy interface or assign an IPv4 address to lo.` | For IPv6 the router-id is derived from the interface MAC; `lo` reports `00:00:00:00:00:00`. Use a dummy interface (own MAC) or give the interface an IPv4 address |
| Trying to override `correct_src` in `frr.conf.local` | `route-map correct_src permit 1` from the generated config is still there, and your version appears as `permit 2` | Local config is merged into the generated route map rather than replacing it; `correct_src` is also a reserved ID in the SDN route-map schema. Use a new name (`correct_src_v6`) with its own `ipv6 protocol bgp route-map` line |
| Editing `/etc/frr/frr.conf` and reloading FRR | Works until the next SDN apply | Every SDN apply regenerates `/etc/frr/frr.conf` from the SDN state and `/etc/frr/frr.conf.local`; direct edits to `frr.conf` disappear, and `systemctl reload frr` never re-merges `frr.conf.local` |
| Hand-patching `BgpPlugin.pm` to "fix" the validation | Looks like a one-line change | The package update overwrites it (`dpkg -V libpve-network-perl` shows modified files), and `optional => 1` alone does not change the fact that an empty string fails `pve-iface` — the form still sends `''` |
| Expecting the loopback to rewrite the IPv6 source address | IPv6 BGP routes show no `src` in `ip -6 route show proto bgp` | The generated block is IPv4 only: `loopbacks_ips` is `0.0.0.0/0 le 32` with `is_ipv6 => 0`, and only `protocol_routemaps->{bgp}->{v4}` is set. The template supports a v6 entry, the plugin does not set it |
| Expecting `bgp disable-ebgp-connected-route-check` without a loopback | Path B eBGP session or eBGP routes stall when the peer is not on a connected subnet | `BgpPlugin.pm` writes that line only `if ($loopback && $ebgp)`. Without a loopback it is absent; compare command 10's output and add the line to `frr.conf.local` if your design needs it |

## Verification checklist

| Check | Command / where | Pass condition |
| :--- | :--- | :--- |
| Package versions known | `pveversion -v \| grep -E 'pve-manager\|libpve-network-perl'` (command 1) | You know whether `libpve-network-perl` is 1.6.8 or newer (format check present) |
| Blank-loopback path avoided | `cat /etc/pve/sdn/controllers.cfg` (command 2) | The `bgp` section has no `loopback` line (Path B) or a real interface name such as `dummy0` (Path C) |
| Applied, not only pending | `pvesh get /cluster/sdn/controllers --running` (command 2) | The controller appears in the running config after `pvesh set /cluster/sdn` |
| Interface exists | `ip -br addr show dummy0` (command 11) | State `UP` with the `/32` (or `/128`) address defined in the main `/etc/network/interfaces` |
| FRR block matches the path | `vtysh -c "show running-config" \| grep -E 'correct_src\|protocol bgp route-map'` (commands 10, 13, 16) | Path B: no match; Path C IPv4: `correct_src` + `ip protocol bgp route-map correct_src`; Path D: `ipv6 protocol bgp route-map correct_src_v6` |
| BGP session up | `vtysh -c "show bgp summary"` (command 5) | Peers `Established` |
| Kernel source address | `ip route show proto bgp` / `ip -6 route show proto bgp` (commands 13, 16) | `src 10.255.0.11` on IPv4 BGP routes; `src 2001:db8::1` on IPv6 BGP routes only when Path D is applied |
| No packaged files modified | `dpkg -V libpve-network-perl` | No output for `BgpPlugin.pm` (no hand edits left behind) |
| Update watch | After each `apt upgrade`: `dpkg -s libpve-network-perl \| grep Version` and command 3 | If a newer package drops the format check or adds `optional => 1`, re-test saving a blank loopback from the Web UI |

## FAQ

**Is the blank-loopback error fixed in libpve-network-perl 1.6.16 or a later Proxmox VE 9.3 package?**
No, not as of 2026-12-30. `libpve-network-perl` 1.6.16 (2026-12-14) is the newest version in the trixie pve-no-subscription repository, and `src/PVE/Network/SDN/Controllers/BgpPlugin.pm` on the `pve-network` master branch still declares `loopback` with `format => 'pve-iface'` and `maxLength => 15` inside `sub properties` while `sub options` still lists `loopback` as optional. The last commit touching that file is `44fe83e54c` (2026-11-19, fabrics), before the 2026-11-26 forum report. Proxmox developer Stefan Hanreich replied "This seems to be an oversight in a recent patch, I'll look into it!" in the thread, but no fix commit or changelog entry appeared through 1.6.16. Check `dpkg -s libpve-network-perl` and the `loopback` block in `BgpPlugin.pm` after each `apt upgrade`.

**Can I just leave the Loopback Interface field empty in the Proxmox Web UI?**
No. The BGP controller form (`www/manager6/sdn/controllers/BgpEdit.js`) has an optional Loopback Interface text field with no `allowBlank` or `skipEmptyText` setting, so leaving it blank submits `loopback` as an empty string. Since `libpve-network-perl` 1.6.8 (commit `1b032267fe`, 2026-10-30: "controllers: bgp: require a valid interface name for the loopback"), that value is checked against the `pve-iface` format, whose regex is `^[a-z][a-z0-9_]{1,20}([:\.]\d+)?\z` (case-insensitive) in `pve-common`'s `JSONSchema.pm`. The empty string does not match, so the API answers `Parameter verification failed. (400)` with `loopback: invalid format - invalid network interface name ''`. Either omit the `loopback` key entirely (`pvesh create` without `--loopback`, or delete the line from `/etc/pve/sdn/controllers.cfg`) or supply a real interface name such as `dummy0`.

**Does a loopback interface also set the source address for IPv6 BGP routes on Proxmox VE 9.3.1?**
No. In `BgpPlugin.pm`, the `if ($loopback)` block in `generate_frr_config` creates only the IPv4 side: `prefix_lists->{loopbacks_ips}` with network `0.0.0.0/0`, `le => 32`, `is_ipv6 => 0`, route-map `correct_src permit 1` with `match ip address prefix-list loopbacks_ips` and `set src $ifaceip`, and `protocol_routemaps->{bgp}->{v4} = "correct_src"`. The FRR template (`proxmox-ve-rs` `proxmox-frr-templates/templates/protocol_routemaps.jinja`) can render an `ipv6 protocol bgp route-map` line when `protocol_routemap.v6` is set, but the plugin never sets it. For IPv6-only setups, add an `ipv6` prefix-list, route-map and `ipv6 protocol bgp route-map` statement in `/etc/frr/frr.conf.local` and re-apply the SDN configuration. Hanreich said in the thread that the Web UI route map feature should also make this achievable, but no concrete configuration was posted, and `correct_src` is a reserved route-map name.

## Sources

- Proxmox Support Forum — `Inconsistent requirements for loopback interface in SDN bgp controllers (new in 9.3)?` (Burkhard Linke, 2026-11-26; replies by Stefan Hanreich): https://forum.proxmox.com/threads/inconsistent-requirements-for-loopback-interface-in-sdn-bgp-controllers-new-in-9-3.187812/
- `proxmox/pve-network` master — `src/PVE/Network/SDN/Controllers/BgpPlugin.pm`: https://github.com/proxmox/pve-network/blob/master/src/PVE/Network/SDN/Controllers/BgpPlugin.pm
- `proxmox/pve-network` commit `1b032267fe` — `security: bgp: fix loopback property format` (Stefan Hanreich, 2026-10-30): https://github.com/proxmox/pve-network/commit/1b032267fe0dedacc79f442a59228eed46ce2e6c
- `proxmox/pve-network` — `debian/changelog` (`libpve-network-perl` 1.6.8 through 1.6.16): https://github.com/proxmox/pve-network/blob/master/debian/changelog
- Proxmox package index, trixie `pve-no-subscription` (read 2026-12-30: `pve-manager 9.3.1`, `libpve-network-perl 1.6.16`, `libpve-common-perl 9.2.16`): http://download.proxmox.com/debian/pve/dists/trixie/pve-no-subscription/binary-amd64/Packages.gz
- `proxmox/pve-common` — `src/PVE/JSONSchema.pm` (`pve-iface` format): https://github.com/proxmox/pve-common/blob/master/src/PVE/JSONSchema.pm
- `proxmox/pve-common` — `src/PVE/SectionConfig.pm` (`check_config`, `check_value`, `make_isolated_base_schema`): https://github.com/proxmox/pve-common/blob/master/src/PVE/SectionConfig.pm
- `proxmox/pve-manager` — `www/manager6/sdn/controllers/BgpEdit.js`: https://github.com/proxmox/pve-manager/blob/master/www/manager6/sdn/controllers/BgpEdit.js
- `proxmox/pve-network` — `src/PVE/API2/Network/SDN.pm` (`PUT /cluster/sdn`, `POST /cluster/sdn/rollback`, reload worker): https://github.com/proxmox/pve-network/blob/master/src/PVE/API2/Network/SDN.pm
- `proxmox/pve-network` — `src/PVE/Network/SDN/Frr.pm` (`frr.conf.local`, reload/restart): https://github.com/proxmox/pve-network/blob/master/src/PVE/Network/SDN/Frr.pm
- `proxmox/pve-network` — `src/PVE/Network/SDN/Zones/Plugin.pm` (`find_local_ip_interface_peers`): https://github.com/proxmox/pve-network/blob/master/src/PVE/Network/SDN/Zones/Plugin.pm
- `proxmox/pve-network` — `src/PVE/Network/SDN/Controllers/Plugin.pm` (`get_router_id` zero-MAC check): https://github.com/proxmox/pve-network/blob/master/src/PVE/Network/SDN/Controllers/Plugin.pm
- `proxmox/pve-network` — `src/PVE/Network/SDN/RouteMaps.pm` (reserved route-map IDs): https://github.com/proxmox/pve-network/blob/master/src/PVE/Network/SDN/RouteMaps.pm
- Proxmox VE Documentation — Software-Defined Network: https://pve.proxmox.com/pve-docs/chapter-pvesdn.html
- `proxmox/proxmox-ve-rs` — `proxmox-frr-templates/templates/protocol_routemaps.jinja`: https://github.com/proxmox/proxmox-ve-rs/blob/master/proxmox-frr-templates/templates/protocol_routemaps.jinja
- FRR documentation — Zebra (`set src`, `ipv6 protocol ... route-map`): https://docs.frrouting.org/en/latest/zebra.html
- FRR documentation — BGP (`bgp disable-ebgp-connected-route-check`, `neighbor ebgp-multihop`): https://docs.frrouting.org/en/latest/bgp.html
- Proxmox Support Forum — `SDN : How is choice ce router-id/correct_src IP?` (dummy interface layout, local route-map merge behavior): https://forum.proxmox.com/threads/sdn-how-is-choice-ce-router-id-correct_src-ip.159255/
- Proxmox Support Forum — `SDN Loopback adapter address not read from /etc/network/interfaces.d/`: https://forum.proxmox.com/threads/sdn-loopback-adapter-address-not-read-from-etc-network-interfaces-d.124619/

## Related fixes

- [Proxmox category](/categories/proxmox/) — every Proxmox troubleshooting post on this site.
- [Proxmox VE 9.2–9.3 Cross-Node Kubernetes & VXLAN Breaks: Disable VirtIO host_tunnel (Bug #7627)](/blog/proxmox-ve-9-2-9-3-kubernetes-vxlan-virtio-host-tunnel-fix/) — the other PVE 9.3.1 networking regression from the same release window.
- [Proxmox VE 9.3.1 "qga command 'guest-ping' failed - got timeout": Cause & QMPClient Fix](/blog/proxmox-9-3-qga-command-guest-ping-fsfreeze-status-timeout-fix/) — another error line that has three different causes on 9.3.1; match the exact string first.
- [Proxmox VE 9.3 rpool "zpool upgrade": GRUB rescue After a ZFS Feature Upgrade](/blog/proxmox-ve-9-zpool-upgrade-rpool-grub-rescue/) — what else can go wrong after a 9.3 upgrade on the host side.
- [Proxmox 9.3 & Debian 13 "error: not a correct XFS inode" at grub rescue: Recreate i386-pc or Move /boot](/blog/proxmox-9-3-debian-13-not-a-correct-xfs-inode-grub-rescue/) — another 9.3.x host-level rescue procedure.
- [Proxmox VE 9 LXC + Docker "permission denied": Match the Error String Before You Disable AppArmor](/blog/proxmox-lxc-docker-permission-denied/) — same method of matching the exact error token before changing the system.
