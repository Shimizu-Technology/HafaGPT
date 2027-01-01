import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Check, Headphones } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import type { HeardTopic, HeardWord } from '../../data/listeningWords';
import { useGameRun } from '../../hooks/useGameRun';
import { useWordPrompt } from '../../hooks/useWordPrompt';
import { tabStorage } from '../../lib/browserStorage';
import { petalsFor } from '../../lib/deckRatings';
import { askFor, dealRounds, type Round } from '../../lib/listenRounds';
import { askedTopic } from '../../lib/playAgain';
import { sentence } from '../../lib/sentence';
import { Button } from '../Button';
import { LearnerProgress } from '../LearnerProgress';
import { WIDE } from '../LearnerPage';
import { secondAction } from '../study/DeckFinished';
import { UpgradePrompt } from '../UpgradePrompt';
import { GameEnd } from './GameEnd';
import { GamePage, GamePageHeader } from './GamePage';
import { GameStart } from './GameStart';
import { WordArt } from './WordArt';
import { WordPanel } from './WordPanel';

const ROUNDS = 10;
const PRAISE = 'Bunitu!';
const starsFor = (score: number) => (score >= 800 ? 3 : score >= 600 ? 2 : 1);
const NOTHING = { score: 0, streak: 0, known: 0, missed: [] as HeardWord[] };
const topicKey = (game: string) => `hafagpt_game_topic_v1_${game}`;
const heard = ({ said, chamorro }: HeardWord) => said ?? chamorro;
const drawn = (word: HeardWord) => <WordArt word={word} className="absolute inset-2 !h-[calc(100%-1rem)] !w-[calc(100%-1rem)]" />;

interface ListenGameProps {
  title: string;
  /** What its results are saved as. */
  game: string;
  topics: HeardTopic[];
  /** What someone taps, in "Tap the … you hear". */
  thing?: string;
  /** What a choice looks like. It fills its place. */
  picture?: (word: HeardWord, round: number) => ReactNode;
  /** The word among its choices, when any three others won't do. */
  choices?: (word: HeardWord) => HeardWord[];
}

/**
 * A game for the ear: a word is played, and its picture is one of four. It can be played without reading.
 * Every sound comes after a tap, and the word stays on the screen for when there is no sound.
 */
