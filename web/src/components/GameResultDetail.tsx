import { ArrowRight } from 'lucide-react';
import { useAuth } from '@clerk/clerk-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { findCuratedConceptIndex } from '../data/conceptEvidence';
import { GAME_CONTENT_TRUST } from '../data/contentTrust';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { getTopic } from '../data/learningPath';
import { useGameResultRecord } from '../hooks/useActivityResults';
import { withGameConceptReview } from '../lib/conceptReview';
import { gameMisses, missedQuestions } from '../lib/gameMisses';
import { gamePetals, petalRule } from '../lib/gamePetals';
import { roundInWords, roundLevel, savedGame } from '../lib/gameRecords';
import { playAgainPath } from '../lib/playAgain';
import { quizMinutes, quizWhen } from '../lib/quizWhen';
import { NotFoundError } from '../lib/readState';
import { appRoutes, safeInternalReturnPath } from '../lib/routes';
import { missedAgain } from '../lib/trivia';
import { Button } from './Button';
import { ContentTrustNote } from './ContentTrustNote';
import { Bloom } from './day/DayScenes';
import './day/day.css';
import { GameSpot } from './games/GameSpot';
import { WordsToHear } from './games/WordsToHear';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { PageLoading, PageNotice } from './PageState';
import { RecordsError } from './RecordsError';
import { AnswerList } from './study/AnswerList';
import { mainAction, secondAction, thirdAction } from './study/DeckFinished';

