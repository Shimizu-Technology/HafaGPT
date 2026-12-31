import { useState } from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ComprehensionQuestion, Story } from '../../data/storyData';
import { STORY_CONTENT_TRUST } from '../../data/contentTrust';
import type { QuizQuestion } from '../../data/quizData';
import { ContentTrustDetails } from '../ContentTrustNote';
import { LearnerPageHeader, LearnerPageShell, WIDE } from '../LearnerPage';
import { LearnerProgress } from '../LearnerProgress';
import { mainAction, secondAction, thirdAction } from '../study/DeckFinished';
import { QuestionPanel } from '../study/QuestionPanel';
import { QuizScore } from '../study/QuizScore';
import { hasDrawing, StoryPicture } from './StoryScenes';

const asQuiz = ({ id, question, options, correctAnswer, explanation }: ComprehensionQuestion): QuizQuestion =>
  ({ id, type: 'multiple_choice', question, options, correctAnswer: options[correctAnswer], explanation });

/** The questions after a story, then how they went. Nothing here is saved. */
export function StoryQuestions({ story, onStory, onReadAgain, backTo, backLabel }: {
  story: Story;
  /** Back to the page they came from. */
  onStory: () => void;
  onReadAgain: () => void;
  backTo: string; backLabel: string;
}) {
  const [questions, setQuestions] = useState(() => story.questions.map(asQuiz));
  const [round, setRound] = useState(0);
  const [at, setAt] = useState(0);
  const [answer, setAnswer] = useState('');
  const [checked, setChecked] = useState(false);
  const [said, setSaid] = useState<string[]>([]);
  const [done, setDone] = useState(false);

  const question = questions[at];
  const right = (index: number) => said[index] === questions[index].correctAnswer;
  const missed = questions.filter((_, index) => said[index] !== undefined && !right(index));

  if (done) {
    const again = () => { setQuestions(missed); setRound(round + 1); setAt(0); setAnswer(''); setChecked(false); setSaid([]); setDone(false); };
    return (
      <QuizScore
        focus title={story.title} chamorroTitle subtitle="Questions finished" backTo={backTo} backLabel={backLabel}
        right={questions.length - missed.length} total={questions.length}
        detail={<p className="mt-1 text-base text-muted">This score isn't kept.</p>}
        answers={questions.map((item, index) => ({ question: item.question, said: said[index], answer: item.correctAnswer, verdict: right(index) ? 'correct' : 'incorrect', explanation: item.explanation }))}
      >
        {missed.length > 0 && <button type="button" onClick={again} className={mainAction}>Try the missed {missed.length === 1 ? 'one' : 'ones'} again<ArrowRight className="h-5 w-5 flex-none" aria-hidden="true" /></button>}
        <Link replace to="/stories" className={missed.length ? secondAction : mainAction}>More stories{!missed.length && <ArrowRight className="h-5 w-5 flex-none" aria-hidden="true" />}</Link>
        <button type="button" onClick={onReadAgain} className={missed.length ? thirdAction : secondAction}><RotateCcw className="h-5 w-5 flex-none" aria-hidden="true" />Read it again</button>
      </QuizScore>
    );
  }

  const next = () => {
    if (at === questions.length - 1) { setDone(true); return; }
    setAt(at + 1); setAnswer(''); setChecked(false);
  };
  return (
    <LearnerPageShell className="flex min-h-[100svh] flex-col !pb-0">
      <LearnerPageHeader title={story.title} chamorroTitle subtitle={`Question\u00a0${at + 1}\u00a0of\u00a0${questions.length}`} onBack={onStory} backLabel="Back to the story" maxWidthClassName={WIDE}
        below={<div className="short:hidden"><LearnerProgress value={((at + (checked ? 1 : 0)) / questions.length) * 100} label="Questions answered" /></div>} />
      <main className={`mx-auto flex w-full flex-1 flex-col px-4 pt-5 short:!pt-2 md:max-lg:max-w-xl short:!max-w-none lg:grid lg:flex-none lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:gap-x-14 lg:pb-12 lg:pt-12 ${WIDE}`}>
        <QuestionPanel
          page focusFirst id="story" question={{ ...question, id: `${round}-${question.id}` }}
          answer={answer} verdict={!checked ? null : answer === question.correctAnswer ? 'correct' : 'incorrect'}
          onAnswer={setAnswer} onCheck={() => { setSaid([...said, answer]); setChecked(true); }}
          next={{ label: at === questions.length - 1 ? 'See results' : 'Next question', go: next }}
          above={hasDrawing(story.id) && <StoryPicture id={story.id} className="mb-6 h-36 w-72 rounded-2xl max-lg:hidden" />}
          notes={<>
            <p>Ask a grown-up to read this with you if the sound does not play.</p>
            <ContentTrustDetails trust={STORY_CONTENT_TRUST} />
          </>}
        />
      </main>
    </LearnerPageShell>
  );
}
