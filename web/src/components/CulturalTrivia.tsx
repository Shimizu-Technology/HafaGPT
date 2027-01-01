import { useEffect, useRef, useState } from 'react';
import { Landmark, Timer } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import type { QuizQuestion } from '../data/quizData';
import type { TriviaQuestion } from '../data/triviaQuestions';
import { useGamePause } from '../hooks/useGamePause';
import { useGameRun } from '../hooks/useGameRun';
import { askedTopic } from '../lib/playAgain';
import { TRIVIA_ROUND, TRIVIA_TIME, TRIVIA_TOPICS, dealTrivia, questionsOf, triviaPoints, triviaStars, type TriviaLevel } from '../lib/trivia';
import { LearnerProgress } from './LearnerProgress';
import { WIDE } from './LearnerPage';
import { secondAction } from './study/DeckFinished';
import { UpgradePrompt } from './UpgradePrompt';
import { GameEnd } from './games/GameEnd';
import { GamePage, GamePageHeader } from './games/GamePage';
import { GameSpot } from './games/GameSpot';
import { Choice, GameStart } from './games/GameStart';
import { Paused } from './games/WordScene';
import { AnswerList } from './study/AnswerList';
import { QuestionPanel } from './study/QuestionPanel';

const TIMES: { level: TriviaLevel | null; name: string; says: string }[] = [
  { level: null, name: 'No time limit', says: 'Take your time' }, { level: 'easy', name: 'Easy', says: '30 seconds each' },
  { level: 'medium', name: 'Medium', says: '20 seconds each' }, { level: 'hard', name: 'Hard', says: '10 seconds each' },
];
const NOTHING = { score: 0, streak: 0, best: 0, right: 0 };
const asQuiz = ({ question, options, correctIndex, explanation }: TriviaQuestion): QuizQuestion =>
  ({ id: question, type: 'multiple_choice', question, options, correctAnswer: options[correctIndex], explanation });

