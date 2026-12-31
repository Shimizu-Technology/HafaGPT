import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { getStoryById } from '../data/storyData';
import { getStoryTopicId } from '../data/topicRelationships';
import { readTopicReturn } from '../lib/topicReturn';
import { useStoryPage } from '../hooks/useStoryPage';
import { StoryMissing } from './story/StoryMissing';
import { StoryQuestions } from './story/StoryQuestions';
import { StoryReader } from './story/StoryReader';

/** One of our own stories: its pages, then its questions. */
export function StoryViewer() {
  const { storyId = '' } = useParams<{ storyId: string }>();
  const [searchParams] = useSearchParams();
  const story = getStoryById(storyId);
  const [page, goToPage] = useStoryPage(story?.paragraphs.length ?? 1);
  const [asking, setAsking] = useState(false);
  const [asked, setAsked] = useState(false);

  if (!story) return <StoryMissing title="We don't have this story" />;

  const topicId = getStoryTopicId(storyId);
  const topicReturn = topicId ? readTopicReturn(searchParams.toString(), topicId) : null;
  const back = { backTo: topicReturn?.to ?? '/stories', backLabel: topicReturn?.label ?? 'Back to stories' };

  return asking
    ? <StoryQuestions story={story} onStory={() => setAsking(false)} onReadAgain={() => { goToPage(0); setAsking(false); }} {...back} />
    : <StoryReader story={story} focus={asked} page={page} onPage={goToPage} onQuestions={() => { setAsking(true); setAsked(true); }} {...back} />;
}
