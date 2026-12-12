<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- Policy/risk logic lives in pure `src/lib/engine.ts` (tested); UI and server never duplicate rules — single source of truth.
- Input injection detection and original-text evidence offsets belong to the shared engine; scan before risk-based policies so every evaluation uses the same advisory risk factor.
- Agent scopes live independently of keys in org-scoped `agent_scopes`, default deny; the shared engine strictly parses every action and checks all targets before policies, and approvals recheck current scopes so key rotation or human review cannot bypass them.
- Emergency switches live on organizations and agent scopes, independent of policies/keys; the shared engine checks them first, while database event locks recheck concurrent stops and the admin-only RPC atomically audits changes and denies pending requests.
- Approval deadlines are immutable event timestamps enforced by database triggers and atomic org-scoped RPCs; reads/polls materialize expired denials without cron, and email/Slack links only open authenticated review forms so GETs cannot approve actions.
- Receipts are signed only server-side (`receipts.functions.ts`) with an Ed25519 key derived from the `AEGIS_SIGNING_SEED` env secret; verification is client-side via `receipt-core.ts` so anyone can verify.
- Multi-tenant: every data row carries `org_id`; roles live per org in `org_memberships` (`user_roles` is deprecated). All writes go through `src/lib/console.functions.ts`, whose `gate(ctx, orgId, check)` verifies aal2 + membership role in that org before using the admin client, and every admin query also filters by `org_id`. Client reads are RLS-scoped (`is_aal2()` + `is_org_member`) and must also filter by the selected org (`useOrg`).
- New sign-ups and new orgs are provisioned by the `provision_org` SQL function (default policies + simulated events); receipt chains and agent keys are unique per org.
- Two-step verification is enforced by `MfaGate` inside the `_authenticated` layout (UX) and by `is_aal2()` RLS / `claims.aal` server checks (security).
- Receipt chain integrity relies on UNIQUE (`org_id`, `prev_hash`); `appendReceipt` retries on conflict.
- Tenant isolation is proven by `tests/sql/tenant_isolation.sql` (RLS, run as two simulated tenants, always rolls back) and `src/lib/tenant-isolation.test.ts` (server guard + org_id filtering on every admin query). Extend both when adding a tenant-scoped table or server action.
- Policy rules use the structured `custom` kind (action + condition + decision) validated by `validateCustomRule` in engine.ts; AI only drafts rules (`draftRule`, never saves) so a human confirms before activation.
- The public check API (`src/routes/api/v1/check.ts`) authenticates by SHA-256 of the bearer agent key, enforces per-key rate limits by counting `events.key_id`, never executes actions, and signs via shared `receipt-sign.server.ts`.
- Leads are platform-level (no org_id), readable only by explicitly granted `platform_admins` (never automatically claimed at sign-up); demo submissions go through public `submitLead` with honeypot, min fill time and per-IP-hash hourly limit.
- The public Live Demo evaluates preloaded examples or bounded visitor-supplied simulated actions through the shared engine and signs explicitly marked demo receipts without tenant reads, tenant writes, or action execution; anonymous visitors stay isolated from production history.
- Public demo abuse counters are platform-level, service-role-only salted network fingerprints consumed atomically through `consume_demo_check`; never use in-memory or client-only limits, because requests span servers.
- Recoverable database secrets must go through `saveEncryptedField` in `field-encryption.server.ts`, with tenant/table/row/field binding; only AES-256-GCM envelopes may reach persistence, and plaintext must never reach RPC responses, audit entries, or logs. Current signing seeds remain in the secret manager and issued agent keys remain hashed, so neither needs reversible database storage.
- `AEGIS_FIELD_ENCRYPTION_KEY` is the versioned field-encryption key; replacing it needs a decrypt/re-encrypt migration with the old key, or existing ciphertext becomes unreadable.
- Transport hardening runs through `transportSecurityMiddleware` in `src/start.ts`: TLS floor, HTTPS redirect for eligible public GET/HEAD, HSTS and hardening headers. Keep it first in the request middleware chain.
- Demo-request contact fields are sealed with `sealLead`/`openLead` in `leads-crypto.server.ts` before persistence and decrypted only inside `listLeads`; the `leads` column checks are sized for ciphertext, while plaintext limits stay in `validateLead`.
- Authenticity triage lives in `src/lib/authenticity.ts`: every finding quotes bytes the artifact itself carries (chunk CRCs, xref offsets, software strings, SPF/DKIM/DMARC, link hosts). The public scanner runs it locally; signed-in verdicts save to org-scoped `authenticity_checks`.
- Homepage telemetry, security pillars and inline verification are presentation-only and use existing capabilities; never invent latency, uptime, certification or cryptographic claims.
- Shared header and homepage footer use the same `public/brand/` logo file so it renders on any host (Vercel has no Lovable asset proxy); derive the favicon from the logo shield.
- Homepage assurance mapping is presentation-only; the browser-only exposure model in `exposure.ts` uses explicit visitor assumptions, never security risk scores, invented losses or compliance guarantees.
- The Executive Assurance Deck (`/assurance`) derives every figure via pure `src/lib/assurance.ts` from recorded org events/receipts; no synthetic or projected numbers.
- Load-test traffic uses agent keys with `agent_keys.load_test = true`; `/api/v1/check` records their events as `simulated` with source `loadtest` so benchmarks never count as live traction.
- Acquisition evidence stays in `acquisition-data-room/`, never public routes; date snapshots and distinguish observations, historical results and owner confirmations to avoid disclosing diligence or overstating evidence.

- Contact links share ContactEmail for webmail/clipboard fallback.
- Approval links use `trustedAppOrigin()`, never the request host (anti-phishing).