/** Up to ten questions about Guam and Chamorro culture, asked like the ones of a quiz. */
export function CulturalTrivia() {
  const asked = askedTopic(useLocation().search)?.id;
  const [topic, setTopic] = useState(TRIVIA_TOPICS.find(one => one.id === asked) ?? TRIVIA_TOPICS[0]);
  const [level, setLevel] = useState<TriviaLevel | null>(null);
  const [stage, setStage] = useState<'setup' | 'playing' | 'complete'>('setup');
  const run = useGameRun({ playing: stage === 'playing', complete: stage === 'complete' });
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [at, setAt] = useState(0);
  const [answer, setAnswer] = useState('');
  const [said, setSaid] = useState<string[]>([]);
  const [left, setLeft] = useState(0);
  const [{ score, best, right }, setTally] = useState(NOTHING);
  const checking = useRef(false); // One answer for each question, also when Check and the clock come together

  const question = questions[at];
  const checked = said.length > at;
  const last = at === questions.length - 1;
  const timeUp = checked && level !== null && left === 0;
  const [paused, setPaused] = useGamePause(stage === 'playing' && level !== null && !checked && !run.guard.blocked);
  const count = Math.min(TRIVIA_ROUND, questionsOf(topic.id).length);

  const check = () => {
    if (checking.current || checked) return;
    checking.current = true;
    setSaid([...said, answer]);
    setTally(now => answer === question.correctAnswer
      ? { score: now.score + triviaPoints(level ? left : 0, now.streak), streak: now.streak + 1, best: Math.max(now.best, now.streak + 1), right: now.right + 1 }
      : { ...now, streak: 0 });
  };
  const checkNow = useRef(check);
  checkNow.current = check;

  const counting = stage === 'playing' && level !== null && !checked && !paused && !run.guard.blocked;
  useEffect(() => {
    if (!counting) return;
    if (left === 0) { checkNow.current(); return; }
    const second = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(second);
  }, [counting, left]);

  const ask = (index: number) => { checking.current = false; setAt(index); setAnswer(''); setLeft(level ? TRIVIA_TIME[level] : 0); };
  const start = async () => {
    if (!(await run.begin())) return;
    setQuestions(dealTrivia(topic.id).map(asQuiz));
    setSaid([]);
    setTally(NOTHING);
    setPaused(false);
    ask(0);
    setStage('playing');
  };
  const resume = () => { requestAnimationFrame(() => document.getElementById('trivia-question')?.focus({ preventScroll: true })); setPaused(false); };
  const next = () => {
    if (!last) { ask(at + 1); return; }
    setStage('complete');
    run.finish({
      game_type: 'cultural_trivia', mode: level ? 'challenge' : 'practice', category_id: topic.id, category_title: topic.name, difficulty: level ?? 'medium',
      score, moves: questions.length, pairs: right, stars: triviaStars(right, questions.length),
      missed_questions: questions.flatMap((item, index) => said[index] === item.correctAnswer ? [] : [{ question: item.question, said: said[index] }]),
    });
  };

  return (
    <GamePage guard={run.guard} startStatus={run.startStatus} stage={stage} fit={stage !== 'complete'}>
      <GamePageHeader title="Cultural Trivia" subtitle={stage === 'setup' ? topic.name : stage === 'playing' ? `${at + 1} of ${questions.length}` : 'Done'} icon={Landmark} maxWidthClassName={WIDE}
        trailing={stage === 'playing' && level && <span role="timer" aria-label={`${left} seconds left`} className="flex min-h-11 items-center gap-1.5 rounded-full bg-surface px-3 text-base font-bold tabular-nums"><Timer className="h-5 w-5" aria-hidden="true" /> {left}</span>}
        below={stage !== 'setup' && <div className="short:hidden"><LearnerProgress value={stage === 'complete' ? 100 : ((at + (checked ? 1 : 0)) / questions.length) * 100} label="Game progress" /></div>} />

      {stage === 'setup' && (
        <GameStart line={`${count === TRIVIA_ROUND ? 'Ten' : count} questions about Guam and Chamorro culture.`} art={<GameSpot to="/games/trivia" />} topics={TRIVIA_TOPICS} topic={topic} onTopic={setTopic}
          note={level ? `${TRIVIA_TIME[level]} seconds each` : 'no time limit'} silent run={run} onPlay={() => void start()}
          more={(
            <ul className="mt-2 grid grid-cols-2 gap-2" aria-label="Time for each question">
              {TIMES.map(({ level: one, name, says }) => <li key={name}><Choice chosen={level === one} onChoose={() => setLevel(one)} className="min-h-14">{name} <span className="text-sm font-normal">{says}</span></Choice></li>)}
            </ul>
          )} />
      )}

      {stage === 'playing' && (
        <main className={`mx-auto flex w-full flex-1 flex-col px-4 pt-5 short:!max-w-none short:!pt-2 md:max-lg:max-w-xl lg:grid lg:flex-none lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:gap-x-14 lg:pb-12 lg:pt-12 ${WIDE}`}>
          {paused ? <Paused onResume={resume} className="min-h-72 rounded-3xl lg:col-span-2" /> : <QuestionPanel page silent chamorro={false} id="trivia" question={question} answer={checked ? said[at] : answer} timeUp={timeUp}
            verdict={!checked ? null : said[at] === question.correctAnswer ? 'correct' : 'incorrect'}
            onAnswer={setAnswer} onCheck={check} next={{ label: last ? 'See results' : 'Next question', go: next }} />}
        </main>
      )}

      {stage === 'complete' && (
        <GameEnd title={`${right} of ${questions.length} right`} detail={`${score.toLocaleString()} points${best > 1 ? `, ${best} in a row at best` : ''}`} round={{ game_type: 'cultural_trivia', moves: questions.length, pairs: right }} run={run} onAgain={() => void start()}
          aside={<><h2 className="sr-only">Your answers</h2><AnswerList answers={questions.map((item, index) => ({ question: item.question, said: said[index], timeUp: !said[index], answer: item.correctAnswer, verdict: said[index] === item.correctAnswer ? 'correct' : 'incorrect', explanation: item.explanation, chamorro: false }))} /></>}>
          <button type="button" disabled={run.unresolved} onClick={() => setStage('setup')} className={secondAction}>Choose another topic</button>
        </GameEnd>
      )}
      {run.limitReached && <UpgradePrompt feature="game" onClose={run.closeLimit} />}
    </GamePage>
  );
}
