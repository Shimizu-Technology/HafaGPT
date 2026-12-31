import { PageLoading } from './PageState';
import { useEffect, useRef } from 'react';
import { Link, useLocation, useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Loader2 } from 'lucide-react';
import { useCategoryWordPages } from '../hooks/useVocabularyQuery';
import { DictionaryEntryList, DictionaryEntryRow } from './DictionaryEntryRow';
import { DictionarySearch } from './DictionarySearch';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { ContentTrustNote } from './ContentTrustNote';
import { TTSDisclaimer } from './TTSDisclaimer';
import { DICTIONARY_CONTENT_TRUST } from '../data/contentTrust';
import { DICTIONARY_SPOTS } from './SpotArt';
import { RecordsError } from './RecordsError';
import { colorSample } from '../lib/gloss';
import { NotFoundError } from '../lib/readState';
import { currentAppPath } from '../lib/routes';

const PAGE_SIZE = 50;

/** Show a dictionary category and the trust metadata returned for its entries. */
export function VocabularyCategory() {
  const { categoryId } = useParams<{ categoryId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const searchQuery = searchParams.get('q') ?? '';
  
  const { data: pages, isLoading, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage, isFetching, isPlaceholderData, isFetchNextPageError } = useCategoryWordPages(categoryId, searchQuery, PAGE_SIZE);
  const lastLoaded = useRef<{ categoryId: string | undefined; query: string; pages: typeof pages }>();
  useEffect(() => {
    if (pages && !isPlaceholderData) lastLoaded.current = { categoryId, query: searchQuery, pages };
  }, [pages, categoryId, searchQuery, isPlaceholderData]);
  const fallback = error && lastLoaded.current?.categoryId === categoryId ? lastLoaded.current : undefined;
  const displayedPages = pages ?? fallback?.pages;
  const data = displayedPages?.pages[0];
  const category = data?.category;
  const totalWords = data?.total ?? 0;
  const words = displayedPages?.pages.flatMap(page => page.words) ?? [];

  const setSearchQuery = (query: string) => {
    const nextParams = new URLSearchParams(searchParams);
    if (query) nextParams.set('q', query);
    else nextParams.delete('q');
    const nextSearch = nextParams.toString();
    navigate(currentAppPath(
      location.pathname,
      nextSearch ? `?${nextSearch}` : '',
      location.hash,
    ), { replace: true });
  };
  
  const hasMore = hasNextPage && !isPlaceholderData;
  const filteredWords = words;
  const returnTo = currentAppPath(location.pathname, location.search, location.hash);

  // Loading state
  if (isLoading) {
    return (
      <LearnerPageShell><PageLoading label="Loading words…" className="min-h-[80vh]" /></LearnerPageShell>
    );
  }

  // "Not found" only when the server said so. Anything else is a topic we couldn't load.
  if (!category) {
    const missing = error instanceof NotFoundError || Boolean(data);
    return (
      <LearnerPageShell>
        <LearnerPageHeader
          title={missing ? 'Category not found' : 'Dictionary category is unavailable'}
          backTo="/vocabulary"
          backLabel="Back to dictionary"
          maxWidthClassName={WIDE}
          below={!missing ? <DictionarySearch value={searchQuery} onChange={setSearchQuery} label="Search in this category" clearLabel="Clear category search" placeholder="Search in this category" /> : undefined}
        />
        <main className={`mx-auto px-4 py-6 ${WIDE}`}>
          {!missing
            ? <RecordsError title="Dictionary words are unavailable" retrying={isFetching} onRetry={() => void refetch()} />
            : <p className="text-lg">The link may be old. Every topic is in the <Link to="/vocabulary" replace className="font-semibold text-coral-700 underline underline-offset-4">dictionary</Link>.</p>}
        </main>
      </LearnerPageShell>
    );
  }

  return (
    <LearnerPageShell>
      <LearnerPageHeader
        title={category.title}
        subtitle={error || isPlaceholderData ? 'Last loaded words' : `${data?.category_total ?? totalWords} words`}
        backTo="/vocabulary"
        backLabel="Back to dictionary"
        spot={DICTIONARY_SPOTS[category.id]}
        maxWidthClassName={WIDE}
        below={<DictionarySearch value={searchQuery} onChange={setSearchQuery} label={`Search in ${category.title}`} clearLabel="Clear category search" placeholder={`Search in ${category.title}`} />}
      />

      <main className={`mx-auto px-4 py-5 sm:py-6 ${WIDE}`}>
        {error && <RecordsError title={isFetchNextPageError ? 'More dictionary words are unavailable' : 'Dictionary words are unavailable'} hasData={Boolean(displayedPages)} retrying={isFetching} onRetry={() => { if (isFetchNextPageError) void fetchNextPage(); else void refetch(); }} />}
        {fallback && !pages && <p className="mb-3 text-base text-brown-700 dark:text-cream-200">Last loaded results{fallback.query ? ` for “${fallback.query}”` : ''}.</p>}
        <h2 className="sr-only">Dictionary entries</h2>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-8 gap-y-1">
          <TTSDisclaimer variant="inline" />
          <p className="min-h-6 text-base text-muted" aria-live="polite">{isFetching ? 'Searching…' : !error && searchQuery ? `${words.length} of ${totalWords} matches` : ''}</p>
        </div>
        {/* Word List */}
        <DictionaryEntryList>
          {filteredWords.map((word, index) => (
            <DictionaryEntryRow
              key={word.word_id ?? word.source_id ?? `${word.chamorro}-${index}`}
              word={word}
              returnTo={returnTo}
              swatch={categoryId === 'colors' ? colorSample(word.definition) : undefined}
            />
          ))}
        </DictionaryEntryList>

        {filteredWords.length === 0 && searchQuery && !isFetching && !error && (
          <div className="min-h-28 space-y-2">
            <p className="text-lg font-semibold">No words found matching "{searchQuery}"</p>
            <p className="text-base text-muted">This looks in {category.title} only.</p>
            <Link replace to={`/vocabulary?q=${encodeURIComponent(searchQuery)}`} className="inline-flex min-h-11 items-center gap-2 text-base font-semibold text-coral-700 underline underline-offset-4">
              Search the whole dictionary <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        )}

        {hasMore && (
          <button type="button" onClick={() => void fetchNextPage()} disabled={isFetchingNextPage} className="action-button action-secondary mt-5 min-h-12 w-full sm:w-auto sm:px-8">
            {isFetchingNextPage ? <><Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden="true" /> Loading more…</> : `Show more (${totalWords - words.length} left)`}
          </button>
        )}

        <ContentTrustNote trust={DICTIONARY_CONTENT_TRUST} className="mt-6" />
      </main>
    </LearnerPageShell>
  );
}
