import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { PronunciationButton } from '../../PronunciationButton';
import { Sticker } from './NoteArt';
import { QUIET, ROOT } from '../DayChrome';
import { AboutNote, NoteHeader } from './NoteChrome';
import { NOTE_WORDS, PACK_ORDER } from './noteContent';
import { PackedBag } from './NotePack';

/** The end of the free path: the same six words, each with a moment to use it. */
export function NoteReady({ noteLink, onReadAgain, onLeave }: { noteLink: string; onReadAgain: () => void; onLeave: () => void }) {
  return (
    <div className="nk">
      <div className="nk-ready-hero">
        <NoteHeader back={noteLink} label="The note" />
        <div className="nk-ready-top">
          <div>
            <h1>Ready for Friday</h1>
            <p>The note asked for four things in Chamorro, and you found them all. Now read it once more with no help.</p>
            <Link to={noteLink} onClick={onReadAgain} className="nk-primary nk-primary-cream">Read the note again <ArrowRight className="h-5 w-5" aria-hidden="true" /></Link>
          </div>
          <PackedBag packed={PACK_ORDER} />
        </div>
      </div>
      <main className="nk-below">
        <section aria-labelledby="six-words-heading">
          <h2 id="six-words-heading">Six words for this week</h2>
          <ul className="nk-six">
            {NOTE_WORDS.map(word => (
              <li key={word.id}>
                <Sticker picture={word.picture} />
                <div className="min-w-0 flex-1">
                  <p lang="ch" className="nk-six-ch font-chamorro">{word.chamorro}</p>
                  <p className="nk-six-en">{word.english}</p>
                  <p className="nk-six-when">{word.whenToSay}</p>
                </div>
                <div className="nk-sound"><PronunciationButton text={word.soundKey} label="Hear it" /></div>
              </li>
            ))}
          </ul>
          <AboutNote className="mt-6" />
        </section>
        <div className="nk-next">
          <Link to={`${ROOT}/dinner`} onClick={onLeave} className="nk-primary">Next: dinner outside <ArrowRight className="h-5 w-5" aria-hidden="true" /></Link>
          <Link to={ROOT} onClick={onLeave} className={QUIET}>See the whole day</Link>
          <p>Nothing you did here was saved.</p>
        </div>
      </main>
    </div>
  );
}
