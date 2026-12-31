import { useEffect } from 'react';
import { ChevronDown } from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useGameHistory } from '../hooks/useGamesQuery';
import { SAVED_GAMES, savedGame } from '../lib/gameRecords';
import { listWhen } from '../lib/quizWhen';
import { appRoutes, currentAppPath, positivePageFromSearch } from '../lib/routes';
import { Button } from './Button';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { PageLoading, PageNotice } from './PageState';
import { RecordsError } from './RecordsError';
import { GameRow } from './progress/GameRow';
import { HistoryPager } from './progress/HistoryPager';

/** Show a restorable, filterable list of the learner's saved game rounds. */
export function GameHistory() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const page = positivePageFromSearch(searchParams.get('page'));
  const requestedGameType = searchParams.get('game') || '';
  const gameType = SAVED_GAMES.some(({ type }) => type === requestedGameType)
    ? requestedGameType
    : undefined;
  const perPage = 20;
  const { data, isLoading, isFetching, error, refetch } = useGameHistory(page, perPage, gameType);
  const pagination = data?.pagination ?? {
    page: 1,
    per_page: perPage,
    total_count: 0,
    total_pages: 1,
    has_next: false,
    has_prev: false,
  };

  const updateSearch = (nextPage: number, nextGameType = gameType || '') => {
    const next = new URLSearchParams(searchParams);
    if (nextPage > 1) next.set('page', String(nextPage));
    else next.delete('page');
    if (nextGameType) next.set('game', nextGameType);
    else next.delete('game');
    const nextSearch = next.toString();
    navigate(currentAppPath(
      location.pathname,
      nextSearch ? `?${nextSearch}` : '',
      location.hash,
    ));
  };

  useEffect(() => {
    if (!data || data.pagination.total_count === 0) return;
    const lastPage = Math.max(1, data.pagination.total_pages);
    if (page > lastPage) {
      const next = new URLSearchParams(searchParams);
      if (lastPage > 1) next.set('page', String(lastPage));
      else next.delete('page');
      const nextSearch = next.toString();
      navigate(currentAppPath(
        location.pathname,
        nextSearch ? `?${nextSearch}` : '',
        location.hash,
      ), { replace: true });
    }
  }, [data, location.hash, location.pathname, navigate, page, searchParams]);

  const game = gameType && savedGame(gameType);
  const count = pagination.total_count;
  // An older answer stays on the page. Without rows there is nothing to keep, and an old "none" may be wrong by now.
  const failed = error && !data?.results.length;
  const returnTo = currentAppPath(location.pathname, location.search, location.hash);
  return (
    <LearnerPageShell>
      <LearnerPageHeader title="Game history" subtitle={data && !failed ? `${count} ${game ? `${game.title} ` : ''}${count === 1 ? 'game' : 'games'} finished` : 'Your finished games'} spot="games" backTo="/dashboard" backLabel="Back to progress" maxWidthClassName={WIDE} />

      <main className={`mx-auto px-4 py-6 sm:py-8 ${WIDE}`}>
        <label className="mb-4 block max-w-xs text-base font-semibold">
          Show
          <span className="relative mt-1 block">
            <select value={gameType || ''} onChange={event => updateSearch(1, event.target.value)} className="field pr-11 font-normal">
              <option value="">All games</option>
              {SAVED_GAMES.map(({ type, title }) => <option key={type} value={type}>{title}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden="true" />
          </span>
        </label>

        {isLoading ? (
          <PageLoading label="Loading your game history…" className="min-h-64" />
        ) : failed ? (
          <PageNotice alert title="Game history did not load" action={<Button size="large" onClick={() => void refetch()}>Try again</Button>}>Your results are still saved. Try loading this page again.</PageNotice>
        ) : !data?.results.length ? (
          <PageNotice title={game ? `No ${game.title} games yet` : 'No games yet'} action={<Link to={game ? game.to : appRoutes.games} className="action-button action-primary min-h-12">{game ? `Play ${game.title}` : 'Choose a game'}</Link>}>Finish a game and it shows here.</PageNotice>
        ) : (
          <>
            {error && <RecordsError title="Game history could not be refreshed" hasData retrying={isFetching} onRetry={() => void refetch()} />}
            <h2 className="sr-only">Your results</h2>
            <ul className="grid gap-x-10 lg:grid-cols-2">
              {data.results.map(result => <GameRow key={result.id} game={result} when={listWhen(result.created_at)} returnTo={returnTo} />)}
            </ul>
            <HistoryPager label="Game history pages" page={page} pagination={pagination} onPage={next => updateSearch(next)} />
          </>
        )}
      </main>
    </LearnerPageShell>
  );
}
