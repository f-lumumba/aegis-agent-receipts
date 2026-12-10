# LuspaGuard

Private, unlicensed SDK source. Not published to npm. Release rights require owner confirmation; no license is granted by this package.

Install from the application checkout: `npm install ./packages/guard` (Node.js 20+).

```js
import { LuspaGuard } from '@luspacrest/guard';
const guard = new LuspaGuard({
  apiKey: process.env.LUSPA_CREST_KEY,
  baseUrl: process.env.LUSPA_CHECK_URL,
  trustedPublicKey: process.env.LUSPA_TRUSTED_PUBLIC_KEY,
});
const query = 'SELECT * FROM orders WHERE id = 42';
const { result, receipt } = await guard.protect({ action: query }, () => db.query(query));
```

Use this only on a trusted server; never expose agent credentials in browser applications. Configure the full HTTPS `/api/v1/check` endpoint for your deployment. The default is `https://montclairlmk.com/api/v1/check`; domain reachability is a separate deployment requirement.

Agent identity comes from its key, not caller-supplied fields. Configure its explicit scope before testing. Supply the actual action your callback performs: generic tool JSON is not a substitute for SQL, an API operation, or a payment amount and target. The SDK checks that the receipt contains the exact action; it cannot inspect arbitrary callback code.

Only HTTP 200 with `allow` and a matching, cryptographically valid receipt invokes the callback. Blocks, HTTP 202 pending approvals, timeouts, redirects, invalid JSON, missing or tampered receipts, and network failures never execute. Actions longer than 500 characters are rejected, never clipped. This wrapper does not poll approvals or retry actions.

Pin `trustedPublicKey` from your deployment's published key to authenticate the signer. Without a pin the SDK checks signature consistency, but not independent signer trust. Signature validity is not proof that the callback executed or that an action is legally compliant.