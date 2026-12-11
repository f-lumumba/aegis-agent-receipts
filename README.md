

# Luspa Crest | Autonomous AI Security & Cryptographic Checkpoint
> **The zero-trust pre-execution enforcement layer and verifiable audit ledger for enterprise AI agents.**

**Operator: Montclair LMK Holdings, LLC, operating Luspa Crest.**
**Application licensing: proprietary and confidential; see [LICENSE](LICENSE).**
**SDK licensing: private/unlicensed pending release-rights confirmation.**
[![TypeScript](https://shields.io)](#)
[![Cryptography: Ed25519](https://shields.io)](#)
[![Compliance](https://shields.io)](#)
[![Benchmark](https://shields.io)](#)

---

## Executive Overview

**Luspa Crest** is a zero-execution cryptographic proxy that intercepts autonomous AI agent tool calls (destructive SQL, external API payments, data exfiltration attempts, unauthorized file mutations) **before execution occurs**.

Every evaluated action is strictly parsed against tenant-defined default-deny scopes, scanned for prompt injections, audited under database-locked emergency kill switches, and issued an **tamper-evident, offline-verifiable Ed25519 cryptographic execution receipt**.

* **Live Platform:** [https://montclairlmk.com](https://montclairlmk.com)
* **Interactive Sandbox:** [https://montclairlmk.com](https://montclairlmk.com)
* **API Documentation:** [https://montclairlmk.com/docs](https://montclairlmk.com/docs)
* **Offline Receipt Verifier:** [https://montclairlmk.com/verify](https://montclairlmk.com/verify)

---

## Architectural Pipeline

```text
   Autonomous AI Agent (OpenAI / Anthropic / LangChain / MCP)
                             │
                             ▼
              [ POST /api/v1/check (Bearer ak_live_...) ]
                             │
   ┌─────────────────────────┴─────────────────────────┐
   │ 1. Emergency Kill Switches (Tenant & Agent Lock)  │
   │ 2. Default-Deny Scopes (Tables, Verbs, USD Caps)  │
   │ 3. Deterministic Prompt Injection Scanner         │
   │ 4. Structured Policy Evaluation Engine            │
   └─────────────────────────┬─────────────────────────┘
                             │
         ┌───────────────────┼───────────────────┐
         ▼                   ▼                   ▼
  [ ALLOW (200) ]     [ BLOCK (200) ]   [ APPROVAL (202) ]
         │                   │                   │
         └───────────────────┼───────────────────┘
                             ▼
       [ Tamper-Evident Ed25519 Signing Engine ]
                             │
                             ▼
     Returns Signed JSON Receipt & Chain prevHash
```

---

## Quickstart: Wrap Any Agent Tool in 5 Lines

### 1. TypeScript / Node.js SDK

```bash
npm install ./packages/guard  # local package; not published to npm
```

```typescript
import { LuspaGuard } from "@luspacrest/guard";

const guard = new LuspaGuard({ apiKey: process.env.LUSPA_CREST_KEY });

// Wrap any high-risk tool execution before it touches production:
const { result, receipt } = await guard.protect(
  { action: "refund $5000 to order 123" },
  async () => {
    // Executes ONLY if Luspa Crest returns "allow"
    return await stripe.refunds.create({ charge: "ch_123", amount: 500000 });
  }
);
```

### 2. Direct HTTP Check API (`fetch`)

```javascript
const res = await fetch("https://montclairlmk.com/api/v1/check", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.LUSPA_CREST_KEY}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ action: "DELETE FROM customers" }),
});

const verdict = await res.json();
if (verdict.decision !== "allow") {
  throw new Error(`Blocked [${verdict.id}]: ${verdict.reasons.join(", ")}`);
}
```

---

## Core Security & Compliance Guarantees

* **Zero-Execution Proxy:** Luspa Crest evaluates intent and returns `allow`, `block`, or `approval` (`202` pending human sign-off)—your infrastructure retains 100% execution control.
* **Hashed Agent Credentials:** API keys (`ak_live_...`) are shown once at issuance; only SHA-256 hashes are persisted at rest.
* **Tamper-Evident Receipt Chain:** Every decision includes a canonical SHA-256 payload hash, `prevHash` chain link, and Ed25519 signature verifiable offline without calling Luspa Crest servers.
* **Governance Mapping:** Engineered to support **EU AI Act Article 14** (human oversight & stop controls), **SOC 2**, and **ISO/IEC 42001** audit trails.

---

## License

Copyright (c) 2026 Montclair LMK Holdings, LLC. All rights reserved. Proprietary and confidential. See [LICENSE](LICENSE). No open-source license is granted. Third-party components retain their own licenses and copyright notices. The SDK remains private/unlicensed until the owner confirms release rights; application and contributor ownership remain under review. This repository notice does not establish contributor assignments or transfer rights.