/** One finished game from the history: how it went, and the words that were in it when they were saved. */
export function GameResultDetail() {
  const { resultId } = useParams<{ resultId: string }>();
  const [searchParams] = useSearchParams();
  const { userId } = useAuth();
  const { data: result, isLoading, isFetching, error, refetch } = useGameResultRecord(resultId);
  const backTo = safeInternalReturnPath(searchParams.get('return_to'), appRoutes.gameHistory);
  const from = backTo.split(/[?#]/)[0];
  const backLabel = backTo.startsWith(appRoutes.topic('')) ? 'Back to topic' : from === appRoutes.gameHistory ? 'Back to game history' : from === '/dashboard' ? 'Back to progress' : 'Back to where you were';

  const missing = error instanceof NotFoundError;
  if (missing || !result) {
    return (
      <LearnerPageShell>
        <LearnerPageHeader title="Game result" backTo={backTo} backLabel={backLabel} maxWidthClassName={WIDE} />
        <main>
          {isLoading ? <PageLoading label="Loading your game result…" className="min-h-64" /> : (
            <PageNotice alert title={missing ? 'This game was not found' : 'This game did not load'} action={<>
              {!missing && <Button size="large" onClick={() => void refetch()}>Try again</Button>}
              <Link replace to={backTo} className="action-button action-secondary min-h-12">{backLabel}</Link>
            </>}>{missing ? 'It may belong to another account. Your saved progress has not changed.' : 'Your result is still saved. Check your connection, then try again.'}</PageNotice>
          )}
        </main>
      </LearnerPageShell>
    );
  }

  const game = savedGame(result.game_type);
  const petals = gamePetals(result);
  const topic = getTopic(result.learning_topic_id || '');
  const cards = DEFAULT_FLASHCARD_DECKS[result.category_id]?.cards;
  const words = !topic || !cards ? [] : result.concept_ids.flatMap(id => {
    const at = findCuratedConceptIndex(result.category_id, id);
    return at === null || !cards[at] ? [] : [{ id, card: cards[at], to: withGameConceptReview(result.category_id, id, result.id) }];
  });
  const missed = gameMisses(userId, result.id);
  const questions = missedAgain(missedQuestions(userId, result.id));
  const withWords = words.length > 0 || missed.length > 0 || questions.length > 0;
  const allRight = result.pairs != null && result.pairs === result.moves;
  const notKept = result.game_type !== 'cultural_trivia' ? ' The words of this round were not saved here.' : allRight ? '' : ' The questions of this round were not saved here.';
  const round = [roundInWords(result), roundLevel(result)].filter(Boolean).join(' · ');
  return (
    <LearnerPageShell>
      <LearnerPageHeader title={game.title} subtitle={result.category_title && result.category_title !== game.title ? result.category_title : 'Game result'} backTo={backTo} backLabel={backLabel} maxWidthClassName={WIDE} />
      <main className={`mx-auto px-4 py-6 short:!py-3 lg:py-10 ${withWords ? WIDE : 'max-w-xl'}`}>
        {error && <RecordsError title="This result could not be refreshed" hasData retrying={isFetching} onRetry={() => void refetch()} />}
        <div className={`grid gap-8 ${withWords ? 'lg:grid-cols-[1fr_1.3fr] lg:grid-rows-[auto_1fr] lg:gap-x-16' : ''}`}>
          <div className="min-w-0 text-center">
            <GameSpot to={game.to} className="mx-auto !h-32 !w-32 bigtext:!h-24 bigtext:!w-24 short:!h-20 short:!w-20 lg:!h-40 lg:!w-40" />
            <h2 className="mt-2 text-balance text-3xl font-extrabold tracking-tight bigtext:text-[min(1.875rem,10.7vw)]">{result.score.toLocaleString()} points</h2>
            {petals != null && <p className="mt-1 flex items-center justify-center gap-1.5 text-lg font-bold">{petals} of 5 <span aria-hidden="true"><Bloom petals={petals} className="h-8 w-8" /></span><span className="sr-only">petals</span></p>}
            {round && <p className="mt-1 text-lg">{round}</p>}
            <p className="text-base text-muted">{petalRule(result)}</p>
            <p className="text-base text-muted"><time dateTime={result.created_at}>{quizWhen(result.created_at)}</time>{result.time_seconds ? ` · ${quizMinutes(result.time_seconds)}` : ''}</p>
            <div className="mx-auto mt-5 max-w-xl space-y-3">
              <Link to={playAgainPath(result)} className={mainAction}>{game.to === appRoutes.games ? 'Play a game' : 'Play again'} <ArrowRight className="h-5 w-5" aria-hidden="true" /></Link>
              {topic && <Link to={appRoutes.topic(topic.id)} className={secondAction}>Go to {topic.title}</Link>}
              {game.to !== appRoutes.games && <Link to={appRoutes.games} className={topic ? thirdAction : secondAction}>Choose another game</Link>}
            </div>
          </div>
          {withWords && <div className="min-w-0 space-y-8 lg:row-span-2">
            {missed.length > 0 && <WordsToHear title={missed.length === 1 ? 'The word you missed' : 'Words you missed'} words={missed}><p className="mt-2 text-base text-muted">{missed.length === 1 ? 'It is' : 'They are'} kept in this browser only.</p></WordsToHear>}
            {questions.length > 0 && <section aria-labelledby="missed-questions" className="min-w-0">
              <h2 id="missed-questions" className="sr-only">{questions.length === 1 ? 'The question you missed' : 'Questions you missed'}</h2>
              <AnswerList answers={questions} />
              <p className="mt-2 text-base text-muted">{questions.length === 1 ? 'It is' : 'They are'} kept in this browser only.</p>
            </section>}
            {words.length > 0 && <section aria-labelledby="round-words" className="min-w-0">
              <h2 id="round-words" className="text-xl font-bold">Words in this round</h2>
              <ul className="mt-2 divide-y divide-cream-300 dark:divide-brown-700">
                {words.map(({ id, card, to }) => (
                  <li key={id}>
                    <Link to={to} className="group flex min-h-16 items-center gap-4 rounded-xl py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role">
                      <span className="min-w-0 flex-1 break-words"><span lang="ch" className="block font-chamorro text-xl font-semibold leading-tight">{card.front}</span> <span className="block text-base text-muted">{card.back}</span></span>
                      <span className="flex-none text-base font-semibold text-coral-700 underline underline-offset-4">See the card</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>}
          </div>}
          <div className="min-w-0 text-base text-muted">
            <p className="max-w-prose">The points are for this one round. They don't say how much Chamorro you know.{!withWords && notKept}</p>
            <ContentTrustNote trust={GAME_CONTENT_TRUST} className="mt-2" />
          </div>
        </div>
      </main>
    </LearnerPageShell>
  );
}
