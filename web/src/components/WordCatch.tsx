import { useEffect, useReducer, useRef, useState } from 'react';
import { ArrowRight, Check, MousePointerClick, X } from 'lucide-react';
import { useGamePace } from '../hooks/useGamePace';
import { useGamePause } from '../hooks/useGamePause';
import { useGameRun } from '../hooks/useGameRun';
import { useGameWords } from '../hooks/useGameWords';
import { petalsFor } from '../lib/deckRatings';
import { frameDistance } from '../lib/gameRound';
import { minutes } from '../lib/picturePairs';
import { CATCH_SECONDS, HEARTS, NO_CATCH, catchStars, catchWords, dealPair, isOver, waitAt, type CatchPair } from '../lib/wordCatch';
import { sentence } from '../lib/sentence';
import { Button } from './Button';
import { LearnerProgress } from './LearnerProgress';
import { WIDE } from './LearnerPage';
import { secondAction } from './study/DeckFinished';
import { UpgradePrompt } from './UpgradePrompt';
import { GameEnd } from './games/GameEnd';
import { GamePage, GamePageHeader } from './games/GamePage';
import { GamePaceControl } from './games/GamePaceControl';
import { GameSpot } from './games/GameSpot';
import { GameStart } from './games/GameStart';
import { FinishRoundButton, PauseButton, WordScene } from './games/WordScene';
import { WordSourceChoice } from './games/WordSourceChoice';

const DICTIONARY_WORDS = 50;
const any = () => true;
const at = (from: number, to: number, part: number) => from + (to - from) * part;

function PairWords({ pair, answered }: { pair: CatchPair; answered?: boolean }) {
  const wrong = answered && !pair.matches;
  return (
    <>
      <span lang="ch" className="block break-words font-chamorro text-2xl font-semibold leading-tight bigtext:text-[min(1.5rem,9vw)] lg:text-4xl">{pair.word.chamorro}</span>
      <span className={`mt-1 block break-words leading-snug ${pair.shown.length > 60 ? 'text-sm' : 'text-base lg:text-xl'} ${wrong ? 'line-through' : ''}`}>= {pair.shown}</span>
      {wrong && <span className="mt-1 block break-words text-base font-semibold leading-snug lg:text-xl">It means {pair.word.english}</span>}
    </>
  );
}

