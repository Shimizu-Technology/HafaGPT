import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowRight, Play, RotateCcw, Search, Star, type LucideIcon } from 'lucide-react';
import { fitWord } from '../../lib/largeText';
import { CLOSE_UP, DAY_MOMENTS, DAY_NUMBERS, DAY_STARS, STAR_WORD, hasScene, type DayWord, type SceneId, type SceneMoment } from '../../data/day';
import { BrandMark } from '../BrandMark';
import { PronunciationButton } from '../PronunciationButton';
import { AboutWords, BackLink, CTA, QUIET, ROOT, ThemeButton } from './DayChrome';
import { Bloom, DayScene } from './DayScenes';
import { calmMotion, dayMemory } from './dayMemory';
import { SchoolNote } from './note/SchoolNote';
import { usePlayOnOpen } from './usePlayOnOpen';
import './day.css';

/** Play a word through the page's PronunciationButton, inside the same tap. */
function useVoice(): [RefObject<HTMLDivElement>, () => void] {
  const ref = useRef<HTMLDivElement>(null);
  const play = useCallback(() => {
    const button = ref.current?.querySelector('button');
    // A second tap on the same thing lets the word finish instead of cutting it off.
    if (button && button.getAttribute('aria-busy') !== 'true') button.click();
  }, []);
  return [ref, play];
}

/** A picture beside the words, for a child who can't read them yet. */
const SIGN = 'h-7 w-7 flex-none';

function nudge(stage: HTMLElement | null, name: string, kind: 'hop' | 'shake') {
  const target = stage?.querySelector(`[data-obj="${name}"]`);
  if (!target?.animate || calmMotion()) return;
  target.animate(
    kind === 'hop'
      ? [{ scale: '1' }, { scale: '1.16' }, { scale: '.97' }, { scale: '1' }]
      : [{ rotate: '0deg' }, { rotate: '-5deg' }, { rotate: '5deg' }, { rotate: '-3deg' }, { rotate: '0deg' }],
    { duration: kind === 'hop' ? 420 : 360, easing: 'ease-out' },
  );
}

/* Shared frame for the moment and the game ------------------------------- */

function Frame({ moment, back, backLabel, top, picture, children }: {
  moment: SceneMoment; back: string; backLabel: string; top: ReactNode; picture: ReactNode; children: ReactNode;
}) {
  return (
    // Bedtime is always dark, whatever the theme: nobody wants a white page in a dark room.
    <div className={moment.id === 'bedtime' ? 'dark min-h-full' : 'min-h-full'}>
      <main className="day flex min-h-screen flex-col bg-surface text-ink sm:min-h-[calc(100vh-3.5rem)] lg:grid lg:grid-cols-[minmax(0,1.45fr)_minmax(min(22rem,40%),1fr)] beside:!grid beside:!min-h-0 beside:!grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] beside:!grid-rows-[auto_auto_1fr]">
        {/* When the words beside it are taller, the ground goes on below the picture. Sideways on a phone these two boxes step aside, and the picture stands beside everything else. */}
        <div data-m={moment.id} className="day-earth beside:!contents">
        <div className="day-sky flex flex-col lg:min-h-[calc(100vh-3.5rem)] beside:!contents">
          <header className="flex items-center justify-between gap-3 px-3 pb-1 pt-[max(.75rem,env(safe-area-inset-top))] lg:px-6 beside:!col-start-2 beside:!pt-2">
            <BackLink to={back}>{backLabel}</BackLink>
            {moment.id !== 'bedtime' && <span className="sm:hidden short:!inline"><ThemeButton /></span>}
          </header>
          <div className="text-ink beside:!col-start-2">{top}</div>
          <div className="mt-auto beside:!sticky beside:!top-0 beside:!col-start-1 beside:!row-span-3 beside:!row-start-1 beside:!mt-0 beside:!self-start">{picture}</div>
        </div>
        </div>
        <div className="mx-auto w-full max-w-xl px-5 pb-12 pt-5 lg:px-10 lg:pt-28 beside:!col-start-2 beside:!px-4 beside:!pt-0">{children}</div>
      </main>
    </div>
  );
}

interface Spot { key: string; label: string; x: number; y: number; w: number; h: number }

const objectSpots = (moment: SceneMoment): Spot[] => moment.objects.map(({ key, english, box: [x, y, w, h] }) => ({ key, label: english, x, y, w, h }));
const STAR_NAMES = ['Far left star', 'Left star', 'Middle star', 'Right star', 'Far right star'];
const starSpots: Spot[] = DAY_STARS.map(({ x, y }, index) => ({ key: `star${index}`, label: STAR_NAMES[index], x: x - 24, y: y - 24, w: 48, h: 48 }));

