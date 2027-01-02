import { useEffect, useReducer, useRef, useState } from 'react';
import { ArrowRight, Image as ImageIcon } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { PICTURE_PAIRS_TOPICS, type HeardWord } from '../data/listeningWords';
import { useGameRun } from '../hooks/useGameRun';
import { useWordPrompt } from '../hooks/useWordPrompt';
import { shuffle } from '../lib/listenRounds';
import { NEW_BOARD, minutes, pairsScore, pairsStars, secondsSince, turnCard } from '../lib/picturePairs';
import { askedTopic } from '../lib/playAgain';
import { sentence } from '../lib/sentence';
import { BrandMark } from './BrandMark';
import { Button } from './Button';
import { LearnerProgress } from './LearnerProgress';
import { WIDE } from './LearnerPage';
import { UpgradePrompt } from './UpgradePrompt';
import { GameEnd } from './games/GameEnd';
import { GamePage, GamePageHeader } from './games/GamePage';
import { Choice, GameStart } from './games/GameStart';
import { WordArt } from './games/WordArt';
import { WordPanel } from './games/WordPanel';

const LEVELS = { easy: { pairs: 4, across: 2 }, medium: { pairs: 6, across: 3 }, hard: { pairs: 8, across: 4 } } as const;
type Level = keyof typeof LEVELS;

