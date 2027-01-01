import { useEffect, useRef } from 'react';
import { useUser } from '@clerk/clerk-react';
import { PageLoading } from './PageState';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { DICTIONARY_CONTENT_TRUST } from '../data/contentTrust';
import { useCategoryWordPages, useVocabularyWordById } from '../hooks/useVocabularyQuery';
import { NotFoundError } from '../lib/readState';
import { keepRecentWord } from '../lib/recentWords';
import { appRoutes, safeInternalReturnPath } from '../lib/routes';
import { ContentTrustNote } from './ContentTrustNote';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { RecordsError } from './RecordsError';
import { MoreMeaningsNote } from './MoreMeaningsNote';
import { SourceDoubtNote } from './SourceDoubtNote';
import { PronunciationButton } from './PronunciationButton';
import { TTSDisclaimer } from './TTSDisclaimer';

/** Show one exact, linkable dictionary record without fuzzy headword resolution. */
export function VocabularyWordPage() {
  const { wordId } = useParams<{ wordId: string }>();
  const [searchParams] = useSearchParams();
  const { data: word, isLoading, isFetching, error, refetch } = useVocabularyWordById(wordId);
  const opened = word?.word_id ?? wordId, chamorro = word?.chamorro;
  const { user, isLoaded } = useUser();
  const owner = user?.id;
  // Kept once, for the person who opened it. Signing out or changing accounts on this page opens nothing.
  const kept = useRef<string>();
  useEffect(() => {
    if (!isLoaded || !opened || !chamorro || kept.current === opened) return;
    kept.current = opened;
    keepRecentWord({ id: opened, chamorro }, owner);
  }, [isLoaded, opened, chamorro, owner]);
  const requestedReturnTo = searchParams.get('return_to');
  const safeRequestedReturnTo = safeInternalReturnPath(requestedReturnTo, '');
  const returnTo = safeRequestedReturnTo || appRoutes.vocabulary;
  const list = safeRequestedReturnTo.match(/^\/vocabulary\/([^/?#]+)(?:\?([^#]*))?/);
  const { data: listPages } = useCategoryWordPages(list ? decodeURIComponent(list[1]) : undefined, new URLSearchParams(list?.[2]).get('q') ?? '');
  const listWords = listPages?.pages.flatMap(page => page.words) ?? [];
  const position = listWords.findIndex(entry => entry.word_id === wordId);
  const next = position >= 0 ? listWords[position + 1] : undefined;
  const backLabel = !safeRequestedReturnTo ? 'Back to dictionary'
    : /^\/vocabulary\?(?:.*&)?q=/.test(safeRequestedReturnTo) ? 'Back to results'
    : safeRequestedReturnTo === '/' ? 'Back to My day'
    : 'Back to where you were';

  if (isLoading) {
    return (
      <LearnerPageShell><PageLoading label="Loading the word…" className="min-h-[80vh]" /></LearnerPageShell>
    );
  }

  if (!word && error instanceof NotFoundError) {
    return (
      <LearnerPageShell>
        <LearnerPageHeader title="Word not found" backTo={returnTo} backLabel={backLabel} maxWidthClassName={WIDE} />
        <main className={`mx-auto px-4 py-8 ${WIDE}`}>
          <p className="max-w-xl text-lg">The dictionary may have changed, or this link may be incomplete. Try <Link to="/vocabulary" className="font-semibold text-coral-700 underline underline-offset-4">searching for the word</Link>.</p>
        </main>
      </LearnerPageShell>
    );
  }

  if (!word) {
    return (
      <LearnerPageShell>
        <LearnerPageHeader title="This word isn’t loading" backTo={returnTo} backLabel={backLabel} maxWidthClassName={WIDE} />
        <main className={`mx-auto px-4 py-8 ${WIDE}`}>
          <RecordsError title="The dictionary is unavailable" retrying={isFetching} onRetry={() => void refetch()} />
        </main>
      </LearnerPageShell>
    );
  }

  return (
    <LearnerPageShell>
      <LearnerPageHeader
        title={word.chamorro || 'Untitled entry'}
        chamorroTitle={Boolean(word.chamorro)}
        backTo={returnTo}
        backLabel={backLabel}
        maxWidthClassName={WIDE}
        below={(
          <div className="flex items-center justify-between gap-4 bigtext:flex-wrap sm:justify-start sm:gap-8">
            <p className="min-w-0 max-w-2xl break-words text-xl leading-snug sm:text-2xl">
              {word.part_of_speech && <span className="mr-1 text-lg italic">{word.part_of_speech}</span>}{' '}
              <span>{word.definition || 'We don’t have a meaning for this word yet.'}</span>
            </p>
            {word.chamorro && <div className="big-sound flex-none"><PronunciationButton text={word.chamorro} label="Hear it" /></div>}
          </div>
        )}
      />

      <main className={`mx-auto grid gap-x-16 gap-y-8 px-4 py-6 sm:py-8 lg:grid-cols-2 ${WIDE}`}>
        <div className="space-y-6 empty:hidden">
          {error && <RecordsError title="The dictionary is unavailable" hasData retrying={isFetching} onRetry={() => void refetch()} />}
          {!!word.other_meanings?.length && (
            <section>
              <h2 className="text-2xl font-bold tracking-tight">{word.definition ? 'It can also mean' : 'Meanings'}</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-lg marker:text-muted">
                {word.other_meanings.map((meaning) => (
                  <li key={meaning.definition}>
                    {meaning.definition}
                    {meaning.source && <span className="ml-2 text-base text-muted">({meaning.source})</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {word.source_doubt && <SourceDoubtNote doubt={word.source_doubt} />}
          {word.more_meanings_url && <MoreMeaningsNote url={word.more_meanings_url} hasMeaning={!!word.definition} />}

        </div>

        <div className="space-y-6 empty:hidden lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {word.examples.length > 0 && (
            <section aria-labelledby="word-examples-heading">
              <h2 id="word-examples-heading" className="text-2xl font-bold tracking-tight">In a sentence</h2>
              <ul className="mt-1">
                {word.examples.map((example, index) => (
                  <li key={`${example.chamorro}-${index}`} className="border-b border-cream-300 py-3 dark:border-brown-700">
                    <p lang="ch" className="font-chamorro text-xl font-medium leading-snug">{example.chamorro}</p>
                    <p className="mt-1 text-base text-muted">{example.english}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {next?.word_id && (
            <Link to={appRoutes.word(next.word_id, { returnTo })} replace className="pressable group flex items-center gap-4 rounded-2xl bg-surface-subtle p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role">
              <span className="min-w-0 flex-1">
                <span className="block text-base text-muted">Next word</span>
                <span lang="ch" className="block break-words font-chamorro text-2xl font-semibold leading-tight">{next.chamorro}</span>
                <span className="line-clamp-2 text-base text-muted">{next.definition}</span>
              </span>
              <ArrowRight className="h-5 w-5 flex-none text-coral-700 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          )}
        </div>

        <div>
          <div className="space-y-1">
            <TTSDisclaimer variant="inline" />
            <ContentTrustNote trust={word.trust ?? DICTIONARY_CONTENT_TRUST} />
            <a href="https://natibunmarianas.org/dictionary-introduction/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-base font-semibold text-coral-700 underline underline-offset-4">
              About the source dictionary
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </main>
    </LearnerPageShell>
  );
}
