import { useCallback, useEffect } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuizHistory } from '../hooks/useQuizQuery';
import { listWhen } from '../lib/quizWhen';
import { appRoutes, currentAppPath, positivePageFromSearch } from '../lib/routes';
import { Button } from './Button';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { PageLoading, PageNotice } from './PageState';
import { RecordsError } from './RecordsError';
import { HistoryPager } from './progress/HistoryPager';
import { QuizRow } from './study/QuizRow';

export function QuizHistory() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const page = positivePageFromSearch(searchParams.get('page'));
  const perPage = 20;
  const { data, isLoading, isFetching, error, refetch } = useQuizHistory(page, perPage);
  const pagination = data?.pagination ?? {
    page: 1,
    total_pages: 1,
    total_count: 0,
    has_next: false,
    has_prev: false,
    per_page: perPage,
  };
  const returnTo = currentAppPath(location.pathname, location.search, location.hash);

  const setPage = useCallback((nextPage: number, replace = false) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage > 1) next.set('page', String(nextPage));
    else next.delete('page');
    const nextSearch = next.toString();
    navigate(currentAppPath(
      location.pathname,
      nextSearch ? `?${nextSearch}` : '',
      location.hash,
    ), { replace });
  }, [location.hash, location.pathname, navigate, searchParams]);

  useEffect(() => {
    if (!data || data.pagination.total_count === 0) return;
    const lastPage = Math.max(1, data.pagination.total_pages);
    if (page > lastPage) setPage(lastPage, true);
  }, [data, page, setPage]);

  const results = data?.results ?? [];
  // An older answer stays on the page. Without rows there is nothing to keep, and an old "none" may be wrong by now.
  const failed = error && !results.length;
  return (
    <LearnerPageShell>
      <LearnerPageHeader title="Quiz history" subtitle={data && !failed ? `${pagination.total_count} ${pagination.total_count === 1 ? 'quiz' : 'quizzes'} finished` : 'Your finished quizzes'} spot="quiz" backTo="/dashboard" backLabel="Back to progress" maxWidthClassName={WIDE} />
      <main className={`mx-auto px-4 py-6 sm:py-8 ${WIDE}`}>
        {isLoading ? (
          <PageLoading label="Loading your quiz history…" className="min-h-64" />
        ) : failed ? (
          <PageNotice alert title="Quiz history did not load" action={<Button size="large" onClick={() => refetch()}>Try again</Button>}>Your results are still saved. Try loading this page again.</PageNotice>
        ) : !results.length ? (
          <PageNotice title="No quizzes yet" action={<Link to="/quiz" className="action-button action-primary min-h-12">Choose a quiz</Link>}>Take a short quiz and your result will show here.</PageNotice>
        ) : (
          <>
            {error && <RecordsError title="Quiz history could not be refreshed" hasData retrying={isFetching} onRetry={() => void refetch()} />}
            <h2 className="sr-only">Your results</h2>
            <ul className="grid gap-x-10 lg:grid-cols-2">
              {results.map(result => (
                <QuizRow key={result.id} quiz={result.category_id} to={appRoutes.quizReview(result.id, { returnTo })} title={result.category_title || 'Quiz'}
                  end={<span className="flex-none text-right text-base bigtext:text-left"><span className="block text-lg font-bold">{Math.round(result.percentage)}%</span><span className="block text-muted">{result.score} of {result.total}</span></span>}>
                  {result.category_id.startsWith('dict-') && 'Dictionary quiz · '}
                  <time dateTime={result.created_at}>{listWhen(result.created_at)}</time>
                </QuizRow>
              ))}
            </ul>

            <HistoryPager label="Quiz history pages" page={page} pagination={pagination} onPage={setPage} />
          </>
        )}
      </main>
    </LearnerPageShell>
  );
}
