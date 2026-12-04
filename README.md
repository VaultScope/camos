# CAMOS (VaultScope Control & Administrative Management Operations System)

[![License](https://img.shields.io/badge/license-AGPL--3.0--only-blue.svg)](LICENSE)
[![Node Version](https://img.shields.io/badge/node-22.x-brightgreen.svg)](https://nodejs.org)
[![React](https://img.shields.io/badge/react-19-blue.svg)](https://react.dev)

The staff-facing administrative control plane for the VaultScope ecosystem. Built with React 19, TypeScript, Vite, and Tailwind CSS, CAMOS provides complete oversight for product creation, Pelican Panel & Cloudflare DNS configuration, customer account synchronization, billing, and support ticketing.

---

## 🌟 Core Features

- **📦 Product Creation & OCD Catalog Management (`/products`)**:
  - Create, edit, and categorize infrastructure plans (`odp` for One-Click Deploy containers with **Shared vCPU & Shared RAM**, `storage` for SFTP Cloud Storage).
  - Configure pricing, internal costs (margin tracking), setup fees, free trial durations, stock limits, and per-user purchase limits.
  - Manage **OCD Docker App Store Templates (`/api/admin/ocd/templates`)** with automated SPDX open-source license compliance verification (`evaluate_spdx_license_compliance`) and Pelican Egg importing (`/api/admin/ocd/pelican/eggs/import`).
- **🔗 Pelican Panel & Cloudflare Auto-DNS Global Settings (`/settings`)**:
  - Configure **Pelican Panel v1.0** (`pelican_url`, `pelican_app_api_key`, `pelican_client_api_key`, `pelican_default_egg_id`, `pelican_default_node_id`) with one-click **Test Pelican API** verification (`GET /api/admin/ocd/pelican/status`).
  - Configure **Cloudflare DNS v4 Auto-Subdomain** credentials (`cloudflare_api_token`, `cloudflare_zone_id`, `cloudflare_target_ip`) so VAMOS automatically creates and deletes `*.vaultscope.dev` DNS `A` records.
- **👥 Customer 360 & Pelican Credential Sync (`/customers`)**:
  - View and edit customer profiles, billing addresses, EU VAT IDs, services, and invoices.
  - Any admin update to a customer's **Username, Email, or Password** (`PUT /api/admin/customers/{id}`) automatically synchronizes to their externally-managed Pelican Panel account (`is_managed_externally: true`).
- **⚙️ Service & Job Queue Oversight (`/services`, `/jobs`)**:
  - Monitor all active OCD containers and SFTP storage instances, inspect asynchronous provisioning jobs, and trigger retries or administrative lifecycle actions.
- **💰 GoBD Financial & Billing Management (`/billing`, `/coupons`, `/partners`, `/tax-rates`)**:
  - Manage sequential invoices, EU VAT tax rules, promotional coupons, partner referral campaigns, and monthly renewals (including the **€1.99/mo Account-Level OCD Domain Add-On**).
- **🎫 Support Desk & RBAC (`/tickets`, `/staff`, `/activity-log`)**:
  - Respond to customer support and abuse tickets, manage staff roles (`roles` table permissions), and audit system-wide activity logs.

---

## 🚀 Quick Start

```bash
# Install dependencies
npm install

# Copy environment configuration
cp .env.example .env

# Start development server (http://127.0.0.1:5174)
npm run dev
```

---

## 🔧 Environment Variables

| Variable | Description | Example |
|---|---|---|
| `VITE_API_URL` | VAMOS API base URL | `http://localhost:3000/api` |
| `VITE_AUTHENTIK_URL` | Optional Authentik OIDC provider URL | `https://auth.vaultscope.de` |
| `VITE_OIDC_CLIENT_ID` | OIDC client ID for admin portal | `vaultscope-admin` |
| `VITE_OIDC_REDIRECT_URI` | OAuth2 callback URL | `http://localhost:5174/auth/callback` |

---

## 📚 Documentation

- **[Getting Started](documentation/GETTING_STARTED.md)** — Local development, authentication, and initial setup.
- **[Product Creation, Pelican Panel & Cloudflare Integration](documentation/PRODUCT_CREATION_AND_INTEGRATIONS.md)** — Complete operator guide to creating OCD & Storage products, configuring Pelican Panel v1.0 & Wings, and setting up Cloudflare Auto-DNS in CAMOS.
- **[Authentication & RBAC](docs/auth.md)** — `Audience::Admin` JWT isolation and role permissions.

---

## 🧪 Testing & Production Build

```bash
# Run unit & interaction tests
npx vitest run

# Build optimized production bundle
npm run build
```

---

## 📄 License & Open-Source Contact

Licensed under the **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)** — see [LICENSE](LICENSE) for full terms.
- **Open-Source Contact**: `opensource@vaultscope.de`

## 🔗 Related Projects

- **[VAMOS (`VaultScope-API`)](https://github.com/VaultScope/vamos)** — Rust/Axum backend API & provisioning engine
- **[VaultScope Storefront (`VaultScope`)](https://github.com/VaultScope/website)** — Customer-facing website & self-service dashboard (Systems docs available at `/docs/systems`)
