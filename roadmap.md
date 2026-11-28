# Roadmap
- [x] Agent scopes: explicit action/API/table/file allow-lists and per-action USD spending ceiling (default deny)
- [x] Enforce scopes before policies in API, sandbox and pending approvals; live API and signed-receipt verification passed
- [x] Agent scope page, admin editing and tenant/security regression tests (89 tests passed)
- [ ] Agent scope editor/sandbox UI verification — blocked: sandbox test-account two-step enrollment fails
- [ ] Expanded SQL tenant-isolation execution — blocked: sandbox connection cannot assume authenticated role; rollback-only test updated, no test rows retained
- [x] Agent API keys: name, expiry, rotate, revoke, last used, audit
- [x] POST /api/v1/check + docs page + telemetry [API] tag
- [x] Book a demo modal, Leads page, spam protection, rate limit
- [ ] Email lead alerts to franciscan.lumumba@gmail.com — blocked: needs a verified sender domain

- [x] Public Live Demo: simulated actions, signed receipts, landing links, sign-up CTA
- [x] Demo abuse protection — approved shared 10 checks/minute/network limiter

- [x] Server-only AES-256-GCM sensitive-field encryption and secret-store encryption key (no existing recoverable database secrets to migrate)
- [x] Verify encryption, tamper rejection, field binding, and no plaintext logging
- [x] TLS 1.2+ floor, HTTPS redirect and hardening headers through request middleware
- [x] Demo-request contact fields encrypted at rest and decrypted only for platform admins
- [ ] Leads admin read-back in the UI not exercised — sandbox test accounts cannot enroll a two-step factor
