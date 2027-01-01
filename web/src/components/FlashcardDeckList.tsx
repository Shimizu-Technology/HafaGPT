import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useUser } from '@clerk/clerk-react';
import { GUIDED_DECKS } from '../data/guidedDecks';
import { useUserDecks } from '../hooks/useFlashcardsQuery';
import { useRestorableViewParam } from '../hooks/useRestorableViewParam';
import { useDueCards, useSRSummary } from '../hooks/useSpacedRepetition';
import { useDeckProgress } from '../hooks/useStudyProgress';
import { backToPlace } from '../lib/cameFrom';
import { useVocabularyCategories, type VocabularyCategory } from '../hooks/useVocabularyQuery';
import { Button } from './Button';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { PageLoading, PageNotice } from './PageState';
import { DICTIONARY_SPOTS } from './SpotArt';
import { DeckTile, GuidedDeckTile } from './study/DeckTile';
import { SourceSwitch } from './study/SourceSwitch';

const FLASHCARD_SOURCES = ['curated', 'dictionary'] as const;
const SOURCE_NAMES = { curated: 'Guided decks', dictionary: 'Dictionary' };

/** The one thing to do first. A long name takes two lines beside "Saved decks", in the same height. */
const first = 'action-button action-primary min-h-[3.25rem] min-w-0 !py-1 px-4 text-[1.0625rem] leading-tight [@media(min-width:360px)]:px-6';

const cardWords = (category: VocabularyCategory) => category.flashcard_count ?? category.word_count;

export function FlashcardDeckList() {
  const [source, setSource] = useRestorableViewParam('source', FLASHCARD_SOURCES, 'curated');
  const { user } = useUser();
  const { data: due, isError: dueUnknown } = useDueCards(undefined, 20);
  const { data: saved, isError: savedUnknown } = useUserDecks(user?.id);
  const { data: vocabulary, isError, refetch } = useVocabularyCategories();
  const categories = vocabulary?.categories ?? [];
  const words = categories.reduce((total, category) => total + cardWords(category), 0);
  const dictionary = source === 'dictionary';
  const progress = useDeckProgress();
  const remembered = (deck: string) => progress?.[deck]?.remembered ?? 0;
  const dueCount = due?.total_due ?? 0;
  // Nothing to review, so the next deck is the first one without a rating. Unknown progress offers none.
  const next = progress && GUIDED_DECKS.find(deck => !progress[`curated:${deck.topic}`]?.rated);
  // Nothing due means two things: caught up, or never started.
  const { data: studied, isError: studiedUnknown } = useSRSummary(due?.total_due === 0);
  const nothingDue = due?.total_due === 0 && !dueUnknown && (studied ? studied.has_cards !== false : studiedUnknown);

  return (
    <LearnerPageShell>
      <LearnerPageHeader title="Flashcards" subtitle={nothingDue && next ? 'No cards are due now' : 'Short decks to say out loud'} spot="cards" {...backToPlace()} maxWidthClassName={WIDE}
        below={( // Its height is there from the start, so the decks don't move when the counts arrive.
          <div className="flex min-h-[3.25rem] items-center gap-x-5 gap-y-2 bigtext:flex-wrap">
            {dueCount > 0 || dueUnknown
              ? <Link to="/flashcards/review" className={first}>{dueUnknown ? 'Review due cards' : `Review ${dueCount} due ${dueCount === 1 ? 'card' : 'cards'}`} <ArrowRight className="h-5 w-5 flex-none" aria-hidden="true" /></Link>
              : studied?.has_cards === false
                ? <Link to="/flashcards/greetings?type=curated" className={first}>Start with Greetings <ArrowRight className="h-5 w-5 flex-none" aria-hidden="true" /></Link>
                : nothingDue && (next
                  ? <Link to={`/flashcards/${next.topic}?type=curated`} className={first}>Start {next.title} <ArrowRight className="h-5 w-5 flex-none" aria-hidden="true" /></Link>
                  : <p className="text-base">No cards are due for review now.</p>)}
            {/* If the answer didn't come, the page behind it says so and tries again. */}
            {(savedUnknown || Boolean(saved?.decks.length)) && <Link to="/flashcards/my-decks" className="inline-flex min-h-11 flex-none items-center text-base font-semibold underline underline-offset-4">Saved decks</Link>}
          </div>
        )} />

      <main className={`mx-auto px-4 py-6 sm:py-8 ${WIDE}`}>
        <h2 className="sr-only">Choose a deck</h2>
        <div className="flex flex-col gap-x-6 gap-y-2 lg:flex-row lg:items-center">
          <SourceSwitch label="Flashcard source" names={SOURCE_NAMES} value={source} onChange={setSource} />
          <p className="min-h-12 text-base text-muted sm:min-h-0">{dictionary ? `Up to 10 cards at a time, picked at random${words ? ` from ${words.toLocaleString()} words` : ''}.` : 'With each word’s sound written out.'}</p>
        </div>

        {dictionary && !categories.length ? (
          isError || vocabulary
            ? <PageNotice alert title="The dictionary topics did not load" action={<Button size="large" onClick={() => void refetch()}>Try again</Button>}>Check your connection, then try again.</PageNotice>
            : <PageLoading label="Loading dictionary topics…" className="min-h-64" />
        ) : (
          <ul className="mt-5 grid grid-cols-2 gap-3 bigtext:grid-cols-1 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
            {dictionary
              ? categories.map(category => (
                <DeckTile key={category.id} to={`/flashcards/${category.id}?type=dictionary`} spot={DICTIONARY_SPOTS[category.id] ?? 'dictionary'} title={category.title} meta={[`${cardWords(category).toLocaleString()} words`, ...(remembered(`dictionary:${category.id}`) ? [`${remembered(`dictionary:${category.id}`)} remembered`] : [])]} />
              ))
              : GUIDED_DECKS.map(deck => <GuidedDeckTile key={deck.topic} deck={deck} remembered={progress?.[`curated:${deck.topic}`]?.remembered} />)}
          </ul>
        )}
      </main>
    </LearnerPageShell>
  );
}
