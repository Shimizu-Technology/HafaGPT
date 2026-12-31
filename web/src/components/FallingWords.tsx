import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, Check, Pause, Play } from 'lucide-react';
import { useGamePace } from '../hooks/useGamePace';
import { useGameRun } from '../hooks/useGameRun';
import { useGameWords } from '../hooks/useGameWords';
import { petalsFor } from '../lib/deckRatings';
import { CHOICES, FALL_WORDS, HEARTS, NO_FALL, dealWord, fall, fallStars, isOver, levelOf, speedOf } from '../lib/fallingWords';
import { frameDistance } from '../lib/gameRound';
import { minutes } from '../lib/picturePairs';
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
import { Hearts } from './games/Hearts';
import { WordSourceChoice } from './games/WordSourceChoice';

const DICTIONARY_WORDS = 50;
const any = () => true;

/** A Chamorro word and four meanings. With "Fast", the word falls, and has to be answered before it lands. */
export function FallingWords() {
  const pace = useGamePace();
  const falling = pace.challenge;
  const words = useGameWords({ first: 'greetings', count: DICTIONARY_WORDS, least: CHOICES, fits: any });
  const { source, topic } = words;
  const [stage, setStage] = useState<'setup' | 'playing' | 'complete'>('setup');
  const run = useGameRun({ playing: stage === 'playing', complete: stage === 'complete' });
  const [game, play] = useReducer(fall, NO_FALL);
  const [paused, setPaused] = useState(false);
  const seconds = useRef(0);
  const sky = useRef<HTMLDivElement>(null);
  const tile = useRef<HTMLDivElement>(null);
  const choices = useRef<HTMLDivElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const resume = useRef<HTMLButtonElement>(null);
  const fallen = useRef(0); // How far down the word is, from 0 to 100
  const landedAt = useRef(0);

  const { round, result, right, missed, score } = game;
  const level = levelOf(right);
  const over = isOver(game);
  const moving = stage === 'playing' && !paused && !run.guard.blocked;

  // The word falls outside React, which only hears that it landed.
  useEffect(() => {
    if (!moving || !falling || !round || result) return;
    let before: number | null = null;
    let frame = 0;
    let way = 0;
    const measure = () => { way = Math.max(0, (sky.current?.clientHeight ?? 0) - (tile.current?.offsetHeight ?? 0)); };
    const place = () => { if (tile.current) tile.current.style.transform = `translate(0, ${fallen.current * way / 100}px)`; };
    const observer = new ResizeObserver(() => { measure(); place(); });
    if (sky.current) observer.observe(sky.current);
    measure();
    const step = (now: number) => {
      fallen.current = Math.min(100, fallen.current + frameDistance(speedOf(level), before === null ? 0 : now - before));
      before = now;
      place();
      if (fallen.current >= 100) { landedAt.current = Date.now(); play('land'); } else frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [moving, falling, round, result, level]);

  useEffect(() => {
    if (!moving) return;
    const clock = setInterval(() => { if (!document.hidden) seconds.current += 1; }, 1000);
    return () => clearInterval(clock);
  }, [moving]);

  // Nobody can answer a falling word in another tab.
  useEffect(() => {
    if (stage !== 'playing' || !falling) return;
    const pause = () => { if (document.hidden) setPaused(true); };
    document.addEventListener('visibilitychange', pause);
    return () => document.removeEventListener('visibilitychange', pause);
  }, [stage, falling]);

  useEffect(() => { if (result) nextButton.current?.focus({ preventScroll: true }); }, [result]);
  useEffect(() => { if (paused) resume.current?.focus({ preventScroll: true }); }, [paused]);
  const toChoices = useCallback(() => requestAnimationFrame(() => (choices.current?.querySelector('button') ?? nextButton.current)?.focus({ preventScroll: true })), []);

  const start = async () => {
    if (words.waiting || !(await run.begin())) return;
    seconds.current = 0;
    fallen.current = 0;
    setPaused(false);
    play({ start: dealWord(words.words, NO_FALL) });
    setStage('playing');
  };

  const finish = () => {
    setStage('complete');
    run.finish({
      game_type: 'falling_words', mode: source, category_id: topic.id, category_title: words.title,
      score, moves: right, pairs: level, time_seconds: seconds.current, stars: fallStars(right),
    });
  };

  const next = () => {
    if (paused || Date.now() - landedAt.current < 400) return; // A tap meant for a choice, just as the word landed
    if (over) { finish(); return; }
    fallen.current = 0;
    play({ next: dealWord(words.words, game) });
    toChoices();
  };

  const togglePause = () => { if (paused) toChoices(); setPaused(!paused); };
  const said = right + missed.length;

  return (
    <GamePage guard={run.guard} startStatus={run.startStatus} stage={stage} fit={stage !== 'complete'}>
      <GamePageHeader title="Falling Words" subtitle={stage === 'setup' ? topic.name : stage === 'playing' ? `${right} of ${FALL_WORDS}` : 'Done'} icon={ArrowDown} maxWidthClassName={WIDE}
        trailing={stage !== 'playing' || over ? undefined : falling
          ? <button type="button" onClick={togglePause} aria-label={paused ? 'Resume game' : 'Pause game'} className="flex h-11 w-11 items-center justify-center rounded-full bg-surface">{paused ? <Play className="h-5 w-5" aria-hidden="true" /> : <Pause className="h-5 w-5" aria-hidden="true" />}</button>
          : <button type="button" onClick={finish} aria-label="Finish round" className="min-h-11 rounded-full bg-surface px-4 text-base font-semibold">Finish</button>}
        below={stage !== 'setup' && <LearnerProgress value={stage === 'complete' ? 100 : (right / FALL_WORDS) * 100} label="Game progress" />} />

      {stage === 'setup' && (
        <GameStart line={falling ? 'Choose the meaning before the word lands.' : 'Read the word. Choose what it means.'} art={<GameSpot to="/games/falling" />} topics={words.topics} topic={topic} onTopic={one => words.setTopicId(one.id)}
          note={[source === 'challenge' && 'dictionary', falling && 'fast'].filter(Boolean).join(', ') || undefined}
          more={<><WordSourceChoice words={words} /><GamePaceControl {...pace} fast="The words fall" /></>} waiting={words.waiting} run={run} onPlay={() => void start()} />
      )}

      {stage === 'playing' && round && (
        <main className={`fall-round mx-auto w-full px-4 ${WIDE}`}>
          <p role="status" className="sr-only">{result ? `${result === 'right' ? 'Right.' : result === 'landed' ? 'It landed.' : 'Not quite.'} ${round.word.chamorro} means ${round.word.english}.` : ''}</p>
          <div className="fall-scene relative flex min-w-0 flex-col overflow-hidden rounded-3xl bg-teal-100 dark:bg-teal-900/50">
            <div ref={sky} className={`relative flex min-h-0 flex-1 justify-center px-3 ${falling ? 'items-start' : 'items-center'}`}>
              <svg className="fall-sky" viewBox="0 0 400 240" preserveAspectRatio="xMidYMin" aria-hidden="true"><path d="M44 74 a18 18 0 0 1 32 -14 a24 24 0 0 1 44 6 a15 15 0 0 1 2 30 H52 a13 13 0 0 1 -8 -22 Z M284 44 a13 13 0 0 1 24 -10 a18 18 0 0 1 33 5 a11 11 0 0 1 1 22 H290 a10 10 0 0 1 -6 -17 Z" /></svg>
              <svg className="fall-shore" viewBox="0 0 400 14" preserveAspectRatio="none" aria-hidden="true"><path d="M0 6 Q100 -2 200 5 T400 3 V14 H0 Z" /></svg>
              <div ref={tile} key={said - (result ? 1 : 0)} className="fall-word relative min-w-0 max-w-full rounded-2xl border-2 border-brown-900 bg-white px-5 py-3 text-center text-brown-950 dark:border-cream-100 dark:bg-brown-900 dark:text-cream-100">
                <h2 id="falling-word" lang="ch" className={`break-words font-chamorro font-semibold leading-tight ${round.word.chamorro.length > 14 ? 'text-2xl lg:text-4xl' : 'text-3xl lg:text-5xl'} bigtext:!text-[min(1.5rem,9vw)]`}>{round.word.chamorro}</h2>
              </div>
            </div>
            <div className="fall-ground flex min-h-14 flex-none items-center justify-between gap-3 px-4 py-2 text-brown-950 dark:text-cream-100">
              <p aria-hidden={Boolean(result)} className="min-w-0 text-base font-semibold leading-snug">
                {result === 'right' ? 'Bunitu!' : result ? `${result === 'landed' ? 'It landed.' : 'Not quite.'} See the check.` : said === 0 ? 'Choose what it means' : ''}
              </p>
              <Hearts left={HEARTS - missed.length} of={HEARTS} />
            </div>
            {paused && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-teal-100 dark:bg-teal-950">
                <p className="text-2xl font-bold">Paused</p>
                <Button ref={resume} size="large" onClick={togglePause}>Resume</Button>
              </div>
            )}
          </div>
          <div ref={choices} role="group" aria-label={`What does ${round.word.chamorro} mean?`} className="fall-choices">
            {round.options.map(option => {
              const isRight = result && option === round.word.english;
              return (
                <button key={`${round.at} ${option}`} type="button" aria-disabled={Boolean(result) || paused} onClick={() => { if (!paused) play({ pick: option }); }}
                  className={`flex min-h-[3.25rem] w-full min-w-0 items-center justify-between gap-3 rounded-2xl border-2 px-4 py-2 text-left font-semibold leading-snug short:min-h-11 short:py-1 ${option.length > 60 ? 'text-base' : 'text-lg'} ${isRight ? 'border-emerald-600 bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-950' : option === game.picked ? 'border-dashed border-brown-500 bg-surface' : `border-cream-300 bg-surface dark:border-brown-700 ${result ? 'text-muted' : ''}`}`}>
                  <span className="min-w-0 break-words">{option}</span>
                  <span className="flex h-7 w-7 flex-none items-center justify-center">{isRight && <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-700 text-white"><Check className="h-5 w-5" strokeWidth={3} aria-hidden="true" /></span>}</span>
                </button>
              );
            })}
          </div>
          <div className="fall-next min-h-14 short:min-h-12">
            {/* A key still held from choosing must not skip the answer. */}
{result && <Button ref={nextButton} size="large" onKeyDown={event => { if (event.repeat) event.preventDefault(); }} onClick={next} className="min-h-14 w-full text-lg short:min-h-12">{over ? 'Finish' : 'Next word'} <ArrowRight className="h-6 w-6" aria-hidden="true" /></Button>}
          </div>
        </main>
      )}

      {stage === 'complete' && (
        <GameEnd title={right >= FALL_WORDS ? `You got all ${FALL_WORDS} words` : said ? `${right} of ${said} right` : 'Round finished'} detail={`${score} points, level ${level}, ${minutes(seconds.current)}`}
          petals={petalsFor(right, said)} words={missed} run={run} onAgain={() => void start()}>
          <button type="button" disabled={run.unresolved} onClick={() => setStage('setup')} className={secondAction}>Choose other words</button>
        </GameEnd>
      )}
      {run.limitReached && <UpgradePrompt feature="game" onClose={run.closeLimit} />}
    </GamePage>
  );
}
