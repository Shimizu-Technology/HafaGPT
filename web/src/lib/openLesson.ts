/** The one lesson that works without an account. It saves nothing and never asks for a paid voice. */
export const OPEN_LESSON_ID = 'greetings';
export const isOpenLesson = (topicId: string | undefined) => topicId === OPEN_LESSON_ID;
