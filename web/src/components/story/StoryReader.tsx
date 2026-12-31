import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown } from 'lucide-react';
import type { Story, StoryWord } from '../../data/storyData';
import { STORY_CONTENT_TRUST } from '../../data/contentTrust';
import { annotateStoryText } from '../../lib/storyText';
import { VOICE_NOTE } from '../../lib/voiceNote';
import { Button } from '../Button';
import { ContentTrustDetails } from '../ContentTrustNote';
import { LearnerPageHeader, LearnerPageShell, WIDE } from '../LearnerPage';
import { LearnerProgress } from '../LearnerProgress';
import { LessonDock } from '../LessonDock';
import { PronunciationButton } from '../PronunciationButton';
import { VoiceNote } from '../study/VoiceNote';
import { StoryScene } from './StoryScenes';

/** The comma, full stop or closing quote a stretch of text starts with. */
const marksAfter = (text: string) => text.match(/^[^\s\p{L}]+/u)?.[0] ?? '';

const CHECK_NOTE = 'The voice is made by AI. No fluent speaker has checked it or this story yet.';

/** What the tapped word means. */
function Meaning({ word }: { word: StoryWord }) {
  return (
    <div className="story-word-popover flex min-w-0 flex-1 items-center gap-3">
      <PronunciationButton text={word.chamorro} className="!rounded-full bg-coral-100 !px-0 !text-coral-800 hover:!bg-coral-200" />
      <p className="min-w-0 break-words text-lg leading-snug">
        <span lang="ch" className="mr-2 font-chamorro font-semibold">{word.chamorro}</span>{word.english}
        {word.pronunciation && <span className="block text-base text-muted">/{word.pronunciation}/</span>}
      </p>
    </div>
  );
}