export function ListenGame({ title, game, topics, thing = 'picture', picture = drawn, choices }: ListenGameProps) {
  const { ask, say, sayRecorded, stop, openPlayer, ready, ...sound } = useWordPrompt();
  const asked = askedTopic(useLocation().search)?.id;
  const [topic, setTopic] = useState(() => topics.find(one => one.id === asked) ?? topics.find(one => one.id === tabStorage.get(topicKey(game))) ?? topics[0]);
  const [stage, setStage] = useState<'setup' | 'playing' | 'complete'>('setup');
  const [rounds, setRounds] = useState<Round<HeardWord>[]>([]);
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<HeardWord | null>(null);
  const [{ score, known, missed }, setTally] = useState(NOTHING);
  const [practice, setPractice] = useState<'no' | 'now' | 'done'>('no');
  const wordButton = useRef<HTMLButtonElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);

  const practicing = practice === 'now';
  const run = useGameRun({ playing: stage === 'playing' && !practicing, complete: stage === 'complete' });
  const round = rounds[at];
  const right = picked !== null && picked === round?.word;
  const last = at + 1 >= rounds.length;

  // Focus follows the game: the word of each round, then the way on. The result takes it by itself.
  useEffect(() => { if (stage === 'playing') wordButton.current?.focus({ preventScroll: true }); }, [stage, at]);
  useEffect(() => { if (picked) nextButton.current?.focus({ preventScroll: true }); }, [picked]);

  const askAbout = (word: HeardWord) => (choices ? { word, options: choices(word) } : askFor(word, topic.words));
  const open = (next: Round<HeardWord>[]) => {
    setRounds(next);
    setAt(0);
    setPicked(null);
    setStage('playing');
    ask(heard(next[0].word));
  };

  const start = async () => {
    openPlayer();
    if (!(await run.begin())) return;
    setTally(NOTHING);
    setPractice('no');
    open(dealRounds(topic.words, ROUNDS, askAbout));
  };

  const pick = (word: HeardWord) => {
    if (picked || !ready) return;
    setPicked(word);
    const isIt = word === round.word;
    void sayRecorded(isIt ? PRAISE : round.word.chamorro);
    if (practicing) {
      // A word that is still missed comes back at the end.
      if (!isIt) setRounds(all => [...all, askAbout(round.word)]);
      return;
    }
    setTally(now => isIt
      ? { ...now, known: now.known + 1, score: now.score + 100 + (now.streak >= 3 ? 50 : now.streak === 2 ? 25 : 0), streak: now.streak + 1 }
      : { ...now, streak: 0, missed: now.missed.includes(round.word) ? now.missed : [...now.missed, round.word] });
  };

  const next = () => {
    if (!picked) return;
    if (!last) {
      setPicked(null);
      setAt(at + 1);
      ask(heard(rounds[at + 1].word));
      return;
    }
    stop();
    setStage('complete');
    if (practicing) { setPractice('done'); return; }
    run.finish({ game_type: game, score, stars: starsFor(score), difficulty: 'easy', category_id: topic.id, category_title: topic.name });
  };

  const page = (subtitle: string, content: ReactNode, progress?: number) => (
    <GamePage guard={run.guard} startStatus={run.startStatus} stage={stage} fit={stage !== 'complete'}>
      <GamePageHeader title={title} subtitle={subtitle} icon={Headphones} hasSpeech={stage !== 'setup'} maxWidthClassName={WIDE}
        below={progress !== undefined && <LearnerProgress value={progress} label={practicing ? 'Practice progress' : 'Game progress'} />} />
      {content}
      {run.limitReached && <UpgradePrompt feature="game" onClose={run.closeLimit} />}
    </GamePage>
  );

  if (stage === 'setup') return page(topic.name, (
    <GameStart line={thing === 'picture' ? 'Hear a word. Tap its picture.' : `Hear a word. Tap the ${thing}.`} pictures={topic.words.slice(0, 4).map(word => picture(word, 0))}
      topics={topics} topic={topic} onTopic={one => { setTopic(one); tabStorage.set(topicKey(game), one.id); }} run={run} onPlay={() => void start()} />
  ));

  if (stage === 'playing') {
    const { word, options } = round;
    const english = word.english.toLowerCase();
    const line = picked ? sentence(`${right ? PRAISE : 'Not quite.'} ${word.said ? word.chamorro : 'It'} means ${english}`)
      : sound.silent ? 'No sound. Tap again, or read it out loud.' : sound.loading ? 'Getting the sound…' : 'Tap to hear it again';
    return page(practicing ? `Practice, ${rounds.length - at} to go` : `${at + 1} of ${rounds.length}`, (
      <main className={`listen-round mx-auto w-full px-4 ${WIDE}`}>
        <p role="status" className="sr-only">{picked ? sentence(`${right ? 'Right.' : 'Not quite.'} ${word.chamorro} means ${english}`) : sound.silent ? line : ''}</p>
        <WordPanel ref={wordButton} word={heard(word)} line={line} sound={sound} onHear={() => void say(heard(word))} />
        <div role="group" aria-label="Pictures" className="listen-pictures">
          {options.map(option => {
            const isRight = picked && option === word;
            return (
              <button key={option.chamorro} type="button" aria-label={option.english} aria-disabled={Boolean(picked) || !ready} onClick={() => pick(option)}
                className={`listen-picture selectable relative flex min-w-0 flex-col rounded-3xl border-2 p-2 transition-opacity motion-reduce:transition-none ${isRight ? 'border-emerald-600 bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-950' : option === picked ? 'border-dashed border-brown-400 bg-surface' : `border-cream-300 bg-surface dark:border-brown-700 ${picked ? 'opacity-40' : ''}`}`}>
                <span className="relative min-h-0 w-full flex-1">{picture(option, at)}</span>
                <span className={`min-h-6 break-words text-center text-base font-semibold leading-6 ${picked && (isRight || option === picked) ? '' : 'invisible'}`}>{option.english}</span>
                {isRight && <span className="absolute right-2 top-2 flex h-[36px] w-[36px] items-center justify-center rounded-full bg-emerald-700 text-white"><Check className="h-[24px] w-[24px]" strokeWidth={3} aria-hidden="true" /></span>}
              </button>
            );
          })}
        </div>
        <div className="listen-next">
          {picked
            // A key still held from choosing must not skip the answer.
            ? <Button ref={nextButton} size="large" onKeyDown={event => { if (event.repeat) event.preventDefault(); }} onClick={next} className="min-h-14 w-full text-lg">{last ? 'Finish' : 'Next'} <ArrowRight className="h-6 w-6" aria-hidden="true" /></Button>
            : <p className="flex min-h-14 items-center justify-center text-center text-base text-muted">{at === 0 && !practicing && `Tap the ${thing} you hear`}</p>}
        </div>
      </main>
    ), ((at + (picked ? 1 : 0)) / rounds.length) * 100);
  }

  const one = missed.length === 1;
  return page('Done', (
    <GameEnd title={`${known} of ${ROUNDS} right`} detail={`${score.toLocaleString()} points`} petals={petalsFor(known, ROUNDS)} words={missed} run={run} onAgain={() => void start()}>
      {missed.length > 0 && (practice === 'done'
        ? <p className="flex min-h-12 items-center justify-center gap-2 text-base font-semibold"><Check className="h-5 w-5 flex-none text-emerald-700 dark:text-emerald-300" aria-hidden="true" /> You know {one ? 'that word' : 'those words'} now</p>
        : <button type="button" disabled={run.unresolved} onClick={() => { openPlayer(); setPractice('now'); open(missed.map(askAbout)); }} className={secondAction}><Headphones className="h-5 w-5" aria-hidden="true" /> Practice {one ? 'the word you missed' : `the ${missed.length} words you missed`}</button>)}
    </GameEnd>
  ), 100);
}
