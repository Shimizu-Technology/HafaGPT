import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ArrowRight, Puzzle } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useGameRun } from '../hooks/useGameRun';
import { useGameWords, type PlayWord } from '../hooks/useGameWords';
import { useWordPrompt } from '../hooks/useWordPrompt';
import { withoutClashes } from '../lib/cardMeanings';
import { readLearningGameContext } from '../lib/lessonPractice';
import { shuffle } from '../lib/listenRounds';
import { NEW_BOARD, minutes, secondsSince, pairsScore, pairsStars, turnCard } from '../lib/picturePairs';
import { BrandMark } from './BrandMark';
import { Button } from './Button';
import { LearnerProgress } from './LearnerProgress';
import { WIDE } from './LearnerPage';
import { secondAction } from './study/DeckFinished';
import { UpgradePrompt } from './UpgradePrompt';
import { GameEnd } from './games/GameEnd';
import { GamePage, GamePageHeader } from './games/GamePage';
import { GameSpot } from './games/GameSpot';
import { Choice, GameStart } from './games/GameStart';
import { STEADY, WordPanel } from './games/WordPanel';
import { WordSourceChoice } from './games/WordSourceChoice';

const LEVELS = { easy: { pairs: 4, across: 2 }, medium: { pairs: 6, across: 3 }, hard: { pairs: 8, across: 3 } } as const;
type Level = keyof typeof LEVELS;
interface Tile { word: PlayWord; side: 'chamorro' | 'english' }

const DICTIONARY_WORDS = 60; // More than a game needs, because cards that share a meaning are left out
const any = () => true;

/** Two pairs that share a meaning would each be a right match for the other, so only one of them is dealt. */
const apart = (words: PlayWord[], pairs: number) =>
  withoutClashes(words.map(word => ({ front: word.chamorro, back: word.english, also_means: word.also_means, word })), pairs).map(card => card.word);
/** A topic is enough when its words make the smallest game. */
const usable = (words: PlayWord[]) => apart(words, LEVELS.easy.pairs).length;

