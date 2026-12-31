/** When a quiz was finished, on this reader's clock: "Aug 19, 2026, 6:00 PM". */
export const quizWhen = (date: string): string => new Date(date).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

/** How long it took: "2 min 5 sec". */
export function quizMinutes(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return [minutes && `${minutes} min`, (rest || !minutes) && `${rest} sec`].filter(Boolean).join(' ');
}
