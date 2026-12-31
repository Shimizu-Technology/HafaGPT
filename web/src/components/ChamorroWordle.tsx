import { useEffect, useMemo, useState } from 'react';
import { useUser } from '@clerk/clerk-react';
import { Grid3X3, Share2 } from 'lucide-react';
import { WORDLE_WORDS, type WordleWord } from '../data/wordleWords';
import { useDictionaryFlashcards } from '../hooks/useFlashcardsQuery';
import { useGameRun } from '../hooks/useGameRun';
import { useVocabularyCategories } from '../hooks/useVocabularyQuery';
import { browserStorage } from '../lib/browserStorage';
import { petalsFor } from '../lib/deckRatings';
import { typedLetters, wordleWords } from '../lib/gameLetters';
import { LEVELS, LEVEL_LETTERS, TRIES, check, isWon, keptRound, letterMarks, shareText, today, wordleScore, wordleStars, type Level, type WordleRound } from '../lib/wordle';
import { LearnerProgress } from './LearnerProgress';
import { WIDE } from './LearnerPage';
import { secondAction } from './study/DeckFinished';
import { UpgradePrompt } from './UpgradePrompt';
import { GameEnd } from './games/GameEnd';
import { GamePage, GamePageHeader } from './games/GamePage';
import { GameSpot } from './games/GameSpot';
import { Choice, GameStart } from './games/GameStart';
import { WordAnswer } from './games/WordAnswer';
import { WordleBoard } from './games/WordleBoard';
import { WordleKeyboard } from './games/WordleKeyboard';
import { WordSourceChoice } from './games/WordSourceChoice';
import { WORDLE_FEEDBACK } from './games/wordleFeedback';

/** The word as it is written outside the game. Looked up here, because a round kept from an earlier visit doesn't have it. */
const written = (word: string) => Object.values(WORDLE_WORDS).flat().find(one => one.word === word)?.spelled ?? word.charAt(0) + word.slice(1).toLowerCase();

/** Wordle: one Chamorro word in six tries. Everyone gets the same word of the day, and there are more to practice. */
export function ChamorroWordle() {
  const { isLoaded, user } = useUser();
  // Each account has its own unfinished round, so another account starts over.
  return isLoaded === false ? null : <Wordle key={user?.id ?? 'guest'} resumeKey={`hafagpt-wordle-resume-v1-${user?.id || 'guest'}`} />;
}

