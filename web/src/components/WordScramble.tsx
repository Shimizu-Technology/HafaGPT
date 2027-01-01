import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { Lightbulb, RefreshCw, Shuffle, SkipForward } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useGameRun } from '../hooks/useGameRun';
import { useGameWords, type PlayWord } from '../hooks/useGameWords';
import { petalsFor } from '../lib/deckRatings';
import { typedLetters } from '../lib/gameLetters';
import { readLearningGameContext } from '../lib/lessonPractice';
import { shuffle } from '../lib/listenRounds';
import { minutes, secondsSince } from '../lib/picturePairs';
import { MOST_LETTERS, NO_SCRAMBLE, SCRAMBLE_WORDS, isFull, isTile, scramble, scrambleStars } from '../lib/wordScramble';
import { sentence } from '../lib/sentence';
import { Button } from './Button';
import { cardArt } from './CardArt';
import { LearnerProgress } from './LearnerProgress';
import { WIDE } from './LearnerPage';
import { Spot, topicSpot } from './SpotArt';
import { secondAction } from './study/DeckFinished';
import { UpgradePrompt } from './UpgradePrompt';
import { GameEnd } from './games/GameEnd';
import { GamePage, GamePageHeader } from './games/GamePage';
import { GameSpot } from './games/GameSpot';
import { GameStart } from './games/GameStart';
import { WordAnswer } from './games/WordAnswer';
import { WordSourceChoice } from './games/WordSourceChoice';

const DICTIONARY_WORDS = 20;
const fits = ({ chamorro }: PlayWord) => chamorro.length >= 3 && chamorro.length <= MOST_LETTERS;
const seed = () => Math.floor(Math.random() * 1e9) + 1;