/** A word and a meaning: do they match? With "Fast", the pairs fly past for a minute, and only the matching ones are to be tapped. */
export function WordCatch() {
  const pace = useGamePace();
  const flying = pace.challenge;
  const words = useGameWords({ first: 'greetings', count: DICTIONARY_WORDS, least: 4, fits: any });
  const { source, topic } = words;
  const [stage, setStage] = useState<'setup' | 'playing' | 'complete'>('setup');
  const run = useGameRun({ playing: stage === 'playing', complete: stage === 'complete' });
  const [game, play] = useReducer(catchWords, NO_CATCH);
  const [paused, setPaused] = useGamePause(stage === 'playing' && flying && !run.guard.blocked);
  const [seconds, setSeconds] = useState(0);
  const lastId = useRef(0);
  const flown = useRef(new Map<number, number>()); // How much of its way each pair has gone, from 0 to 1
  const layers = useRef(new Map<number, HTMLDivElement>());
  const sky = useRef<HTMLDivElement>(null);
  const yes = useRef<HTMLButtonElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);

  const { pairs, answered, caught, wrong, passed, refused, best, score, missed } = game;
  const over = isOver(game);
  const moving = stage === 'playing' && !paused && !run.guard.blocked && !over;
  const pair = flying ? undefined : answered?.pair ?? pairs[0];

  const add = useRef(() => {});
  add.current = () => {
    const dealt = dealPair(words.words, lastId.current + 1, seconds, pairs[pairs.length - 1]?.word ?? answered?.pair.word);
    if (dealt) { lastId.current += 1; play({ add: dealt }); }
  };

  useEffect(() => {
    if (!moving) return;
    const clock = setInterval(() => { if (!document.hidden) setSeconds(second => second + 1); }, 1000);
    return () => clearInterval(clock);
  }, [moving]);

  // Fast: a pair comes in now and then, sooner as the minute goes on.
  const second = useRef(0);
  second.current = seconds;
  useEffect(() => {
    if (!moving || !flying) return;
    let timer = setTimeout(function comeIn() {
      add.current();
      timer = setTimeout(comeIn, waitAt(second.current));
    }, 500);
    return () => clearTimeout(timer);
  }, [moving, flying]);

  // Relaxed: always one pair to look at. A deal can fail, so it's tried until there is one.
  const waiting = moving && !flying && !pair;
  useEffect(() => {
    if (!waiting) return;
    add.current();
    const retry = setInterval(() => add.current(), 50);
    return () => clearInterval(retry);
  }, [waiting]);

  // The pairs fly outside React, which only hears which ones are gone.
  const inSky = useRef(pairs);
  inSky.current = pairs;
  useEffect(() => {
    if (!moving || !flying) return;
    let before: number | null = null;
    let frame = requestAnimationFrame(function step(now) {
      const passedBy = before === null ? 0 : now - before;
      before = now;
      const gone: number[] = [];
      for (const { id, from, to, speed } of inSky.current) {
        const part = (flown.current.get(id) ?? 0) + frameDistance(speed, passedBy);
        flown.current.set(id, part);
        const layer = layers.current.get(id);
        if (layer) layer.style.transform = `translate(${at(from[0], to[0], part)}%, ${at(from[1], to[1], part)}%)`;
        if (part >= 1) gone.push(id);
      }
      if (gone.length) { gone.forEach(id => flown.current.delete(id)); play({ gone }); }
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [moving, flying]);

  const finish = () => {
    setStage('complete');
    run.finish({
      game_type: 'word_catch', mode: source, category_id: topic.id, category_title: words.title,
      score, moves: caught, pairs: best, time_seconds: seconds, stars: catchStars(caught), missed,
    });
  };
  // A fast round ends by itself: at the minute, or with the last heart.
  const end = useRef(finish);
  end.current = finish;
  const ended = stage === 'playing' && flying && (over || seconds >= CATCH_SECONDS);
  useEffect(() => { if (ended) end.current(); }, [ended]);

  useEffect(() => { if (answered && !flying) nextButton.current?.focus({ preventScroll: true }); }, [answered, flying]);

  const start = async () => {
    if (words.waiting || !(await run.begin())) return;
    words.hold();
    flown.current.clear();
    setSeconds(0);
    setPaused(false);
    play('start');
    setStage('playing');
  };
  const next = () => {
    if (over) { finish(); return; }
    play('next');
    requestAnimationFrame(() => yes.current?.focus({ preventScroll: true }));
  };
  const togglePause = () => { if (paused) requestAnimationFrame(() => sky.current?.focus({ preventScroll: true })); setPaused(!paused); };

  const left = Math.max(0, CATCH_SECONDS - seconds);
  const seen = caught + wrong + passed + refused;
  const said = !answered ? '' : `${answered.right ? 'Right.' : 'Not quite.'} ${sentence(`${answered.pair.word.chamorro} means ${answered.pair.word.english}`)}`;
  const answer = (take: boolean) => { if (pair && !answered) play(take ? { take: pair.id, stays: true } : { refuse: pair.id }); };

  return (
    <GamePage guard={run.guard} startStatus={run.startStatus} stage={stage} fit={stage !== 'complete'}>
      <GamePageHeader title="Word Catch" subtitle={stage === 'setup' ? topic.name : stage === 'complete' ? 'Done' : flying ? `${left} seconds left` : `${caught} caught`} icon={MousePointerClick} maxWidthClassName={WIDE}
        trailing={stage !== 'playing' || over ? undefined : flying ? <PauseButton paused={paused} onToggle={togglePause} /> : <FinishRoundButton onFinish={finish} />}
        below={(stage === 'complete' || (stage === 'playing' && flying)) && <LearnerProgress value={stage === 'complete' ? 100 : (seconds / CATCH_SECONDS) * 100} label="Game progress" />} />

      {stage === 'setup' && (
        <GameStart line={flying ? 'Tap the pairs that match. Let the others go.' : 'Do the word and the meaning match?'} art={<GameSpot to="/games/catch" />} topics={words.topics} topic={topic} onTopic={one => words.setTopicId(one.id)}
          note={`${source === 'challenge' ? 'dictionary, ' : ''}${flying ? 'fast' : 'relaxed'}`}
          more={<><WordSourceChoice words={words} /><GamePaceControl {...pace} fast="The pairs fly past" rule="Three hearts. A wrong match costs one." /></>} waiting={words.waiting} run={run} onPlay={() => void start()} />
      )}

      {stage === 'playing' && (
        <main className={`fall-round mx-auto w-full px-4 ${flying ? 'fall-round--open' : 'fall-round--card'} ${WIDE}`}>
          <p role="status" className="sr-only">{said}</p>
          <WordScene sky={sky} className="items-center" hearts={HEARTS - wrong} of={HEARTS} paused={paused} onResume={togglePause}
            line={!answered ? (seen ? '' : flying ? 'Tap the pairs that match' : 'Do they match?') : answered.right ? 'Bunitu!' : flying ? `${answered.pair.word.chamorro} means ${answered.pair.word.english}` : 'Not quite.'}>
            {flying ? pairs.map(one => (
              // As large as the sky, so that its place is a part of the sky at any size.
              <div key={one.id} ref={layer => { if (layer) layers.current.set(one.id, layer); else layers.current.delete(one.id); }} className="pointer-events-none absolute inset-0" style={{ transform: `translate(${one.from[0]}%, ${one.from[1]}%)` }}>
                <button type="button" disabled={paused} onClick={() => { play({ take: one.id, stays: false }); sky.current?.focus({ preventScroll: true }); }} className="word-card pointer-events-auto w-max -translate-x-1/2 -translate-y-1/2 lg:!max-w-md"><PairWords pair={one} /></button>
              </div>
            )) : pair && <div key={pair.id} className="word-card"><PairWords pair={pair} answered={Boolean(answered)} /></div>}
          </WordScene>
          {!flying && (
            <>
              <div role="group" aria-label={pair ? `${pair.word.chamorro} = ${pair.shown}` : 'Answers'} className="fall-choices grid-cols-2">
                {[true, false].map(take => {
                  const Sign = take ? Check : X, isRight = answered && answered.pair.matches === take;
                  return (
                    <button key={String(take)} ref={take ? yes : undefined} type="button" aria-disabled={Boolean(answered) || !pair} onClick={() => answer(take)}
                      className={`flex min-h-16 min-w-0 items-center justify-center gap-2 rounded-2xl border-2 px-2 text-lg font-semibold leading-tight bigtext:flex-col bigtext:py-2 short:min-h-14 ${isRight ? 'border-emerald-600 bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-950' : answered && !answered.right ? 'border-dashed border-brown-500 bg-surface' : `border-cream-300 bg-surface dark:border-brown-700 ${answered ? 'text-muted' : ''}`}`}>
                      <Sign className="h-6 w-6 flex-none" strokeWidth={3} aria-hidden="true" /> {take ? 'Match' : 'Not a match'}
                    </button>
                  );
                })}
              </div>
              <div className="fall-next min-h-14 short:min-h-12">
                {/* A key still held from choosing must not skip the answer. */}
                {answered && <Button ref={nextButton} size="large" onKeyDown={event => { if (event.repeat) event.preventDefault(); }} onClick={next} className="min-h-14 w-full text-lg short:min-h-12">{over ? 'Finish' : 'Next pair'} <ArrowRight className="h-6 w-6" aria-hidden="true" /></Button>}
              </div>
            </>
          )}
        </main>
      )}

      {stage === 'complete' && (
        <GameEnd title={`${caught} ${caught === 1 ? 'word' : 'words'} caught`} detail={`${score.toLocaleString()} points, ${best > 1 ? `${best} in a row at best, ` : ''}${minutes(seconds)}`} petals={petalsFor(caught + refused, seen)} words={missed} run={run} onAgain={() => void start()}>
          <button type="button" disabled={run.unresolved} onClick={() => { words.release(); setStage('setup'); }} className={secondAction}>Choose other words</button>
        </GameEnd>
      )}
      {run.limitReached && <UpgradePrompt feature="game" onClose={run.closeLimit} />}
    </GamePage>
  );
}
