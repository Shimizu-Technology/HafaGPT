import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useStory } from '../hooks/useStoryQuery';
import { Button } from './Button';
import { LearnerPageShell } from './LearnerPage';
import { PageLoading } from './PageState';
import { useStoryPage } from '../hooks/useStoryPage';
import { StoryMissing } from './story/StoryMissing';
import { StoryPage } from './story/StoryPage';
import { StoryWordSheet } from './story/StoryWordSheet';
import { VoiceNote } from './study/VoiceNote';

const SITE = 'https://lengguahita.com/resources/';
const LIST = '/stories?source=lengguahita';
const outside = 'inline-flex min-h-11 items-center gap-1.5 font-semibold text-coral-700 underline underline-offset-4';

/** A story from Lengguahi-ta, read like our own. Its words are looked up in the dictionary, one at a time. */
export function LengguahitaStoryViewer() {
  const { storyId } = useParams<{ storyId: string }>();
  const navigate = useNavigate();
  const { data: story, isLoading, error, refetch, isFetching } = useStory(storyId);
  const [page, goToPage] = useStoryPage(story?.paragraphs.length ?? Infinity);
  const [word, setWord] = useState<string | null>(null);

  if (isLoading) return <LearnerPageShell><PageLoading label="Loading story…" className="min-h-[80vh]" /></LearnerPageShell>;
  if (error || !story?.paragraphs.length) {
    return (
      <StoryMissing title="We can't open this story" backTo={LIST}>
        <p>{error?.message && /permission/i.test(error.message) ? 'HåfaGPT can only link to Lengguahi-ta for now. The story is on their own site.' : 'It may be the connection. You can also look for it on Lengguahi-ta’s own site.'}</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="large" onClick={() => void refetch()} disabled={isFetching}>{isFetching ? 'Trying…' : 'Try again'}</Button>
          <a href={SITE} target="_blank" rel="noopener noreferrer" className={outside}>Visit Lengguahi-ta<ExternalLink className="h-4 w-4" aria-hidden="true" /></a>
        </div>
      </StoryMissing>
    );
  }

  const paragraph = story.paragraphs[page];
  const words = paragraph.chamorro.split(/(\s+)/).map((part, index) => {
    const clean = part.replace(/[.,!?;:'"()[\]{}]/g, '').toLowerCase();
    return clean.trim()
      ? <button key={index} type="button" onClick={() => setWord(clean)} className={`story-word selectable ${clean.length === 1 ? 'story-word-short' : ''}`}>{part}</button>
      : <span key={index}>{part}</span>;
  });
  const ask = (about: string) => {
    const { chamorro } = paragraph;
    const message = `What does "${about}" mean in Chamorro? Here's the context it's used in: "${chamorro.length > 150 ? `${chamorro.slice(0, 150)}...` : chamorro}"`;
    navigate(`/chat?message=${encodeURIComponent(message)}`);
  };

  return (
    <>
      <StoryPage
        title={story.title} chamorroTitle={!!story.titleChamorro} subtitle={story.titleEnglish !== story.title ? story.titleEnglish : undefined} backTo={LIST} backLabel="Back to stories"
        page={page} pages={story.paragraphs.length} onPage={goToPage}
        chamorro={paragraph.chamorro} words={words} english={paragraph.english}
        notices={<>
          <div className="mt-4 text-base">
            {story.author && <p>By {story.author}</p>}
            <p className="text-muted">{story.attribution}</p>
            <a href={story.sourceUrl} target="_blank" rel="noopener noreferrer" className={outside}>View original on {story.sourceName}<ExternalLink className="h-4 w-4" aria-hidden="true" /></a>
          </div>
          <VoiceNote className=""><p>The meanings come from the dictionary, not from {story.sourceName}. A word in a story can have a form the dictionary doesn't list.</p></VoiceNote>
        </>}
        meaning={<p className="flex min-h-11 items-center text-base text-muted lg:mt-6">Tap a word to look it up in the dictionary.</p>}
        finish={{ label: 'More stories', go: () => navigate(LIST, { replace: true }) }}
      />
      <StoryWordSheet word={word} english={paragraph.english} onClose={() => setWord(null)} onAsk={ask} />
    </>
  );
}
