/** When a quiz was finished, on this reader's clock: "Aug 19, 2026, 6:00 PM". */
export const quizWhen = (date: string): string => new Date(date).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

const HALF_YEAR = 183 * 24 * 60 * 60 * 1000;

/** The same for a list: "Aug 19, 6:00 PM". The year comes in once the month alone could mean two of them. */
export function listWhen(date: string, now = Date.now()): string {
  const at = new Date(date);
  return at.toLocaleString('en-US', { month: 'short', day: 'numeric', year: now - at.getTime() > HALF_YEAR ? 'numeric' : undefined, hour: 'numeric', minute: '2-digit' });
}

/** How long it took: "2 min 5 sec". */
export function quizMinutes(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return [minutes && `${minutes} min`, (rest || !minutes) && `${rest} sec`].filter(Boolean).join(' ');
}
