import { forwardRef, useState, type ComponentPropsWithoutRef } from "react";
import { Copy, ExternalLink, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const address = "office@montclairlmk.com";

export const ContactEmail = forwardRef<HTMLAnchorElement, ComponentPropsWithoutRef<"a">>(
  ({ children, onClick, ...props }, ref) => {
    const [open, setOpen] = useState(false);
    const [copied, setCopied] = useState(false);
    const [copyError, setCopyError] = useState(false);
    return <>
      <a {...props} ref={ref} href={`mailto:${address}`} onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        event.preventDefault();
        setCopied(false);
        setCopyError(false);
        setOpen(true);
      }}>{children}</a>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Contact the Executive Office</DialogTitle>
            <DialogDescription>Choose where to compose your message. You review and send it from your email account.</DialogDescription>
          </DialogHeader>
          <p className="break-all text-sm text-foreground">{address}</p>
          <div className="grid gap-3">
            <Button asChild><a href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(address)}`} target="_blank" rel="noopener noreferrer">Open Gmail <ExternalLink /></a></Button>
            <Button asChild variant="outline"><a href={`https://outlook.office.com/mail/deeplink/compose?to=${encodeURIComponent(address)}`} target="_blank" rel="noopener noreferrer">Open Outlook <ExternalLink /></a></Button>
            <Button asChild variant="outline"><a href={`mailto:${address}`}>Open email app <Mail /></a></Button>
            <Button variant="ghost" onClick={async () => {
              try {
                await navigator.clipboard.writeText(address);
                setCopied(true);
                setCopyError(false);
              } catch {
                setCopyError(true);
              }
            }}><Copy />{copied ? "Address copied" : "Copy email address"}</Button>
          </div>
          <p role="status" className="text-sm text-muted-foreground">{copyError ? "Select and copy the email address above." : copied ? "Ready to paste into your message." : ""}</p>
        </DialogContent>
      </Dialog>
    </>;
  },
);
ContactEmail.displayName = "ContactEmail";