import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getTopic } from '../data/learningPath';
import { getCuratedDeckConceptIds, getQuestionConceptId } from '../data/conceptEvidence';
import { LessonFlashcards } from './LessonFlashcards';
import { LessonQuiz } from './LessonQuiz';


const mocks = vi.hoisted(() => ({
  saveQuizResult: vi.fn(),
  userId: 'user_123',
}));

vi.mock('@clerk/clerk-react', () => ({
  useUser: () => ({ isSignedIn: true, user: { id: mocks.userId } }),
}));

vi.mock('../hooks/useQuizQuery', () => ({
  useSaveQuizResult: () => ({ mutateAsync: mocks.saveQuizResult }),
}));

vi.mock('../hooks/useSpeech', () => ({
  useSpeech: () => ({ speak: vi.fn(), isSpeaking: false }),
}));


const greetings = getTopic('greetings')!;

function answerLessonQuestion(answer: string, typed = false) {
  if (typed) {
    fireEvent.change(screen.getByPlaceholderText('Type your answer...'), {
      target: { value: answer },
    });
  } else {
    fireEvent.click(screen.getByRole('button', { name: answer }));
  }
  fireEvent.click(screen.getByRole('button', { name: 'Check answer' }));
}

function saveResumableGreetingQuiz(attemptId: string, startedAt: number, spentMs?: number) {
  window.localStorage.setItem(`hafagpt_quiz_${mocks.userId}_greetings`, JSON.stringify({
    topicId: 'greetings',
    attemptId,
    startedAt,
    spentMs,
    questionIds: ['greet-1', 'greet-2', 'greet-3', 'greet-4', 'greet-5'],
    currentIndex: 1,
    correctCount: 1,
    answeredQuestions: {
      'greet-1': { userAnswer: 'Hello / Hi', isCorrect: true },
    },
    timestamp: Date.now(),
  }));
}