function Picture({ moment, spots, ringed, found = [], dots = false, onTap, stage, lit, lampOff }: {
  moment: SceneMoment; spots: Spot[]; ringed?: string; found?: string[]; dots?: boolean;
  onTap?: (key: string) => void; stage: RefObject<HTMLDivElement>; lit?: number[]; lampOff?: boolean;
}) {
  const [vx, vy, vw, vh] = CLOSE_UP[moment.id];
  return (
    <div ref={stage} className="relative">
      <DayScene id={moment.id} closeUp lit={lit} lampOff={lampOff} />
      {spots.map(({ key, label, x, y, w, h }) => {
        const place = { left: `${((x - vx) / vw) * 100}%`, top: `${((y - vy) / vh) * 100}%`, width: `${(w / vw) * 100}%`, height: `${(h / vh) * 100}%` };
        const marks = (
          <>
            {ringed === key && <span className="day-spot-ring absolute -inset-1 rounded-[1.4rem]" aria-hidden="true" />}
            {dots && ringed !== key && <span className="day-spot-dot absolute -bottom-1 left-1/2 -ml-[5px] h-2.5 w-2.5 rounded-full bg-action" aria-hidden="true" />}
            {found.includes(key) && <span className="absolute -right-1 -top-2 rounded-full bg-surface p-0.5 shadow" aria-hidden="true"><BrandMark className="h-7 w-7" /></span>}
          </>
        );
        return onTap
          ? <button key={key} type="button" aria-label={found.includes(key) ? `${label}, found` : label} onClick={() => onTap(key)} className="no-press absolute rounded-[1.25rem]" style={place}>{marks}</button>
          : <span key={key} className="absolute" style={place}>{marks}</span>;
      })}
    </div>
  );
}

/** The phrase, coming from someone in the picture. */
const SPEAKER_X: Record<SceneId, string> = { morning: '34%', dinner: '45%', bedtime: '68%' };

function PhraseBubble({ moment }: { moment: SceneMoment }) {
  return (
    <div className="relative mx-4 mb-5 mt-2 beside:!mb-2 beside:!mt-0 beside:!px-0 beside:!py-1 rounded-3xl bg-surface px-5 py-4 text-ink lg:mx-10 lg:mb-6 lg:mt-4 lg:max-w-xl">
      <div className="flex items-center justify-between gap-3 bigtext:flex-wrap lg:flex-wrap">
        <div className="min-w-0">
          <h1 lang="ch" style={fitWord(moment.phrase.chamorro)} className="font-chamorro text-[2.125rem] bigtext:!text-[min(2.125rem,14vw,var(--fit))] font-semibold leading-tight tracking-tight upto-[359px]:text-2xl lg:text-5xl">{moment.phrase.chamorro}</h1>
          <p className="text-lg text-muted">{moment.phrase.english}</p>
        </div>
        <div className="day-sound day-sound--round"><PronunciationButton text={moment.phrase.chamorro} label="Hear it" /></div>
      </div>
      <svg viewBox="0 0 30 18" className="absolute top-full h-[18px] w-[30px] -translate-y-px fill-surface lg:hidden beside:!hidden" style={{ left: SPEAKER_X[moment.id] }} aria-hidden="true"><path d="M0 0 H30 Q16 4 12 18 Q12 6 0 0 Z" /></svg>
    </div>
  );
}

