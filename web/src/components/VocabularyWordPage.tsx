import { PageLoading } from './PageState';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { DICTIONARY_CONTENT_TRUST } from '../data/contentTrust';
import { useVocabularySearch, useVocabularyWordById, type VocabularyWord } from '../hooks/useVocabularyQuery';
import { glosses, mainGloss } from '../lib/gloss';
import { appRoutes, safeInternalReturnPath } from '../lib/routes';
import { ContentTrustNote } from './ContentTrustNote';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { MoreMeaningsNote } from './MoreMeaningsNote';
import { SourceDoubtNote } from './SourceDoubtNote';
import { PronunciationButton } from './PronunciationButton';
import { TTSDisclaimer } from './TTSDisclaimer';

/** Other entries whose meaning is the same short word, so a parent can see what else to say for "water". */
function OtherWords({ word, returnTo }: { word: VocabularyWord; returnTo: string }) {
  const gloss = mainGloss(word.definition);
  const { data } = useVocabularySearch(gloss);
  const others = data?.query !== gloss ? [] : data.results
    .filter(other => other.word_id && other.word_id !== word.word_id && other.chamorro !== word.chamorro && glosses(other.definition).includes(gloss))
    .slice(0, 6);
  if (!others.length) return null;
  return (
    <section aria-labelledby="other-words-heading">
      <h2 id="other-words-heading" className="text-2xl font-bold tracking-tight">Other words for “{gloss}”</h2>
      <p className="mt-1 text-base text-muted">They may not mean quite the same. Open one to compare.</p>
      <ul className="mt-2">
        {others.map(other => (
          <li key={other.word_id} className="border-b border-cream-300 dark:border-brown-700">
            <Link to={appRoutes.word(other.word_id!, { returnTo })} className="flex min-h-14 items-center gap-3 py-2">
              <span className="min-w-0 flex-1">
                <span lang="ch" className="block break-words font-chamorro text-xl font-semibold leading-snug">{other.chamorro}</span>
                <span className="line-clamp-2 text-base leading-snug text-muted">{other.definition}</span>
              </span>
              <ArrowRight className="h-5 w-5 flex-none text-coral-700" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Show one exact, linkable dictionary record without fuzzy headword resolution. */
export function VocabularyWordPage() {
  const { wordId } = useParams<{ wordId: string }>();
  const [searchParams] = useSearchParams();
  const { data: word, isLoading, error } = useVocabularyWordById(wordId);
  const requestedReturnTo = searchParams.get('return_to');
  const safeRequestedReturnTo = safeInternalReturnPath(requestedReturnTo, '');
  const returnTo = safeRequestedReturnTo || appRoutes.vocabulary;
  const backLabel = !safeRequestedReturnTo ? 'Back to dictionary'
    : /^\/vocabulary\?(?:.*&)?q=/.test(safeRequestedReturnTo) ? 'Back to results'
    : safeRequestedReturnTo === '/' ? 'Back to My day'
    : 'Back to where you were';

  if (isLoading) {
    return (
      <LearnerPageShell><PageLoading label="Loading the word…" className="min-h-[80vh]" /></LearnerPageShell>
    );
  }

  if (error || !word) {
    return (
      <LearnerPageShell>
        <LearnerPageHeader title="Word not found" backTo={returnTo} backLabel={backLabel} maxWidthClassName={WIDE} />
        <main className={`mx-auto px-4 py-8 ${WIDE}`}>
          <p className="max-w-xl text-lg">The dictionary may have changed, or this link may be incomplete. Try <Link to="/vocabulary" className="font-semibold text-coral-700 underline underline-offset-4">searching for the word</Link>.</p>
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
          <div className="flex items-center justify-between gap-4 sm:justify-start sm:gap-8">
            <p className="min-w-0 max-w-2xl break-words text-xl leading-snug sm:text-2xl">
              {word.part_of_speech && <span className="mr-2 text-lg italic">{word.part_of_speech}</span>}
              <span>{word.definition || 'We don’t have a meaning for this word yet.'}</span>
            </p>
            {word.chamorro && <div className="big-sound flex-none"><PronunciationButton text={word.chamorro} label="Hear it" /></div>}
          </div>
        )}
      />

      <main className={`mx-auto grid gap-x-16 gap-y-8 px-4 py-6 sm:py-8 lg:grid-cols-2 ${WIDE}`}>
        <div className="space-y-6">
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

          <div className="space-y-1">
            <TTSDisclaimer variant="inline" />
            <ContentTrustNote trust={word.trust ?? DICTIONARY_CONTENT_TRUST} />
            <a href="https://natibunmarianas.org/dictionary-introduction/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-base font-semibold text-coral-700 underline underline-offset-4">
              About the source dictionary
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </div>
        <OtherWords word={word} returnTo={requestedReturnTo ? returnTo : appRoutes.vocabulary} />
      </main>
    </LearnerPageShell>
  );
}
