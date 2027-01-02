import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Info, Volume2 } from 'lucide-react';
import { VOICE_NOTE } from '../lib/voiceNote';

const GAP = 8;

/** Where a note of up to 20rem fits on the screen, from its button: under it, or above it when there is more room there. */
function placeNote(button: DOMRect, screen: { width: number; height: number }, rem: number): CSSProperties {
  const width = Math.min(20 * rem, screen.width - 2 * GAP);
  const left = Math.min(Math.max(button.left + button.width / 2 - width / 2, GAP), screen.width - GAP - width) - button.left;
  const below = screen.height - button.bottom - 2 * GAP;
  const above = button.top - 2 * GAP;
  return above > below
    ? { left, width, maxHeight: above, bottom: button.height + GAP }
    : { left, width, maxHeight: below, top: button.height + GAP };
}

/** What a page with sound says about its voice: one line in the page, or behind an "i" where there is no room for it. */
export function TTSDisclaimer({ variant = 'tooltip', className = '' }: { variant?: 'tooltip' | 'inline'; className?: string }) {
  if (variant === 'inline') {
    return (
      <div className={`flex items-start gap-2 text-base leading-snug text-muted ${className}`}>
        <Volume2 className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
        <span>{VOICE_NOTE}</span>
      </div>
    );
  }
  return <VoiceInfo className={className} />;
}

function VoiceInfo({ className }: { className: string }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<CSSProperties>({});
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const fit = () => {
      if (!button.current) return;
      const { clientWidth: width, clientHeight: height } = document.documentElement;
      setPlace(placeNote(button.current.getBoundingClientRect(), { width, height }, parseFloat(getComputedStyle(document.documentElement).fontSize) || 16));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    const onPress = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPress);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPress);
    };
  }, [open]);

  return (
    <div ref={box} className={`relative inline-flex ${className}`}>
      <button ref={button} type="button" aria-label="About the voice" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(now => !now)}
        className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-surface text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role bigtext:h-[60px] bigtext:w-[60px]">
        <Info className="h-5 w-5" aria-hidden="true" />
      </button>
      {open && (
        <div id={id} role="note" style={place} className="absolute z-50 overflow-y-auto rounded-2xl border border-cream-300 bg-surface p-4 text-left text-base leading-snug text-ink shadow-xl dark:border-brown-700">
          <p className="font-bold">About the voice</p>
          <p className="mt-1">{VOICE_NOTE} Use it to get an idea, and trust a fluent speaker over the recording.</p>
        </div>
      )}
    </div>
  );
}
