import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Check, Lightbulb, X } from 'lucide-react';
import type { AnswerVerdict, QuizQuestion } from '../../data/quizData';
import { usePlaceholder } from '../../hooks/usePlaceholder';
import { answersInChamorro, DONT_KNOW, plainMeaning, plainOptions, plainQuotes } from '../../lib/quizWords';
import { Button } from '../Button';
import { LessonDock } from '../LessonDock';
import { PronunciationButton } from '../PronunciationButton';
import { TTSDisclaimer } from '../TTSDisclaimer';
import { QuestionWords, VerdictMark } from './AnswerList';
import { VoiceNote } from './VoiceNote';

/** Next takes Check's place, so the second half of a double tap would skip the answer. A key press has no `detail` and is never held back. */
const isSecondTap = (detail: number, checkedAt: number) => detail > 0 && performance.now() - checkedAt < 300;

const FIELD: Record<AnswerVerdict, string> = {
  correct: '!border-emerald-500 !bg-emerald-50 dark:!bg-emerald-950',
  close: '!border-amber-500 !bg-amber-50 dark:!bg-amber-950',
  incorrect: '!border-red-500 !bg-red-50 dark:!bg-red-950',
};

/**
 * One quiz question, in a lesson or on its own page: choose or type, check, read why, go on.
 * The judging, scoring and saving belong to the page around it.
 */
