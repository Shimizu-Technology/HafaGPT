import { PageLoading } from './PageState';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { useUser } from '@clerk/clerk-react';
import { Link, useParams } from 'react-router-dom';
import { getScenarioById } from '../data/conversationScenarios';
import { getTopic, type LearningTopic } from '../data/learningPath';
import { getStoryById } from '../data/storyData';
import { TOPIC_SCENARIO_IDS, TOPIC_STORY_IDS } from '../data/topicRelationships';
import { useTopicWorkspace } from '../hooks/useLearningPath';
import { useTopicConversations } from '../hooks/useConversationsQuery';
import { useTopicActivityResults } from '../hooks/useActivityResults';
import { withLearningContext } from '../lib/lessonPractice';
import { appRoutes } from '../lib/routes';
import { withTopicReturn } from '../lib/topicReturn';
import { isOpenLesson } from '../lib/openLesson';
import { KeyPhrases } from './KeyPhrases';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { Spot, topicSpot, type SpotName } from './SpotArt';
import { accessNote } from './ToolLinks';
import { TTSDisclaimer } from './TTSDisclaimer';

const GAME_DETAILS: Record<string, { title: string; description: string; path: string }> = {
  memory: {
    title: 'Memory Match',
    description: 'Pair Chamorro words with their meanings.',
    path: '/games/memory',
  },
  scramble: {
    title: 'Word Scramble',
    description: 'Put mixed-up letters back into Chamorro words.',
    path: '/games/scramble',
  },
  falling: {
    title: 'Falling Words',
    description: 'Choose the translation before the word reaches the bottom.',
    path: '/games/falling',
  },
  'sound-match': {
    title: 'Sound Match',
    description: 'Listen and choose the matching picture.',
    path: '/games/sound-match',
  },
  hangman: {
    title: 'Word Guess',
    description: 'Use the meaning as a clue and reveal the Chamorro word.',
    path: '/games/hangman',
  },
  wordle: {
    title: 'Chamorro Wordle',
    description: 'Find the Chamorro word in six tries.',
    path: '/games/wordle',
  },
};

function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString();
}