/** One page of a story at a time: the picture, the Chamorro, then the English if asked for. */
export function StoryReader({ story, page, onPage, onQuiz, backTo, backLabel }: {
  story: Story;
  /** Counted from 0. */
  page: number;
  onPage: (page: number) => void;
  onQuiz: () => void;
  backTo: string; backLabel: string;
}) {
  const paragraph = story.paragraphs[page];
  const pages = story.paragraphs.length;
  const [word, setWord] = useState<StoryWord | null>(null);
  const [english, setEnglish] = useState(false);
  const [note, setNote] = useState(false);
  const near = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(page);

  // On another page, start at its top, for the eye and for a screen reader.
  useEffect(() => {
    if (shown.current === page) return;
    shown.current = page;
    document.getElementById('root')?.scrollTo?.({ top: 0, behavior: 'instant' });
    heading.current?.focus({ preventScroll: true });
  }, [page]);

  useEffect(() => { near.current?.scrollIntoView?.({ block: 'nearest' }); }, [word]);

  const parts = annotateStoryText(paragraph.chamorro, paragraph.words);
  const turn = (to: number) => { setWord(null); setEnglish(false); onPage(to); };

  return (
    <LearnerPageShell className="flex min-h-[100svh] flex-col !pb-0">
      <LearnerPageHeader title={story.title} chamorroTitle subtitle={story.titleEnglish} backTo={backTo} backLabel={backLabel} maxWidthClassName={WIDE}
        below={<div className="short:hidden"><LearnerProgress value={((page + 1) / pages) * 100} label="Story progress" /></div>} />
      <main className={`story-page mx-auto flex w-full flex-1 flex-col px-4 lg:grid lg:flex-none lg:gap-x-12 lg:pb-12 lg:pt-10 ${WIDE}`}>
        <StoryScene id={story.id} page={page} className="-mx-4 flex-none sm:mx-0 sm:mt-5 sm:rounded-3xl lg:mt-0 lg:self-start short:!hidden [grid-area:picture]" />

        <article className="pt-4 [grid-area:text] lg:pt-0">
          <h2 ref={heading} tabIndex={-1} className="text-base text-muted outline-none">Page {page + 1} of {pages}</h2>
          <p lang="ch" className="mt-1 font-chamorro text-[1.625rem] font-medium leading-[1.65] [overflow-wrap:anywhere] sm:text-3xl sm:leading-[1.6] bigtext:text-[min(1.625rem,9vw)]">
            {parts.map((part, index) => {
              if (!part.word) return <span key={index}>{part.text.slice(parts[index - 1]?.word ? marksAfter(part.text).length : 0)}</span>;
              const { word: own, text } = part;
              return (
                // A comma or full stop stays on the line of its word.
                <span key={index} className="whitespace-nowrap">
                  <button type="button" aria-label={`Meaning of ${text}`} aria-pressed={word === own} onClick={() => setWord(now => now === own ? null : own)}
                    className={`selectable -mx-0.5 inline whitespace-normal rounded-md px-0.5 py-1 underline decoration-coral-300 decoration-dotted decoration-2 underline-offset-[7px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role ${word === own ? 'bg-amber-200 decoration-transparent dark:bg-amber-800' : 'hover:bg-cream-200 dark:hover:bg-brown-700'}`}>{text}</button>
                  {marksAfter(parts[index + 1]?.word ? '' : parts[index + 1]?.text ?? '')}
                </span>
              );
            })}
          </p>
          {/* With very large text the bar below is off the screen, so the meaning comes up here. */}
          {word && <div ref={near} key={word.chamorro} className="mt-3 hidden bigtext:block"><Meaning word={word} /></div>}
          {paragraph.needsCheck && (
            <p className="mt-2 text-base text-muted">
              Not sure about this wording: {paragraph.needsCheck.map((words, index) => (
                <span key={words}>{index > 0 && ', '}<span lang="ch" className="font-chamorro text-ink">{words}</span></span>
              ))}. A fluent speaker still needs to check it.
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <PronunciationButton text={paragraph.chamorro} label="Hear it" showLabel className="!rounded-full bg-coral-100 !px-4 !text-coral-800 hover:!bg-coral-200" />
            <Button variant="quiet" aria-expanded={english} aria-controls="story-english" onClick={() => setEnglish(now => !now)}>{english ? 'Hide English' : 'Show English'}</Button>
          </div>
          <p id="story-english" hidden={!english} className="mt-2 text-lg">{paragraph.english}</p>
        </article>

        {story.culturalNote && (
          <section aria-label="Cultural note" className="mt-4 max-w-prose text-base [grid-area:culture] lg:mt-6">
            <h2 className="hidden font-bold lg:block">Cultural note</h2>
            <button type="button" aria-expanded={note} aria-controls="story-cultural-note" onClick={() => setNote(now => !now)}
              className="flex min-h-11 w-full items-center gap-2 rounded-lg text-left font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role lg:hidden">
              Cultural note<ChevronDown className={`h-5 w-5 flex-none transition-transform motion-reduce:transition-none ${note ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            <p id="story-cultural-note" className={`${note ? '' : 'hidden'} pb-2 lg:mt-1 lg:block`}>{story.culturalNote}</p>
          </section>
        )}
        <VoiceNote line={CHECK_NOTE} className="[grid-area:notices] lg:mt-3">
          <p>{VOICE_NOTE}</p>
          <ContentTrustDetails trust={STORY_CONTENT_TRUST} />
        </VoiceNote>

        <LessonDock beside>
          {/* The meaning always has this space, so nothing on the page moves when a word is tapped. */}
          <p role="status" className="sr-only">{word ? `${word.chamorro}: ${word.english}` : ''}</p>
          <div className="flex min-h-[3.75rem] bigtext:hidden items-center gap-3 lg:mt-6 lg:min-h-[5.5rem] lg:rounded-2xl lg:bg-surface-subtle lg:px-4 short:!min-h-11">
            {word ? <Meaning key={word.chamorro} word={word} /> : <p className="text-base text-muted">Tap a word to see what it means.</p>}
          </div>
          <div className="mt-2 flex items-stretch gap-2 lg:mt-4">
            <Button variant="secondary" size="large" aria-label="Previous page" disabled={page === 0} onClick={() => turn(page - 1)} className="flex-none !px-4"><ArrowLeft className="h-5 w-5" aria-hidden="true" /></Button>
            {page < pages - 1
              ? <Button size="large" className="flex-1" onClick={() => turn(page + 1)}>Next page<ArrowRight className="h-5 w-5" aria-hidden="true" /></Button>
              : <Button size="large" className="flex-1" onClick={onQuiz}>Answer {story.questions.length} questions<ArrowRight className="h-5 w-5" aria-hidden="true" /></Button>}
          </div>
        </LessonDock>
      </main>
    </LearnerPageShell>
  );
}
