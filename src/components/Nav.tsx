import { Link } from "@tanstack/react-router";

const items = [
  { to: "/", label: "Overview" },
  { to: "/dashboard", label: "Telemetry" },
  { to: "/sandbox", label: "Sandbox" },
  { to: "/receipts", label: "Receipts" },
  { to: "/policies", label: "Policies" },
  { to: "/security", label: "Security" },
] as const;

export function Nav() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
        <Link to="/" className="flex items-center gap-2 font-mono text-sm font-bold tracking-wider">
          <span className="grid h-7 w-7 place-items-center rounded border border-primary text-primary glow">Æ</span>
          AEGISCORE<span className="text-accent">.engine</span>
        </Link>
        <nav className="ml-auto flex max-w-full gap-1 overflow-x-auto rounded-full border border-border bg-card p-1">
          {items.map((i) => (
            <Link key={i.to} to={i.to} activeOptions={{ exact: i.to === "/" }}
              className="whitespace-nowrap rounded-full px-3 py-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
              activeProps={{ className: "bg-primary text-primary-foreground hover:text-primary-foreground" }}>
              {i.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
