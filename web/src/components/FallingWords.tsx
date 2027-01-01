import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, Check } from 'lucide-react';
import { useGamePace } from '../hooks/useGamePace';
import { useGamePause } from '../hooks/useGamePause';
import { useGameRun } from '../hooks/useGameRun';
import { useGameWords } from '../hooks/useGameWords';
import { petalsFor } from '../lib/deckRatings';
import { CHOICES, FALL_WORDS, HEARTS, NO_FALL, dealWord, fall, fallStars, isOver, levelOf, speedOf } from '../lib/fallingWords';
import { frameDistance } from '../lib/gameRound';
import { minutes } from '../lib/picturePairs';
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

/** A Chamorro word and four meanings. With "Fast", the word falls, and has to be answered before it lands. */
export function FallingWords() {
  const pace = useGamePace();
  const falling = pace.challenge;
  const words = useGameWords({ first: 'greetings', count: DICTIONARY_WORDS, least: CHOICES, fits: any });
  const { source, topic } = words;
  const [stage, setStage] = useState<'setup' | 'playing' | 'complete'>('setup');
  const run = useGameRun({ playing: stage === 'playing', complete: stage === 'complete' });
  const [game, play] = useReducer(fall, NO_FALL);
  const [paused, setPaused] = useGamePause(stage === 'playing' && falling && !run.guard.blocked);
  const seconds = useRef(0);
  const sky = useRef<HTMLDivElement>(null);
  const tile = useRef<HTMLDivElement>(null);
  const choices = useRef<HTMLDivElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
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

  useEffect(() => { if (result) nextButton.current?.focus({ preventScroll: true }); }, [result]);
  const toChoices = useCallback(() => requestAnimationFrame(() => (choices.current?.querySelector('button') ?? nextButton.current)?.focus({ preventScroll: true })), []);

  const start = async () => {
    if (words.waiting || !(await run.begin())) return;
    words.hold();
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
      score, moves: right, pairs: level, time_seconds: seconds.current, stars: fallStars(right), missed,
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
      <GamePageHeader title="Falling Words" subtitle={stage === 'setup' ? topic.name : stage === 'playing' ? `${right} right, goal ${FALL_WORDS}` : 'Done'} icon={ArrowDown} maxWidthClassName={WIDE}
        trailing={stage !== 'playing' || over ? undefined : falling
          ? <PauseButton paused={paused} onToggle={togglePause} />
          : <FinishRoundButton onFinish={finish} />}
        below={stage !== 'setup' && <LearnerProgress value={stage === 'complete' ? 100 : (right / FALL_WORDS) * 100} label="Game progress" />} />

      {stage === 'setup' && (
        <GameStart line={falling ? 'Choose the meaning before the word lands.' : 'Read the word. Choose what it means.'} art={<GameSpot to="/games/falling" />} topics={words.topics} topic={topic} onTopic={one => words.setTopicId(one.id)}
          note={`${source === 'challenge' ? 'dictionary, ' : ''}${falling ? 'fast' : 'relaxed'}`}
          more={<><WordSourceChoice words={words} /><GamePaceControl {...pace} fast="The words fall" /></>} waiting={words.waiting} run={run} onPlay={() => void start()} />
      )}

      {stage === 'playing' && round && (
        <main className={`fall-round mx-auto w-full px-4 ${WIDE}`}>
          <p role="status" className="sr-only">{result ? `${result === 'right' ? 'Right.' : result === 'landed' ? 'It landed.' : 'Not quite.'} ${sentence(`${round.word.chamorro} means ${round.word.english}`)}` : ''}</p>
          <WordScene sky={sky} className={falling ? 'items-start' : 'items-center'} hearts={HEARTS - missed.length} of={HEARTS} paused={paused} onResume={togglePause}
            line={result === 'right' ? 'Bunitu!' : result ? `${result === 'landed' ? 'It landed.' : 'Not quite.'} See the check.` : said === 0 ? 'Choose what it means' : ''}>
            <div ref={tile} key={said - (result ? 1 : 0)} className="word-card">
              <h2 lang="ch" className={`break-words font-chamorro font-semibold leading-tight bigtext:!text-[min(1.5rem,9vw)] ${round.word.chamorro.length > 14 ? 'text-2xl lg:text-4xl' : 'text-3xl lg:text-5xl'}`}>{round.word.chamorro}</h2>
            </div>
          </WordScene>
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
        <GameEnd title={right >= FALL_WORDS ? `You got all ${FALL_WORDS} words` : said ? `${right} of ${said} right` : 'Round finished'} detail={`${score.toLocaleString()} points, up to level ${level}, ${minutes(seconds.current)}`}
          petals={petalsFor(right, said)} words={missed} run={run} onAgain={() => void start()}>
          <button type="button" disabled={run.unresolved} onClick={() => { words.release(); setStage('setup'); }} className={secondAction}>Choose other words</button>
        </GameEnd>
      )}
      {run.limitReached && <UpgradePrompt feature="game" onClose={run.closeLimit} />}
    </GamePage>
  );
}