function Wordle({ resumeKey }: { resumeKey: string }) {
  const [kept] = useState(() => keptRound(browserStorage.get(resumeKey)));
  const [round, setRound] = useState<WordleRound | null>(kept);
  const [stage, setStage] = useState<'setup' | 'playing' | 'complete'>(kept ? 'playing' : 'setup');
  const [note, setNote] = useState(kept ? 'Resumed your unfinished game' : '');
  const [said, setSaid] = useState('');
  const [shared, setShared] = useState('');

  const { dailyKey } = today();
  const dailyDone = Boolean(browserStorage.get(dailyKey));
  const [daily, setDaily] = useState(!dailyDone);
  const [level, setLevel] = useState<Level>(kept?.difficulty ?? 'medium');
  const [wordMode, setWordMode] = useState(kept?.wordMode ?? 'beginner');
  const [category, setCategory] = useState(kept?.category ?? 'greetings');
  const isDaily = daily && !dailyDone;

  const guesses = round?.guesses ?? [];
  const letters = round?.targetWord.word.length ?? 5;
  const won = isWon({ guesses });
  const over = won || guesses.length === TRIES;
  const run = useGameRun({ playing: stage === 'playing' && !over, complete: over });

  // The topic's whole pool, so a length is offered only when it has a word to play.
  const { data: list } = useVocabularyCategories();
  const { data: dictionary, isLoading } = useDictionaryFlashcards(category, 1000, false, wordMode === 'challenge');
  const pools = useMemo(() => Object.fromEntries(LEVELS.map(one => [one, wordleWords<WordleWord>(wordMode === 'beginner'
    ? WORDLE_WORDS[LEVEL_LETTERS[one]]
    : (dictionary?.cards ?? []).map(card => ({ word: card.front.toUpperCase(), meaning: card.back })), LEVEL_LETTERS[one])])) as Record<Level, WordleWord[]>, [wordMode, dictionary]);
  const playable = pools[level].length ? level : LEVELS.find(one => pools[one].length);

  const start = async (gameMode: WordleRound['gameMode']) => {
    const now = today();
    const pool = playable ? pools[playable] : [];
    if ((gameMode === 'practice' && !pool.length) || !(await run.begin())) return;
    setRound({
      targetWord: gameMode === 'daily' ? now.word : pool[Math.floor(Math.random() * pool.length)],
      guesses: [], currentGuess: '', gameMode, difficulty: playable ?? level, wordMode, category,
      dailyKey: gameMode === 'daily' ? now.dailyKey : '', clientAttemptId: run.attemptId(),
    });
    setNote(''); setSaid(''); setShared('');
    setStage('playing');
  };

  // A round that goes on after a break can end before its topic's words are here. The start page says so.
  const again = () => {
    setDaily(false);
    if (playable) void start('practice');
    else setStage('setup');
  };

  // An unfinished round waits on this device.
  useEffect(() => {
    if (stage !== 'playing' || !round) return;
    if (over) browserStorage.remove(resumeKey);
    else browserStorage.set(resumeKey, JSON.stringify(round));
  }, [stage, round, over, resumeKey]);

  const type = (text: string) => {
    setNote('');
    setRound(now => now && { ...now, currentGuess: typedLetters(text).replace(/[^A-ZÅÑ']/g, '').slice(0, letters) });
  };

  const enter = () => {
    if (!round || over) return;
    const { currentGuess, targetWord, gameMode } = round;
    if (currentGuess.length < letters) { setNote('Not enough letters'); return; }
    const row = check(currentGuess, targetWord.word), rows = [...guesses, row], tries = rows.length;
    setNote('');
    setSaid(`Row ${tries}: ${row.map(({ letter, state }, at) => `${at + 1}, ${letter}, ${WORDLE_FEEDBACK[state].label}`).join('; ')}.`);
    setRound({ ...round, guesses: rows, currentGuess: '' });
    const found = isWon({ guesses: rows });
    if (!found && tries < TRIES) return;
    if (gameMode === 'daily') browserStorage.set(round.dailyKey, 'true');
    run.finish({
      ...(round.clientAttemptId && { client_attempt_id: round.clientAttemptId }),
      game_type: 'chamorro_wordle', mode: gameMode === 'daily' ? 'daily' : round.wordMode,
      category_id: gameMode === 'daily' ? 'daily' : `${round.difficulty}-${round.category}`,
      score: wordleScore(found, tries), moves: tries, pairs: found ? 1 : 0, time_seconds: 0, stars: wordleStars(found, tries),
    });
  };

  // A keyboard writes too.
  useEffect(() => {
    if (stage !== 'playing' || over || run.guard.blocked) return;
    const onKey = (event: KeyboardEvent) => {
      const { target } = event;
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      if (event.key === 'Enter') {
        if (event.repeat || (target instanceof HTMLElement && target.closest('button, a, [role="button"]'))) return;
        enter();
      } else if (event.key === 'Backspace') type(round!.currentGuess.slice(0, -1));
      else if (event.key.length === 1 && /[A-ZÅÑ']/.test(typedLetters(event.key))) type(round!.currentGuess + event.key);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const share = async () => {
    const text = shareText(round!);
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      setShared('Copied');
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setShared('That didn’t work. Please try again.');
    }
  };

  const topics = !isDaily && wordMode === 'challenge' ? (list?.categories ?? []).map(one => ({ id: one.id, name: one.title })) : [];
  const waiting = isDaily || playable ? '' : isLoading ? 'Loading words…' : 'We have no words to play for this topic right now. Choose another topic or Everyday words.';
  const playedDaily = round?.gameMode === 'daily';
  const target = round && written(round.targetWord.word);

  return (
    <GamePage guard={run.guard} startStatus={run.startStatus} stage={stage} fit={stage !== 'complete'}>
      <GamePageHeader title="Chamorro Wordle" subtitle={stage === 'setup' ? `A word in ${TRIES} tries` : playedDaily ? 'Today’s word' : `Practice, ${letters} letters`} icon={Grid3X3} hasSpeech={stage !== 'setup'} maxWidthClassName={WIDE}
        below={stage !== 'setup' && <LearnerProgress value={over ? 100 : (guesses.length / TRIES) * 100} label="Game progress" />} />

      {stage === 'setup' && (
        <GameStart line={`Find the word in ${TRIES} tries.`} art={<GameSpot to="/games/wordle" />} topics={topics} onTopic={one => setCategory(one.id)}
          topic={isDaily ? { id: 'time', name: 'Today’s word' } : { id: wordMode === 'challenge' ? category : 'practice', name: topics.find(one => one.id === category)?.name ?? 'Practice' }}
          note={`${isDaily || !playable ? 5 : LEVEL_LETTERS[playable]} letters`} waiting={waiting} run={run} onPlay={() => void start(isDaily ? 'daily' : 'practice')}
          more={<>
            <ul className="mt-2 grid grid-cols-2 gap-2" aria-label="Which word">
              <li><Choice chosen={isDaily} disabled={dailyDone} onChoose={() => setDaily(true)} className="min-h-14">Today’s word{dailyDone && ' is done'}</Choice></li>
              <li><Choice chosen={!isDaily} onChoose={() => setDaily(false)} className="min-h-14">Practice</Choice></li>
            </ul>
            {!isDaily && (
              <>
                <ul className="mt-2 grid grid-cols-3 gap-2" aria-label="How long">
                  {LEVELS.map(one => <li key={one}><Choice chosen={playable === one} disabled={!pools[one].length} onChoose={() => setLevel(one)} className="min-h-14">{LEVEL_LETTERS[one]} letters</Choice></li>)}
                </ul>
                <WordSourceChoice words={{ source: wordMode, setSource: setWordMode }} />
              </>
            )}
          </>} />
      )}

      {stage === 'playing' && round && (
        <main className={`wordle-round mx-auto w-full px-4 ${WIDE}`}>
          <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">{said}</p>
          <WordleBoard guesses={guesses} typed={round.currentGuess} letters={letters} over={over} onType={type} onEnter={enter} />
          <div className="wordle-note text-center text-base">
            <p role="status" className="font-semibold">{note || (!over && !guesses.length ? `Write ${letters} letters, then tap ↵.` : '')}</p>
            {/* Always there, so the line keeps its height. */}
            <p className={note || over || !guesses.length ? 'invisible' : 'text-muted'}>✓ right spot &nbsp; ↔ other spot &nbsp; × not in it</p>
          </div>
          <div className="word-keys">
            <div className={over ? 'invisible' : ''}>
              <WordleKeyboard onLetter={letter => type(round.currentGuess + letter)} onEnter={enter} onDelete={() => type(round.currentGuess.slice(0, -1))} marks={letterMarks(guesses)} />
            </div>
            {over && <WordAnswer line={won ? 'Bunitu! You found it.' : 'Not this time. The word is'} word={target!} onNext={() => setStage('complete')}>Finish</WordAnswer>}
          </div>
        </main>
      )}

      {stage === 'complete' && round && (
        <GameEnd title={won ? `Found in ${guesses.length} ${guesses.length === 1 ? 'try' : 'tries'}` : 'Not found this time'} detail={`${wordleScore(won, guesses.length)} points`} petals={petalsFor(won ? TRIES - guesses.length + 1 : 0, TRIES)}
          words={[{ chamorro: target!, english: round.targetWord.meaning }]} run={run} again={playedDaily ? 'Practice another word' : undefined} onAgain={again}>
          <button type="button" onClick={() => void share()} className={secondAction}><Share2 className="h-5 w-5" aria-hidden="true" /> Share your result</button>
          <p role="status" className="min-h-6 text-base text-muted">{shared}</p>
          <button type="button" disabled={run.unresolved} onClick={() => setStage('setup')} className={secondAction}>Choose another word</button>
        </GameEnd>
      )}
      {run.limitReached && <UpgradePrompt feature="game" onClose={run.closeLimit} />}
    </GamePage>
  );
}

export default ChamorroWordle;
