import { ArrowRight } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ALL_TOPICS } from '../data/learningPath';
import { useQuizResultDetail } from '../hooks/useQuizQuery';
import { opensExactCard, withConceptReview } from '../lib/conceptReview';
import { quizMinutes, quizWhen } from '../lib/quizWhen';
import { notScored } from '../lib/quizWords';
import { appRoutes, safeInternalReturnPath } from '../lib/routes';
import { verdictOf } from '../lib/standaloneQuizResume';
import { Button } from './Button';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { PageLoading, PageNotice } from './PageState';
import { RecordsError } from './RecordsError';
import { mainAction, secondAction } from './study/DeckFinished';
import { QuizScore } from './study/QuizScore';

/** One finished quiz from the history: the score, and every answer that was saved with it. */
export function QuizReview() {
  const { resultId } = useParams<{ resultId: string }>();
  const [searchParams] = useSearchParams();
  const { data: result, isLoading, isFetching, error, refetch } = useQuizResultDetail(resultId);
  const backTo = safeInternalReturnPath(searchParams.get('return_to'), '/dashboard/quiz-history');
  const returnsToTopic = backTo.startsWith(appRoutes.topic(''));
  const returnsToHistory = backTo.split(/[?#]/)[0] === '/dashboard/quiz-history';
  const backLabel = returnsToTopic ? 'Back to topic' : returnsToHistory ? 'Back to quiz history' : 'Back to where you were';

  if (!result) {
    return (
      <LearnerPageShell>
        <LearnerPageHeader title="Quiz review" backTo={backTo} backLabel={backLabel} maxWidthClassName={WIDE} />
        <main>
          {isLoading ? <PageLoading label="Loading your quiz review…" className="min-h-64" /> : (
            <PageNotice alert title={error ? 'This quiz did not load' : 'Quiz result not found'}
              action={<>
                {error && <Button size="large" onClick={() => refetch()}>Try again</Button>}
                <Link replace to={backTo} className="action-button action-secondary min-h-12">{returnsToTopic ? 'Return to topic' : returnsToHistory ? 'Quiz history' : 'Return to where you were'}</Link>
              </>}>
              Your saved progress has not changed. Try again, or go back.
            </PageNotice>
          )}
        </main>
      </LearnerPageShell>
    );
  }

  const topic = ALL_TOPICS.find(candidate => candidate.id === result.learning_topic_id) ?? ALL_TOPICS.find(candidate => candidate.quizCategory === result.category_id);
  const close = result.answers.filter(answer => answer.is_close).length;
  return (
    <QuizScore
      title={result.category_title || 'Quiz review'} subtitle={result.category_id.startsWith('dict-') ? 'Dictionary quiz · Review' : 'Review'}
      backTo={backTo} backLabel={backLabel} right={result.score} total={result.total}
      detail={<>
        <p className="mt-1 text-lg">{Math.round(result.percentage)}%{close > 0 && <>. <span>{notScored(close)}</span></>}</p>
        <p className="text-base text-muted"><time dateTime={result.created_at}>{quizWhen(result.created_at)}</time>{result.time_spent_seconds ? ` · ${quizMinutes(result.time_spent_seconds)}` : ''}</p>
      </>}
      above={error && <RecordsError title="This review could not be refreshed" hasData retrying={isFetching} onRetry={() => void refetch()} />}
      answers={result.answers.map(({ question_text, user_answer, correct_answer, is_correct, is_close, explanation, concept_id }) => {
        const card = !is_correct && concept_id && topic?.flashcardCategory ? withConceptReview(topic.flashcardCategory, concept_id, result.id) : null;
        return {
          question: question_text, said: user_answer, answer: correct_answer, verdict: verdictOf({ isCorrect: is_correct, isClose: !!is_close }), explanation,
          // A card that has left its deck since then has only the deck to open.
          action: card && <Link to={card} className="inline-flex min-h-11 items-center font-semibold text-coral-700 underline underline-offset-4">{opensExactCard(card) ? 'Review this exact card' : 'Review this deck'}</Link>,
        };
      })}
      noAnswers={<PageNotice title="Answer details were not saved" headingLevel={3}>Some older quizzes only kept the final score.</PageNotice>}
    >
      <Link to={`/quiz/${result.category_id}`} className={mainAction}>Try again <ArrowRight className="h-5 w-5" aria-hidden="true" /></Link>
      <Link replace to="/quiz" className={secondAction}>Choose another quiz</Link>
    </QuizScore>
  );
}
