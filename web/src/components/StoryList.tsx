import { PageLoading } from './PageState';
import { Link } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { STORY_CATEGORIES, type Story } from '../data/storyData';
import { useAvailableStories, AvailableStory } from '../hooks/useStoryQuery';
import { backToPlace } from '../lib/cameFrom';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { StoryPicture } from './story/StoryScenes';
import { SourceSwitch } from './study/SourceSwitch';
import { useRestorableViewParam } from '../hooks/useRestorableViewParam';

type StoryMode = 'curated' | 'lengguahita';
const STORY_SOURCES: readonly StoryMode[] = ['curated', 'lengguahita'];

// Category labels
const CATEGORY_LABELS: Record<string, string> = {
  story: 'Stories',
  lesson: 'Lessons',
  legend: 'Legends',
  folklore: 'Folklore',
  cultural: 'Cultural',
  song: 'Songs',
};

const externalRowClass = 'block min-h-14 rounded-xl py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role';

function StoryRow({ story }: { story: Story }) {
  return (
    <li className="border-b border-cream-300 last:border-b-0 dark:border-brown-700 lg:border-b-0">
      <Link to={`/stories/${story.id}`} className="group flex items-center gap-4 rounded-2xl py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role bigtext:flex-col bigtext:items-start lg:block lg:py-0">
        <StoryPicture id={story.id} className="h-[5.25rem] w-28 flex-none rounded-2xl sm:h-28 sm:w-52 lg:h-auto lg:w-full" />
        <span className="block min-w-0 break-words lg:mt-3">
          <span lang="ch" className="block font-chamorro text-xl font-semibold leading-tight underline-offset-4 [@media(hover:hover)]:group-hover:underline">{story.title}</span>
          <span className="mt-0.5 block text-base">{story.titleEnglish}</span>
          <span className="hidden text-base text-muted sm:block">{story.description}</span>
          <span className="mt-0.5 block text-base text-muted">{story.paragraphs.length} pages, about {story.readingTime} minutes</span>
        </span>
      </Link>
    </li>
  );
}

export function StoryList() {
  const [mode, setMode] = useRestorableViewParam('source', STORY_SOURCES, 'curated');
  // Fetch pre-extracted stories from Lengguahi-ta
  const { data: lengguahitaData, isLoading } = useAvailableStories();
  const byCategory = lengguahitaData?.by_category || {};
  const externalAvailability = lengguahitaData?.availability;

  return (
    <LearnerPageShell>
      <LearnerPageHeader
        title="Chamorro stories"
        subtitle="Read a page at a time. Tap a word to see what it means."
        {...backToPlace()}
        maxWidthClassName={WIDE}
      />

      <main className={`mx-auto px-4 pb-8 pt-2 sm:pt-4 ${WIDE}`}>
        <SourceSwitch label="Whose stories" names={{ curated: 'Our stories', lengguahita: 'Lengguahi-ta' }} value={mode} onChange={setMode} />

        {mode === 'curated' && (
          <div className="mt-6 space-y-8 lg:grid lg:grid-cols-3 lg:gap-x-8 lg:gap-y-10 lg:space-y-0">
            {STORY_CATEGORIES.map(({ id, title, stories }) => (
              <section key={id} aria-labelledby={`stories-${id}`} className={stories.length > 2 ? 'lg:col-span-3' : stories.length === 2 ? 'lg:col-span-2' : ''}>
                <h2 id={`stories-${id}`} className="text-xl font-bold lg:mb-3">{title}</h2>
                <ul className={`lg:grid lg:gap-x-8 ${stories.length > 2 ? 'lg:grid-cols-3' : stories.length === 2 ? 'lg:grid-cols-2' : ''}`}>
                  {stories.map(story => <StoryRow key={story.id} story={story} />)}
                </ul>
              </section>
            ))}
          </div>
        )}

        {mode === 'lengguahita' && (
          <div className="mt-6">
            <p className="max-w-prose text-base text-muted">Lengguahi-ta is a separate Chamorro learning site, not part of HåfaGPT.</p>
            {isLoading ? (
              <PageLoading label="Loading stories…" className="min-h-64" />
            ) : externalAvailability?.enabled && Object.keys(byCategory).length > 0 ? (
              Object.entries(byCategory).map(([category, stories]) => (
                <section key={category} className="mt-6">
                  <h2 className="text-xl font-bold">{CATEGORY_LABELS[category] || category}</h2>
                  <ul>
                    {(stories as AvailableStory[]).map((story) => (
                      <li key={story.id} className="border-b border-cream-300 dark:border-brown-700">
                        <Link
                          to={`/stories/lengguahita/${story.id}`}
                          className={externalRowClass}
                        >
                          <span className="block min-w-0 break-words text-lg font-semibold">
                            {story.title}
                            {story.titleChamorro && (
                              <span lang="ch" className="ml-2 font-chamorro text-base font-normal text-muted">{story.titleChamorro}</span>
                            )}
                          </span>
                          {story.author && (
                            <span className="mt-0.5 block text-base text-muted">by {story.author}</span>
                          )}
                          <span className="mt-0.5 block text-base text-muted first-letter:uppercase">
                            {[story.difficulty, `${story.paragraphCount} paragraphs`, story.sourceName].join(' · ')}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            ) : (
              <div className="mt-6 max-w-prose">
                <h2 className="text-xl font-bold">Read these on Lengguahi-ta</h2>
                <p className="mb-4 mt-1 text-base">
                  {externalAvailability?.message || 'Copied story content is unavailable while HåfaGPT confirms reuse permission and attribution.'}
                </p>
                <a href={externalAvailability?.sourceUrl || 'https://lengguahita.com/resources/'} target="_blank" rel="noopener noreferrer" className="action-button action-primary min-h-12">
                  Visit Lengguahi-ta<ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            )}
          </div>
        )}
      </main>
    </LearnerPageShell>
  );
}
