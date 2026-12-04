# Product Creation, Pelican Panel & Cloudflare Auto-DNS Integration (CAMOS)

This document explains how operators use **CAMOS** to create products, manage the OCD Docker App Store, and configure Pelican Panel v1.0 and Cloudflare DNS v4 automation.

---

## 1. Creating Products in CAMOS (`/products`)

Navigate to **Products** (`/products`) in CAMOS to create (`POST /api/admin/products`) or edit (`PUT /api/admin/products/{id}`) plans sold on the VaultScope Storefront.

### A. OCD Compute Plans (`category: "odp"`, `provider: "ocd_engine"`)
OCD plans run containerized workloads on the Pelican Panel node (`FSN1-Node-01`, `fsn1.ocd.vaultscope.de` / `176.9.0.167`, `8 vCPU / 32 GiB RAM / 200 GiB Disk`). CPU and RAM are marketed and provisioned as **Shared vCPU** and **Shared RAM**:

```json
{
  "name": "OCD Container Standard",
  "category": "odp",
  "provider": "ocd_engine",
  "target": "ocd-standard",
  "price": 5.99,
  "cost": 3.50,
  "setup_fee": 0.00,
  "stock": -1,
  "user_limit": 0,
  "billing_cycle": "monthly",
  "hidden": false,
  "trial_days": 7,
  "specs": {
    "cpu": "2 vCPU (Shared)",
    "cpu_pct": 200,
    "ram": "4 GB RAM (Shared)",
    "ram_mb": 4096,
    "disk": "40 GB Enterprise HDD Persistent Volume",
    "disk_mb": 40960,
    "runtime": "Pelican Panel (ocd.vaultscope.de)",
    "location": "Frankfurt (DE-FRA1)",
    "pelican_egg_id": 1
  }
}
```

#### Key `specs` Fields for `ocd_engine`:
- `cpu`: Human-readable CPU label displayed in the Storefront (e.g. `"1 vCPU (Shared)"`, `"2 vCPU (Shared)"`, `"4 vCPU (Shared)"`).
- `cpu_pct`: Pelican Wings CPU limit percentage (`100` = 1 vCPU thread weight, `200` = 2 vCPU threads).
- `ram`: Human-readable RAM label (e.g. `"1 GB RAM (Shared)"`, `"4 GB RAM (Shared)"`, `"8 GB RAM (Shared)"`).
- `ram_mb`: Memory limit in MiB passed to Pelican (`1024`, `4096`, `8192`).
- `disk`: Human-readable disk label (e.g. `"40 GB Enterprise HDD Persistent Volume"`).
- `disk_mb`: Disk quota in MiB passed to Pelican (`40960`).
- `pelican_egg_id`: Optional fallback Egg ID (`1..32`). When a customer selects an app template from the Docker App Store during checkout, VAMOS automatically maps that template to the matching Pelican Egg (`#1..#32`) and merges the Egg's default `docker_images`, `startup`, and `variables`.

### B. SFTP Cloud Storage Plans (`category: "storage"`, `provider: "sftpgo"`)

```json
{
  "name": "VaultStorage 500 GB",
  "category": "storage",
  "provider": "sftpgo",
  "target": "sftp-500gb",
  "price": 4.99,
  "cost": 1.80,
  "setup_fee": 0.00,
  "stock": -1,
  "user_limit": 0,
  "billing_cycle": "monthly",
  "hidden": false,
  "trial_days": 14,
  "quota_gb": 500,
  "trial_quota_gb": 25,
  "specs": {
    "storage_gb": 500,
    "protocol": "SFTP / SSHFS / Web File Manager",
    "location": "Frankfurt (DE-FRA1)"
  }
}
```

---

## 2. Managing OCD Docker App Store Templates & SPDX Compliance

Administrators can manage the self-hosted application catalog via `/api/admin/ocd/templates`:
- **`POST /api/admin/ocd/verify-license`**: Tests any SPDX license identifier (`MIT`, `Apache-2.0`, `GPL-3.0-only`, `AGPL-3.0-or-later`, `Sustainable-Use-1.0`, etc.) before creating a template.
- **`POST /api/admin/ocd/templates`** & **`PUT /api/admin/ocd/templates/{id}`**: Creates or updates an App Store template. Copyleft licenses (`GPL` / `AGPL`) require a valid upstream `source_code_url` so the customer dashboard displays the AGPLv3 Section 13 source disclosure box.
- **`POST /api/admin/ocd/pelican/eggs/import`**: Imports a Pelican Egg JSON definition directly into `https://ocd.vaultscope.de/api/application/eggs/import`.

---

## 3. Configuring Pelican Panel & Cloudflare Auto-DNS in Global Settings (`/settings`)

In **CAMOS → Global Settings (`/settings`)**, scroll to **Pelican Panel Integration (VaultScope OCD — ocd.vaultscope.de)**:

| Setting Key | UI Label | Description |
|---|---|---|
| `pelican_url` | Pelican Panel Base URL | `https://ocd.vaultscope.de` |
| `pelican_default_egg_id` | Default Egg ID | `1` (`Docker Container`) |
| `pelican_default_node_id` | Default Node ID | `1` (`FSN1-Node-01`, `fsn1.ocd.vaultscope.de`) |
| `pelican_app_api_key` | Application API Bearer Token (`/api/application`) | Secret `papp_...` token used for user sync, server provisioning, eggs, databases, and Wings node token retrieval |
| `pelican_client_api_key` | Client API Bearer Token (`/api/client`, Optional) | Optional `peli_...` client token |
| `cloudflare_api_token` | Cloudflare API Token (Zone DNS Edit) | Secret Cloudflare Bearer token (`Zone -> DNS -> Edit` on `vaultscope.dev`) that auto-creates and deletes `*.vaultscope.dev` `A` records |
| `cloudflare_zone_id` | Cloudflare Zone ID (Optional) | Auto-discovered for `vaultscope.dev` if left blank |
| `cloudflare_target_ip` | OCD Target IP (Cloudflare A Record) | `176.9.0.167` (`FSN1-Node-01`) |

### Testing the Pelican Connection
Click **Test Pelican API** in the section header. CAMOS calls `GET /api/admin/ocd/pelican/status` and displays a live status banner showing:
- Connected Pelican URL (`https://ocd.vaultscope.de`)
- Node count, Egg count (`32`), Database Hosts count, and Active Servers count.

---

## 4. Customer Credential Synchronization from CAMOS (`/customers`)

When an administrator edits a customer in **CAMOS → Customers** (`PUT /api/admin/customers/{id}`):
- Changing the customer's **Email**, **Username**, or **Password** automatically triggers `OcdEngine::sync_user_credentials()` in VAMOS.
- The customer's externally-managed Pelican account (`is_managed_externally: true`, `external_id = customer.id`) is immediately updated on `https://ocd.vaultscope.de`.
