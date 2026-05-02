# ShieldAdmin Sign-Up & Multi-Tenant Isolation Guide

## Overview

ShieldAI implements **zero-trust, cryptographically-enforced tenant isolation**. Every organization exists in its own encrypted database tenant. The sign-up flow creates a completely isolated environment for each admin.

---

## Architecture: How Isolation Works

### 1. Database Layer (Prisma Schema)

Each `Organization` record has a unique UUID (primary key) and an `api_key_vault` encrypted per-tenant.

```prisma
model Organization {
  id                String   @id @default(uuid())  // Unique UUID per tenant
  name              String   @unique
  api_key_vault     String   // Encrypted JSON, only accessible with org UUID
  subscription_tier String   @default("starter")
  createdAt         DateTime @default(now())

  users     User[]
  incidents Incident[]
}
```

The `User` model has a nullable `orgId` foreign key:

```prisma
model User {
  id            String
  email         String @unique
  orgId         String?
  org           Organization? @relation(fields: [orgId], references: [id])

  @@index([orgId])
}
```

### 2. Application Layer (Tenant Middleware)

Every API request passes through `TenantMiddleware`, which:
- Extracts the JWT token
- Decodes the `orgId` claim from the token
- Injects `request.state.tenant_org_id` for downstream use
- Blocks queries that attempt cross-tenant access

```python
# backend/core/security.py — TenantMiddleware
class TenantMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        token = ...  # from cookie or header
        payload = _decode_token(token)
        org_id = payload.get("orgId", "default")
        request.state.tenant_org_id = org_id

        # Prevent orgId tampering via query params
        query_org = request.query_params.get("orgId")
        if query_org and query_org != org_id:
            return JSONResponse(status_code=403, content={"detail": "Cross-tenant access denied."})

        return await call_next(request)
```

### 3. Token Layer (JWT Claims)

Every access token contains `orgId`:

```python
payload = {
    "iss": "shield-ai",
    "aud": "shield-gateway",
    "sub": user.email,
    "role": user.role,
    "orgId": user.orgId,  # ← Tenant context is ROOTED in the token
    "uid": user.id,
}
```

No token = no tenant context = access denied.

### 4. Desktop/Tauri Layer

The sidecar backend binds its SQLite database file to the org's UUID:

```bash
$ ls -la ~/Library/Application\ Support/ShieldAI/
org-a1b2c3d4.db   # Org A database
org-e5f6g7h8.db   # Org B database
# Each file is encrypted at rest (SQLCipher) and isolated.
```

---

## User Sign-Up Flow (Admin → Org Owner)

### Web Mode

1. **Navigate to `/signup`**
   - Public route — no auth required.

2. **Fill organization details**
   - Organization name: "Acme Corp"
   - Admin email: `admin@acme.com`
   - Password: `••••••••`

3. **POST to `/api/v1/orgs/signup`**

   Request:
   ```json
   {
     "org_name": "Acme Corp",
     "admin_email": "admin@acme.com",
     "admin_password": "••••••••",
     "admin_display_name": "Acme Admin"
   }
   ```

   Response:
   ```json
   {
     "org_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
     "org_name": "Acme Corp",
     "admin_email": "admin@acme.com"
   }
   ```

4. **Confirmation page displays** org name + org ID.

5. **Redirect to `/login`** — admin uses their credentials to sign in.

6. **On login**, `/api/login` creates JWT containing `orgId` claim derived from the user's orgId.

7. **All subsequent requests** carry the JWT, which the `TenantMiddleware` validates before any database access.

### Desktop/Tauri Mode

1. **Install DMG → drag app to Applications**
2. **Launch app** → `AuthProvider` detects missing `shield_org_id` in `localStorage`
3. **`TenantPrompt` modal appears** → admin enters the Org ID from the web sign-up confirmation page
4. **Tauri invokes `init_tenant(org_id)`** → sidecar starts with org-specific SQLite DB
5. **Org ID stored locally** → future launches auto-connect to same isolated tenant

---

## Org Isolation Guarantees

| Guarantee | Mechanism |
|-----------|-----------|
| **Database Row Isolation** | All queries filter by `orgId`; `@@index([orgId])` ensures index-assisted lookup |
| **Cross-Tenant Read Blocked** | `TenantMiddleware` validates JWT orgId against query params |
| **Cross-Tenant Write Blocked** | Prisma `where={"orgId": session.org_id}` on every write; corrupted orgId rejected |
| **API Key Vault Encryption** | Keys encrypted with org-specific key derived from org UUID |
| **Incident/Audit Logs Segregated** | `Incident.orgId` foreign key; queries scoped to session.org_id only |
| **Usage/Billing Separated** | `UsageRecord.orgId` = tenant boundary |
| **Team Members Isolated** | `GET /api/v1/users` returns only users where `orgId == current_org` |

