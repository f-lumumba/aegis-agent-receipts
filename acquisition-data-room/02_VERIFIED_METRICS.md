# Verified Product Metrics
## Snapshot & scope
Read-only aggregate query capture: 2026-12-10T05:18:13.240058Z. Supplemental structure/latency queries: 2026-12-10, approximately 05:18–05:20 UTC. All organizations in the current backend; not a selected-org recent feed. No personal or tenant action text is exported. Row counts may change after capture.

| Metric | Value | Meaning |
|---|---:|---|
| Organizations | 7 | Provisioned rows; not customers |
| Membership rows | 6 | Not distinct users or paid seats |
| Profiles | 0 | Does not measure auth accounts |
| Lead submissions | 0 | Not a revenue measurement |
| Events | 1,184 | Includes test and sandbox traffic |
| Receipts | 1,016 | Not customer traction or unique executions |
| Agent keys | 1 | Stored rows; active status not checked |
| Policies | 43 | Provisioned plus configured rows |
| Authenticity checks | 0 | Saved org checks; browser-local scans not counted |
| Agent scopes | 35 | Stored configuration rows |
| Audit entries | 5 | Current stored row count |

## Traffic classes
- API / simulated=false: 9 events (2 allow, 7 block). Integration activity; source and flags do not identify independent customers.
- Load test / simulated=true: 1,003 events (126 allow, 877 block). Exclude from traction and live Assurance.
- Sandbox / simulated=true: 168 events (98 allow, 49 block, 21 approval).
- Sandbox / simulated=false: 4 events (3 block, 1 approval). Still Sandbox origin, not external production usage.
- Total: 1,184. Current decision buckets may change when approvals resolve; they are not historical approval/intervention totals.

## Receipts joined to their events
9 API receipts, 1,003 load-test receipts, 4 non-simulated Sandbox receipts. 1,016 receipts match same-org event rows. No missing predecessor (excluding 64-zero genesis) or duplicate org/prev_hash group was observed. All stored hash/signature/public-key fields have expected hexadecimal lengths.
**This is a relational and format check, not cryptographic verification of all 1,016 signatures.** A fresh simulated receipt was cryptographically verified in the preview and the receipt-core regression tests passed. No production-chain full-signature audit is claimed.

## Latency — distinguish stored timing from client round trip
Current load-test population: 1,003 stored events; p50 536.087 ms, p95 673.503 ms, p99 706.028 ms, calculated by SQL percentile_cont over events.latency_ms. API population: 9 stored events; p50 665.546 ms, p95 1,181.544 ms, p99 1,257.925 ms. Both are small/self-generated evaluation evidence, not SLA promises.
The route captures latency before event persistence, receipt signing, alert recording and response transmission. Therefore stored latency_ms does **not** measure full end-to-end check latency, even where the public docs currently describe it that way.

## Historical 1,000-check benchmark — not rerun
Earlier recorded tool output from /tmp/bench/out.json: n=1000, HTTP 200=1000, allow=125, block=875, unsigned=0, engine_ms_p50=536.065, engine_ms_p95=673.55, wall_s=1056. The archived aggregate output is reproduced in evidence/historical_benchmark.json; raw per-request timings and original runner are not retained in this pack. Variable names describe engine timings; they do not substantiate round-trip claims. Approximate observed run completion rate: 1000/1056 = 0.947 checks/second, including runner behavior; not maximum system throughput.
The current 1,003-row population includes three additional checks and is not an immutable run ID. No benchmark-run schema or implemented dedicated benchmark console/reports was found. The docs p99 705 ms lacks raw-run evidence here; do not use it as an independently verified result.

## Commercial evidence
Revenue, ARR, customers, contracts, churn, acquisition costs and third-party production adoption are **not verified**. There are no billing or contract records supplied in this review; zero leads does not prove zero customers or revenue. Request payment-provider exports, contracts and bank reconciliations. Do not repeat previous price ranges as verified valuation.

## Reporting caveat
Assurance combines capped recent events/receipts; filtering after caps and mismatched receipt populations can distort report totals. This pack instead uses read-only aggregate queries and receipt/event joins. Full Assurance reporting remediation is a separate implementation decision, not completed here.
