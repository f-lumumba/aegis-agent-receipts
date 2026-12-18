import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Play } from "lucide-react";
import opening from "@/assets/montclair-gold-opening.mp4.asset.json";
import poster from "@/assets/montclair-gold-opening-poster.jpg.asset.json";

/** Presentation only: never delays authentication or changes console access. */
export function BrandOpening() {
  const [open, setOpen] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(true);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(preference.matches);
    setOpen(!preference.matches);
    const update = () => {
      setReducedMotion(preference.matches);
      if (preference.matches) setOpen(false);
    };
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button type="button" className="lk-opening-replay">
          <Play size={14} aria-hidden="true" /> Replay brand intro
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="lk-opening-backdrop" />
        <Dialog.Content className="lk-opening" aria-describedby="brand-opening-description">
          <div className="lk-opening-top">
            <div>
              <Dialog.Title className="lk-opening-title">Montclair LMK Holdings, LLC</Dialog.Title>
              <Dialog.Description id="brand-opening-description" className="lk-opening-description">
                Luspa Crest · Brand introduction
              </Dialog.Description>
            </div>
            <Dialog.Close className="lk-opening-skip">Skip intro</Dialog.Close>
          </div>
          <video
            className="lk-opening-video"
            src={opening.url}
            poster={poster.url}
            width={1920}
            height={1080}
            autoPlay={!reducedMotion}
            muted
            playsInline
            controls
            preload="auto"
            aria-label="Montclair gold emblem opening video"
            onEnded={() => setOpen(false)}
            onError={() => setOpen(false)}
          />
          <p className="lk-opening-note">Your introduction to Luspa Crest. Continue to explore the product.</p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}