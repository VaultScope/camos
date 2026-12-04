# Getting Started with CAMOS (VaultScope Admin Panel)

This guide covers setting up, authenticating, and operating the **CAMOS** administrative portal.

---

## 1. Prerequisites

- **Node.js 22+** & **npm 10+**
- Running **VAMOS (`VaultScope-API`)** backend (`http://localhost:3000`)

---

## 2. Installation & Local Development

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env

# 3. Start Vite dev server on port 5174
npm run dev -- --port 5174 --host 127.0.0.1
```

Edit `.env`:
```dotenv
VITE_API_URL=http://localhost:3000/api
VITE_AUTHENTIK_URL=https://auth.vaultscope.de
VITE_OIDC_CLIENT_ID=vaultscope-admin
VITE_OIDC_REDIRECT_URI=http://localhost:5174/auth/callback
```

---

## 3. Signing In & RBAC Permissions

1. Open `http://127.0.0.1:5174/login`.
2. Sign in with an administrator account (stored in the `staff` table in PostgreSQL with an assigned role from the `roles` table).
3. VAMOS issues an `Audience::Admin` JWT token and verifies granular permissions (`products.view`, `products.create`, `products.edit`, `customers.edit`, `settings.manage`, etc.) on every `/api/admin/*` request.

---

## 4. Initial Post-Install Checklist in CAMOS

1. **Configure Pelican Panel & Cloudflare DNS (`/settings`)**:
   - Open **Global Settings** → **Pelican Panel Integration (VaultScope OCD — ocd.vaultscope.de)**.
   - Enter `pelican_url` (`https://ocd.vaultscope.de`), `pelican_app_api_key` (`papp_...`), `pelican_default_egg_id` (`1`), and `pelican_default_node_id` (`1`).
   - Enter `cloudflare_api_token` (`Zone -> DNS -> Edit` on `vaultscope.dev`) and `cloudflare_target_ip` (`176.9.0.167`).
   - Click **Save Changes**, then click **Test Pelican API** to verify live connection to `FSN1-Node-01`.
2. **Create or Verify Products (`/products`)**:
   - Review the OCD Compute plans (**Shared vCPU & Shared RAM**) and SFTP Storage plans.
   - See **[Product Creation, Pelican Panel & Cloudflare Integration](PRODUCT_CREATION_AND_INTEGRATIONS.md)** for full details.
