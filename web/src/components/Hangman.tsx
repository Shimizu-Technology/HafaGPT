import { useEffect, useReducer, useRef, useState } from 'react';
import { Lightbulb, Target } from 'lucide-react';
import { useGameRun } from '../hooks/useGameRun';
import { TOPIC_NAMES, useGameWords, type PlayWord } from '../hooks/useGameWords';
import { canSpell, typedLetters } from '../lib/gameLetters';
import { shuffle } from '../lib/listenRounds';
import { GUESS_LETTERS, NO_GUESSES, guess, guessStars, hidden, isOver, spelled, triesLeft } from '../lib/wordGuess';
import { sentence } from '../lib/sentence';
import { Bloom } from './day/DayScenes';
import './day/day.css';
import { LearnerProgress } from './LearnerProgress';
import { WIDE } from './LearnerPage';
import { secondAction } from './study/DeckFinished';
import { UpgradePrompt } from './UpgradePrompt';
import { GameEnd } from './games/GameEnd';
import { GamePage, GamePageHeader } from './games/GamePage';
import { GameStart } from './games/GameStart';
import { WordAnswer } from './games/WordAnswer';
import { WordSourceChoice } from './games/WordSourceChoice';

const FEWEST = 3;
/** A word that isn't found doesn't end the game, so it has an end of its own. */
const GAME_WORDS = 10;
const canGuess = ({ chamorro }: PlayWord) => chamorro.length >= 3 && chamorro.length <= 12 && canSpell(chamorro.replace(/-/g, ''), GUESS_LETTERS);