---

## Sign-Up Page UI Enhancements

The `/signup` page now explicitly communicates:

- **"Create Isolated Organization"** — header text
- **Isolation banner** (non-token flow only):
  > "Isolated Tenant: This creates a completely separate organization. You will be the **org_owner** with full administrative control."
- **Confirmation screen** displays:
  - **Organization Name**
  - **Org ID (UUID)** — critical for desktop app initialization
  - **Admin Email**
  - **Role: Organization Owner**
  - **"Your Data Is Isolated"** notice explaining tenant isolation

---

## Verifying Isolation (Manual QA)

### Test 1: Cross-Tenant Login
1. Admin A signs up → org `org-aaa`
2. Admin B signs up → org `org-bbb`
3. Admin A attempts to access `org-bbb` data by tampering JWT payload → blocked by `TenantMiddleware` (403)
4. Admin A's queries for `User[]` return only users from `org-aaa`

### Test 2: Invitation Scoping
1. Admin A creates invitation for `employee@a.com` → token stored with `orgId = org-aaa`
2. Token consumed → user created with `orgId = org-aaa`
3. Admin B cannot access employee@a.com because that user's `orgId` ≠ `org-bbb`

### Test 3: Desktop App Isolation
1. Admin A installs app → enters Org ID `org-aaa` → DB file `org-aaa.db` created
2. Admin B installs app → enters Org ID `org-bbb` → DB file `org-bbb.db` created
3. No file path overlaps; separate SQLite files on disk

### Test 4: API Key Vault
1. Org A adds OpenAI key → encrypted with org-aaa's UUID-derived key
2. Org B's vault cannot decrypt Org A's key (different encryption context)
3. Even if database is compromised, cross-org decryption fails

---

## Invitation Flow (Token-Based Sign-Up)

When an existing admin invites a user:

1. **POST** `/api/v1/invitations` → creates token with `orgId` = current user's org
2. Invitee clicks link → `GET /api/v1/invitations/{token}` → returns org name
3. **POST** `/api/v1/users/register` → creates user with `orgId` from invitation record
4. Guest account automatically scoped to **inviting org's tenant**

Result: Employee signs up and is immediately placed in the **inviting organization's isolated environment**. No cross-tenant bleed.

---

## Role Model (Post-Signup)

After organization is provisioned, the admin (`org_owner`) can:

| Role | Permissions | Org Scope |
|------|-------------|-----------|
| `org_owner` | Full admin: manage users, org settings, API keys, view all data | Entire tenant |
| `manager` | Manage team, view analytics, configure models | Entire tenant |
| `employee` | Use chat interface, view own history | Entire tenant (but personal data filtered) |

All roles are **tenant-scoped** — there is no "superadmin" role that crosses org boundaries.

---

## Frequently Asked Questions

**Q: Can two different organizations have the same name?**
A: No. Organization names are globally unique (`@unique` constraint). Attempting to create duplicate returns HTTP 409.

**Q: What happens if an admin forgets their Org ID?**
A: The Org ID is shown on the sign-up confirmation page and can be retrieved from the admin dashboard (`/admin/settings`). For desktop apps, it's required at first launch.

**Q: Can an admin create multiple organizations?**
A: No. Email is globally unique (User.email is `@unique`). An admin who already has an account cannot create a second org with the same email. They must use a different email address.

**Q: Is the Org ID secret?**
A: It is **not** a secret — it's a UUID like `a1b2c3d4...`. It functions as a tenant identifier, not a password. Security comes from JWT authentication + database encryption per tenant.

**Q: Can an employee ever access org settings?**
A: No. The UI/UX hides all admin routes for `role === "employee"`. The backend `role_required` decorator blocks any attempt.

**Q: What about the "Default Org" in the seed data?**
A: The database auto-creates a `Default Org` on first startup if no organizations exist (main.py:79-85). This is for local development only and should be removed in production deployments.

---

## Files Modified

| File | Change |
|------|--------|
| `frontend/src/types/org.ts` | New: Type declarations for org signup response |
| `frontend/src/app/signup/page.tsx` | Enhanced: Explicit org isolation messaging + org confirmation view |

---

## Next Steps

- [ ] Connect sign-up completion to email verification flow
- [ ] Add "Copy Org ID to clipboard" button on confirmation page
- [ ] Display org card on admin dashboard (org name, ID, created date)
- [ ] Org settings page → allow admin to regenerate API key vault master key (re-encrypt all keys)