describe('lesson concept evidence', () => {
  beforeEach(() => {
    mocks.saveQuizResult.mockReset();
    mocks.saveQuizResult.mockResolvedValue({});
    mocks.userId = 'user_123';
    window.localStorage.clear(); sessionStorage.clear();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports every exact card only after the learner views the full lesson deck', () => {
    const onComplete = vi.fn();
    render(
      <LessonFlashcards
        topic={greetings}
        onComplete={onComplete}
        onSkip={vi.fn()}
      />,
    );

    for (let cardNumber = 2; cardNumber <= 14; cardNumber += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Next card' }));
    }
    fireEvent.click(screen.getByRole('button', { name: 'Continue to quiz' }));

    expect(onComplete).toHaveBeenCalledWith(
      14,
      getCuratedDeckConceptIds('greetings'),
    );
  });

  it('does not report curated concepts after only part of the lesson deck is viewed', () => {
    const onComplete = vi.fn();
    const onSkip = vi.fn();
    render(
      <LessonFlashcards
        topic={greetings}
        onComplete={onComplete}
        onSkip={onSkip}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Next card' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next card' }));
    expect(screen.queryByRole('button', { name: 'Continue to quiz' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Skip to quiz' }));
    expect(onSkip).toHaveBeenCalledOnce();
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('replaces typed words when a learner says they don\'t know, also after a reload', () => {
    const lesson = () => render(<LessonQuiz topic={greetings} onComplete={vi.fn()} />);
    const first = lesson();
    answerLessonQuestion('Hello / Hi'); fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion("Si Yu'os Ma'åse'"); fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Adios' } });
    fireEvent.click(screen.getByRole('button', { name: /I don't know/ }));
    expect(screen.getByRole('textbox')).toHaveValue("I don't know");
    expect(screen.getByText("Here's the answer:")).toBeInTheDocument();
    first.unmount();
    lesson();
    fireEvent.click(screen.getByRole('button', { name: /continue|resume/i }));
    expect(screen.getByRole('textbox')).toHaveValue("I don't know");
  });

  it('gives a child every answer to tap, asks about the cards just seen, and keeps its place', () => {
    const question = () => screen.getByRole('heading', { level: 3 }).textContent;
    const choices = () => screen.getAllByRole('button').filter(button => button.hasAttribute('aria-pressed')).map(button => button.textContent);
    for (const [topic, cardIndex] of [[greetings, 0], [greetings, 7], [getTopic('verbs')!, 0]] as const) {
      window.localStorage.clear();
      const quiz = () => render(<LessonQuiz topic={topic} onComplete={vi.fn()} picturesFirst cardIndex={cardIndex} />);
      let page = quiz();
      for (let at = 0; at < 5; at++) {
        expect(screen.getByText(`Question ${at + 1} of 5`)).toBeInTheDocument();
        expect(screen.queryByRole('textbox'), `${topic.id} ${at}`).toBeNull();
        fireEvent.click(screen.getAllByRole('button').find(button => button.hasAttribute('aria-pressed'))!);
        fireEvent.click(screen.getByRole('button', { name: 'Check answer' }));
        if (at < 4) fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
        if (at !== 1) continue;
        const before = [question(), ...choices()];
        page.unmount(); page = quiz();
        fireEvent.click(screen.getByRole('button', { name: 'Continue where I left off' }));
        expect([question(), ...choices()]).toEqual(before);
      }
      page.unmount();
    }
  });

  it('shows a child a few cards at a time, and sends only the words that were seen', () => {
    const onComplete = vi.fn();
    const onProgress = vi.fn();
    render(<LessonFlashcards topic={greetings} onComplete={onComplete} onSkip={vi.fn()} onProgress={onProgress} inSets />);
    const ids = getCuratedDeckConceptIds('greetings');
    for (let card = 1; card < 7; card++) {
      expect(screen.getByText(`Card ${card} of 7`)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '7 more cards' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Next card' }));
    }
    fireEvent.click(screen.getByRole('button', { name: 'Continue to quiz' }));
    expect(onComplete).toHaveBeenLastCalledWith(7, ids.slice(0, 7));
    fireEvent.click(screen.getByRole('button', { name: '7 more cards' }));
    expect(screen.getByText('Card 1 of 7')).toBeInTheDocument();
    expect(onProgress).toHaveBeenLastCalledWith(7, [0, 1, 2, 3, 4, 5, 6, 7]);
    for (let card = 1; card < 7; card++) fireEvent.click(screen.getByRole('button', { name: 'Next card' }));
    expect(screen.queryByRole('button', { name: /more cards/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue to quiz' }));
    expect(onComplete).toHaveBeenLastCalledWith(14, ids);
  });

  it('persists the embedded quiz as one identified, retry-safe lesson assessment', async () => {
    const onComplete = vi.fn();
    render(<LessonQuiz topic={greetings} onComplete={onComplete} />);

    answerLessonQuestion('Hello / Hi');
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion("Si Yu'os Ma'åse'");
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion('Adios', true);
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion('Adai', true);
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion('How are you?');
    fireEvent.click(screen.getByRole('button', { name: 'See results' }));

    await waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
    expect(onComplete).toHaveBeenCalledWith(100, expect.any(Array));
    expect(mocks.saveQuizResult).toHaveBeenCalledOnce();
    const saved = mocks.saveQuizResult.mock.calls[0][0];
    expect(saved).toMatchObject({
      category_id: 'greetings',
      category_title: 'Greetings & Basics',
      score: 5,
      total: 5,
      learning_context: {
        topic_id: 'greetings',
        source: 'lesson',
        assessment_id: 'v1:lesson:greetings:embedded-quiz',
      },
    });
    expect(saved.client_attempt_id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(saved.answers.map((answer: { concept_id: string }) => answer.concept_id)).toEqual([
      getQuestionConceptId('greet-1'),
      getQuestionConceptId('greet-2'),
      getQuestionConceptId('greet-3'),
      getQuestionConceptId('greet-4'),
      getQuestionConceptId('greet-5'),
    ]);
  });

  it.each([
    ['the time it was open', 60_000, 60],
    ['no time when an older page kept none', undefined, undefined],
  ])('resumes the same assessment identity, and sends %s', async (_, spentMs, seconds) => {
    const attemptId = '018f6a6e-9c3d-7b2a-a1c4-8e9f12345678';
    vi.spyOn(performance, 'now').mockReturnValue(5_000);
    saveResumableGreetingQuiz(attemptId, Date.now() - 7_200_000, spentMs);

    render(<LessonQuiz topic={greetings} onComplete={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue where I left off' }));

    answerLessonQuestion("Si Yu'os Ma'åse'");
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion('Adios', true);
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion('Adai', true);
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion('How are you?');
    fireEvent.click(screen.getByRole('button', { name: 'See results' }));

    await waitFor(() => expect(mocks.saveQuizResult).toHaveBeenCalledOnce());
    const saved = mocks.saveQuizResult.mock.calls[0][0];
    expect(saved.client_attempt_id).toBe(attemptId);
    expect(saved.time_spent_seconds).toBe(seconds);
    expect(saved.answers).toHaveLength(5);
    expect(window.localStorage.getItem('hafagpt_quiz_user_123_greetings')).toBeNull();
  });

  it('keeps the time since the last answer when the quiz is left, and leaves a finished one gone', async () => {
    const kept = () => JSON.parse(window.localStorage.getItem('hafagpt_quiz_user_123_greetings') ?? 'null')?.spentMs;
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    saveResumableGreetingQuiz('018f6a6e-9c3d-7b2a-a1c4-8e9f12345678', Date.now(), 60_000);
    const page = render(<LessonQuiz topic={greetings} onComplete={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue where I left off' }));
    clock.mockReturnValue(180_000);
    fireEvent(window, new Event('pagehide'));
    expect(kept()).toBe(240_000);
    window.localStorage.removeItem('hafagpt_quiz_user_123_greetings');
    clock.mockReturnValue(200_000);
    page.unmount();
    expect(kept()).toBeUndefined();
  });

  it('counts neither the wait on "Continue quiz?" nor the wait before a retry', async () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    mocks.saveQuizResult.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({});
    saveResumableGreetingQuiz('018f6a6e-9c3d-7b2a-a1c4-8e9f12345678', Date.now(), 60_000);

    render(<LessonQuiz topic={greetings} onComplete={vi.fn()} />);
    clock.mockReturnValue(600_000);
    fireEvent.click(screen.getByRole('button', { name: 'Continue where I left off' }));

    clock.mockReturnValue(630_000);
    answerLessonQuestion("Si Yu'os Ma'åse'");
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion('Adios', true);
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion('Adai', true);
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion('How are you?');
    fireEvent.click(screen.getByRole('button', { name: 'See results' }));

    const retry = await screen.findByRole('button', { name: 'Retry saving result' });
    clock.mockReturnValue(1_230_000);
    // Coming back to the tab doesn't start the time again.
    document.dispatchEvent(new Event('visibilitychange'));
    clock.mockReturnValue(1_260_000);
    fireEvent.click(retry);

    await waitFor(() => expect(mocks.saveQuizResult).toHaveBeenCalledTimes(2));
    expect(mocks.saveQuizResult.mock.calls.map(([sent]) => sent.time_spent_seconds)).toEqual([90, 90]);
  });

  it('restores the recorded correctness of a fuzzy-matched current answer', () => {
    window.localStorage.setItem(`hafagpt_quiz_${mocks.userId}_greetings`, JSON.stringify({
      topicId: 'greetings',
      questionIds: ['greet-1', 'greet-2', 'greet-3', 'greet-4', 'greet-5'],
      currentIndex: 2,
      correctCount: 3,
      answeredQuestions: {
        'greet-1': { userAnswer: 'Hello / Hi', isCorrect: true },
        'greet-2': { userAnswer: 'Good morning', isCorrect: true },
        'greet-3': { userAnswer: 'Adio', isCorrect: true },
      },
      timestamp: Date.now(),
    }));

    render(<LessonQuiz topic={greetings} onComplete={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue where I left off' }));

    expect(screen.getByDisplayValue('Adio')).toHaveClass('!border-emerald-500');
    expect(screen.queryByText(/Correct answer:/)).not.toBeInTheDocument();
    expect(screen.getByText('3 correct')).toBeInTheDocument();
  });

  it('shows a close answer, leaves it out of the score, and saves it beside the scored ones', async () => {
    const onComplete = vi.fn();
    const { unmount } = render(<LessonQuiz topic={greetings} onComplete={onComplete} />);

    answerLessonQuestion('Hello / Hi');
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion("Si Yu'os Ma'åse'");
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion('Adio', true);
    expect(screen.getByRole('status')).toHaveTextContent("Close, so this one isn't scored. The answer here is Adios");
    expect(screen.getByDisplayValue('Adio')).toHaveClass('!border-amber-500');
    expect(screen.queryByText(/Correct answer:/)).not.toBeInTheDocument();
    expect(screen.getByText('2 correct')).toBeInTheDocument();

    // It is still close after leaving and coming back.
    unmount();
    render(<LessonQuiz topic={greetings} onComplete={onComplete} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue where I left off' }));
    expect(screen.getByDisplayValue('Adio')).toHaveClass('!border-amber-500');

    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion('zzz', true);
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion('How are you?');
    fireEvent.click(screen.getByRole('button', { name: 'See results' }));

    await waitFor(() => expect(onComplete).toHaveBeenCalledWith(75, expect.arrayContaining([expect.objectContaining({ verdict: 'close' }), expect.objectContaining({ verdict: 'incorrect' })])));
    const saved = mocks.saveQuizResult.mock.calls[0][0];
    expect(saved).toMatchObject({ score: 3, total: 4 });
    expect(saved.answers.map((answer: { question_id: string }) => answer.question_id)).toEqual(['greet-1', 'greet-2', 'greet-3', 'greet-4', 'greet-5']);
    expect(saved.answers.filter((answer: { is_close?: boolean }) => answer.is_close)).toEqual([expect.objectContaining({ question_id: 'greet-3', user_answer: 'Adio', is_correct: false })]);
    expect(saved.answers.filter((answer: object) => 'is_close' in answer)).toHaveLength(1);
  });

  it('keeps a failed result resumable and retries with the same assessment identity', async () => {
    const onComplete = vi.fn();
    vi.spyOn(Date, 'now').mockReturnValue(2_000_000);
    vi.spyOn(performance, 'now').mockReturnValue(1_000); // The quiz's own clock: a slow machine must not add a second
    mocks.saveQuizResult
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({});
    const { unmount } = render(
      <LessonQuiz topic={greetings} onComplete={onComplete} />,
    );

    answerLessonQuestion('Hello / Hi');
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion("Si Yu'os Ma'åse'");
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion('Adios', true);
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion('Adai', true);
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion('How are you?');
    fireEvent.click(screen.getByRole('button', { name: 'See results' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Keep this page open and try again.',
    );
    expect(onComplete).not.toHaveBeenCalled();
    const firstAttemptId = mocks.saveQuizResult.mock.calls[0][0].client_attempt_id;
    const storedAfterFailure = JSON.parse(
      window.localStorage.getItem('hafagpt_quiz_user_123_greetings') ?? '{}',
    );
    expect(storedAfterFailure.attemptId).toBe(firstAttemptId);

    unmount();
    render(<LessonQuiz topic={greetings} onComplete={onComplete} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue where I left off' }));
    fireEvent.click(screen.getByRole('button', { name: 'See results' }));

    await waitFor(() => expect(onComplete).toHaveBeenCalledWith(100, expect.any(Array)));
    expect(mocks.saveQuizResult).toHaveBeenCalledTimes(2);
    expect(mocks.saveQuizResult.mock.calls[1][0]).toEqual(
      mocks.saveQuizResult.mock.calls[0][0],
    );
    expect(window.localStorage.getItem('hafagpt_quiz_user_123_greetings')).toBeNull();
  });

  it('abandons saved progress with a new retry identity when starting fresh', async () => {
    const priorAttemptId = '018f6a6e-9c3d-7b2a-a1c4-8e9f12345678';
    saveResumableGreetingQuiz(priorAttemptId, Date.now() - 60_000);

    render(<LessonQuiz topic={greetings} onComplete={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start fresh' }));

    expect(screen.getByText('Question 1 of 5')).toBeInTheDocument();
    await waitFor(() => {
      const fresh = JSON.parse(
        window.localStorage.getItem('hafagpt_quiz_user_123_greetings') ?? '{}',
      );
      expect(fresh.currentIndex).toBe(0);
      expect(fresh.attemptId).toMatch(/^[0-9a-f-]{36}$/i);
      expect(fresh.attemptId).not.toBe(priorAttemptId);
      expect(fresh.answeredQuestions).toEqual({});
    });
  });

  it('discards malformed saved question order without crashing the lesson quiz', async () => {
    window.localStorage.setItem(`hafagpt_quiz_${mocks.userId}_greetings`, JSON.stringify({
      topicId: 'greetings',
      questionIds: 'greet-1',
      currentIndex: 0,
      correctCount: 0,
      answeredQuestions: {},
      timestamp: Date.now(),
    }));

    render(<LessonQuiz topic={greetings} onComplete={vi.fn()} />);

    expect(screen.queryByText('Continue quiz?')).not.toBeInTheDocument();
    expect(screen.getByText('Question 1 of 5')).toBeInTheDocument();
    await waitFor(() => {
      const replacement = JSON.parse(
        window.localStorage.getItem(`hafagpt_quiz_${mocks.userId}_greetings`) ?? '{}',
      );
      expect(replacement.questionIds).toEqual([
        'greet-1',
        'greet-2',
        'greet-3',
        'greet-4',
        'greet-5',
      ]);
    });
  });

  it('replaces syntactically invalid saved progress without crashing the lesson quiz', async () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    window.localStorage.setItem(`hafagpt_quiz_${mocks.userId}_greetings`, '{invalid');

    render(<LessonQuiz topic={greetings} onComplete={vi.fn()} />);

    expect(screen.queryByText('Continue quiz?')).not.toBeInTheDocument();
    expect(screen.getByText('Question 1 of 5')).toBeInTheDocument();
    await waitFor(() => {
      const replacement = JSON.parse(
        window.localStorage.getItem(`hafagpt_quiz_${mocks.userId}_greetings`) ?? '{}',
      );
      expect(replacement.questionIds).toEqual([
        'greet-1',
        'greet-2',
        'greet-3',
        'greet-4',
        'greet-5',
      ]);
    });
    expect(warning).toHaveBeenCalledWith('Failed to load quiz state:', expect.any(SyntaxError));
  });

  it('discards saved scores that conflict with their answer evidence', async () => {
    window.localStorage.setItem(`hafagpt_quiz_${mocks.userId}_greetings`, JSON.stringify({
      topicId: 'greetings',
      attemptId: '018f6a6e-9c3d-7b2a-a1c4-8e9f12345678',
      startedAt: Date.now() - 60_000,
      questionIds: ['greet-1', 'greet-2', 'greet-3', 'greet-4', 'greet-5'],
      currentIndex: 4,
      correctCount: 5,
      answeredQuestions: {
        'greet-1': { userAnswer: 'wrong', isCorrect: false },
        'greet-2': { userAnswer: 'wrong', isCorrect: false },
        'greet-3': { userAnswer: 'wrong', isCorrect: false },
        'greet-4': { userAnswer: 'wrong', isCorrect: false },
        'greet-5': { userAnswer: 'wrong', isCorrect: false },
      },
      timestamp: Date.now(),
    }));

    render(<LessonQuiz topic={greetings} onComplete={vi.fn()} />);

    expect(screen.queryByText('Continue quiz?')).not.toBeInTheDocument();
    expect(screen.getByText('Question 1 of 5')).toBeInTheDocument();
    expect(mocks.saveQuizResult).not.toHaveBeenCalled();
    await waitFor(() => {
      const replacement = JSON.parse(
        window.localStorage.getItem(`hafagpt_quiz_${mocks.userId}_greetings`) ?? '{}',
      );
      expect(replacement.correctCount).toBe(0);
      expect(replacement.answeredQuestions).toEqual({});
    });
  });

  it('discards saved answers that do not belong to the saved quiz', async () => {
    window.localStorage.setItem(`hafagpt_quiz_${mocks.userId}_greetings`, JSON.stringify({
      topicId: 'greetings',
      questionIds: ['greet-1', 'greet-2', 'greet-3', 'greet-4', 'greet-5'],
      currentIndex: 1,
      correctCount: 1,
      answeredQuestions: {
        'unrelated-question': { userAnswer: 'Hello / Hi', isCorrect: true },
      },
      timestamp: Date.now(),
    }));

    render(<LessonQuiz topic={greetings} onComplete={vi.fn()} />);

    expect(screen.queryByText('Continue quiz?')).not.toBeInTheDocument();
    expect(screen.getByText('Question 1 of 5')).toBeInTheDocument();
    await waitFor(() => {
      const replacement = JSON.parse(
        window.localStorage.getItem(`hafagpt_quiz_${mocks.userId}_greetings`) ?? '{}',
      );
      expect(replacement.currentIndex).toBe(0);
      expect(replacement.answeredQuestions).toEqual({});
    });
  });

  it('discards saved answers that skip ahead of the current quiz position', async () => {
    window.localStorage.setItem(`hafagpt_quiz_${mocks.userId}_greetings`, JSON.stringify({
      topicId: 'greetings',
      questionIds: ['greet-1', 'greet-2', 'greet-3', 'greet-4', 'greet-5'],
      currentIndex: 3,
      correctCount: 3,
      answeredQuestions: {
        'greet-1': { userAnswer: 'Hello / Hi', isCorrect: true },
        'greet-2': { userAnswer: 'Good morning', isCorrect: true },
        'greet-5': { userAnswer: 'future answer', isCorrect: true },
      },
      timestamp: Date.now(),
    }));

    render(<LessonQuiz topic={greetings} onComplete={vi.fn()} />);

    expect(screen.queryByText('Continue quiz?')).not.toBeInTheDocument();
    expect(screen.getByText('Question 1 of 5')).toBeInTheDocument();
    await waitFor(() => {
      const replacement = JSON.parse(
        window.localStorage.getItem(`hafagpt_quiz_${mocks.userId}_greetings`) ?? '{}',
      );
      expect(replacement.currentIndex).toBe(0);
      expect(replacement.answeredQuestions).toEqual({});
    });
  });

  it('never restores another authenticated account saved lesson quiz', () => {
    saveResumableGreetingQuiz(
      '018f6a6e-9c3d-7b2a-a1c4-8e9f12345678',
      Date.now() - 60_000,
    );
    const { rerender } = render(
      <LessonQuiz topic={greetings} onComplete={vi.fn()} />,
    );
    expect(screen.getByText('Continue quiz?')).toBeInTheDocument();

    mocks.userId = 'user_456';
    rerender(<LessonQuiz topic={greetings} onComplete={vi.fn()} />);

    expect(screen.queryByText('Continue quiz?')).not.toBeInTheDocument();
    expect(screen.getByText('Question 1 of 5')).toBeInTheDocument();
    expect(window.localStorage.getItem('hafagpt_quiz_user_123_greetings'))
      .not.toBeNull();
  });
  it('does not complete a departed account lesson when its quiz save resolves late', async () => {
    const onComplete = vi.fn();
    let finish!: () => void;
    mocks.saveQuizResult.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    const mounted = render(<LessonQuiz topic={greetings} onComplete={onComplete} />);
    answerLessonQuestion('Hello / Hi'); fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion("Si Yu'os Ma'åse'"); fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion('Adios', true); fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion('Adai', true); fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    answerLessonQuestion('How are you?'); fireEvent.click(screen.getByRole('button', { name: 'See results' }));
    await waitFor(() => expect(finish).toBeDefined());
    mocks.userId = 'user_456'; mounted.rerender(<LessonQuiz topic={greetings} onComplete={onComplete} />);
    await act(async () => { finish(); });
    expect(onComplete).not.toHaveBeenCalled();
    expect(screen.getByText('Question 1 of 5')).toBeInTheDocument();
    expect(window.localStorage.getItem('hafagpt_quiz_user_123_greetings')).not.toBeNull();
  });

});


describe('retired embedded quiz history', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); vi.clearAllMocks(); mocks.userId = 'user_123'; mocks.saveQuizResult.mockResolvedValue({}); });
  it('retries a fully answered pre-retirement attempt with the original IDs after reload', async () => {
    const { HISTORICAL_QUIZ_QUESTIONS } = await import('../data/historicalQuizQuestions');
    const { getQuizCategory } = await import('../data/quizData');
    const questions = [...HISTORICAL_QUIZ_QUESTIONS, ...getQuizCategory('verbs')!.questions.slice(0, 2)];
    const answers = Object.fromEntries(questions.map(q => [q.id, { userAnswer: q.correctAnswer, isCorrect: true }]));
    localStorage.setItem('hafagpt_quiz_user_123_verbs', JSON.stringify({ topicId: 'verbs', attemptId: 'original-attempt', startedAt: Date.now(),
      questionIds: questions.map(q => q.id), currentIndex: 4, correctCount: 5, answeredQuestions: answers, timestamp: Date.now() }));
    const view = render(<LessonQuiz topic={getTopic('verbs')!} onComplete={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue where I left off' }));
    mocks.saveQuizResult.mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(screen.getByRole('button', { name: /See results/ }));
    await waitFor(() => expect(mocks.saveQuizResult).toHaveBeenCalledTimes(1));
    view.unmount();
    render(<LessonQuiz topic={getTopic('verbs')!} onComplete={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue where I left off' }));
    fireEvent.click(screen.getByRole('button', { name: /See results/ }));
    await waitFor(() => expect(mocks.saveQuizResult).toHaveBeenCalledTimes(2));
    for (const [payload] of mocks.saveQuizResult.mock.calls) {
      expect(payload.client_attempt_id).toBe('original-attempt');
      expect(payload.score).toBe(5);
      expect(payload.answers.map((answer: { question_id: string }) => answer.question_id)).toEqual(questions.map(q => q.id));
      expect(payload.answers[0].concept_id).toBeDefined();
    }
  });
});


it('drops unanswered retired embedded items without transferring answers, and starts fresh from active questions', async () => {
  localStorage.clear(); sessionStorage.clear(); vi.clearAllMocks(); mocks.userId = 'user_123';
  const state = { topicId: 'verbs', attemptId: 'partial-original', questionIds: ['verb-1', 'verb-2', 'verb-3', 'verb-4', 'verb-5'],
    currentIndex: 1, correctCount: 1, answeredQuestions: { 'verb-1': { userAnswer: 'stored answer', isCorrect: true } }, timestamp: Date.now() };
  localStorage.setItem('hafagpt_quiz_user_123_verbs', JSON.stringify(state));
  const first = render(<LessonQuiz topic={getTopic('verbs')!} onComplete={vi.fn()} />);
  await waitFor(() => expect(JSON.parse(localStorage.getItem('hafagpt_quiz_user_123_verbs')!).questionIds).toEqual(['verb-1', 'verb-4', 'verb-5']));
  expect(JSON.parse(localStorage.getItem('hafagpt_quiz_user_123_verbs')!).answeredQuestions).toEqual(state.answeredQuestions);
  first.unmount();
  render(<LessonQuiz topic={getTopic('verbs')!} onComplete={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Start fresh' }));
  await waitFor(() => {
    const fresh = JSON.parse(localStorage.getItem('hafagpt_quiz_user_123_verbs')!);
    expect(fresh.questionIds).toHaveLength(5);
    expect(fresh.questionIds.every((id: string) => !['verb-1', 'verb-2', 'verb-3'].includes(id))).toBe(true);
    expect(fresh.answeredQuestions).toEqual({});
    expect(fresh.attemptId).not.toBe('partial-original');
  });
});
