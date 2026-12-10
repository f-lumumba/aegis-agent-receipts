# Architecture & Acquisition Boundary
## Product
Luspa Crest evaluates intended AI-agent actions before the integrating application executes them. It does not execute actions itself, transparently intercept every tool, or prove that a tool actually ran. Integrators must submit the exact action and enforce allow/block/approval before invoking a callback. Plain-English action parsing is bounded and deterministic; it is not a universal natural-language compiler.

## Components
- React 19 + TanStack Start/Router application, Vite build, Tailwind CSS v4.
- Lovable Cloud authentication and PostgreSQL backend with row-level security.
- Public POST /api/v1/check: SHA-256 bearer key lookup, expiry/revocation check, per-key count-based limiter, bounded JSON and action text.
- Shared pure engine in src/lib/engine.ts: emergency switch first, default-deny scope gate, injection scan and structured policy evaluation.
- Organization event insert: database locks recheck emergency controls and can replace the evaluation decision. The API reads the returned row's decision/checks before signing.
- Server Ed25519 signer: canonical JSON hash SHA-256, Ed25519 signature of hash bytes, same-org prevHash chain, uniqueness constraint and conflict retries.
- Response: signed evaluation evidence; HTTP 200 allow/block, HTTP 202 pending approval. Pending is never execution authorization. The integrating client owns execution.
- Approval resolution: org-scoped database RPC, immutable deadline, default denial on expiry, reviewer/time/reason audit. GET email/Slack links are not authorization.

```text
Integrator -> POST /api/v1/check -> credential & limits
           -> shared engine (stop -> scope -> inspect -> policy)
           -> locked event write -> server signing -> receipt chain
           -> allow / block / approval -> integrator decides execution
Console -> sign-in + mandatory TOTP -> org membership/role gate
        -> org-filtered operations + RLS -> shared team history
Public demo -> simulated inputs -> shared engine -> demo receipt
Public document inspector -> browser-local artifact evidence analysis
```

## Data model
Organization-related tables: organizations, org_memberships, policies, events, receipts, agent_keys, agent_scopes, audit_log, authenticity_checks. Platform-level tables: leads, platform_admins and demo_rate_limits. Identity/profile and legacy user_roles also exist; org_memberships is authoritative for tenant roles. All 14 inspected public tables had RLS enabled; presence alone does not prove policy completeness.
Org console writes use console.functions.ts gate / tenant-guard.ts before privileged access, plus org_id filters. Browser reads use selected org plus RLS. Provisioning creates default policy/simulated-event rows, so org/policy/event counts must not be presented as organic usage.

## Cryptography & trust
AEGIS_SIGNING_SEED is read server-side; SHA-256 derives a 32-byte Ed25519 secret seed. Signing and public-key publication currently derive it in separate modules, a synchronization maintenance risk. Receipts carry a public key; verifying against that self-carried key alone is not issuer authentication. Verify compares with the separately published key. The chain is tamper-evident under the trusted key, not an external immutable ledger or proof against a privileged database operator.
AES-256-GCM field encryption uses random IVs and context binding for recoverable secrets/lead contacts. AEGIS_FIELD_ENCRYPTION_KEY must be retained for old ciphertext and securely migrated during rotation. Issued agent keys are irreversibly hashed; do not export plaintext keys.
Production retains actions/events/receipts. No implemented production zero-retention mode. Public document triage quotes artifact evidence but cannot definitively certify a document, payment or email as genuine; receipt signature verification is a distinct function.

## Hosting and platform dependencies
Current configured primary website: montclairlmk.com; confirm sale inclusion and final DNS separately. Public docs/SDK still embed luspacrest.com. No domains or DNS were changed for this pack.
Runtime config defaults to a Cloudflare-oriented build through @lovable.dev/vite-tanstack-config. A Vercel production migration is not certified by this review. Fresh-host SSR, API signing, auth callbacks, mandatory MFA and database permissions must be rehearsed before transfer acceptance.
Lovable AI gateway drafts policy rules; humans confirm before activation. Transactional email code uses platform email tooling; approval/lead submit paths are not wired to delivery. The buyer must either continue supported platform services or replace those adapters and verify equivalent behavior.

## Repository/package scope
The root app is private:true. A Guard wrapper exists at packages/guard/packages/guard/src/index.ts; packages/guard/package.json is empty. The wrapper truncates action text to 500 characters and has no evidenced published package/test suite in this review. Do not advertise npm-install readiness. No separate public SDK repository or npm ownership was verified. The README's structured object action example and direct-fetch root URL do not match the current bounded-string /api/v1/check contract.
