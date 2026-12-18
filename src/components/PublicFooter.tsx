import { Link } from "@tanstack/react-router";
import { ContactEmail } from "@/components/ContactEmail";
import logo from "@/assets/montclair-gold-logo.png.asset.json";

export function PublicFooter() {
  return <footer className="lk-footer">
    <div className="lk-shell">
      <div className="lk-footer-main">
        <div>
          <Link to="/" aria-label="Montclair LMK Holdings, LLC home">
            <img src={logo.url} alt="Montclair LMK Holdings" width={2000} height={1760} loading="lazy" className="h-32 w-auto max-w-full object-contain" />
          </Link>
          <p className="mt-3 text-xs text-muted-foreground">Luspa Crest · Pre-execution security for AI agents</p>
          <p className="mt-2 text-xs text-muted-foreground"><ContactEmail className="hover:text-primary">office@montclairlmk.com</ContactEmail></p>
        </div>
        <nav aria-label="Company" className="lk-footer-links">
          <Link to="/demo">Live Demo</Link>
          <Link to="/docs">API Docs</Link>
          <Link to="/verify">Verify</Link>
          <Link to="/security">Security</Link>
          <Link to="/readiness">AI Readiness</Link>
          <Link to="/pricing">Pricing</Link>
          <Link to="/about">About</Link>
          <Link to="/contact">Contact</Link>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
        </nav>
      </div>
      <p className="lk-legal">© 2026 Montclair LMK Holdings, LLC. All rights reserved. Luspa Crest is a Montclair LMK Holdings, LLC product.</p>
    </div>
  </footer>;
}