/** Cards face down: for every word one in Chamorro and one with its meaning. */
export function MemoryMatch() {
  const lesson = readLearningGameContext(useLocation().search);
  const words = useGameWords({ first: lesson?.categoryId ?? 'greetings', count: DICTIONARY_WORDS, least: LEVELS.easy.pairs, fits: any, usable });
  const { source, topic } = words;
  const [level, setLevel] = useState<Level>('easy');
  const { pairs, across } = LEVELS[level];
  const sound = useWordPrompt();
  const { say, sayRecorded, stop, openPlayer } = sound;
  const [stage, setStage] = useState<'setup' | 'playing' | 'complete'>('setup');
  const [{ up, found, turns }, turn] = useReducer(turnCard, NEW_BOARD);
  const allFound = stage === 'playing' && found.length === pairs;
  const run = useGameRun({ playing: stage === 'playing' && !allFound, complete: stage === 'complete' || allFound });
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [shown, setShown] = useState<Tile | null>(null);
  const [seconds, setSeconds] = useState(0);
  const startedAt = useRef(0);
  const finishButton = useRef<HTMLButtonElement>(null);

  const enough = useMemo(() => apart(words.words, LEVELS.hard.pairs).length >= pairs, [words.words, pairs]);
  const waiting = words.waiting || (enough ? '' : 'This topic has too few words for this many pairs.');
  const cards = useMemo(() => tiles.map(tile => tile.word), [tiles]);

  const saveBoard = useRef<(took: number) => void>(() => {});
  useEffect(() => {
    if (!allFound) return;
    const took = secondsSince(startedAt.current);
    setSeconds(took);
    saveBoard.current(took); // Here and not at Finish, so a board that is done counts for whoever leaves now
    finishButton.current?.focus({ preventScroll: true });
  }, [allFound]);

  const start = async () => {
    if (waiting || !(await run.begin())) return;
    words.hold();
    const dealt = apart(shuffle(words.words), pairs);
    setTiles(shuffle(dealt.flatMap(word => [{ word, side: 'chamorro' }, { word, side: 'english' }] satisfies Tile[])));
    turn('new');
    setShown(null);
    setSeconds(0);
    startedAt.current = Date.now();
    setStage('playing');
  };
  const startNow = useRef(start);
  startNow.current = start;

  // Opened from a lesson or My day, the words are already chosen.
  const opened = useRef(false);
  const fromLesson = Boolean(lesson);
  useEffect(() => {
    if (!fromLesson || opened.current) return;
    opened.current = true;
    void startNow.current();
  }, [fromLesson]);

  const tap = (at: number) => {
    const tile = tiles[at];
    openPlayer(); // Here and not at the start: from a lesson the game starts without a tap, and an iPhone would refuse the player
    setShown(tile);
    // Our own words say themselves when they are recorded. The others, and dictionary words, wait for a tap on the word.
    if (tile.side === 'chamorro' && source === 'beginner') void sayRecorded(tile.word.chamorro);
    else stop();
    turn({ at, cards });
  };

  const score = pairsScore(turns, seconds, pairs);
  const finish = () => {
    stop();
    setStage('complete');
  };
  saveBoard.current = took => {
    run.finish({
      game_type: 'memory_match', mode: source, category_id: topic.id, category_title: words.title, difficulty: level,
      score: pairsScore(turns, took, pairs), moves: turns, pairs, time_seconds: took, stars: pairsStars(turns, pairs),
      concept_ids: cards.filter((word, at) => cards.indexOf(word) === at).flatMap(word => word.conceptId ?? []),
    });
  };

  const pair = shown !== null && !up.length && found.includes(shown.word);
  const mixed = up.length === 2;
  const text = shown && shown.word[shown.side];
  return (
    <GamePage guard={run.guard} startStatus={run.startStatus} stage={stage} fit={stage !== 'complete'}>
      <GamePageHeader title="Memory Match" subtitle={stage === 'setup' ? topic.name : stage === 'playing' ? `${found.length} of ${pairs} pairs` : 'Done'} icon={Puzzle} hasSpeech={stage !== 'setup'} maxWidthClassName={WIDE}
        below={stage !== 'setup' && <LearnerProgress value={(found.length / pairs) * 100} label="Game progress" />} />

      {stage === 'setup' && (
        <GameStart line="Match each word with its meaning." art={<GameSpot to="/games/memory" />} topics={words.topics} topic={topic} onTopic={one => words.setTopicId(one.id)}
          note={`${pairs} pairs${source === 'challenge' ? ', dictionary' : ''}`} waiting={waiting} run={run} onPlay={() => void start()}
          more={(
            <>
              <WordSourceChoice words={words} />
              <ul className="mt-2 grid grid-cols-3 gap-2" aria-label="How many pairs">
                {(Object.keys(LEVELS) as Level[]).map(one => (
                  <li key={one}><Choice chosen={one === level} onChoose={() => setLevel(one)} className="min-h-14">{LEVELS[one].pairs} pairs</Choice></li>
                ))}
              </ul>
            </>
          )} />
      )}

      {stage === 'playing' && (
        <main className={`listen-round mx-auto w-full px-4 ${WIDE}`}>
          <p role="status" className="sr-only">{shown && `${text}. ${pair ? 'A pair.' : mixed ? 'Not a pair.' : ''}`}</p>
          {shown?.side === 'chamorro' || pair
            ? <WordPanel steady word={shown!.word.chamorro} line={sound.silent ? 'No sound. Tap again, or read it out loud.' : pair ? `Bunitu! ${shown!.word.english}` : 'Tap to hear it'} sound={sound} onHear={() => void say(shown!.word.chamorro)} />
            : <p className={`listen-word flex ${STEADY} items-center justify-center rounded-3xl bg-teal-100 p-4 text-center font-semibold dark:bg-teal-900/50 ${text && text.length < 40 ? 'text-2xl lg:text-4xl' : 'text-lg lg:text-2xl'}`}>{text ?? 'Tap a card. Then find the card that goes with it.'}</p>}
          <ul className="pairs-board" aria-label="Cards" style={{ '--across': across, '--pairs': pairs } as React.CSSProperties}>
            {tiles.map(({ word, side }, at) => {
              const matched = found.includes(word);
              const open = matched || up.includes(at);
              return (
                <li key={at} className="min-h-0 min-w-0">
                  <button type="button" onClick={() => tap(at)} aria-label={open ? `${word[side]}${matched ? ', found' : ''}` : `Card ${at + 1}, face down`}
                    className={`pairs-card selectable relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl border-2 p-1 text-center short:py-0 ${matched ? 'border-emerald-600 bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-950' : open ? 'border-teal-700 bg-surface dark:border-teal-300' : 'border-transparent bg-action'}`}>
                    {open
                      ? <span lang={side === 'chamorro' ? 'ch' : undefined} className={`line-clamp-3 max-w-full break-words leading-tight short:!text-sm short:!leading-[1.2] ${side === 'chamorro' ? 'font-chamorro font-semibold' : 'font-medium'} ${pairs === 4 && word[side].length < 20 ? 'text-lg lg:text-xl' : 'text-[clamp(.8125rem,3.6vw,1.125rem)]'}`}>{word[side]}</span>
                      : <BrandMark tone="inverse" className="absolute inset-1/4 m-auto h-1/2 max-h-16 w-1/2" />}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="listen-next">
            {allFound
              ? <Button ref={finishButton} size="large" onKeyDown={event => { if (event.repeat) event.preventDefault(); }} onClick={finish} className="min-h-14 w-full text-lg">Finish <ArrowRight className="h-6 w-6" aria-hidden="true" /></Button>
              : <p className="flex min-h-14 items-center justify-center text-center text-base text-muted">{mixed && 'Not a pair. Tap another card.'}</p>}
          </div>
        </main>
      )}

      {stage === 'complete' && (
        <GameEnd title={`${pairs} pairs found`} detail={<>{score.toLocaleString()} points<span className="block text-base text-muted">{turns} turns in {minutes(seconds)}</span></>} round={{ game_type: 'memory_match', moves: turns, pairs }}
          words={found} run={run} onAgain={() => void start()}>
          <button type="button" disabled={run.unresolved} onClick={() => { words.release(); setStage('setup'); }} className={secondAction}>Choose other words</button>
        </GameEnd>
      )}
      {run.limitReached && <UpgradePrompt feature="game" onClose={run.closeLimit} />}
    </GamePage>
  );
}
