import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useUser } from '@clerk/clerk-react';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { useUserDecks } from '../hooks/useFlashcardsQuery';
import { useRestorableViewParam } from '../hooks/useRestorableViewParam';
import { useDueCards, useSRSummary } from '../hooks/useSpacedRepetition';
import { useDeckProgress } from '../hooks/useStudyProgress';
import { useVocabularyCategories, type VocabularyCategory } from '../hooks/useVocabularyQuery';
import { Button } from './Button';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { PageLoading, PageNotice } from './PageState';
import { DICTIONARY_SPOTS, topicSpot } from './SpotArt';
import { DeckTile } from './study/DeckTile';
import { SourceSwitch } from './study/SourceSwitch';

const FLASHCARD_SOURCES = ['curated', 'dictionary'] as const;
const SOURCE_NAMES = { curated: 'Guided decks', dictionary: 'Dictionary' };

/** The decks that come with the site, in the order a beginner meets them. */
const GUIDED: { topic: string; title: string; level: string }[] = [
  { topic: 'greetings', title: 'Greetings & Basics', level: 'Beginner' },
  { topic: 'family', title: 'Family Members', level: 'Beginner' },
  { topic: 'numbers', title: 'Numbers 1-10', level: 'Beginner' },
  { topic: 'colors', title: 'Colors', level: 'Beginner' },
  { topic: 'food', title: 'Food & Cooking', level: 'Intermediate' },
  { topic: 'body', title: 'Body Parts', level: 'Beginner' },
  { topic: 'verbs', title: 'Common Verbs', level: 'Intermediate' },
  { topic: 'phrases', title: 'Common Phrases', level: 'Beginner' },
];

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
  // Nothing due means two things: caught up, or never started.
  const { data: studied, isError: studiedUnknown } = useSRSummary(due?.total_due === 0);

  return (
    <LearnerPageShell>
      <LearnerPageHeader title="Flashcards" subtitle="Short decks to say out loud" spot="cards" backTo="/learning" backLabel="Back to lessons" maxWidthClassName={WIDE}
        below={( // Its height is there from the start, so the decks don't move when the counts arrive.
          <div className="flex min-h-[3.25rem] flex-wrap items-center gap-x-5 gap-y-2">
            {dueCount > 0 || dueUnknown
              ? <Link to="/flashcards/review" className="action-button action-primary min-h-[3.25rem] px-6 text-[1.0625rem]">{dueUnknown ? 'Review due cards' : `Review ${dueCount} due ${dueCount === 1 ? 'card' : 'cards'}`} <ArrowRight className="h-5 w-5 flex-none" aria-hidden="true" /></Link>
              : studied?.has_cards === false
                ? <Link to="/flashcards/greetings?type=curated" className="action-button action-primary min-h-[3.25rem] px-6 text-[1.0625rem]">Start with Greetings <ArrowRight className="h-5 w-5 flex-none" aria-hidden="true" /></Link>
                : due && (studied || studiedUnknown) && <p className="text-base">No cards are due for review now.</p>}
            {/* If the answer didn't come, the page behind it says so and tries again. */}
            {(savedUnknown || Boolean(saved?.decks.length)) && <Link to="/flashcards/my-decks" className="inline-flex min-h-11 items-center text-base font-semibold underline underline-offset-4">Saved decks</Link>}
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
              : GUIDED.map(({ topic, title, level }) => {
                const { cards } = DEFAULT_FLASHCARD_DECKS[topic];
                return <DeckTile key={topic} to={`/flashcards/${topic}?type=curated`} spot={topicSpot(topic)} title={title} word={cards.find(card => card.front.length < 13)?.front} meta={[`${cards.length} cards`, level]}
                  done={progress?.[`curated:${topic}`] && { remembered: Math.min(remembered(`curated:${topic}`), cards.length), total: cards.length }} />;
              })}
          </ul>
        )}
      </main>
    </LearnerPageShell>
  );
}
