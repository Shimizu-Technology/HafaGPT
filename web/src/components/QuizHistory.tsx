import { useCallback, useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuizHistory } from '../hooks/useQuizQuery';
import { quizWhen } from '../lib/quizWhen';
import { appRoutes, currentAppPath, positivePageFromSearch } from '../lib/routes';
import { Button } from './Button';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { PageLoading, PageNotice } from './PageState';
import { QuizRow } from './study/QuizRow';

export function QuizHistory() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const page = positivePageFromSearch(searchParams.get('page'));
  const perPage = 20;
  const { data, isLoading, error, refetch } = useQuizHistory(page, perPage);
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
  return (
    <LearnerPageShell>
      <LearnerPageHeader title="Quiz history" subtitle={data ? `${pagination.total_count} ${pagination.total_count === 1 ? 'quiz' : 'quizzes'} finished` : 'Your finished quizzes'} spot="quiz" backTo="/dashboard" backLabel="Back to progress" maxWidthClassName={WIDE} />
      <main className={`mx-auto px-4 py-6 sm:py-8 ${WIDE}`}>
        {isLoading ? (
          <PageLoading label="Loading your quiz history…" className="min-h-64" />
        ) : error ? (
          <PageNotice alert title="Quiz history did not load" action={<Button size="large" onClick={() => refetch()}>Try again</Button>}>Your results are still saved. Try loading this page again.</PageNotice>
        ) : !results.length ? (
          <PageNotice title="No quizzes yet" action={<Link to="/quiz" className="action-button action-primary min-h-12">Choose a quiz</Link>}>Take a short quiz and your result will show here.</PageNotice>
        ) : (
          <>
            <h2 className="sr-only">Your results</h2>
            <ul className="grid gap-x-10 lg:grid-cols-2">
              {results.map(result => (
                <QuizRow key={result.id} quiz={result.category_id} to={appRoutes.quizReview(result.id, { returnTo })} title={result.category_title || 'Quiz'}
                  end={<span className="flex-none text-right text-base"><span className="block text-lg font-bold">{Math.round(result.percentage)}%</span><span className="block text-muted">{result.score} of {result.total}</span></span>}>
                  {result.category_id.startsWith('dict-') && 'Dictionary quiz · '}
                  <time dateTime={result.created_at}>{quizWhen(result.created_at)}</time>
                </QuizRow>
              ))}
            </ul>

            {pagination.total_pages > 1 && (
              <nav className="mt-6 flex flex-wrap items-center justify-between gap-3" aria-label="Quiz history pages">
                <p className="text-base text-muted">Page {pagination.page} of {pagination.total_pages}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="secondary" onClick={() => setPage(Math.max(1, page - 1))} disabled={!pagination.has_prev}><ChevronLeft className="h-5 w-5" aria-hidden="true" /> Previous</Button>
                  <Button variant="secondary" onClick={() => setPage(page + 1)} disabled={!pagination.has_next}>Next <ChevronRight className="h-5 w-5" aria-hidden="true" /></Button>
                </div>
              </nav>
            )}
          </>
        )}
      </main>
    </LearnerPageShell>
  );
}
