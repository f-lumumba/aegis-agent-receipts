import { useState } from "react";
import { Clipboard } from "lucide-react";
import { Button } from "@/components/ui/button";

/** One-click clipboard read: hands the pasted text to the caller, or explains why it could not. */
export function PasteButton({ onText, onFile, onBlocked, label = "Paste from clipboard" }: { onText: (t: string) => void; onFile?: (file: File) => void; onBlocked?: () => void; label?: string }) {
  const [note, setNote] = useState("");

  async function go() {
    try {
      if (onFile && navigator.clipboard?.read) {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const type = item.types.find((value) => value.startsWith("image/"));
          if (!type) continue;
          const blob = await item.getType(type);
          setNote("");
          onFile(new File([blob], "pasted-image", { type }));
          return;
        }
      }
      const t = await navigator.clipboard.readText();
      if (!t.trim()) { setNote("Clipboard is empty."); return; }
      setNote("");
      onText(t);
    } catch {
      onBlocked?.();
      setNote("Clipboard access is blocked. Paste directly into the selected text box instead.");
    }
  }

  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-2">
      <Button
        type="button"
        onClick={() => void go()}
        variant="outline"
        className="h-auto whitespace-normal rounded-full px-3 py-1 font-mono text-[11px] text-muted-foreground"
      >
        <Clipboard className="h-3 w-3" />{label}
      </Button>
      {note && <span role="status" className="min-w-0 break-words font-mono text-[10px] text-warning">{note}</span>}
    </span>
  );
}