/** Join a topic's lesson, practice, progress, and explicit related resources. */
export function TopicWorkspacePage() {
  const { topicId } = useParams<{ topicId: string }>();
  const localTopic = getTopic(topicId || '');
  const { user } = useUser();
  const guest = !user;
  const { data, isLoading, isError, refetch } = useTopicWorkspace(localTopic?.id);
  const { data: recentConversations = [] } = useTopicConversations(localTopic?.id, 3);
  const {
    data: recentResults = [],
    isError: areRecentResultsUnavailable,
    refetch: refetchRecentResults,
  } = useTopicActivityResults(localTopic?.id, 3);

  if (!localTopic) {
    return (
      <LearnerPageShell>
        <LearnerPageHeader title="Topic not found" backTo={appRoutes.learning} backLabel="Back to lessons" maxWidthClassName={WIDE} />
        <main className={`mx-auto px-4 py-6 ${WIDE}`}><p className="text-lg">The link may be old. Every topic is in the <Link replace className="font-semibold text-coral-700 underline underline-offset-4" to={appRoutes.learning}>lessons</Link>.</p></main>
      </LearnerPageShell>
    );
  }

  if (guest && isOpenLesson(localTopic.id)) return <OpenTopic topic={localTopic} />;

  if (isLoading) {
    return (
      <LearnerPageShell><main><PageLoading label="Loading the topic…" className="min-h-[80vh]" /></main></LearnerPageShell>
    );
  }

  const workspaceMatchesTopic = data
    && data.topic.id === localTopic.id
    && data.lesson_id === localTopic.id
    && data.flashcard_category === localTopic.flashcardCategory
    && data.quiz_category === localTopic.quizCategory
    && JSON.stringify(data.suggested_game_ids) === JSON.stringify(localTopic.suggestedGames ?? [])
    && JSON.stringify(data.scenario_ids) === JSON.stringify(TOPIC_SCENARIO_IDS[localTopic.id] ?? [])
    && JSON.stringify(data.story_ids) === JSON.stringify(TOPIC_STORY_IDS[localTopic.id] ?? []);

  if (isError || !data || !workspaceMatchesTopic) {
    return (
      <LearnerPageShell>
        <LearnerPageHeader title="Topic workspace unavailable" subtitle={localTopic.title} backTo={appRoutes.learning} backLabel="Back to lessons" spot={topicSpot(localTopic.id)} maxWidthClassName={WIDE} />
        <main className={`mx-auto px-4 py-6 ${WIDE}`}>
          <p className="text-lg">Your lesson and learning path are still available.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link to={withLearningContext(appRoutes.lesson(localTopic.id), localTopic, { source: 'topic' })} className="action-button action-primary min-h-12">Open lesson</Link>
            <button type="button" onClick={() => void refetch()} className="action-button action-secondary min-h-12"><RefreshCw className="h-5 w-5" aria-hidden="true" />Try again</button>
          </div>
        </main>
      </LearnerPageShell>
    );
  }

  const topicHome = appRoutes.topic(localTopic.id);
  const lessonHref = withLearningContext(appRoutes.lesson(data.lesson_id), localTopic, {
    source: 'topic',
    returnTo: topicHome,
  });
  const scenarios = data.scenario_ids.map(getScenarioById).filter(Boolean);
  const stories = data.story_ids.map(getStoryById).filter(Boolean);
  const games = data.suggested_game_ids
    .map((id) => ({ id, ...GAME_DETAILS[id] }))
    .filter((game) => game.path);
  const lastActivity = formatDate(data.progress.last_activity_at);
  const lessonAction = data.progress.completed_at
    ? 'Review lesson'
    : data.progress.started_at
      ? 'Continue lesson'
      : 'Start lesson';

  return (
    <LearnerPageShell>
      <TopicHeader topic={localTopic} action={lessonAction} to={lessonHref} done={Boolean(data.progress.completed_at)} />

      <main className={`mx-auto grid gap-10 px-4 py-6 sm:py-8 lg:grid-cols-2 lg:gap-16 ${WIDE}`}>
        <div className="space-y-10">
          <PhrasePreview topic={localTopic} />

          <section aria-labelledby="progress-heading">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <h2 id="progress-heading" className={heading}>Your progress</h2>
              {lastActivity && <p className="text-base text-muted">Last activity {lastActivity}</p>}
            </div>
            <dl className="mt-3 grid grid-cols-[auto_1fr_1fr] gap-2 bigtext:grid-cols-1">
              {[
                ['Lesson', data.progress.completed_at ? 'Completed' : data.progress.started_at ? 'In progress' : 'Not started'],
                ['Cards viewed', data.progress.flashcards_viewed.toLocaleString()],
                ['Best quiz', data.progress.best_quiz_score === null ? '—' : `${data.progress.best_quiz_score}%`],
              ].map(([label, value]) => (
                <div key={label} className="flex flex-col-reverse justify-end rounded-2xl bg-surface-subtle px-3 py-3 upto-[359px]:px-2 sm:px-4 bigtext:!flex-row bigtext:flex-wrap bigtext:items-baseline bigtext:!justify-between bigtext:gap-x-3">
                  <dt className="text-base leading-tight text-muted">{label}</dt>
                  <dd className="break-words text-lg font-bold leading-snug">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          {recentConversations.length > 0 && (
            <section aria-labelledby="topic-conversations-heading">
              <h2 id="topic-conversations-heading" className={heading}>Recent topic chats</h2>
              <ul className="mt-1">
                {recentConversations.map((conversation) => (
                  <TopicLink
                    key={conversation.id}
                    title={conversation.title}
                    description={`Updated ${formatDate(conversation.updated_at) || 'recently'}`}
                    to={appRoutes.conversation(conversation.id, { topicId: localTopic.id, returnTo: topicHome })}
                  />
                ))}
              </ul>
            </section>
          )}

          {areRecentResultsUnavailable ? (
            <section className="rounded-3xl bg-surface-subtle p-5" aria-labelledby="topic-results-unavailable-heading">
              <h2 id="topic-results-unavailable-heading" className="text-lg font-bold">Recent topic results are unavailable</h2>
              <p className="mt-1 text-base text-muted">The rest of this topic is still ready to use.</p>
              <button type="button" onClick={() => void refetchRecentResults()} className="action-button action-secondary mt-3 min-h-11"><RefreshCw className="h-5 w-5" aria-hidden="true" />Retry recent results</button>
            </section>
          ) : recentResults.length > 0 && (
            <section aria-labelledby="topic-results-heading">
              <h2 id="topic-results-heading" className={heading}>Recent topic results</h2>
              <ul className="mt-1">
                {recentResults.map((result) => (
                  <TopicLink
                    key={`${result.result_type}-${result.id}`}
                    title={result.title}
                    description={result.result_type === 'quiz'
                      ? `${result.percentage === null
                        ? `${result.score}${result.total === null ? ' points' : ` of ${result.total}`}`
                        : `${Math.round(result.percentage)}%`} · ${formatDate(result.created_at) || 'recently'}`
                      : `${result.score.toLocaleString()} points · ${formatDate(result.created_at) || 'recently'}`}
                    to={result.result_type === 'quiz'
                      ? appRoutes.quizReview(result.id, { returnTo: topicHome })
                      : appRoutes.gameResult(result.id, { returnTo: topicHome })}
                  />
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="space-y-10">
          <section aria-labelledby="practice-heading">
            <h2 id="practice-heading" className={heading}>Practice another way</h2>
            <ul className="mt-1">
              <TopicLink spot="cards" title="Flashcards" description="Go through this topic’s cards." to={withTopicReturn(appRoutes.flashcards(data.flashcard_category), localTopic.id)} />
              <TopicLink spot="quiz" title="Topic quiz" description="Check what you remember." to={withTopicReturn(appRoutes.quiz(data.quiz_category), localTopic.id)} />
              {games.map((game) => (
                <TopicLink key={game.id} spot="games" title={game.title} description={game.description} to={withLearningContext(game.path, localTopic, { source: 'topic', returnTo: topicHome })} />
              ))}
              <TopicLink spot="speech" title="Ask the tutor" description="Start a chat about this topic." to={appRoutes.chat({ topicId: localTopic.id, returnTo: topicHome })} />
            </ul>
          </section>

          {(scenarios.length > 0 || stories.length > 0) && (
            <section aria-labelledby="related-heading">
              <h2 id="related-heading" className={heading}>Use it in a conversation or story</h2>
              <ul className="mt-1">
                {scenarios.map((scenario) => scenario && (
                  <TopicLink key={scenario.id} spot="speech" title={scenario.title} description={scenario.description} to={withTopicReturn(appRoutes.scenario(scenario.id), localTopic.id)} />
                ))}
                {stories.map((story) => story && (
                  <TopicLink key={story.id} spot="stories" title={story.titleEnglish} description={story.description} to={withTopicReturn(appRoutes.story(story.id), localTopic.id)} />
                ))}
              </ul>
            </section>
          )}
        </div>
      </main>
    </LearnerPageShell>
  );
}

const heading = 'text-2xl bigtext:text-[min(1.5rem,10.7vw)] font-bold tracking-tight';

function TopicHeader({ topic, action, to, done = false, guest = false }: { topic: LearningTopic; action: string; to: string; done?: boolean; guest?: boolean }) {
  return (
    <LearnerPageHeader
      title={topic.title}
      subtitle={topic.description}
      backTo={appRoutes.learning}
      backLabel="Back to lessons"
      spot={topicSpot(topic.id)}
      maxWidthClassName={WIDE}
      below={(
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link to={to} className="action-button action-primary min-h-[3.25rem] px-6 text-[1.0625rem]">{action} <ArrowRight className="h-5 w-5" aria-hidden="true" /></Link>
          <p className="text-base">{done ? 'Completed. ' : ''}About {topic.estimatedMinutes} minutes.{guest ? ` ${accessNote(true)}.` : ''}</p>
        </div>
      )}
    />
  );
}

function PhrasePreview({ topic }: { topic: LearningTopic }) {
  return (
    <section aria-labelledby="phrases-heading">
      <h2 id="phrases-heading" className={heading}>You’ll learn to say</h2>
      <KeyPhrases topic={topic} />
      <TTSDisclaimer variant="inline" className="mt-3" />
    </section>
  );
}

/** The first topic for a visitor: the lesson is open, the rest says what it needs. */
function OpenTopic({ topic }: { topic: LearningTopic }) {
  const stories = (TOPIC_STORY_IDS[topic.id] ?? []).map(getStoryById);
  return (
    <LearnerPageShell>
      <TopicHeader topic={topic} action="Start lesson" to={appRoutes.lesson(topic.id)} guest />
      <main className={`mx-auto grid gap-10 px-4 py-6 sm:py-8 lg:grid-cols-2 lg:gap-16 ${WIDE}`}>
        <PhrasePreview topic={topic} />
        <section aria-labelledby="practice-heading">
          <h2 id="practice-heading" className={heading}>Practice another way</h2>
          <ul className="mt-1">
            {stories.map(story => story && <TopicLink key={story.id} spot="stories" title={story.titleEnglish} description={accessNote(true)} to={withTopicReturn(appRoutes.story(story.id), topic.id)} />)}
            <TopicLink spot="cards" title="Flashcards" description={accessNote()} to={withTopicReturn(appRoutes.flashcards(topic.flashcardCategory), topic.id)} />
            <TopicLink spot="quiz" title="Topic quiz" description={accessNote()} to={withTopicReturn(appRoutes.quiz(topic.quizCategory), topic.id)} />
            <TopicLink spot="speech" title="Ask the tutor" description={accessNote()} to={appRoutes.chat({ topicId: topic.id, returnTo: appRoutes.topic(topic.id) })} />
          </ul>
        </section>
      </main>
    </LearnerPageShell>
  );
}

function TopicLink({ spot, title, description, to }: { spot?: SpotName; title: string; description: string; to: string }) {
  return (
    <li className="border-b border-cream-300 dark:border-brown-700">
      <Link to={to} className="group flex min-h-[4.5rem] items-center gap-4 bigtext:flex-wrap bigtext:gap-y-1 py-2.5">
        {spot && <Spot name={spot} className="!h-12 !w-12" />}
        <span className="min-w-0 flex-1 bigtext:order-last bigtext:basis-full">
          <span className="block break-words text-lg font-semibold leading-snug">{title}</span>
          <span className="block text-base leading-snug text-muted">{description}</span>
        </span>
        <ArrowRight className="h-5 w-5 flex-none text-coral-700 transition-transform group-hover:translate-x-1" aria-hidden="true" />
      </Link>
    </li>
  );
}
