import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { judgeAnswer, type AnswerVerdict, type QuizQuestion } from '../../data/quizData';
import { QuestionPanel } from './QuestionPanel';

const speak = vi.hoisted(() => vi.fn());
vi.mock('../../hooks/useSpeech', () => ({ useSpeech: () => ({ speak, stop: vi.fn(), isSpeaking: false }) }));
beforeEach(() => vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined));

const chamorro: QuizQuestion = { id: 'a', type: 'multiple_choice', question: 'How do you say "Thank you" in Chamorro?', options: ["Si Yu'os Ma'åse'", 'Adios'], correctAnswer: "Si Yu'os Ma'åse'", hint: 'Two words', explanation: 'It thanks someone.' };
const english: QuizQuestion = { id: 'b', type: 'multiple_choice', question: 'What does "Håfa Adai" mean?', options: ['Hello', 'Goodbye'], correctAnswer: 'Hello' };
const typed: QuizQuestion = { id: 'c', type: 'fill_blank', question: 'Complete: "Buenas ___" (Good morning)', correctAnswer: 'dias', closeAnswers: ['dia'], hint: 'Like "days"' };

const go = vi.fn();
function Quiz({ question, page = true }: { question: QuizQuestion; page?: boolean }) {
  const [answer, setAnswer] = useState('');
  const [verdict, setVerdict] = useState<AnswerVerdict | null>(null);
  return <QuestionPanel id="q" page={page} question={question} answer={answer} verdict={verdict} onAnswer={setAnswer} onCheck={skipped => setVerdict(skipped ? 'incorrect' : judgeAnswer(question, answer))} next={{ label: 'Next question', go }} />;
}
const check = () => screen.getByRole('button', { name: 'Check answer' });

it('waits for Check, then says which answer is right in words and moves on to Next', () => {
  render(<Quiz question={english} />);
  expect(check()).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Hello' }));
  fireEvent.click(screen.getByRole('button', { name: 'Goodbye' }));
  expect(screen.queryByText(/The answer is/)).not.toBeInTheDocument();
  fireEvent.click(check());
  expect(screen.getByText('Not quite.').parentElement).toHaveTextContent('Not quite. The answer is Hello.');
  expect(screen.getByRole('status')).toHaveTextContent('Incorrect. Correct answer: Hello');
  expect(screen.getByRole('button', { name: 'Next question' })).toHaveFocus();
});

it('keeps the reason up while the Enter that checked the answer is still held', () => {
  render(<Quiz question={typed} />);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'dias' } });
  fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
  const next = screen.getByRole('button', { name: 'Next question' });
  // A browser presses the button only when its key event isn't prevented.
  expect(fireEvent.keyDown(next, { key: 'Enter', repeat: true })).toBe(false);
  expect(fireEvent.keyDown(next, { key: 'Enter' })).toBe(true);
});

it('has a voice for Chamorro answers and none for English ones', () => {
  const first = render(<Quiz question={chamorro} />);
  const group = within(screen.getByRole('group'));
  expect(group.getAllByRole('button', { name: /^Hear it/ })).toHaveLength(2);
  expect(group.getByText('Adios')).toHaveAttribute('lang', 'ch');
  fireEvent.click(group.getAllByRole('button', { name: /^Hear it/ })[1]);
  expect(speak.mock.lastCall?.[0]).toBe('Adios');
  expect(check()).toBeDisabled(); // Listening is not choosing
  first.unmount();
  render(<Quiz question={english} />);
  expect(within(screen.getByRole('group')).queryByRole('button', { name: /^Hear it/ })).not.toBeInTheDocument();
  expect(screen.getByText('Håfa Adai')).toHaveAttribute('lang', 'ch');
});

it('says once on the page that an answer is close', () => {
  render(<Quiz question={typed} />);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'dia' } });
  fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
  const shown = screen.getAllByText(/Close, so this one isn't scored/).filter(line => !line.closest('.sr-only'));
  expect(shown).toHaveLength(1);
  expect(shown[0]).toHaveTextContent("The answer here is dias.");
});

it.each([true, false])('keeps the hint closed until someone asks (own page: %s)', page => {
  render(<Quiz question={typed} page={page} />);
  expect(screen.queryByText('Like "days"')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Show hint' }));
  expect(screen.getByText('Like "days"')).toBeInTheDocument();
});

it('shows a dictionary choice without its note, and still marks the right one', () => {
  render(<Quiz question={{ id: 'f', type: 'multiple_choice', question: "What does 'na'an' mean?", options: ['dance (Guam)', 'snail (generic term)', 'smoke (food)'], correctAnswer: 'dance (Guam)', explanation: "'na'an' means 'dance (Guam)'" }} />);
  expect(screen.getByRole('heading')).toHaveTextContent("What does na'an mean?");
  expect(within(screen.getByRole('group')).getAllByRole('button').map(button => button.textContent)).toEqual(['dance', 'snail', 'smoke (food)']);
  fireEvent.click(screen.getByRole('button', { name: 'snail' }));
  fireEvent.click(check());
  expect(screen.getByText('Not quite.').parentElement).toHaveTextContent('Not quite. The answer is dance.');
  expect(screen.getByText('"na\'an" means "dance (Guam)"')).toBeInTheDocument();
});

it('says what the marking really forgives, and ends an answer once', () => {
  const name: QuizQuestion = { id: 'd', type: 'type_answer', question: 'How do you ask "What is your name?" in Chamorro?', correctAnswer: "Håyi na'ån-mu?" };
  const first = render(<Quiz question={name} />);
  expect(screen.getByText("Type your answer. You can leave out marks like å and ', unless that makes another word.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /don't know/ }));
  expect(screen.queryByText('Not quite.')).not.toBeInTheDocument();
  expect(screen.getByText("Here's the answer:").parentElement).toHaveTextContent(/^Here's the answer: Håyi na'ån-mu\?$/);
  first.unmount();
  render(<Quiz question={{ ...typed, id: 'e', question: 'What does "Ti siña" mean?', type: 'type_answer', correctAnswer: 'Cannot' }} />);
  expect(screen.getByText('Type your answer.')).toBeInTheDocument();
});

it('takes a tap on Next as soon as it is no double tap on Check', () => {
  const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
  go.mockClear();
  render(<Quiz question={english} />);
  fireEvent.click(screen.getByRole('button', { name: 'Hello' }));
  fireEvent.click(check(), { detail: 1 });
  now.mockReturnValue(1200);
  fireEvent.click(screen.getByRole('button', { name: 'Next question' }), { detail: 2 });
  expect(go).not.toHaveBeenCalled();
  now.mockReturnValue(1350);
  fireEvent.click(screen.getByRole('button', { name: 'Next question' }), { detail: 1 });
  expect(go).toHaveBeenCalledOnce();
  now.mockRestore();
});
