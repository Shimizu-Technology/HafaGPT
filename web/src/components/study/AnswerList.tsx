import type { ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import type { AnswerVerdict } from '../../data/quizData';
import { answersInChamorro, DONT_KNOW, plainMeaning, plainQuestions, plainQuotes, questionParts } from '../../lib/quizWords';

export interface Answered { question: string; said: string; answer: string; verdict: AnswerVerdict; explanation?: string | null; action?: ReactNode; /** The time ran out before they chose anything. */ timeUp?: boolean; /** Whether the answers are Chamorro, where the question doesn't tell. */ chamorro?: boolean }

/** The question, with the Chamorro it quotes in the site's Chamorro type. */
export function QuestionWords({ question }: { question: string }) {
  return <>{questionParts(plainQuotes(question)).map((part, index) => part.chamorro ? <Chamorro key={index} className="text-[1.15em] font-semibold text-coral-700">{part.text}</Chamorro> : part.text)}</>;
}

const Chamorro = ({ children, className = '' }: { children: ReactNode; className?: string }) => <span lang="ch" className={`font-chamorro ${className}`}>{children}</span>;

const MARKS = {
  correct: { colour: 'bg-emerald-700', says: 'Right', face: <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" /> },
  close: { colour: 'bg-amber-700', says: 'Close, not scored', face: <span aria-hidden="true" className="text-lg font-bold leading-none">~</span> },
  incorrect: { colour: 'bg-red-700', says: 'Wrong', face: <X className="h-4 w-4" strokeWidth={3} aria-hidden="true" /> },
};

/** Right, close or wrong: a sign and a word as well as a colour. `silent` where the words are already beside it. */
export function VerdictMark({ verdict, silent = false }: { verdict: AnswerVerdict; silent?: boolean }) {
  const { colour, says, face } = MARKS[verdict];
  return <span className={`flex h-7 w-7 flex-none items-center justify-center rounded-full text-white ${colour}`}>{face}{!silent && <span className="sr-only">{says}</span>}</span>;
}

/** What was asked, what they said and what the answer is. Missed ones come first. */
export function AnswerList({ answers }: { answers: Answered[] }) {
  const asked = plainQuestions(answers.map(item => item.question));
  const shown = answers.map((item, index) => ({ ...item, question: asked[index] }));
  const missed = shown.filter(item => item.verdict !== 'correct');
  const known = shown.filter(item => item.verdict === 'correct');
  return (
    <div className="space-y-8">
      {missed.length > 0 && <Group title="Look at these again" answers={missed} />}
      {known.length > 0 && <Group title="You knew these" answers={known} />}
    </div>
  );
}

function Group({ title, answers }: { title: string; answers: Answered[] }) {
  return (
    <section>
      <h3 className="text-xl font-bold tracking-tight">{title}</h3>
      <ul className="mt-1">
        {answers.map(({ question, said, answer, verdict, explanation, action, timeUp, chamorro = answersInChamorro(question) }, index) => {
          const inType = (words: string) => chamorro ? <Chamorro>{words}</Chamorro> : plainMeaning(words);
          return (
            <li key={index} className="flex gap-3 border-b border-cream-300 py-4 dark:border-brown-700">
              <VerdictMark verdict={verdict} />
              <div className="min-w-0 break-words text-base">
                <p className="text-muted"><QuestionWords question={question} /></p>
                <p className="text-lg font-semibold">{inType(answer)}</p>
                {timeUp ? <p>Time ran out</p> : verdict !== 'correct' && <p>You said: {!said || said === DONT_KNOW ? DONT_KNOW : inType(said)}{verdict === 'close' && ' (close, not scored)'}</p>}
                {explanation && <p className="mt-1 text-muted">{plainQuotes(explanation)}</p>}
                {action}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
