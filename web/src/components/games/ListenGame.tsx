import { useEffect, useRef, useState } from 'react';
import { useUser } from '@clerk/clerk-react';
import { ArrowRight, Check, Headphones, Loader2, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { GAME_CONTENT_TRUST } from '../../data/contentTrust';
import type { HeardTopic, HeardWord } from '../../data/listeningWords';
import { useGameRoundGuard } from '../../hooks/useGameRoundGuard';
import { useSaveGameResult } from '../../hooks/useGamesQuery';
import { useGameSubscription } from '../../hooks/useGameSubscription';
import { useWordPrompt } from '../../hooks/useWordPrompt';
import { tabStorage } from '../../lib/browserStorage';
import { petalsFor } from '../../lib/deckRatings';
import { getLearningGameReturn, readLearningGameContext } from '../../lib/lessonPractice';
import { askFor, dealRounds, type Round } from '../../lib/listenRounds';
import { Button } from '../Button';
import { Bloom } from '../day/DayScenes';
import '../day/day.css';
import { LearnerProgress } from '../LearnerProgress';
import { WIDE } from '../LearnerPage';
import { PronunciationButton } from '../PronunciationButton';
import { Spot, topicSpot } from '../SpotArt';
import { VoiceNote } from '../study/VoiceNote';
import { mainAction, secondAction, thirdAction } from '../study/DeckFinished';
import { UpgradePrompt } from '../UpgradePrompt';
import { WordArt } from './WordArt';
import { GamePage, GamePageHeader } from './GamePage';
import { GameSaveStatus } from './GameSaveStatus';

const ROUNDS = 10;
const PRAISE = 'Bunitu!';
const lower = (english: string) => english.toLowerCase();
const starsFor = (score: number) => (score >= 800 ? 3 : score >= 600 ? 2 : 1);
const NOTHING = { score: 0, streak: 0, known: 0, missed: [] as HeardWord[] };
const topicKey = (game: string) => `hafagpt_game_topic_v1_${game}`;

/**
 * A game for the ear: a word is played, and its picture is one of four. It can be played without reading.
 * Every sound comes after a tap, and the word stays on the screen for when there is no sound.
 */
export function ListenGame({ title, game, topics }: {
  title: string;
  /** What its results are saved as. */
  game: string;
  topics: HeardTopic[];
}) {
  const { isSignedIn } = useUser();
  const save = useSaveGameResult();
  const { canUse, tryUse, getCount, getLimit, usage, startStatus, getRoundAttemptId } = useGameSubscription();
  const { ask, say, stop, preload, openPlayer, ready, speaking, loading, silent } = useWordPrompt();
  const back = getLearningGameReturn(readLearningGameContext(useLocation().search));

  const [topic, setTopic] = useState(() => topics.find(one => one.id === tabStorage.get(topicKey(game))) ?? topics[0]);
  const [choosing, setChoosing] = useState(false);
  const [stage, setStage] = useState<'setup' | 'playing' | 'complete'>('setup');
  const [rounds, setRounds] = useState<Round<HeardWord>[]>([]);
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<HeardWord | null>(null);
  const [{ score, known, missed }, setTally] = useState(NOTHING);
  const [practice, setPractice] = useState<'no' | 'now' | 'done'>('no');
  const [refused, setRefused] = useState(false);
  const starting = useRef(false);
  const saved = useRef(false); // One result for each game, also when Finish is tapped twice
  const wordButton = useRef<HTMLButtonElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const practicing = practice === 'now';
  const unresolved = save.isPending || save.isError;
  const guard = useGameRoundGuard((stage === 'playing' && !practicing) || startStatus.pending,
    unresolved || (Boolean(isSignedIn) && stage === 'complete' && !save.isSuccess),
    save.isError && save.variables ? () => save.mutate(save.variables!) : undefined);

  const round = rounds[at];
  const right = picked !== null && picked === round?.word;
  const last = at + 1 >= rounds.length;

  // Focus follows the game: the word of each round, then the way on, then the result.
  useEffect(() => { if (stage === 'playing') wordButton.current?.focus({ preventScroll: true }); }, [stage, at]);
  useEffect(() => { if (picked) nextButton.current?.focus({ preventScroll: true }); }, [picked]);
  useEffect(() => { if (stage === 'complete') heading.current?.focus({ preventScroll: true }); }, [stage]);

  const open = (next: Round<HeardWord>[]) => {
    setRounds(next);
    setAt(0);
    setPicked(null);
    setStage('playing');
    next.forEach(({ word }) => void preload(word.chamorro));
    ask(next[0].word.chamorro);
  };

  const start = async () => {
    if (starting.current || unresolved) return;
    starting.current = true;
    openPlayer();
    setRefused(false);
    try {
      if (!canUse('game') || !(await tryUse('game'))) { setRefused(true); return; }
      save.reset();
      saved.current = false;
      setTally(NOTHING);
      setPractice('no');
      open(dealRounds(topic.words, ROUNDS));
      void preload(PRAISE);
    } finally { starting.current = false; }
  };

  const pick = (word: HeardWord) => {
    if (picked || !ready) return;
    setPicked(word);
    const isIt = word === round.word;
    void say(isIt ? PRAISE : round.word.chamorro);
    if (practicing) {
      // A word that is still missed comes back at the end.
      if (!isIt) setRounds(all => [...all, askFor(round.word, topic.words)]);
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
      ask(rounds[at + 1].word.chamorro);
      return;
    }
    stop();
    setStage('complete');
    if (practicing) { setPractice('done'); return; }
    if (!isSignedIn || saved.current) return;
    saved.current = true;
    save.mutate({
      client_attempt_id: getRoundAttemptId(), game_type: game, score, stars: starsFor(score), difficulty: 'easy',
      category_id: topic.id, category_title: topic.name,
    });
  };

  const header = (subtitle: string, progress?: number) => (
    <GamePageHeader title={title} subtitle={subtitle} icon={Headphones} hasSpeech={stage !== 'setup'} maxWidthClassName={WIDE}
      below={progress !== undefined && <LearnerProgress value={progress} label={practicing ? 'Practice progress' : 'Game progress'} />} />
  );
  const upgrade = refused && !startStatus.error && !startStatus.pending && <UpgradePrompt feature="game" onClose={() => setRefused(false)} />;
  const limit = usage ? getLimit('game') ?? -1 : -1; // Nothing until the server has said how many are used
  const left = Math.max(0, limit - getCount('game'));
  const allowance = <p className="min-h-6 text-center text-base text-muted">{limit < 0 ? '' : left ? `You have ${left} free ${left === 1 ? 'game' : 'games'} left today.` : `You have used today’s ${limit} free games.`}</p>;

  if (stage === 'setup') return (
    <GamePage guard={guard} startStatus={startStatus} stage={stage} fit>
      {header(topic.name)}
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 px-4 py-4 short:max-w-3xl short:gap-2 short:py-2 lg:pt-14">
        <ul aria-hidden="true" className="grid grid-cols-4 gap-2 short:hidden">
          {topic.words.slice(0, 4).map(word => <li key={word.chamorro} className="flex aspect-square items-center justify-center rounded-2xl bg-coral-100 p-2"><WordArt word={word} className="!h-full !w-full" /></li>)}
        </ul>
        <h2 className="text-balance text-center text-2xl font-extrabold tracking-tight sm:text-3xl">Hear a word. Tap its picture.</h2>
        <button type="button" onClick={() => void start()} disabled={startStatus.pending} className={`${mainAction} !min-h-16 !text-xl`}>
          <Play className="h-7 w-7 fill-current" aria-hidden="true" /> Play
        </button>
        {allowance}
        <div>
          <button type="button" aria-expanded={choosing} onClick={() => setChoosing(shown => !shown)} className={`${secondAction} justify-between !px-3`}>
            <span className="flex min-w-0 items-center gap-3"><Spot name={topicSpot(topic.id)} className="!h-9 !w-9" /> {topic.name}</span>
            <span className="text-coral-700">{choosing ? 'Close' : 'Change'}</span>
          </button>
          {choosing && (
            <ul className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] gap-2" aria-label="Topics">
              {topics.map(one => (
                <li key={one.id}>
                  <button type="button" aria-pressed={one === topic} onClick={() => { setTopic(one); tabStorage.set(topicKey(game), one.id); setChoosing(false); }}
                    className={`flex min-h-24 w-full flex-col items-center justify-center gap-1 rounded-2xl border-2 px-2 py-2 text-base font-semibold ${one === topic ? 'border-coral-600 bg-coral-100' : 'border-cream-300 bg-surface dark:border-brown-700'}`}>
                    <Spot name={topicSpot(one.id)} className="!h-11 !w-11" /> {one.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <VoiceNote><p>{GAME_CONTENT_TRUST.summary}</p></VoiceNote>
      </main>
      {upgrade}
    </GamePage>
  );

  if (stage === 'playing') {
    const { word, options } = round;
    const line = picked ? `${right ? PRAISE : 'Not quite.'} It means ${lower(word.english)}.`
      : silent ? 'No sound. Tap to try again, or read the word out loud.' : loading ? 'Getting the sound…' : 'Tap to hear it again';
    const Sound = loading ? Loader2 : silent ? VolumeX : Volume2;
    return (
      <GamePage guard={guard} startStatus={startStatus} stage={stage} fit>
        {header(practicing ? `Practice, ${rounds.length - at} to go` : `${at + 1} of ${rounds.length}`, ((at + (picked ? 1 : 0)) / rounds.length) * 100)}
        <main className={`listen-round mx-auto w-full px-4 ${WIDE}`}>
          <p role="status" className="sr-only">{picked ? `${right ? 'Right.' : 'Not quite.'} ${word.chamorro} means ${lower(word.english)}.` : silent ? line : ''}</p>
          <button ref={wordButton} type="button" onClick={() => void say(word.chamorro)} aria-label={`Hear ${word.chamorro} again`}
            className={`listen-word selectable flex min-w-0 items-center gap-4 rounded-3xl p-4 text-left ${silent ? 'bg-amber-50 dark:bg-amber-950' : 'bg-teal-100 dark:bg-teal-900/50'}`}>
            <span className={`flex h-16 w-16 flex-none items-center justify-center rounded-full text-white bigtext:h-[56px] bigtext:w-[56px] short:h-[56px] short:w-[56px] ${silent ? 'bg-amber-700' : 'bg-teal-700'}`}>
              <Sound className={`h-8 w-8 bigtext:h-[28px] bigtext:w-[28px] short:h-[28px] short:w-[28px] ${loading ? 'animate-spin motion-reduce:animate-none' : speaking ? 'animate-pulse motion-reduce:animate-none' : ''}`} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span lang="ch" className="block break-words font-chamorro text-3xl font-semibold leading-tight bigtext:text-[min(1.875rem,9vw)] short:!text-[min(1.875rem,5vw)] lg:text-5xl">{word.chamorro}</span>
              <span className="mt-1 block min-h-12 text-base leading-6">{line}</span>
            </span>
          </button>
          <div role="group" aria-label="Pictures" className="listen-pictures">
            {options.map(option => {
              const isRight = picked && option === word;
              return (
                <button key={option.chamorro} type="button" aria-label={option.english} aria-disabled={Boolean(picked) || !ready} onClick={() => pick(option)}
                  className={`listen-picture selectable relative flex min-w-0 flex-col rounded-3xl border-2 p-2 transition-opacity motion-reduce:transition-none ${isRight ? 'border-emerald-600 bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-950' : option === picked ? 'border-dashed border-brown-400 bg-surface' : `border-cream-300 bg-surface dark:border-brown-700 ${picked ? 'opacity-40' : ''}`}`}>
                  <span className="relative min-h-0 flex-1"><WordArt word={option} className="absolute inset-0 m-auto !h-full !w-full" /></span>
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
              : <p className="flex min-h-14 items-center justify-center text-center text-base text-muted">Tap the picture you hear</p>}
          </div>
        </main>
      </GamePage>
    );
  }

  const again = missed.length === 1 ? 'the word you missed' : `the ${missed.length} words you missed`;
  return (
    <GamePage guard={guard} startStatus={startStatus} stage={stage}>
      {header('Done', 100)}
      <main className={`mx-auto grid gap-8 px-4 py-6 short:!py-3 lg:py-10 ${missed.length ? `lg:grid-cols-[1fr_1.1fr] lg:gap-16 ${WIDE}` : 'max-w-xl'}`}>
        <div className="min-w-0 text-center">
          <div aria-hidden="true"><Bloom petals={petalsFor(known, ROUNDS)} className="mx-auto !h-36 !w-36 bigtext:!h-24 bigtext:!w-24 short:!h-20 short:!w-20" /></div>
          <h2 ref={heading} tabIndex={-1} className="mt-2 text-3xl font-extrabold tracking-tight focus:outline-none">{known} of {ROUNDS} right</h2>
          <p className="mt-1 text-lg">{score} points</p>
          {isSignedIn && <div className="min-h-9"><GameSaveStatus mutation={save} /></div>}
          <div className="mx-auto mt-4 max-w-xl space-y-3">
            <button type="button" onClick={() => void start()} disabled={unresolved || startStatus.pending} className={mainAction}><RotateCcw className="h-6 w-6" aria-hidden="true" /> Play again</button>
            {missed.length > 0 && (practice === 'done'
              ? <p className="flex min-h-12 items-center justify-center gap-2 text-base font-semibold"><Check className="h-5 w-5 flex-none text-emerald-700 dark:text-emerald-300" aria-hidden="true" /> You know {missed.length === 1 ? 'that word' : 'those words'} now</p>
              : <button type="button" disabled={unresolved} onClick={() => { openPlayer(); setPractice('now'); open(missed.map(word => askFor(word, topic.words))); }} className={secondAction}><Headphones className="h-5 w-5" aria-hidden="true" /> Practice {again}</button>)}
            <Link to={back.to} replace className={thirdAction}>{back.label === 'Back to games' ? 'More games' : back.label}</Link>
            {allowance}
          </div>
        </div>
        {missed.length > 0 && (
          <section aria-labelledby="missed-words" className="min-w-0">
            <h2 id="missed-words" className="text-xl font-bold">Words to hear again</h2>
            <ul className="mt-2 divide-y divide-cream-300 dark:divide-brown-700">
              {missed.map(word => (
                <li key={word.chamorro} className="flex items-center gap-4 py-3">
                  <WordArt word={word} className="!h-14 !w-14 flex-none" />
                  <span className="min-w-0 flex-1"><span lang="ch" className="block break-words font-chamorro text-xl font-semibold leading-tight">{word.chamorro}</span> <span className="block text-base text-muted">{word.english}</span></span>
                  <PronunciationButton text={word.chamorro} label="Hear it" />
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      {upgrade}
    </GamePage>
  );
}
