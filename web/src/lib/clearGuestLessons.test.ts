import { beforeEach, expect, it } from 'vitest';
import { clearGuestLessons } from './browserStorage';
import { emptyLessonResume, GUEST, loadLessonResume, saveLessonResume } from './lessonResume';

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

it("clears a visitor's lesson and answers, and nothing else", () => {
  saveLessonResume(GUEST, 'greetings', { ...emptyLessonResume(), step: 'quiz' });
  saveLessonResume('member-1', 'greetings', { ...emptyLessonResume(), step: 'quiz' });
  sessionStorage.setItem('hafagpt_quiz_anonymous_greetings', '{"answeredQuestions":{"q1":{"userAnswer":"typed"}}}');
  sessionStorage.setItem('tutor_guest_draft', 'kept for the account that signs in');

  clearGuestLessons();

  expect(loadLessonResume(GUEST, 'greetings', 14).step).toBe('intro');
  expect(Object.keys(sessionStorage)).toEqual(['tutor_guest_draft']);
  expect(loadLessonResume('member-1', 'greetings', 14).step).toBe('quiz');
});