function DayMomentScreen({ moment }: { moment: SceneMoment }) {
  const stage = useRef<HTMLDivElement>(null);
  const [voice, playVoice] = useVoice();
  const [picked, setPicked] = useState<string>();
  const word = moment.objects.find(object => object.key === picked);

  const pick = (key: string) => {
    flushSync(() => setPicked(key));
    nudge(stage.current, key, 'hop');
    playVoice();
  };

  return (
    <Frame
      moment={moment}
      back="/"
      backLabel="The day"
      top={<PhraseBubble moment={moment} />}
      picture={<Picture moment={moment} spots={objectSpots(moment)} ringed={picked} dots onTap={pick} stage={stage} />}
    >
      <section aria-labelledby="day-picture-words">
        <h2 id="day-picture-words" className="sr-only">Words in the picture</h2>
        <div className="day-tray relative flex h-20 items-center gap-4 bigtext:h-auto bigtext:min-h-40 bigtext:flex-wrap" aria-live="polite">
          {word ? (
            <>
              <div ref={voice} className="day-sound day-sound--round"><PronunciationButton text={word.chamorro} label="Hear it again" /></div>
              <p className="min-w-0"><span lang="ch" className="block font-chamorro text-3xl font-semibold leading-tight">{word.chamorro}</span><span className="block text-lg text-muted">{word.english}</span></p>
            </>
          ) : (
            <p className="text-lg leading-snug"><span className="font-semibold">Tap the picture to hear a word.</span><span className="block text-base text-muted">Or tap a word for its meaning.</span></p>
          )}
        </div>
        <ul className="mt-3 grid grid-cols-2 gap-2 bigtext:grid-cols-1 lg:grid-cols-[repeat(auto-fit,minmax(min(100%,5.25rem),1fr))] xl:gap-3">
          {moment.objects.map(object => (
            <li key={object.key}>
              <button type="button" aria-pressed={picked === object.key} onClick={() => pick(object.key)} className={`min-h-12 w-full rounded-xl px-1 font-chamorro text-xl font-medium lg:text-lg ${picked === object.key ? 'bg-teal-100 text-teal-900 dark:bg-teal-900 dark:text-teal-100' : 'bg-surface-subtle text-ink'}`}>
                <span lang="ch" className="border-b-2 border-dotted border-coral-600">{object.chamorro}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <Link to={`${ROOT}/${moment.id}/play`} className={`${CTA} mt-5`}><Play className={SIGN} aria-hidden="true" /> {moment.playLabel}</Link>
      <p className="mt-2 text-center text-base text-muted">Free, no account. Nothing is saved.</p>
      <section className="mt-7" aria-labelledby="day-tip">
        <h2 id="day-tip" className="text-lg font-bold">Using it at home</h2>
        <p className="mt-1 text-base leading-relaxed text-muted">{moment.tip}</p>
      </section>
      <div className="mt-6 border-t border-cream-300 pt-5 dark:border-brown-700"><AboutWords /></div>
    </Frame>
  );
}

/* The game --------------------------------------------------------------- */

/** One word to hear, its meaning on request, and the flower that counts progress. */
function Prompt({ voice, word, heading, petals, meaning, onMeaning }: {
  voice: RefObject<HTMLDivElement>; word?: DayWord; heading: string; petals: number; meaning: boolean; onMeaning: () => void;
}) {
  return (
    <div className="mx-4 mb-4 mt-2 beside:!my-0 beside:!px-0 flex h-24 items-center gap-3 rounded-3xl bg-surface pl-4 pr-3 text-ink bigtext:h-auto bigtext:min-h-24 bigtext:flex-wrap bigtext:justify-between bigtext:py-3 lg:mx-10 lg:mt-4 lg:max-w-xl">
      {word && <div ref={voice} className="day-sound day-sound--round"><PronunciationButton text={word.chamorro} label="Hear the word" /></div>}
      <div className="min-w-0 flex-1 bigtext:order-last bigtext:basis-full">
        <h1 className={word ? 'sr-only' : 'text-[1.375rem] font-bold leading-tight'}>{heading}</h1>
        {word && (
          <button type="button" onClick={onMeaning} aria-expanded={meaning} className="block min-h-14 w-full rounded-xl text-left">
            <span lang="ch" className="inline-block border-b-2 border-dotted border-coral-600 whitespace-nowrap font-chamorro text-2xl font-semibold leading-tight upto-[359px]:text-lg lg:text-3xl">{word.chamorro}</span>
            <span className="block pt-0.5 text-base text-muted">{meaning ? word.english : 'Tap for meaning'}</span>
          </button>
        )}
      </div>
      <Bloom petals={petals} className="h-16 w-16 upto-[359px]:h-12 upto-[359px]:w-12 lg:hidden" />
    </div>
  );
}

function Done({ moment, onAgain }: { moment: SceneMoment; onAgain: () => void }) {
  const next = DAY_MOMENTS[(DAY_MOMENTS.indexOf(moment) + 1) % DAY_MOMENTS.length];
  const title = useRef<HTMLHeadingElement>(null);
  // The button that ended the game is gone; carry on from the result.
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  const rememberNext = () => { dayMemory.index = DAY_MOMENTS.indexOf(next); };
  return (
    <div>
      <Bloom petals={5} className="mx-auto mb-6 hidden h-44 w-44 lg:block" />
      {/* Tall enough that a quick second tap on the last button can't land on the next link. */}
      <div className="min-h-[7.25rem]">
        <h2 ref={title} tabIndex={-1} style={fitWord(moment.doneTitle)} className="text-3xl bigtext:text-[min(1.875rem,var(--fit))] font-bold tracking-tight">{moment.doneTitle}</h2>
        <p className="mt-2 text-lg leading-relaxed text-muted">{moment.doneText}</p>
      </div>
      <Link to={`${ROOT}/${next.id}`} onClick={rememberNext} className={`${CTA} mt-3`}>Next: {next.place.charAt(0).toLowerCase() + next.place.slice(1)} <ArrowRight className="h-5 w-5" aria-hidden="true" /></Link>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6">
        <button type="button" onClick={onAgain} className={QUIET}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Play again</button>
        <Link to="/" className={QUIET}>See the whole day</Link>
      </div>
      <div className="mt-6 border-t border-cream-300 pt-5 text-base leading-relaxed text-muted dark:border-brown-700">
        <p>Nothing from this game was saved.</p>
        <p className="mt-2">Want more? <Link to="/learn/greetings" className="font-semibold text-coral-700 underline underline-offset-4">The Greetings lesson</Link>, its quiz and the day’s other games are free, with no account. The <Link to="/learning" className="font-semibold text-coral-700 underline underline-offset-4">other lessons</Link> need a free one.</p>
      </div>
    </div>
  );
}

/** Button and status line under the picture. Both keep their size through every state. */
function Controls({ status, label, icon: Icon, ready, petals, onPress }: { status: ReactNode; label: string; icon: LucideIcon; ready: boolean; petals: number; onPress: () => void }) {
  return (
    <>
      <Bloom petals={petals} className="mx-auto mb-6 hidden h-44 w-44 lg:block" />
      <p className="flex min-h-14 items-center text-lg leading-snug bigtext:min-h-32 beside:!text-base" role="status">{status}</p>
      <button type="button" aria-disabled={!ready} onClick={() => { if (ready) onPress(); }} className={`mt-2 flex min-h-[3.25rem] w-full items-center justify-center gap-3 rounded-xl px-5 text-[1.0625rem] font-semibold ${ready ? 'bg-action text-on-action' : 'no-press bg-surface-subtle text-muted'}`}><Icon className={SIGN} aria-hidden="true" /> {label}</button>
    </>
  );
}

/** What the game has given so far. Every place is there from the start, so nothing moves. */
function Collected({ words, places }: { words: DayWord[]; places: number }) {
  return (
    <section aria-label="Words so far" className="mt-6 border-t border-cream-300 pt-4 dark:border-brown-700">
      <h2 className="text-base font-bold">{words.length} of {places} words</h2>
      <ol className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(8.75rem,40%)),1fr))] gap-2">
        {Array.from({ length: places }, (_, index) => {
          const word = words[index];
          return (
            <li key={index} className={`flex min-h-[4.25rem] flex-col justify-center rounded-xl px-4 ${word ? 'bg-teal-100 text-teal-900 dark:bg-teal-900 dark:text-teal-100' : 'border-2 border-dashed border-cream-300 dark:border-brown-700'}`}>
              {word && <><span lang="ch" className="font-chamorro text-xl font-semibold leading-tight">{word.chamorro}</span><span className="text-base leading-tight">{word.english}</span></>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const FIND_ORDER = [2, 0, 3, 1];

function FindGame({ moment, onAgain }: { moment: SceneMoment; onAgain: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const [voice, playVoice] = useVoice();
  const [round, setRound] = useState(0);
  const [found, setFound] = useState<string[]>([]);
  const [wrong, setWrong] = useState<string>();
  const [meaning, setMeaning] = useState(false);
  const target = moment.objects[FIND_ORDER[round]];
  const sayTogether = round === FIND_ORDER.length;
  const done = round > FIND_ORDER.length;
  const word: DayWord = target ?? moment.phrase;
  const right = Boolean(target && found.includes(target.key));
  const miss = moment.objects.find(object => object.key === wrong);
  usePlayOnOpen(playVoice);

  const tap = (key: string) => {
    if (!target || found.includes(key)) return;
    if (key === target.key) {
      flushSync(() => { setFound([...found, key]); setWrong(undefined); setMeaning(true); });
      nudge(stage.current, key, 'hop');
    } else {
      setWrong(key);
      nudge(stage.current, key, 'shake');
    }
    playVoice();
  };
  const next = () => {
    flushSync(() => { setRound(round + 1); setWrong(undefined); setMeaning(sayTogether || round + 1 >= FIND_ORDER.length); });
    if (!sayTogether) playVoice();
  };

  return (
    <Frame
      moment={moment}
      back={`${ROOT}/${moment.id}`}
      backLabel={moment.place}
      top={<Prompt voice={voice} word={word} heading={`Listen and find: ${moment.place}`} petals={done ? 5 : found.length} meaning={meaning} onMeaning={() => setMeaning(value => !value)} />}
      picture={<Picture moment={moment} spots={objectSpots(moment)} found={found} ringed={right ? target?.key : undefined} onTap={target ? tap : undefined} stage={stage} />}
    >
      {done ? <Done moment={moment} onAgain={onAgain} /> : (
        <>
          <Controls
            status={sayTogether ? 'Now say it together, out loud.' : right ? 'You found it.' : miss ? <span>That one is <span lang="ch" className="font-chamorro font-semibold">{miss.chamorro}</span>. Listen again.</span> : 'Listen, then find it in the picture. Tap the red button to hear it.'}
            label={sayTogether ? 'We said it' : right ? 'Next word' : 'Find it in the picture'}
            icon={sayTogether ? Star : right ? ArrowRight : Search}
            ready={sayTogether || right}
            petals={found.length}
            onPress={next}
          />
          <Collected words={found.map(key => moment.objects.find(object => object.key === key)!)} places={moment.objects.length} />
        </>
      )}
    </Frame>
  );
}

function StarGame({ moment, onAgain }: { moment: SceneMoment; onAgain: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const [voice, playVoice] = useVoice();
  const [lit, setLit] = useState<number[]>([]);
  const [saying, setSaying] = useState<number>();
  const [meaning, setMeaning] = useState(true);
  const [lampOff, setLampOff] = useState(false);
  const all = lit.length === DAY_STARS.length;
  const word = lampOff ? moment.phrase : saying === undefined ? STAR_WORD : DAY_NUMBERS[saying];
  usePlayOnOpen(playVoice);

  const tap = (key: string) => {
    const star = Number(key.replace('star', ''));
    const already = lit.indexOf(star);
    flushSync(() => {
      if (already < 0) setLit([...lit, star]);
      setSaying(already < 0 ? lit.length : already);
    });
    nudge(stage.current, key, 'hop');
    playVoice();
  };
  const lightsOut = () => {
    flushSync(() => { setLampOff(true); setMeaning(true); });
    playVoice();
  };

  return (
    <Frame
      moment={moment}
      back={`${ROOT}/${moment.id}`}
      backLabel={moment.place}
      top={<Prompt voice={voice} word={word} heading="Tap the stars to light them." petals={lit.length} meaning={meaning} onMeaning={() => setMeaning(value => !value)} />}
      picture={<Picture moment={moment} spots={starSpots} onTap={lampOff ? undefined : tap} stage={stage} lit={lit} lampOff={lampOff} />}
    >
      {lampOff ? <Done moment={moment} onAgain={onAgain} /> : (
        <>
          <Controls
            status={all ? 'Five stars. Time to sleep.' : lit.length ? 'Count along, out loud.' : 'Tap any star to light it. The voice counts with you.'}
            label={all ? 'Turn off the light' : 'Light all five stars'}
            icon={Star}
            ready={all}
            petals={lit.length}
            onPress={lightsOut}
          />
          <Collected words={DAY_NUMBERS.slice(0, lit.length)} places={DAY_STARS.length} />
        </>
      )}
    </Frame>
  );
}

function DayPlayScreen({ moment }: { moment: SceneMoment }) {
  const [game, setGame] = useState(0);
  const again = () => setGame(value => value + 1);
  return moment.id === 'bedtime'
    ? <StarGame key={game} moment={moment} onAgain={again} />
    : <FindGame key={`${moment.id}-${game}`} moment={moment} onAgain={again} />;
}

/**
 * Each part of the day and the game after it. School is the note that comes
 * home. Open to everyone; nothing here is stored.
 */
export function DayPage() {
  const { momentId, step } = useParams();

  const moment = DAY_MOMENTS.find(item => item.id === momentId);
  if (!moment) return <Navigate to="/" replace />;
  if (!hasScene(moment)) return <SchoolNote moment={moment} step={step} onLeave={() => { dayMemory.index = DAY_MOMENTS.indexOf(moment) + 1; }} />;
  if (step && step !== 'play') return <Navigate to="/" replace />;
  return step ? <DayPlayScreen moment={moment} /> : <DayMomentScreen key={moment.id} moment={moment} />;
}