/** Five words with their letters mixed up, to put back in order. */
export function WordScramble() {
  const lesson = readLearningGameContext(useLocation().search);
  const words = useGameWords({ first: lesson?.categoryId ?? 'greetings', count: DICTIONARY_WORDS, least: SCRAMBLE_WORDS, fits });
  const { source, topic } = words;
  const [stage, setStage] = useState<'setup' | 'playing' | 'complete'>('setup');
  const run = useGameRun({ playing: stage === 'playing', complete: stage === 'complete' });
  const [game, play] = useReducer(scramble, NO_SCRAMBLE);
  const [seconds, setSeconds] = useState(0);
  const startedAt = useRef(0);
  const meaning = useRef<HTMLHeadingElement>(null);

  const word = game.words[game.at];
  const last = game.at === SCRAMBLE_WORDS - 1;
  const full = isFull(game);

  const typing = stage === 'playing' && !game.result && !run.guard.blocked;
  useEffect(() => {
    if (!typing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.repeat) return;
      const onButton = event.target instanceof HTMLElement && event.target.closest('button, a');
      if (event.key === 'Backspace') play('undo');
      else if (event.key === 'Enter' && !onButton) play('check');
      else if (event.key.length === 1 && isTile(typedLetters(event.key))) play({ letter: typedLetters(event.key) });
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [typing]);

  const start = async () => {
    if (words.waiting || !(await run.begin())) return;
    words.hold();
    play({ words: shuffle(words.words).slice(0, SCRAMBLE_WORDS), mix: seed() });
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

  const next = useCallback(() => {
    if (!last) { play({ next: seed() }); meaning.current?.focus({ preventScroll: true }); return; }
    const time = secondsSince(startedAt.current);
    setSeconds(time);
    setStage('complete');
    run.finish({
      game_type: 'word_scramble', mode: source, category_id: topic.id, category_title: words.title, difficulty: 'medium',
      score: game.score, moves: SCRAMBLE_WORDS, pairs: game.right, time_seconds: time, stars: scrambleStars(game.right),
      concept_ids: game.words.flatMap(one => one.conceptId ?? []),
    });
  }, [last, run, source, topic.id, words.title, game]);

  let place = 0;
  return (
    <GamePage guard={run.guard} startStatus={run.startStatus} stage={stage} fit={stage !== 'complete'}>
      <GamePageHeader title="Word Scramble" subtitle={stage === 'setup' ? topic.name : stage === 'playing' ? `Word ${game.at + 1} of ${SCRAMBLE_WORDS}` : 'Done'} icon={Shuffle} hasSpeech={stage !== 'setup'} maxWidthClassName={WIDE}
        below={stage !== 'setup' && <LearnerProgress value={stage === 'complete' ? 100 : ((game.at + (game.result ? 1 : 0)) / SCRAMBLE_WORDS) * 100} label="Game progress" />} />

      {stage === 'setup' && (
        <GameStart line="Put the letters in order." art={<GameSpot to="/games/scramble" />} topics={words.topics} topic={topic} onTopic={one => words.setTopicId(one.id)}
          note={source === 'challenge' ? 'dictionary' : undefined} more={<WordSourceChoice words={words} />} waiting={words.waiting} run={run} onPlay={() => void start()} />
      )}

      {stage === 'playing' && word && (
        <main className={`word-round mx-auto w-full px-4 ${WIDE}`}>
          <p role="status" className="sr-only">{game.result ? `${game.result === 'right' ? 'Right.' : 'Not quite.'} ${sentence(`The word is ${word.chamorro}`)}` : game.picked.length ? `Your word: ${game.picked.map(at => game.tiles[at]).join(' ')}.` : ''}</p>
          <div className="word-picture" aria-hidden="true">{cardArt({ front: word.chamorro, back: word.english, colors: topic.id === 'colors' }) ?? <Spot name={topicSpot(topic.id)} />}</div>
          <div className="word-clue min-w-0 text-center">
            <h2 ref={meaning} tabIndex={-1} className={`break-words font-bold leading-tight focus:outline-none ${word.english.length > 40 ? 'text-lg' : 'text-2xl lg:text-4xl'}`}>{word.english}</h2>
            {/* One group for each written word, so a line breaks between words. */}
            <div className="mx-auto mt-3 flex min-h-12 max-w-xl flex-wrap justify-center gap-x-4 gap-y-1.5 lg:min-h-16">
              {word.chamorro.split(' ').map((part, group) => (
                <span key={group} className="flex min-w-0 max-w-full justify-center gap-1">
                  {[...part].map((sign, at) => {
                    if (!isTile(sign)) return <span key={at} className="flex h-11 items-center text-2xl font-bold">{sign}</span>;
                    const mine = place++, tile = game.picked[mine];
                    return (
                      <button key={at} type="button" disabled={tile === undefined || Boolean(game.result)} aria-label={tile === undefined ? `Letter ${mine + 1}, empty` : `Take back ${game.tiles[tile]}`} onClick={() => play({ tap: tile })}
                        className={`flex h-11 w-[clamp(1.25rem,calc((100vw-3rem)/11),2.75rem)] items-center justify-center rounded-lg border-b-4 text-[clamp(1rem,6vw,1.5rem)] font-bold lg:h-14 lg:w-12 lg:text-3xl ${tile === undefined ? 'border-brown-400 bg-cream-100 text-muted dark:bg-brown-800' : game.result === 'wrong' ? 'border-dashed border-brown-500' : 'border-teal-700 bg-teal-100 dark:bg-teal-900/50'}`}>
                        {tile === undefined ? '' : game.tiles[tile]}
                      </button>
                    );
                  })}
                </span>
              ))}
            </div>
          </div>
          <div className="word-keys">
            <div className={game.result ? 'invisible' : ''}>
              <div role="group" aria-label="Letters" className="word-letters">
                {game.tiles.map((tile, at) => {
                  const used = game.picked.includes(at);
                  return (
                    <button key={at} type="button" aria-pressed={used} aria-label={tile === "'" ? "Glottal stop, '" : tile} onClick={() => play({ tap: at })}
                      className={`h-14 !min-w-0 rounded-xl border-2 text-2xl font-bold bigtext:text-[min(1.5rem,9vw)] short:h-11 lg:h-16 lg:text-3xl ${used ? 'border-dashed border-cream-300 text-muted opacity-50 dark:border-brown-700' : 'border-cream-300 bg-surface dark:border-brown-700'}`}>{tile}</button>
                  );
                })}
              </div>
              <Button size="large" aria-disabled={!full} onClick={() => play('check')} className={`mt-3 min-h-14 w-full text-lg ${full ? '' : 'opacity-50'}`}>Check</Button>
              <div className="mt-1 grid grid-cols-3 gap-1">
                <button type="button" onClick={() => play({ mix: seed() })} className="action-button min-h-11 text-coral-700 bigtext:!gap-0 bigtext:!px-0 bigtext:[&>svg]:hidden"><RefreshCw className="h-5 w-5" aria-hidden="true" /> Mix</button>
                <button type="button" aria-disabled={game.hint} onClick={() => play('hint')} className="action-button min-h-11 text-coral-700 bigtext:!gap-0 bigtext:!px-0 bigtext:[&>svg]:hidden"><Lightbulb className="h-5 w-5" aria-hidden="true" /> Hint</button>
                <button type="button" onClick={() => play('skip')} className="action-button min-h-11 text-coral-700 bigtext:!gap-0 bigtext:!px-0 bigtext:[&>svg]:hidden"><SkipForward className="h-5 w-5" aria-hidden="true" /> Skip</button>
              </div>
            </div>
            {game.result && <WordAnswer line={game.result === 'right' ? 'Bunitu! You got it.' : full ? 'Not quite. The word is' : 'The word is'} word={word.chamorro} onNext={next}>{last ? 'Finish' : 'Next word'}</WordAnswer>}
          </div>
        </main>
      )}

      {stage === 'complete' && (
        <GameEnd title={`${game.right} of ${SCRAMBLE_WORDS} right`} detail={`${game.score.toLocaleString()} points, ${minutes(seconds)}`} petals={petalsFor(game.right, SCRAMBLE_WORDS)} words={game.words} run={run} onAgain={() => void start()}>
          <button type="button" disabled={run.unresolved} onClick={() => { words.release(); setStage('setup'); }} className={secondAction}>Choose other words</button>
        </GameEnd>
      )}
      {run.limitReached && <UpgradePrompt feature="game" onClose={run.closeLimit} />}
    </GamePage>
  );
}
