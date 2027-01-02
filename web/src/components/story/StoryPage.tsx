import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown } from 'lucide-react';
import { Button } from '../Button';
import { LearnerPageHeader, LearnerPageShell, WIDE } from '../LearnerPage';
import { LearnerProgress } from '../LearnerProgress';
import { LessonDock } from '../LessonDock';
import { PronunciationButton } from '../PronunciationButton';

/** One page of a story at a time: the picture, the Chamorro, then the English if asked for. */
export function StoryPage({ title, chamorroTitle = true, subtitle, focus = false, page, pages, onPage, backTo, backLabel, picture, chamorro, words, near, english, doubt, culture, notices, meaning, finish }: {
  title: string; chamorroTitle?: boolean; subtitle?: string;
  /** Move to the page line on opening, because it took the place of something else. */
  focus?: boolean;
  /** Counted from 0. */
  page: number; pages: number;
  onPage: (page: number) => void;
  backTo: string; backLabel: string;
  picture?: ReactNode;
  /** The Chamorro as it is written, to say. */
  chamorro: string;
  /** The same text, with words that can be tapped. */
  words: ReactNode;
  /** Right under the words. */
  near?: ReactNode;
  english: string;
  /** What our sources don't settle on this page. */
  doubt?: ReactNode;
  /** About the whole story, so it stands on the first page only. */
  culture?: string;
  notices: ReactNode;
  /** Above the buttons. */
  meaning: ReactNode;
  /** The last page's own next step. */
  finish: { label: string; go: () => void };
}) {
  const [englishFor, setEnglishFor] = useState(-1);
  const [note, setNote] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(focus ? -1 : page);
  const turnedAt = useRef(-Infinity);
  const showsEnglish = englishFor === page;

  // On another page, or back from the questions, start at its top, for the eye and for a screen reader.
  useEffect(() => {
    if (shown.current === page) return;
    shown.current = page;
    document.getElementById('root')?.scrollTo?.({ top: 0, behavior: 'instant' });
    heading.current?.focus({ preventScroll: true });
  }, [page]);

  const turn = (to: number) => { turnedAt.current = performance.now(); setEnglishFor(-1); onPage(to); };

  return (
    <LearnerPageShell className="flex min-h-[100svh] flex-col !pb-0">
      <LearnerPageHeader title={title} chamorroTitle={chamorroTitle} subtitle={subtitle} backTo={backTo} backLabel={backLabel} maxWidthClassName={WIDE}
        below={<div className="short:hidden"><LearnerProgress value={((page + 1) / pages) * 100} label="Story progress" /></div>} />
      <main className={`story-page mx-auto flex w-full flex-1 flex-col px-4 lg:grid lg:flex-none lg:gap-x-12 lg:pb-12 lg:pt-10 ${picture ? '' : 'story-page--plain'} ${WIDE}`}>
        {picture}

        <article className="pt-4 small:pt-3 [grid-area:text] lg:pt-0">
          <h2 ref={heading} tabIndex={-1} className="text-base text-muted outline-none">Page {page + 1} of {pages}</h2>
          <p lang="ch" className="mt-1 font-chamorro text-[1.625rem] font-medium leading-[1.6] [overflow-wrap:anywhere] small:mt-0 sm:text-3xl sm:leading-[1.6] bigtext:text-[min(1.625rem,9vw)]">{words}</p>
          {near}
          <div className="mt-2 flex flex-wrap items-center gap-2 sm:mt-3">
            <PronunciationButton key={page} text={chamorro} label="Hear it" showLabel className="!rounded-full bg-coral-100 !px-4 !text-coral-800 hover:!bg-coral-200" />
            <Button variant="quiet" aria-expanded={showsEnglish} aria-controls="story-english" onClick={() => setEnglishFor(showsEnglish ? -1 : page)}>{showsEnglish ? 'Hide English' : 'Show English'}</Button>
          </div>
          <p id="story-english" hidden={!showsEnglish} className="mt-2 text-lg">{english}</p>
          {doubt}
        </article>

        {culture && page === 0 && (
          <section aria-label="Cultural note" className="mt-4 max-w-prose text-base [grid-area:culture] lg:mt-6">
            <h2 className="hidden font-bold lg:block">Cultural note</h2>
            <button type="button" aria-expanded={note} aria-controls="story-cultural-note" onClick={() => setNote(now => !now)}
              className="flex min-h-11 w-full items-center gap-2 rounded-lg text-left font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role lg:hidden">
              Cultural note<ChevronDown className={`h-5 w-5 flex-none transition-transform motion-reduce:transition-none ${note ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            <p id="story-cultural-note" className={`${note ? '' : 'hidden'} pb-2 lg:mt-1 lg:block`}>{culture}</p>
          </section>
        )}
        <div className="[grid-area:notices] lg:mt-3">{notices}</div>

        <LessonDock beside>
          {meaning}
          <div className="mt-2 flex items-stretch gap-2 lg:mt-4">
            <Button variant="secondary" size="large" aria-label="Previous page" disabled={page === 0} onClick={() => turn(page - 1)} className="flex-none !px-4"><ArrowLeft className="h-5 w-5" aria-hidden="true" /></Button>
            {page < pages - 1
              ? <Button size="large" className="flex-1" onClick={() => turn(page + 1)}>Next page<ArrowRight className="h-5 w-5" aria-hidden="true" /></Button>
              // It takes the place of "Next page", so the second half of a double tap must not skip the last page.
              : <Button size="large" className="flex-1" onClick={event => { if (!event.detail || performance.now() - turnedAt.current > 400) finish.go(); }}>{finish.label}<ArrowRight className="h-5 w-5" aria-hidden="true" /></Button>}
          </div>
        </LessonDock>
      </main>
    </LearnerPageShell>
  );
}
