import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import { PronunciationButton } from '../../PronunciationButton';
import { BagBack, BagFront, Sticker } from './NoteArt';
import { AboutNote, NoteHeader } from './NoteChrome';
import {
  EXTRA_ITEMS, NOTE_WORDS, PACK_LEAD, PACK_ORDER, PICTURE_LABELS, SHELF, noteWord,
  type NoteWord, type NoteWordId,
} from './noteContent';
import { usePlayOnOpen } from '../usePlayOnOpen';
import { useWordSound } from './useWordSound';

const shelfItems: NoteWord[] = SHELF.map(id => [...NOTE_WORDS, ...EXTRA_ITEMS].find(item => item.id === id)!);

interface NotePackProps {
  packed: readonly NoteWordId[];
  onPack: (id: NoteWordId) => void;
  noteLink: string;
  readyLink: string;
}

/** One free activity: hear a word from the note, find the thing, put it in the bag. */
export function NotePack({ packed, onPack, noteLink, readyLink }: NotePackProps) {
  const [missed, setMissed] = useState<NoteWord | null>(null);
  const [hint, setHint] = useState(false);
  const bagRef = useRef<HTMLDivElement>(null);
  const { soundRef, play } = useWordSound();
  usePlayOnOpen(play);
  const targetId = PACK_ORDER.find(id => !packed.includes(id));
  const target = targetId ? noteWord(targetId) : null;

  const choose = (item: NoteWord, button: HTMLButtonElement) => {
    if (!target || packed.some(id => id === item.id)) return;
    if (item.id !== target.id) {
      flushSync(() => setMissed(item));
      play();
      return;
    }
    const from = button.querySelector('svg')?.getBoundingClientRect();
    flushSync(() => { onPack(target.id as NoteWordId); setMissed(null); setHint(false); });
    const landed = bagRef.current?.querySelector<HTMLElement>(`[data-packed="${item.id}"]`);
    if (from && landed?.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const to = landed.getBoundingClientRect();
      landed.animate(
        [
          { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})` },
          { transform: 'translate(0, -46px) scale(1)', offset: 0.7 },
          { transform: 'none' },
        ],
        { duration: 520, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' },
      );
    }
    play();
  };

  const message = () => {
    if (missed) {
      const asked = PACK_ORDER.some(id => id === missed.id);
      return <>That is <span lang="ch" className="font-chamorro font-semibold">{missed.chamorro}</span>, {missed.english}. {asked ? 'Not yet.' : "The note didn't ask for it."}</>;
    }
    if (hint && target) return `It means ${target.english}.`;
    return 'Tap the picture that matches.';
  };

  return (
    <div className="nk nk-pack">
      <NoteHeader back={noteLink} label="The note" />
      <main className="nk-pack-main">
        <section className="nk-ask" aria-label="What to pack">
          <h1>Pack the bag for Friday</h1>
          <p className="nk-ask-lead">{target ? PACK_LEAD[target.id as NoteWordId] ?? 'Find the' : "The note's whole list is inside."}</p>
          {/* Same height when finished, so the shelf stays where it was. */}
          <div className="nk-ask-word">
            {target ? (
              <>
                <p lang="ch" className="font-chamorro">{target.chamorro}</p>
                <div className="nk-sound" ref={soundRef}><PronunciationButton text={target.soundKey} label="Hear it" /></div>
              </>
            ) : <p className="nk-ask-done">All packed</p>}
          </div>
          <div className="nk-ask-help">
            {target ? (
              <>
                <p aria-live="polite">{message()}</p>
                <button type="button" className="nk-toggle" aria-pressed={hint} onClick={() => { setMissed(null); setHint(value => missed ? true : !value); }}>Hint</button>
              </>
            ) : (
              <Link to={readyLink} className="nk-primary"><Star className="h-7 w-7 flex-none" aria-hidden="true" /> See your six words</Link>
            )}
          </div>
        </section>

        <section className="nk-shelves" aria-label="Things on the shelf">
          {[shelfItems.slice(0, 3), shelfItems.slice(3)].map((row, index) => (
            <div key={index} className="nk-shelf">
              {row.map(item => {
                const gone = packed.some(id => id === item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="nk-thing"
                    aria-label={gone ? `${PICTURE_LABELS[item.picture]}, in the bag` : PICTURE_LABELS[item.picture]}
                    aria-disabled={gone || !target || undefined}
                    data-gone={gone || undefined}
                    onClick={event => choose(item, event.currentTarget)}
                  >
                    {!gone && <Sticker key={missed === item ? 'missed' : 'still'} picture={item.picture} className={missed === item ? 'nk-nudge' : ''} />}
                  </button>
                );
              })}
            </div>
          ))}
        </section>

        <section className="nk-bag-wrap" aria-label={`Bag: ${packed.length} of ${PACK_ORDER.length} packed`}>
          <PackedBag packed={packed} bagRef={bagRef} />
          <p className="nk-bag-count" aria-hidden="true">{packed.length} of {PACK_ORDER.length}</p>
        </section>
      </main>
      <AboutNote className="nk-pack-honest" />
    </div>
  );
}

export function PackedBag({ packed, bagRef }: { packed: readonly NoteWordId[]; bagRef?: React.RefObject<HTMLDivElement> }) {
  return (
    <div className="nk-bag" ref={bagRef}>
      <BagBack />
      {packed.map(id => (
        <span key={id} data-packed={id} className="nk-packed" style={{ left: `${11.5 + PACK_ORDER.indexOf(id) * 17.5}%` }}>
          <Sticker picture={noteWord(id).picture} />
        </span>
      ))}
      <BagFront />
    </div>
  );
}
