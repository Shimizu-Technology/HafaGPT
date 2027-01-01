import { useEffect, useRef, useState } from 'react';
import type { Story, StoryWord } from '../../data/storyData';
import { STORY_CONTENT_TRUST } from '../../data/contentTrust';
import { annotateStoryText } from '../../lib/storyText';
import { VOICE_NOTE } from '../../lib/voiceNote';
import { ContentTrustDetails } from '../ContentTrustNote';
import { PronunciationButton } from '../PronunciationButton';
import { VoiceNote } from '../study/VoiceNote';
import { StoryPage } from './StoryPage';
import { hasDrawing, StoryScene } from './StoryScenes';

/** The comma, full stop or closing quote a stretch of text starts with. */
const marksAfter = (text: string) => text.match(/^[^\s\p{L}]+/u)?.[0] ?? '';

const CHECK_NOTE = 'The voice is made by AI. No fluent speaker has checked it or this story yet.';

/** What the tapped word means. */
function Meaning({ word }: { word: StoryWord }) {
  return (
    <div className="story-word-popover flex min-w-0 flex-1 items-center gap-3">
      <PronunciationButton text={word.chamorro} className="!rounded-full bg-coral-100 !px-0 !text-coral-800 hover:!bg-coral-200" />
      <p className="min-w-0 break-words text-lg leading-snug bigtext:text-[min(1.125rem,7.5vw)]">
        <span lang="ch" className="mr-2 font-chamorro font-semibold bigtext:block">{word.chamorro}</span>{word.english}
        {word.pronunciation && <span className="block text-base text-muted">/{word.pronunciation}/</span>}
      </p>
    </div>
  );
}

/** One of our own stories, with its drawing and the meaning of every word. */
export function StoryReader({ story, focus, page, onPage, onQuestions, backTo, backLabel }: {
  story: Story;
  /** Back from the questions. */
  focus: boolean;
  /** Counted from 0. */
  page: number;
  onPage: (page: number) => void;
  onQuestions: () => void;
  backTo: string; backLabel: string;
}) {
  const paragraph = story.paragraphs[page];
  const [word, setWord] = useState<StoryWord | null>(null);
  const near = useRef<HTMLDivElement>(null);
  useEffect(() => { near.current?.scrollIntoView?.({ block: 'nearest' }); }, [word]);

  const parts = annotateStoryText(paragraph.chamorro, paragraph.words);
  const words = parts.map((part, index) => {
    if (!part.word) return <span key={index}>{part.text.slice(parts[index - 1]?.word ? marksAfter(part.text).length : 0)}</span>;
    const { word: own, text } = part;
    return (
      // A comma or full stop stays on the line of its word.
      <span key={index} className="whitespace-nowrap">
        <button type="button" aria-label={`Meaning of ${text}`} aria-pressed={word === own} onClick={() => setWord(now => now === own ? null : own)} className={`story-word selectable whitespace-normal ${text.length === 1 ? 'story-word-short' : ''}`}>{text}</button>
        {marksAfter(parts[index + 1]?.word ? '' : parts[index + 1]?.text ?? '')}
      </span>
    );
  });

  return (
    <StoryPage
      title={story.title} subtitle={story.titleEnglish} backTo={backTo} backLabel={backLabel} focus={focus}
      page={page} pages={story.paragraphs.length} onPage={next => { setWord(null); onPage(next); }}
      picture={hasDrawing(story.id) && <StoryScene id={story.id} page={page} className="-mx-4 flex-none sm:mx-0 sm:mt-5 sm:rounded-3xl lg:mt-0 lg:self-start short:!hidden [grid-area:picture]" />}
      chamorro={paragraph.chamorro} words={words} english={paragraph.english}
      // With very large text the bar at the bottom is off the screen, so the meaning comes up under the words.
      near={word && <div ref={near} key={word.chamorro} className="mt-3 hidden bigtext:block"><Meaning word={word} /></div>}
      doubt={paragraph.needsCheck && (
        <p className="mt-3 max-w-prose text-base text-muted">
          Not sure about this wording: {paragraph.needsCheck.map((unsure, index) => (
            <span key={unsure}>{index > 0 && ', '}<span lang="ch" className="font-chamorro text-ink">{unsure}</span></span>
          ))}. A fluent speaker still needs to check it.
        </p>
      )}
      culture={story.culturalNote}
      notices={(
        <VoiceNote line={CHECK_NOTE} className="">
          <p>{VOICE_NOTE}</p>
          <ContentTrustDetails trust={STORY_CONTENT_TRUST} />
        </VoiceNote>
      )}
      meaning={<>
        <p role="status" className="sr-only">{word ? `${word.chamorro}: ${word.english}` : ''}</p>
        {/* The meaning always has this space, so nothing on the page moves when a word is tapped. */}
        <div className="flex min-h-[3.75rem] items-center gap-3 bigtext:hidden lg:mt-6 lg:min-h-[5.5rem] lg:rounded-2xl lg:bg-surface-subtle lg:px-4 short:!min-h-11 small:min-h-[3.25rem]">
          {word ? <Meaning key={word.chamorro} word={word} /> : <p className="text-base text-muted">Tap a word to see what it means.</p>}
        </div>
      </>}
      finish={{ label: `Answer ${story.questions.length} questions`, go: onQuestions }}
    />
  );
}
