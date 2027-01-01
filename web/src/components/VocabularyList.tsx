import { useEffect, useRef, useState } from 'react';
import { useUser } from '@clerk/clerk-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useRecordings } from '../hooks/useSpeech';
import { useVocabularyCategories, useVocabularySearch } from '../hooks/useVocabularyQuery';
import { findPhrases, mainWord } from '../data/sayIt';
import { clearRecentWords, recentWords } from '../lib/recentWords';
import { appRoutes, currentAppPath } from '../lib/routes';
import { DictionaryEntryList, DictionaryEntryRow } from './DictionaryEntryRow';
import { DictionarySearch } from './DictionarySearch';
import { RecordsError } from './RecordsError';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { PageLoading } from './PageState';
import { PronunciationButton } from './PronunciationButton';
import { PublicWordCardBoundary } from './PublicWordCardShell';
import { PublicWordOfTheDay } from './PublicWordOfTheDay';
import { DICTIONARY_SPOTS, Spot } from './SpotArt';
import { TTSDisclaimer } from './TTSDisclaimer';

const heading = 'text-2xl bigtext:text-[min(1.5rem,10.7vw)] font-bold tracking-tight';

export function VocabularyList() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const searchQuery = searchParams.get('q') ?? '';

  const { data: categoriesData, isLoading: categoriesLoading, isError: categoriesError, isFetching: categoriesFetching, refetch: retryCategories } = useVocabularyCategories();
  // Searches from two letters on.
  const { data: searchData, isLoading: searchLoading, isPlaceholderData: searchUpdating, isError: searchError, isFetching: searchFetching, refetch: retrySearch } = useVocabularySearch(searchQuery);

  const lastSearch = useRef<typeof searchData>();
  useEffect(() => { if (searchData) lastSearch.current = searchData; }, [searchData]);
  const displayedSearch = searchData ?? (searchError ? lastSearch.current : undefined);
  const isSearching = searchQuery.length >= 2;
  const searchResults = displayedSearch?.results || [];
  const phrases = isSearching ? findPhrases(searchQuery) : [];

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

  const isRecorded = useRecordings();
  const { user, isLoaded } = useUser();
  const owner = user?.id;
  const [, setCleared] = useState(0);
  const recent = isLoaded ? recentWords(owner) : [];
  const returnTo = currentAppPath(location.pathname, location.search, location.hash);

  return (
    <LearnerPageShell>
      <LearnerPageHeader
        title="Dictionary"
        subtitle={categoriesData ? `Search ${categoriesData.total_words.toLocaleString()} entries in Chamorro or English` : 'Search all the entries in Chamorro or English'}
        spot="dictionary"
        maxWidthClassName={WIDE}
        below={<DictionarySearch value={searchQuery} onChange={setSearchQuery} label="Search all Chamorro words" clearLabel="Clear dictionary search" placeholder="Look up any word" />}
      />

      <main className={`mx-auto px-4 py-5 sm:py-8 ${WIDE}`}>
        {phrases.length > 0 && (
          <section aria-labelledby="phrases-heading" className="mb-8">
            <h2 id="phrases-heading" className={heading}>{phrases.length === 1 ? 'A phrase you can say' : 'Phrases you can say'}</h2>
            <ul className="mt-2 sm:max-w-2xl">
              {phrases.map(phrase => (
                <li key={phrase.entryId} className="flex min-h-[4.5rem] items-center justify-between gap-3 bigtext:flex-wrap border-b border-cream-300 py-2 dark:border-brown-700">
                  <div className="min-w-0">
                    <p lang="ch" className="break-words font-chamorro text-[1.375rem] font-semibold leading-tight">{phrase.chamorro}</p>
                    <p className="text-base text-muted">{phrase.english}</p>
                  </div>
                  {phrase.soundKey ? <PronunciationButton text={phrase.soundKey} label="Hear it" /> : <span className="flex-none text-base text-muted">No recording yet</span>}
                </li>
              ))}
            </ul>
            {phrases.some(phrase => phrase.soundKey) && <TTSDisclaimer variant="inline" className="mt-3" />}
          </section>
        )}

        {isSearching && (
          <section aria-labelledby="search-heading" className="min-h-[60vh]">
            {searchError && <RecordsError title="Dictionary search is unavailable" hasData={Boolean(displayedSearch)} retrying={searchFetching} onRetry={() => void retrySearch()} />}
            {searchLoading ? (
              <PageLoading label="Searching…" className="min-h-60" />
            ) : displayedSearch ? (
              <>
                <h2 id="search-heading" aria-live="polite" className="mb-3 text-base font-semibold text-muted">
                  {!searchUpdating && !searchError && phrases.length > 0 && searchResults.length === 0 ? 'The rest of the dictionary has words, not sentences.' : searchUpdating ? 'Searching...' : <>{displayedSearch.query !== searchQuery ? `Last loaded results for “${displayedSearch.query}”: ` : ''}{searchResults.length >= 50 ? 'First 50 results' : `${searchResults.length} result${searchResults.length !== 1 ? 's' : ''} found`}</>}
                </h2>
                {searchUpdating && displayedSearch.query !== searchQuery && <p className="mb-3 text-base text-muted">Showing the last loaded results while this search finishes.</p>}
                {searchResults.length > 0 ? (
                  <>
                  <DictionaryEntryList>
                    {searchResults.map((word, index) => (
                      <DictionaryEntryRow
                        key={word.word_id ?? word.source_id ?? `${word.chamorro}-${index}`}
                        word={word}
                        returnTo={returnTo}
                        showAudio={isRecorded(word.chamorro)}
                        recordedOnly
                      />
                    ))}
                  </DictionaryEntryList>
                  {searchResults.some(word => isRecorded(word.chamorro)) && !phrases.some(phrase => phrase.soundKey) && <TTSDisclaimer variant="inline" className="mt-3" />}
                  </>
                ) : !searchError ? (
                  <div className="min-h-28">
                    {!searchUpdating && phrases.length === 0 && <NothingFound query={searchQuery} />}
                  </div>
                ) : null}
              </>
            ) : null}
          </section>
        )}

        {!isSearching && recent.length > 0 && (
          <section aria-labelledby="recent-heading" className="mb-8">
            <div className="flex flex-wrap items-center justify-between gap-x-4">
              <h2 id="recent-heading" className="text-base font-semibold">Words you looked up</h2>
              <button type="button" onClick={() => { clearRecentWords(owner); setCleared(times => times + 1); }} className="min-h-11 text-base font-semibold text-coral-700 underline underline-offset-4">Clear</button>
            </div>
            <div className="-mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
              <ul className="flex min-w-max gap-2 bigtext:min-w-0 bigtext:flex-wrap">
                {recent.map(({ id, chamorro }) => (
                  <li key={id} className="min-w-0"><Link lang="ch" to={appRoutes.word(id, { returnTo })} className="inline-flex min-h-11 items-center rounded-full border border-brown-300 px-4 font-chamorro text-lg font-semibold [overflow-wrap:anywhere] dark:border-brown-500">{chamorro}</Link></li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {!isSearching && (
          <div className="grid gap-10 lg:grid-cols-[minmax(16rem,1fr)_1.7fr] lg:gap-12">
            <PublicWordCardBoundary><PublicWordOfTheDay /></PublicWordCardBoundary>
            <section aria-labelledby="topics-heading">
              <h2 id="topics-heading" className={heading}>Browse by topic</h2>
              {categoriesError && <div className="mt-3"><RecordsError title="Dictionary categories are unavailable" hasData={Boolean(categoriesData)} retrying={categoriesFetching} onRetry={() => void retryCategories()} /></div>}
              {categoriesLoading ? (
                <PageLoading label="Loading the topics…" className="min-h-[40rem] lg:min-h-96" />
              ) : categoriesData ? (
                <ul className="mt-3 grid grid-cols-2 gap-3 bigtext:grid-cols-1 sm:grid-cols-[repeat(auto-fill,minmax(min(100%,11rem),1fr))] sm:gap-4">
                  {categoriesData.categories.map((category) => (
                    <li key={category.id}>
                      <Link to={appRoutes.vocabularyCategory(category.id)} className="pressable flex h-full min-h-36 flex-col items-start justify-between gap-2 rounded-2xl bg-surface-subtle p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role [@media(hover:hover)]:hover:bg-cream-200 dark:[@media(hover:hover)]:hover:bg-brown-700">
                        <Spot name={DICTIONARY_SPOTS[category.id] ?? 'dictionary'} className="!h-14 !w-14" />
                        <span>
                          <span className="block text-lg font-semibold leading-snug">{category.title}</span>
                          <span className="block text-base text-muted">{category.word_count} words</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          </div>
        )}
      </main>
    </LearnerPageShell>
  );
}

/** Words only: a sentence comes back empty, so say that and point somewhere that can help. */
function NothingFound({ query }: { query: string }) {
  const sentence = /\S\s+\S/.test(query.trim());
  const word = sentence ? mainWord(query) : undefined;
  // Offered only once the dictionary has it.
  const { data } = useVocabularySearch(word ?? '');
  const offered = word && data?.query === word && data.results.length > 0;
  return (
    <div className="max-w-xl space-y-3 text-lg">
      <p className="font-semibold">{sentence ? "We don't have that phrase yet." : `No words found matching "${query}"`}</p>
      <p className={offered ? undefined : 'text-base text-muted'}>
        {offered ? <>Try <Link to={`/vocabulary?q=${encodeURIComponent(word)}`} className="text-link text-link--word">{word}</Link></>
          : sentence ? 'Try the most important word on its own.' : 'Check the spelling, or try the English word. You can leave out marks like å and \'.'}
      </p>
      {sentence && (
        <Link to="/chat?intent=translate" className="inline-flex min-h-11 items-center gap-2 text-base font-semibold text-coral-700 underline underline-offset-4">
          Ask the tutor to translate it <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      )}
      {sentence && <p className="!mt-0 text-base text-muted">The tutor is AI and can be wrong. It needs a free account.</p>}
    </div>
  );
}
