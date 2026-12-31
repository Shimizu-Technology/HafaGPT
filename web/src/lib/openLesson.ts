/** The one lesson that works without an account. It sends nothing to the server, keeps your place in this browser only, and never asks for a paid voice. */
export const OPEN_LESSON_ID = 'greetings';
export const isOpenLesson = (topicId: string | undefined) => topicId === OPEN_LESSON_ID;
/** Its deck is too big to load on Home just to count it. learningPath.test.ts checks this number. */
export const OPEN_LESSON_CARDS = 14;
