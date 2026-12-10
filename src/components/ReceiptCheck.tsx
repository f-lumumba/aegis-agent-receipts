import { verifyReceipt } from "@/lib/receipt-core";

export type CheckResult = Awaited<ReturnType<typeof verifyReceipt>> & { genesis: boolean; trustedKey: boolean | null };
export function CheckRows({ res }: { res: CheckResult }) {
  const Row = ({ ok, label, note }: { ok: boolean | null; label: string; note?: string }) => (
    <li className="flex justify-between gap-3 border-b border-border/60 py-2"><span>{label}</span><span className={ok === null ? "text-muted-foreground" : ok ? "text-accent" : "text-destructive"}>{ok === null ? note : ok ? "VALID" : "INVALID"}</span></li>
  );
  return (
    <ul className="font-mono text-xs">
      <Row ok={res.hashOk} label="SHA-256 hash matches body" />
      <Row ok={res.sigOk} label="Ed25519 signature" />
      <Row ok={res.trustedKey} label="Signed by Montclair LMK Holdings, LLC server key" note="unknown" />
      <Row ok={res.genesis ? true : res.chainOk} label="Chain link (prevHash)" note="add the previous receipt to check" />
      <li className="break-all pt-2 text-muted-foreground">computed: {res.computedHash}</li>
    </ul>
  );
}
