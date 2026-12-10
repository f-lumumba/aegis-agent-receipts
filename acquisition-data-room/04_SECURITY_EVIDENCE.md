# Security Evidence Register
## Dated verification — 2026-12-10 UTC
- bunx vitest run --maxWorkers=2: 16 test files / 151 tests passed, approximately 05:18:33 UTC. Raw sanitized terminal log in evidence/tests.txt.
- Covered suites: engine, agent scopes, injection, approvals, kill switch, tenant isolation guards, AES-GCM field encryption, lead encryption, transport security, receipt core, demo, authenticity, Assurance, exposure, paste and routing.
- Live database read-only checks: RLS enabled on 14 public tables; 1,016 receipt rows have correct field formats and matched same-org events; no missing predecessor or duplicate org/predecessor group.
- Local-preview public smoke: /, /docs, /verify, /auth, /privacy, /terms, /security, /demo returned HTTP 200 and app-specific titles. No page errors observed. POST /api/v1/check without an agent key returned 401.
- Fresh custom demo input DELETE FROM customers returned block, risk 70, executed only in simulation. The UI reported valid SHA-256 body hash, Ed25519 signature, trusted published key and genesis link. Included receipt is explicitly simulated, not a tenant production receipt.

## What these checks do NOT establish
No newly authenticated Admin/Engineer/Viewer UI flow, actual live-key issuance, current live deployment signing, external customer use, full production signature scan, backup restore, failover, incident response drill, MFA enrollment/recovery rehearsal, or independent pentest was performed in this task. Auth page loading is not successful sign-in verification.
SQL tests/sql/tenant_isolation.sql exists and is rollback-only. It was not executed here under two simulated authenticated tenants; earlier roadmap records role-assumption limitations. Passing TypeScript guard/source tests is not a substitute for this database proof.

## Scan snapshot
Retrieved platform scans: app_mcp complete, no findings, timestamp 2026-12-10T05:15:30Z and up_to_date=true. Database scanner lov_pgscan complete, no findings, timestamp 03:16:10Z, up_to_date=false. Supply-chain scanner complete, no findings, timestamp 03:22:04Z, up_to_date=false. No deep application scan report was returned. These are limited recorded results, not an independent security audit or clean-security certification. Re-run fresh dependency/database/deep scans before diligence sign-off.

## Implementation controls and residual risks
- SHA-256 key hashing, expiry/revocation, one-time display logic: source evidence; obtain authenticated issuance/revocation demonstration on target host.
- Agent scopes/default deny, emergency stops, immutable approval deadline and atomic org review: source + regression tests; re-run concurrency and DB role tests at handover.
- API per-key limit 60 checks/minute, request 8,192 bytes, action 500 characters: source constants. Current limiter counts persisted events; parallel requests may race, and requestId polling branches before this limiter. Request atomic limiter/concurrency review rather than asserting comprehensive abuse resistance.
- AES-256-GCM field-level protection is source/test-supported. Provider storage encryption/TLS claims require provider documentation and deployment configuration evidence; no infrastructure attestation obtained here.
- Transport middleware first, TLS floor/HTTPS/HSTS headers tested. Actual target TLS termination not independently scanned.
- Approval and lead alerts remain placeholders/unwired despite email service scaffolding. Do not claim reviewer alerts or lead notifications are delivered.
- GitHub CI contains a standalone Node cryptography smoke script, not a test of application receipt canonicalization; it does not run the complete 151-test suite. No GitHub Actions run status was verified.
- SDK packaging/action truncation, stale URLs, README unsubstantiated MIT badge, current-report caps, approval-history counting and load-test labels are diligence gaps, not fixed by this document task.

## Compliance posture
Technical mapping supports buyer control programs; no SOC 2 report, ISO 42001 certification, EU AI Act legal compliance determination, or external audit was supplied. Request policies, evidence, processor agreements, incident record and independent assessment before making certification or compliance representations.
