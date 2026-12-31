import { useState } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, Play } from 'lucide-react';
import { BrandMark } from '../../BrandMark';
import { PronunciationButton } from '../../PronunciationButton';
import { Pencil, Sticker } from './NoteArt';
import { AboutNote, NoteHeader } from './NoteChrome';
import {
  NOTE_BODY, NOTE_GREETING, NOTE_LIST, NOTE_THANKS, NOTE_WORDS, noteWord,
  type NoteLine, type NoteWordId,
} from './noteContent';
import { useWordSound } from './useWordSound';

interface NoteHomeProps {
  opened: readonly NoteWordId[];
  onOpen: (id: NoteWordId) => void;
  packLink: string;
}

/** A school note on the fridge. Open every word and the note reads clearly. */
export function NoteHome({ opened, onOpen, packLink }: NoteHomeProps) {
  const [activeId, setActiveId] = useState<NoteWordId | null>(null);
  const [hidden, setHidden] = useState(false);
  const { soundRef, play } = useWordSound();
  const clear = opened.length === NOTE_WORDS.length;
  const active = activeId ? noteWord(activeId) : null;

  const openWord = (id: NoteWordId) => {
    flushSync(() => { setActiveId(id); onOpen(id); });
    play();
  };

  const line = ({ wordId, before, tail = '', after }: NoteLine) => {
    const word = noteWord(wordId);
    const isOpen = opened.includes(wordId);
    return (
      <>
        <span className="nk-line-text">
          {before}
          <span className="whitespace-nowrap">
            <button
              type="button"
              className="nk-word selectable"
              data-open={isOpen || undefined}
              data-active={activeId === wordId || undefined}
              aria-label={isOpen ? `${word.chamorro}, ${word.english}. Hear it again` : `${word.chamorro}. Hear it and see its meaning`}
              onClick={() => openWord(wordId)}
            >
              <span lang="ch" className="nk-word-ch font-chamorro">{word.chamorro}</span>
              {/* Always laid out, so a meaning never pushes the words around it. */}
              <span className="nk-word-en"><span>{word.english}</span></span>
            </button>
            {tail}
          </span>
          {after}
        </span>
        <span className="nk-spot" data-open={isOpen || undefined}>{isOpen && <Sticker picture={word.picture} />}</span>
      </>
    );
  };

  return (
    <div className="nk">
      <div className="nk-room">
        <div className="nk-fridge" aria-hidden="true"><i className="nk-seam" /><i className="nk-handle nk-handle-top" /><i className="nk-handle nk-handle-door" /></div>
        <NoteHeader back="/" label="The day" />

        <div className="nk-title">
          <h1>{clear ? 'Now you can read the whole note.' : 'Can you read the whole note?'}</h1>
          <p>It came home from school today.<span className="nk-title-tap"> Tap an underlined word to hear it.</span></p>
        </div>

        <main className="nk-door">
          <article className="nk-paper" aria-label="Sample school note" data-clear={clear || undefined} data-hidden={hidden || undefined}>
            <span className="nk-magnet" aria-hidden="true"><BrandMark className="h-14 w-14" /></span>
            <div className="nk-paper-head">
              <p>Friday lunch</p>
              <span className="nk-stamp">Made-up note</span>
            </div>
            <div className="nk-line">{line(NOTE_GREETING)}</div>
            <p className="nk-body">{NOTE_BODY}</p>
            <ul>
              {NOTE_LIST.map(item => <li key={item.wordId} className="nk-line">{line(item)}</li>)}
            </ul>
            <div className="nk-line">{line(NOTE_THANKS)}</div>
            <div className="nk-paper-foot">
              <p>Room 4</p>
              {clear && (
                <button type="button" className="nk-toggle" aria-pressed={hidden} onClick={() => setHidden(value => !value)}>
                  {hidden ? <Eye className="h-5 w-5" aria-hidden="true" /> : <EyeOff className="h-5 w-5" aria-hidden="true" />}
                  {hidden ? 'Show meanings' : 'Hide meanings'}
                </button>
              )}
            </div>
          </article>
        </main>

        <AboutNote className="nk-home-honest" />

        <section className="nk-slip" aria-label="The word you tapped">
          <p className="sr-only" aria-live="polite">
            {active && `${active.chamorro} means ${active.english}. ${clear ? 'Every word is open. You can read the whole note.' : `${opened.length} of ${NOTE_WORDS.length} words open.`}`}
          </p>
          <div className="nk-slip-art">
            {active ? <Sticker key={active.id} picture={active.picture} className="nk-pop" /> : <Pencil />}
          </div>
          <div className="nk-slip-word">
            {active ? (
              <>
                <p lang="ch" className="nk-slip-ch font-chamorro" data-long={active.chamorro.length > 11 || undefined}>{active.chamorro}</p>
                <p className="nk-slip-en">{active.english}</p>
              </>
            ) : (
              <p className="nk-slip-prompt">Tap an underlined word to hear it and see what it means.</p>
            )}
          </div>
          <div className="nk-sound nk-slip-sound" ref={soundRef}>
            {active && <PronunciationButton text={active.soundKey} label="Hear it" />}
          </div>
          <div className="nk-slip-next">
            {clear ? (
              <Link to={packLink} className="nk-primary"><Play className="h-7 w-7 flex-none" aria-hidden="true" /> Pack the bag for Friday</Link>
            ) : (
              <p className="nk-count">
                <span aria-hidden="true" className="nk-ticks">{NOTE_WORDS.map((word, index) => <i key={word.id} data-on={index < opened.length || undefined} />)}</span>
                {opened.length} of {NOTE_WORDS.length} words open
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