export function QuestionPanel({ id, question, wording = question.question, answer, verdict, onAnswer, onCheck, next, focusFirst = false, page = false, silent = false, chamorro = answersInChamorro(question.question), timeUp = false, above, notes, more, pictures }: {
  /** Starts the element ids, so two quizzes never share one. */
  id: string;
  question: QuizQuestion;
  /** The question as it is shown and said, if that isn't how it is kept. */
  wording?: string;
  answer: string;
  /** Null until the answer is checked. */
  verdict: AnswerVerdict | null;
  onAnswer: (answer: string) => void;
  onCheck: (skipped: boolean) => void;
  next: { label: string; go: () => void; busy?: boolean; error?: string | null };
  /** Move to the first question too, not only to the ones after it. */
  focusFirst?: boolean;
  /** A page of its own: the question and its answers sit side by side on a computer. */
  page?: boolean;
  /** No sound here: no buttons for it, and nothing about the voice. */
  silent?: boolean;
  /** Whether the answers are Chamorro, where the wording of the question doesn't tell. */
  chamorro?: boolean;
  /** The answer was taken because the time ran out. */
  timeUp?: boolean;
  /** A drawing for each answer, in the answers' order. */
  pictures?: ReactNode[] | null;
  above?: ReactNode;
  /** Behind the line about the voice. */
  notes?: ReactNode;
  /** After the explanation. */
  more?: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const shown = useRef(focusFirst ? '' : question.id);
  const checkedAt = useRef(-Infinity);
  const justChecked = useRef(false);
  const field = usePlaceholder('Type your answer...', 'Type here');
  const isChoice = question.type === 'multiple_choice';
  const [hint, setHint] = useState({ for: question.id, open: false });
  const hintOpen = hint.for === question.id && hint.open;
  const options = plainOptions(question.options ?? []);
  // An empty answer can't be checked, so this one was "I don't know".
  const written = verdict && !answer ? DONT_KNOW : answer;
  const skipped = written === DONT_KNOW;
  const right = isChoice ? options[question.options!.indexOf(question.correctAnswer)] : plainMeaning(question.correctAnswer);
  const Heading = page ? 'h2' : 'h3';

  useEffect(() => {
    if (shown.current === question.id) return;
    shown.current = question.id;
    heading.current?.focus(); // The page keeps focus clear of the bar (index.css)
  }, [question.id]);

  // Large text on a phone turned sideways: a reason that fills most of the screen would hide the question it is about, so it stays under the answers.
  useLayoutEffect(() => {
    const fit = () => dock.current?.closest('.lesson-dock')?.toggleAttribute('data-tall', dock.current.offsetHeight > window.innerHeight / 2);
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [verdict, question.id]);

  // The field and "I don't know" both go once a question is answered. Focus goes to the next step instead of being lost.
  useEffect(() => {
    if (!verdict || !(justChecked.current || timeUp)) return;
    if (!justChecked.current) checkedAt.current = performance.now(); // A tap on Check, just as the time ran out
    justChecked.current = false;
    nextButton.current?.focus({ preventScroll: true });
    // The reason is in view already wherever the button is held at the bottom of the screen. Elsewhere, bring it in.
    const box = dock.current?.getBoundingClientRect();
    if (!box || box.bottom <= window.innerHeight) return;
    // A reason taller than the screen starts at its first line.
    document.getElementById('root')?.scrollBy({ top: Math.min(box.bottom + 16 - window.innerHeight, box.top - 12), behavior: 'instant' });
  }, [verdict, timeUp]);

  const check = (skipped = false) => {
    justChecked.current = true;
    checkedAt.current = performance.now();
    onCheck(skipped);
  };

  const words = <strong lang={chamorro ? 'ch' : undefined} className={chamorro ? 'font-chamorro text-[1.1em]' : ''}>{right}</strong>;
  const stop = /[.!?]$/.test(question.correctAnswer) ? '' : '.'; // "Håyi na'ån-mu?" has its own
  const status = !verdict ? '' : verdict === 'correct' ? 'Correct.'
    : verdict === 'close' ? `Close, so this one isn't scored. The answer here is ${right}`
      : skipped ? `${timeUp ? 'Time’s up. The answer is' : 'Here is the answer:'} ${right}` : `Incorrect. Correct answer: ${right}`;

  const asked = (
    <div className={page ? 'lg:col-start-1' : 'mt-5'}>
      {above}
      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">{status}</p>
      <div className="flex items-start justify-between gap-2 bigtext:flex-wrap">
        <Heading id={`${id}-question`} ref={heading} tabIndex={-1} className={`min-w-0 text-balance break-words text-2xl font-bold leading-snug tracking-tight focus:outline-none bigtext:basis-full sm:text-3xl ${page ? 'lg:text-4xl' : ''}`}><QuestionWords question={wording} /></Heading>
        {!silent && <PronunciationButton key={question.id} text={wording} label="Hear it" />}
      </div>
      <p id={`${id}-instructions`} className="mb-4 mt-1 text-base text-muted">{isChoice ? 'Choose one answer, then check it.' : chamorro ? "Type your answer. You can leave out marks like å and ', unless that makes another word." : 'Type your answer.'}</p>
    </div>
  );

  const answers = isChoice ? (
    <div role="group" aria-labelledby={`${id}-question`} aria-describedby={`${id}-instructions`} className="space-y-3">
      {question.options?.map((option, index) => {
        const isRight = Boolean(verdict) && option === question.correctAnswer;
        const isWrong = Boolean(verdict) && option === answer && !isRight;
        const look = isRight ? 'border-emerald-600 bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-950'
          : isWrong ? 'border-red-600 bg-red-50 dark:border-red-400 dark:bg-red-950'
          : option === answer ? 'border-coral-600 bg-coral-100'
          : 'border-brown-300 bg-surface dark:border-brown-500';
        return (
          // One row: the answer, and its sound beside it, inside the same frame. English needs no sound.
          <div key={index} className={`flex items-stretch rounded-2xl border-2 transition-colors ${chamorro ? 'bigtext:flex-col' : ''} ${look}`}>
            <button type="button" aria-pressed={option === answer} disabled={Boolean(verdict)} onClick={() => onAnswer(option)}
              className={`selectable flex min-h-14 min-w-0 flex-1 items-center justify-between gap-3 px-4 py-2 text-left font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-role disabled:cursor-default ${chamorro ? 'rounded-l-2xl text-xl' : 'rounded-2xl text-lg'} ${pictures ? 'bigtext:flex-wrap' : ''}`}>
              {pictures?.[index]}
              <span lang={chamorro ? 'ch' : undefined} className={`min-w-0 break-words ${pictures ? 'flex-1 bigtext:order-last bigtext:basis-full' : ''} ${chamorro ? 'font-chamorro' : ''}`}>{options[index]}</span>
              <span className="flex h-6 w-6 flex-none items-center justify-center" aria-hidden="true">
                {isRight && <Check className="h-6 w-6 text-emerald-700 dark:text-emerald-300" strokeWidth={3} />}
                {isWrong && <X className="h-6 w-6 text-red-700 dark:text-red-300" strokeWidth={3} />}
              </span>
            </button>
            {chamorro && !silent && <div className="flex flex-none items-center pr-1"><PronunciationButton key={`${question.id}:${index}`} text={option} label="Hear it" /></div>}
          </div>
        );
      })}
    </div>
  ) : (
    <div>
      <input
        type="text" autoComplete="off" autoCapitalize="none" spellCheck={false}
        aria-labelledby={`${id}-question`} aria-describedby={`${id}-instructions`}
        value={written}
        onChange={event => onAnswer(event.target.value)}
        onKeyDown={event => {
          if (event.key !== 'Enter') return;
          // Without this the same press would also land on the next step, which takes the focus.
          event.preventDefault();
          if (!verdict && answer.trim()) check();
        }}
        disabled={Boolean(verdict)}
        {...field}
        className={`field min-h-14 border-2 font-semibold placeholder:font-sans ${chamorro && written !== DONT_KNOW ? 'font-chamorro text-xl' : 'text-lg'} ${verdict && !skipped ? FIELD[verdict] : ''}`}
      />
      <button type="button" onClick={() => check(true)} className={`min-h-14 text-left text-base font-semibold text-coral-700 underline underline-offset-4 ${verdict ? 'invisible' : ''}`}>
        I don't know, show me the answer
      </button>
    </div>
  );

  // Its place stays once the question is answered, so nothing below it moves.
  const help = question.hint && (
    <div className={`mt-2 ${verdict ? 'invisible' : ''}`}>
      <button type="button" onClick={() => setHint({ for: question.id, open: !hintOpen })} aria-label={hintOpen ? 'Hide hint' : 'Show hint'} aria-expanded={hintOpen} aria-controls={`${id}-hint`} className="inline-flex min-h-11 items-center gap-2 text-base font-semibold text-coral-700">
        <Lightbulb className="h-5 w-5" aria-hidden="true" /> {hintOpen ? 'Hide hint' : 'Hint'}
      </button>
      {hintOpen && (
        <div id={`${id}-hint`} className="flex items-center justify-between gap-2 text-base bigtext:flex-wrap">
          <p className="min-w-0 break-words">{plainQuotes(question.hint)}</p>
          <PronunciationButton text={question.hint} label="Hear it" />
        </div>
      )}
    </div>
  );

  const why = verdict && (
    <div className={`flex items-start gap-3 text-base bigtext:flex-wrap ${page ? 'mb-3 lg:mb-0 lg:mt-5' : 'mb-3'}`}>
      {skipped ? <Lightbulb className="h-7 w-7 flex-none text-coral-700" aria-hidden="true" /> : <VerdictMark verdict={verdict} silent />}
      <div className="min-w-0 flex-1 break-words bigtext:order-last bigtext:basis-full">
        <p>{verdict === 'correct' ? <strong className="text-lg leading-7">Right</strong>
          : verdict === 'close' ? <>Close, so this one isn't scored. The answer here is {words}{stop}</>
          : skipped ? <><strong className="text-lg leading-7">{timeUp ? 'Time’s up. The answer is' : 'Here\'s the answer:'}</strong> {words}{stop}</>
          : <><strong className="text-lg leading-7">Not quite.</strong> The answer is {words}{stop}</>}</p>
        {question.explanation && <p>{plainQuotes(question.explanation)}</p>}
        {more}
      </div>
      {question.explanation && !silent && <div className="-my-2 flex-none"><PronunciationButton text={question.explanation} label="Hear it" /></div>}
    </div>
  );

  const step = (
    <LessonDock beside={page}>
      <div ref={dock} className={page ? 'flex flex-col lg:flex-col-reverse' : ''}>
        {why}
        <div>
          {next.error && <p role="alert" className="mb-3 text-base font-semibold text-danger">{next.error}</p>}
          {!verdict ? (
            <Button size="large" onClick={() => check()} disabled={!answer.trim()} className="min-h-[3.25rem] w-full text-[1.0625rem]">Check answer</Button>
          ) : (
            // Focus lands here after a check, so an Enter key still held from checking must not skip the reason.
            <Button ref={nextButton} size="large" onKeyDown={event => { if (event.repeat) event.preventDefault(); }} onClick={event => { if (!isSecondTap(event.detail, checkedAt.current)) next.go(); }} disabled={next.busy} className="min-h-[3.25rem] w-full text-[1.0625rem]">
              {next.label} <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </LessonDock>
  );

  const small = silent ? null : notes ? <VoiceNote>{notes}</VoiceNote> : <TTSDisclaimer variant="inline" className="mt-4" />;
  if (!page) return <>{asked}{answers}{help}{small}{step}</>;
  return (
    <>
      {asked}
      <div className="contents lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:flex lg:flex-col">
        <div className="lg:mb-6">{answers}{help}</div>
        {step}
      </div>
      {small && <div className="lg:col-start-1">{small}</div>}
    </>
  );
}