/** Word Guess: a meaning, and its Chamorro word to find letter by letter. Every wrong letter costs the hibiscus a petal. */
export function Hangman() {
  const words = useGameWords({ first: 'numbers', count: 100, least: FEWEST, fits: canGuess });
  const { source, topic } = words;
  const [stage, setStage] = useState<'setup' | 'playing' | 'complete'>('setup');
  const run = useGameRun({ playing: stage === 'playing', complete: stage === 'complete' });
  const [game, play] = useReducer(guess, NO_GUESSES);
  const meaning = useRef<HTMLHeadingElement>(null);

  const word = game.words[game.at];
  const signs = spelled(game);
  const left = triesLeft(game);
  const over = stage === 'playing' && isOver(game);
  const lost = over && left === 0;
  const last = game.at === game.words.length - 1;
  const tried = game.tried[game.tried.length - 1];

  // A keyboard writes too.
  const typing = stage === 'playing' && !over && !run.guard.blocked;
  useEffect(() => {
    if (!typing) return;
    const onKey = (event: KeyboardEvent) => {
      const letter = typedLetters(event.key);
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.repeat || !GUESS_LETTERS.includes(letter)) return;
      event.preventDefault();
      play({ letter });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [typing]);

  const start = async () => {
    if (words.waiting || !(await run.begin())) return;
    words.hold();
    play({ words: source === 'challenge' ? shuffle(words.words.slice(0, GAME_WORDS)) : shuffle(words.words).slice(0, GAME_WORDS) });
    setStage('playing');
  };

  const next = () => {
    if (!last) {
      play('next');
      meaning.current?.focus({ preventScroll: true });
      return;
    }
    setStage('complete');
    run.finish({
      game_type: 'hangman', mode: source, category_id: topic.id, category_title: TOPIC_NAMES[topic.id] ?? topic.id, difficulty: 'medium',
      score: game.score, moves: game.words.length, pairs: game.right, stars: guessStars(game.right), missed: game.missed,
    });
  };

  const showLetter = () => {
    const letters = hidden(game);
    if (!over) play({ letter: letters[Math.floor(Math.random() * letters.length)], hint: true });
  };

  const tries = `${left} ${left === 1 ? 'try' : 'tries'} left`;
  return (
    <GamePage guard={run.guard} startStatus={run.startStatus} stage={stage} fit={stage !== 'complete'}>
      <GamePageHeader title="Word Guess" subtitle={stage === 'setup' ? topic.name : stage === 'playing' ? `Word ${game.at + 1} of ${game.words.length}` : 'Done'} icon={Target} hasSpeech={stage !== 'setup'} maxWidthClassName={WIDE}
        below={stage !== 'setup' && <LearnerProgress value={stage === 'complete' ? 100 : ((game.at + (over ? 1 : 0)) / game.words.length) * 100} label="Game progress" />} />

      {stage === 'setup' && (
        <GameStart line="Find the word, letter by letter." art={<Bloom petals={5} className="" />} topics={words.topics} topic={topic} onTopic={one => words.setTopicId(one.id)}
          note={source === 'challenge' ? 'dictionary' : undefined} more={<WordSourceChoice words={words} />} waiting={words.waiting} run={run} onPlay={() => void start()} />
      )}

      {stage === 'playing' && word && (
        <main className={`word-round mx-auto w-full px-4 ${WIDE}`}>
          <p role="status" className="sr-only">
            {lost ? sentence(`No tries left. The word is ${word.chamorro}`) : over ? sentence(`You found it: ${word.chamorro}`)
              : tried && `${tried} is ${signs.includes(tried) ? '' : 'not '}in the word. ${signs.map(sign => (hidden(game).includes(sign) ? 'blank' : sign)).join(', ')}. ${tries}.`}
          </p>
          <div className="word-picture" aria-hidden="true"><Bloom petals={Math.max(0, left - 1)} className="" /></div>
          <div className="word-clue min-w-0 text-center">
            <h2 ref={meaning} tabIndex={-1} className={`break-words font-bold leading-tight focus:outline-none ${word.english.length > 40 ? 'text-lg' : 'text-2xl lg:text-4xl'}`}>{word.english}</h2>
            <p lang="ch" aria-label={`${signs.length} letters: ${signs.map(sign => (hidden(game).includes(sign) ? 'blank' : sign)).join(', ')}`} role="img" className="mt-3 flex justify-center gap-1 lg:gap-2">
              {signs.map((sign, at) => {
                const missing = hidden(game).includes(sign);
                return (
                  <span key={at} className={`flex h-12 min-w-0 max-w-12 flex-1 items-center justify-center rounded-lg border-b-4 text-[clamp(1rem,6vw,1.75rem)] font-bold short:h-10 lg:h-16 lg:max-w-14 lg:text-4xl ${sign === '-' ? 'border-transparent' : missing ? (lost ? 'border-dashed border-brown-500 text-coral-700' : 'border-brown-400 bg-cream-100 dark:bg-brown-800') : 'border-teal-700 bg-teal-100 dark:bg-teal-900/50'}`}>
                    {missing && !lost ? '' : sign}
                  </span>
                );
              })}
            </p>
            <p className="mt-2 text-base text-muted">{over ? '\u00a0' : tries}</p>
          </div>
          <div className="word-keys">
            <div className={over ? 'invisible' : ''}>
              <div role="group" aria-label="Letters" className="word-letters">
                {GUESS_LETTERS.map(letter => {
                  const used = game.tried.includes(letter), isIn = used && signs.includes(letter);
                  return (
                    <button key={letter} type="button" aria-disabled={used} aria-label={`${letter === "'" ? "Glottal stop, '" : letter}${used ? (isIn ? ', in the word' : ', not in the word') : ''}`} onClick={() => play({ letter })}
                      className={`h-11 !min-w-0 rounded-lg border-2 text-xl font-bold bigtext:text-[min(1.25rem,7.5vw)] lg:h-14 lg:text-2xl ${isIn ? 'border-teal-700 bg-teal-700 text-white' : used ? 'border-dashed border-cream-300 text-muted line-through dark:border-brown-700' : 'border-cream-300 bg-surface dark:border-brown-700'}`}>
                      {letter}
                    </button>
                  );
                })}
              </div>
              <button type="button" onClick={showLetter} className="action-button mt-1 min-h-11 w-full text-coral-700"><Lightbulb className="h-5 w-5" aria-hidden="true" /> Show me a letter</button>
            </div>
            {over && <WordAnswer line={lost ? 'Not this time. The word is' : 'Bunitu! You found it.'} word={word.chamorro} onNext={next}>{last ? 'Finish' : 'Next word'}</WordAnswer>}
          </div>
        </main>
      )}

      {stage === 'complete' && (
        <GameEnd title={`${game.right} of ${game.words.length} words found`} detail={`${game.score.toLocaleString()} points`} round={{ game_type: 'hangman', moves: game.words.length, pairs: game.right }} words={[...game.missed, ...game.words.filter(one => !game.missed.includes(one))]} run={run} onAgain={() => void start()}>
          <button type="button" disabled={run.unresolved} onClick={() => { words.release(); setStage('setup'); }} className={secondAction}>Choose other words</button>
        </GameEnd>
      )}
      {run.limitReached && <UpgradePrompt feature="game" onClose={run.closeLimit} />}
    </GamePage>
  );
}

export default Hangman;
