/** When a quiz was finished, on this reader's clock: "Aug 19, 2026, 6:00 PM". */
export const quizWhen = (date: string): string => new Date(date).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

const HALF_YEAR = 183 * 24 * 60 * 60 * 1000;

/** The year comes in once the month alone could mean two of them. */
const year = (at: Date, now: number) => now - at.getTime() > HALF_YEAR ? 'numeric' : undefined;

/** The same for a list: "Aug 19, 6:00 PM". */
export function listWhen(date: string, now = Date.now()): string {
  const at = new Date(date);
  // "6:00 PM" stays together when the line is short.
  return at.toLocaleString('en-US', { month: 'short', day: 'numeric', year: year(at, now), hour: 'numeric', minute: '2-digit' }).replace(/\s(?=[AP]M$)/, '\u00a0');
}

/** Only the day: "Today", "Yesterday", "Dec 28" or "Jan 2, 2026". */
export function dayWhen(date: string, now = Date.now()): string {
  const at = new Date(date), today = new Date(now);
  const ago = (days: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - days).toDateString();
  if (at.toDateString() === ago(0)) return 'Today';
  return at.toDateString() === ago(1) ? 'Yesterday' : at.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: year(at, now) });
}

/** How long it took: "2 min 5 sec". */
export function quizMinutes(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return [minutes && `${minutes} min`, (rest || !minutes) && `${rest} sec`].filter(Boolean).join(' ');
}
