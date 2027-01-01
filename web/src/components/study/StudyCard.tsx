import { useEffect, useId, useState, type CSSProperties, type ReactNode, type Ref } from 'react';
import { shortMeaning } from '../../lib/gloss';
import { fitWord } from '../../lib/largeText';
import { PronunciationButton } from '../PronunciationButton';

const face = 'col-start-1 row-start-1 flex min-w-0 flex-col items-center justify-center rounded-3xl px-5 pb-24 pt-8 tiny:pb-[5.5rem] tiny:pt-3 text-center transition-opacity duration-150 low:!justify-start low:!pt-[20px] beside:!flex-row beside:!justify-start beside:!gap-4 beside:!py-2 beside:!pr-28 beside:!text-left bigtext:!px-[14px] lg:px-10';

/**
 * Just under half the screen, measured once. Chrome on an iPhone changes even `svh` when its bars come and go, and
 * the card would grow under a thumb. Only turning the phone, or another width, measures again.
 */
function useRoom() {
  const [size, setSize] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  useEffect(() => {
    const measure = () => setSize(now => (now.width === window.innerWidth ? now : { width: window.innerWidth, height: window.innerHeight }));
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  // Upright on the smallest phones, no more than the bar and the ratings leave.
  return Math.round(size.width < size.height ? Math.min(size.height * 0.47, size.height - 325) : size.height * 0.47);
}

/** One card: the Chamorro side in coral, the meaning in teal, and its sound always in the same place. */
export function StudyCard({ front, back, pronunciation, example, art, fromDictionary = false, teaching = false, flipped, onFlip, cardRef }: {
  front: string; back: string; pronunciation?: string; example?: string; art?: ReactNode;
  /** A dictionary lists every meaning, so the first one is large and the others small. */
  fromDictionary?: boolean;
  /** Lessons teach the word: its picture and its written sound are on the Chamorro side. Anywhere else they are part of the answer. */
  teaching?: boolean;
  flipped: boolean; onFlip: () => void; cardRef?: Ref<HTMLButtonElement>;
}) {
  const backId = useId();
  const soundId = useId();
  const said = teaching && pronunciation;
  const room = useRoom();
  // A long phrase takes two lines, so on the smallest phones its words are smaller.
  const long = front.length > 14 || back.length > 24;
  const { main, rest } = fromDictionary ? shortMeaning(back) : { main: back, rest: '' };
  return (
    <div className="relative">
      <button
        ref={cardRef}
        type="button"
        aria-pressed={flipped}
        aria-label={flipped ? `Show the Chamorro side for ${back}` : `Show the meaning of ${front}`}
        aria-describedby={flipped ? backId : said ? soundId : undefined}
        onClick={onFlip}
        className="selectable block w-full cursor-pointer rounded-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role focus-visible:ring-offset-4 focus-visible:ring-offset-surface"
      >
        {/* A new card starts fresh, so its answer never shows through while the last one fades. */}
        <span key={`${front}|${back}`} style={{ '--card': `${room}px` } as CSSProperties} className="grid min-h-[min(24rem,var(--card))] w-full beside:!min-h-[7.25rem] lg:min-h-[28rem]">
          <span className={`${face} bg-coral-100 text-ink ${flipped ? 'invisible opacity-0' : ''}`} aria-hidden={flipped}>
            {teaching && art}
            <span className="block min-w-0 max-w-full">
              <span lang="ch" style={fitWord(front)} className="block max-w-full break-words bigtext:!text-[min(2.25rem,var(--fit))] font-chamorro text-4xl font-semibold leading-tight [overflow-wrap:anywhere] sm:text-5xl lg:text-6xl short:!text-[min(3rem,9vw)]">{front}</span>
              {said && <span id={soundId} className="mt-3 block text-lg italic text-muted beside:!mt-1">({pronunciation})</span>}
              <span className="mt-5 block text-base text-muted short:!mt-1">Tap to see what it means</span>
            </span>
          </span>
          <span className={`${face} bg-teal-800 text-cream-50 ${flipped ? '' : 'invisible opacity-0'}`} aria-hidden={!flipped}>
            {!teaching && art}
            <span className="block min-w-0 max-w-full">
              <span id={backId} className="block">
                <span style={fitWord(main)} className={`block max-w-full break-words bigtext:!text-[min(1.875rem,var(--fit))] text-3xl font-bold leading-tight [overflow-wrap:anywhere] sm:text-4xl lg:text-5xl short:!text-[min(2.25rem,8vw)] ${long ? 'tiny:text-xl' : ''}`}>{main}</span>{' '}
                {rest && <span className="mt-2 block max-w-full break-words text-lg leading-snug [overflow-wrap:anywhere] short:!mt-1 short:!text-base">{rest}</span>}{' '}
                <span lang="ch" style={fitWord(front)} className={`mt-4 block max-w-full break-words bigtext:!text-[min(1.5rem,var(--fit))] font-chamorro text-2xl font-semibold leading-tight [overflow-wrap:anywhere] lg:text-3xl short:!mt-1 short:!text-xl ${long ? 'tiny:mt-1 tiny:text-lg' : ''}`}>{front}</span>{' '}
                {pronunciation && <span className={`mt-1 block text-lg italic beside:!mt-0 ${long ? 'tiny:mt-0 tiny:text-base tiny:leading-tight' : ''}`}>({pronunciation})</span>}{' '}
                {example && <span className="mt-4 block border-t border-cream-50/30 pt-3 text-lg short:!mt-1 short:!pt-1">{example}</span>}
              </span>
              <span className="mt-4 block text-base short:!mt-1 tiny:mt-2">Tap to turn it back</span>
            </span>
          </span>
        </span>
      </button>
      {/* Over the card, not inside its button, so it can be reached and pressed on its own. */}
      <div className="big-sound pointer-events-none absolute inset-x-0 bottom-5 flex justify-center beside:!inset-y-0 beside:!left-auto beside:!right-4 beside:!items-center">
        <div className="pointer-events-auto"><PronunciationButton key={front} text={front} label="Hear it" /></div>
      </div>
    </div>
  );
}
