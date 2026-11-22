export function RoleNote({ need }: { need: string }) {
  return <p className="rounded border border-warning/40 px-3 py-2 font-mono text-xs text-warning">Read-only: {need} role required for this action.</p>;
}
