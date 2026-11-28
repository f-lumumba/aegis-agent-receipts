import { useState } from "react";
import { Clipboard } from "lucide-react";

/** One-click clipboard read: hands the pasted text to the caller, or explains why it could not. */
export function PasteButton({ onText, label = "Paste from clipboard" }: { onText: (t: string) => void; label?: string }) {
  const [note, setNote] = useState("");

  async function go() {
    try {
      const t = await navigator.clipboard.readText();
      if (!t.trim()) { setNote("Clipboard is empty."); return; }
      setNote("");
      onText(t);
    } catch {
      setNote("Your browser blocked clipboard access — click the box and press Ctrl/Cmd+V.");
    }
  }

  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => void go()}
        className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
      >
        <Clipboard className="h-3 w-3" />{label}
      </button>
      {note && <span className="min-w-0 break-words font-mono text-[10px] text-warning">{note}</span>}
    </span>
  );
}
