# Luspa Crest

Build a high-tech, dark-mode AI agent security and telemetry console called "AegisCore Engine" for engineering and security teams that run autonomous AI agents in production. It intercepts agent actions (API calls, database queries, file operations) before execution, checks them against policies, and produces verifiable execution receipts.

1) LANDING PAGE
- Headline about stopping risky agent actions before they execute.
- How it works: Connect agent via SDK → Define policies → Every action is checked, scored, and receipted.
- Code snippet showing a 3-line SDK integration (mock).
- Pricing: Developer (free, 10k checks/mo), Team ($299/mo, 1M checks), Enterprise (custom: self-hosted, SSO, SLA). CTAs: "Start free" and "Book a demo."

2) LIVE TELEMETRY DASHBOARD
- Real-time metrics computed from actual sandbox activity: p50/p95 verification latency, actions checked, actions blocked, actions sent for human approval, and policy violations by type.
- Any seeded demo data is clearly labeled "Simulated data."
- Live event feed with filters by agent, risk level, and action type.

3) LIVE AGENT SANDBOX
- User submits an agent task (e.g., "Call payments API to refund $5,000" or "Run DELETE FROM customers WHERE ...").
- Console streams each step visually with timing:
  1. Action parsing (what the agent is trying to do)
  2. Risk scoring 0–100 with reasons (destructive operation, data scope, money movement, PII access)
  3. Policy verification against active policies, showing which rule passed or failed
  4. Decision: Allow / Block / Require human approval (with an approve/deny button)
  5. Execution against a MOCK API and MOCK database only
  6. Execution receipt
- Safety: the sandbox never touches real systems; no outbound network access, 10-second timeout, input length limits, rate limiting.

4) CRYPTOGRAPHIC EXECUTION RECEIPTS
- Each receipt contains: task, agent ID, checks performed, risk score, decision, result, and timestamp.
- Receipt is hashed (SHA-256) and signed (Ed25519) with the server's key; each receipt includes the previous receipt's hash to form a tamper-evident chain.
- "Verify Receipt" page: paste a receipt to check its signature and chain.
- Public key published on a /security page.

5) POLICY EDITOR
- Create rules in plain language or JSON, e.g., "Block DELETE without WHERE clause," "Require approval for payments over $1,000," "Never return SSNs."
- Toggle policies on/off and test them against sample actions.

6) SECURITY
- Login with 2FA, role-based access (Admin, Engineer, Viewer), API keys per agent with rotation, audit log of all policy changes and approvals, secrets in environment variables, input validation, rate limiting.

7) DESIGN
- Dark, technical aesthetic: near-black background, cyan/green accents, monospace fonts for data and logs, smooth streaming animations, dense but readable layout, fully responsive. Navigation with clean docket-style pill controls and instant view switching.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://aegis-agent-receipts.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/eecf3453-9e9f-4fdd-a30e-7234f94a36b2).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
