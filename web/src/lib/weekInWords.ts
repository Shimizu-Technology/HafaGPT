const WEEK = 7 * 24 * 60 * 60 * 1000;

interface Kept { total: number; recent: Array<{ created_at: string }> }

const amount = (count: number, one: string, many: string, atLeast = false) => `${count}${atLeast ? '+' : ''} ${count === 1 && !atLeast ? one : many}`;

export const quizCount = (count: number, atLeast = false) => amount(count, 'quiz', 'quizzes', atLeast);
export const gameCount = (count: number, atLeast = false) => amount(count, 'game', 'games', atLeast);
/** The server sends the latest 50 chats, so at 50 there may be more. */
export const chatCount = (count: number) => amount(count, 'chat', 'chats', count >= 50);

/** "3 games, 1 quiz and 2 chats", without what there is none of. */
export function listInWords(parts: Array<string | false | undefined>): string {
  const said = parts.filter(Boolean) as string[];
  return said.length < 2 ? said.join('') : `${said.slice(0, -1).join(', ')} and ${said[said.length - 1]}`;
}

/** How many were finished in the last 7 days. The server sends only the latest ones, so when all of them are this new there may be more. */
function lastWeek({ total, recent }: Kept, now: number) {
  const count = recent.filter(result => now - Date.parse(result.created_at) < WEEK).length;
  return { count, atLeast: count > 0 && count === recent.length && total > count };
}

/** What was finished in the last 7 days, in a sentence. It leaves out what isn't known. */
export function weekInWords(quizzes: Kept | undefined, games: Kept | undefined, now = Date.now()): string {
  const quiz = quizzes && lastWeek(quizzes, now), game = games && lastWeek(games, now);
  const done = listInWords([quiz && quiz.count > 0 && quizCount(quiz.count, quiz.atLeast), game && game.count > 0 && gameCount(game.count, game.atLeast)]);
  if (done) return `Last 7 days: ${done}.`;
  return quiz && game ? 'No quizzes or games in the last 7 days.' : '';
}