/** Cards face down, two of each picture. Every card says its word when it's turned, so it can be played without reading. */
export function PicturePairs() {
  const sound = useWordPrompt();
  const { say, sayRecorded, stop, openPlayer } = sound;
  const asked = askedTopic(useLocation().search)?.id;
  const [topic, setTopic] = useState(PICTURE_PAIRS_TOPICS.find(one => one.id === asked) ?? PICTURE_PAIRS_TOPICS[0]);
  const [level, setLevel] = useState<Level>('easy');
  const { pairs, across } = LEVELS[level];
  const [stage, setStage] = useState<'setup' | 'playing' | 'complete'>('setup');
  const [{ up, found, turns }, turn] = useReducer(turnCard, NEW_BOARD);
  const allFound = stage === 'playing' && found.length === pairs;
  const run = useGameRun({ playing: stage === 'playing' && !allFound, complete: stage === 'complete' || allFound });
  const [cards, setCards] = useState<HeardWord[]>([]);
  const [shown, setShown] = useState<HeardWord | null>(null);
  const [seconds, setSeconds] = useState(0);
  const startedAt = useRef(0);
  const finishButton = useRef<HTMLButtonElement>(null);

  const saveBoard = useRef<(took: number) => void>(() => {});
  useEffect(() => {
    if (!allFound) return;
    const took = secondsSince(startedAt.current);
    setSeconds(took);
    saveBoard.current(took); // Here and not at Finish, so a board that is done counts for whoever leaves now
    finishButton.current?.focus({ preventScroll: true });
  }, [allFound]);

  const start = async () => {
    openPlayer();
    if (!(await run.begin())) return;
    const words = shuffle(topic.words).slice(0, pairs);
    setCards(shuffle([...words, ...words]));
    turn('new');
    setShown(null);
    setSeconds(0);
    startedAt.current = Date.now();
    setStage('playing');
  };

  const tap = (at: number) => {
    const word = cards[at];
    setShown(word);
    void sayRecorded(word.chamorro);
    turn({ at, cards });
  };

  const score = pairsScore(turns, seconds, pairs);
  const finish = () => {
    stop();
    setStage('complete');
  };
  saveBoard.current = took => {
    run.finish({
      game_type: 'picture_pairs', score: pairsScore(turns, took, pairs), stars: pairsStars(turns, pairs), difficulty: level,
      category_id: topic.id, category_title: topic.name, moves: turns, pairs, time_seconds: took,
    });
  };

  const pair = shown !== null && !up.length && found.includes(shown);
  const meaning = shown && sentence(`${pair ? 'Bunitu! ' : ''}It means ${shown.english.toLowerCase()}`);
  const line = sound.silent ? 'No sound. Tap again, or read it out loud.' : meaning ?? '';
  const mixed = up.length === 2;

  return (
    <GamePage guard={run.guard} startStatus={run.startStatus} stage={stage} fit={stage !== 'complete'}>
      <GamePageHeader title="Picture Pairs" subtitle={stage === 'setup' ? topic.name : stage === 'playing' ? `${found.length} of ${pairs} pairs` : 'Done'} icon={ImageIcon} hasSpeech={stage !== 'setup'} maxWidthClassName={WIDE}
        below={stage !== 'setup' && <LearnerProgress value={(found.length / pairs) * 100} label="Game progress" />} />

      {stage === 'setup' && (
        <GameStart line="Find two that are the same." pictures={[0, 0, 1, 1].map((at, place) => <WordArt key={place} word={topic.words[at]} className="absolute inset-2 !h-[calc(100%-1rem)] !w-[calc(100%-1rem)]" />)}
          topics={PICTURE_PAIRS_TOPICS} topic={topic} onTopic={setTopic} note={`${pairs} pairs`} run={run} onPlay={() => void start()}
          more={(
            <ul className="mt-2 grid grid-cols-3 gap-2" aria-label="How many pairs">
              {(Object.keys(LEVELS) as Level[]).map(one => (
                <li key={one}><Choice chosen={one === level} onChoose={() => setLevel(one)} className="min-h-14">{LEVELS[one].pairs} pairs</Choice></li>
              ))}
            </ul>
          )} />
      )}

      {stage === 'playing' && (
        <main className={`listen-round mx-auto w-full px-4 ${WIDE}`}>
          <p role="status" className="sr-only">{shown && `${sentence(`${shown.chamorro} means ${shown.english.toLowerCase()}`)} ${pair ? 'A pair.' : mixed ? 'Not a pair.' : ''} ${sound.silent ? 'No sound.' : ''}`}</p>
          {shown
            ? <WordPanel word={shown.chamorro} line={line} sound={sound} onHear={() => void say(shown.chamorro)} />
            : <p className="listen-word flex min-h-[7.625rem] items-center justify-center rounded-3xl bg-teal-100 p-4 text-center text-xl font-semibold short:min-h-0 dark:bg-teal-900/50">Tap a card. Then find the same picture.</p>}
          <ul className="pairs-board" style={{ '--across': across, '--pairs': pairs } as React.CSSProperties}>
            {cards.map((word, at) => {
              const matched = found.includes(word);
              const open = matched || up.includes(at);
              return (
                <li key={at} className="min-h-0 min-w-0">
                  <button type="button" onClick={() => tap(at)} aria-label={open ? `${word.english}${matched ? ', found' : ''}` : `Card ${at + 1}, face down`}
                    className={`pairs-card selectable relative flex h-full w-full items-center justify-center rounded-2xl border-2 ${matched ? 'border-emerald-600 bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-950' : open ? 'border-teal-700 bg-surface dark:border-teal-300' : 'border-transparent bg-action'}`}>
                    {open ? <WordArt word={word} className="absolute inset-1.5 !h-[calc(100%-0.75rem)] !w-[calc(100%-0.75rem)]" /> : <BrandMark tone="inverse" className="absolute inset-1/4 m-auto h-1/2 max-h-16 w-1/2" />}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="listen-next">
            {allFound
              ? <Button ref={finishButton} size="large" onKeyDown={event => { if (event.repeat) event.preventDefault(); }} onClick={finish} className="min-h-14 w-full text-lg">Finish <ArrowRight className="h-6 w-6" aria-hidden="true" /></Button>
              : <p className="flex min-h-14 items-center justify-center text-center text-base text-muted">{mixed && 'Not the same. Tap another card.'}</p>}
          </div>
        </main>
      )}

      {stage === 'complete' && (
        <GameEnd title={`${pairs} pairs found`} detail={<>{score.toLocaleString()} points<span className="block text-base text-muted">{turns} turns in {minutes(seconds)}</span></>} round={{ game_type: 'picture_pairs', moves: turns, pairs }}
          words={found} run={run} onAgain={() => void start()} />
      )}
      {run.limitReached && <UpgradePrompt feature="game" onClose={run.closeLimit} />}
    </GamePage>
  );
}
