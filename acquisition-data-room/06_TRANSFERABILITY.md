# Transferability & Buyer Acceptance Checklist
## Current verdict
**Transfer readiness is not established.** Source inspection supports an implemented engine and signed checks, but a clean migration to a buyer-controlled host/backend has not been rehearsed. No secret values or database credentials are included here; no infrastructure or DNS was changed.

## Sequence
1. Resolve seller/title and sign the asset perimeter; explicitly exclude corporate email and unrelated holdings unless agreed.
2. Agree a supported platform/project transfer or buyer-managed backend migration. Create isolated buyer staging and inventory platform-dependent auth, database, AI gateway, email and runtime adapters.
3. Export schema, application data, RLS/grants, RPCs/triggers and required identity configuration through supported secure channels; restore in staging. Do not assume application migration files alone export managed auth users or factors.
4. Provision signing/encryption keys through a secret manager, never the repository, a public URL, this pack or ordinary email. Agree historical issuer trust and key rotation before cutover.
5. Test target-host SSR, key lifecycle, allow/block/approval, kill switches, MFA role boundaries, tenant isolation and receipt hash/signature/chain checks. Include a signed-out approval link and concurrent stop/approval scenario.
6. Confirm actual notification delivery, legal/data handling, backups, monitoring and rollback. Reconcile restored counts and encryption reads.
7. Cut over only included DNS and service access; preserve excluded corporate Google Workspace mail records. Buyer accepts; revoke/rotate seller service access under agreed transition support.

## Secret/config inventory — NAMES ONLY
- AEGIS_SIGNING_SEED: receipt signing and abuse fingerprint salt; preserving historical trust needs deliberate continuity or rotation.
- AEGIS_FIELD_ENCRYPTION_KEY: versioned AES-GCM field key; loss or blind replacement can make old ciphertext unreadable.
- VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY / VITE_SUPABASE_PROJECT_ID: generated browser configuration, publishable not private signing secrets; verify target equivalents without changing generated files casually.
- Backend service access: generated privileged client is platform-managed. Lovable Cloud service-role key and database password are not available for handoff from this project; use a supported transfer/export or buyer-managed backend plan. Do not request inaccessible dashboard credentials.
- LOVABLE_API_KEY and optional LOVABLE_SEND_URL: platform AI/email access; do not presume they are reusable by a buyer or on another host.
- LOVABLE_DB_MIGRATION_URL: deployment/migration connection configuration; assess supported migration mechanism, not a delivered credential.
- OAuth provider, DNS registrar, email sender, repository and any npm account: identify owners, transfer terms and access independently.

## Acceptance gates
- Buyer can build from locked dependencies and run the application regression suite.
- All scoped tables/RPCs enforce organization isolation and mandatory verified session under actual database roles.
- Fresh target-host receipt validates hash, Ed25519 signature and separately trusted published key; predecessor is matched by hash, not visible row order.
- Old receipts remain independently verifiable under documented historical keys; existing encrypted fields remain readable only to authorized handlers.
- Newly issued key permits scoped read, blocks unsafe action, handles immutable approval expiry and emergency stop; never executes a pending or blocked callback.
- Production and labelled tests remain distinguishable; no run totals are represented as traction.
- Corporate mailbox and excluded domains still work; buyer and seller sign cutover/rollback evidence.

See transfer_checklist.csv for owners, priorities and specific acceptance evidence. No checklist item is represented as completed merely because code exists.
