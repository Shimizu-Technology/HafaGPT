export const MAX_APP_URL_LENGTH = 2048;
export const MAX_APP_PAGE = 1_000_000;
const INTERNAL_ORIGIN = 'https://hafagpt.local';

interface ReturnContext {
  returnTo?: string;
}

interface ChatContext extends ReturnContext {
  topicId?: string;
}

function withReturnContext(path: string, context: ReturnContext = {}): string {
  if (!context.returnTo) return path;

  const returnTo = safeInternalReturnPath(context.returnTo, '');
  if (!returnTo) return path;

  const params = new URLSearchParams({ return_to: returnTo });
  const contextualPath = `${path}?${params.toString()}`;
  return contextualPath.length <= MAX_APP_URL_LENGTH ? contextualPath : path;
}

function withChatContext(path: string, context: ChatContext = {}): string {
  const params = new URLSearchParams();
  if (context.topicId) params.set('topic', context.topicId);

  const returnTo = safeInternalReturnPath(context.returnTo ?? null, '');
  if (returnTo) params.set('return_to', returnTo);

  const search = params.toString();
  const contextualPath = search ? `${path}?${search}` : path;
  return contextualPath.length <= MAX_APP_URL_LENGTH ? contextualPath : path;
}

/** Canonical destinations for connected learner records and workflows. */
export const appRoutes = {
  home: '/' as const,
  chat: (context: ChatContext = {}): string => withChatContext('/chat', context),
  conversation: (conversationId: string, context: ChatContext = {}): string => withChatContext(
    `/chat/${encodeURIComponent(conversationId)}`,
    context,
  ),
  games: '/games' as const,
  gameHistory: '/dashboard/game-history' as const,
  gameResult: (resultId: string, context: ReturnContext = {}): string => withReturnContext(
    `/games/results/${encodeURIComponent(resultId)}`,
    context,
  ),
  adminUsers: '/admin/users' as const,
  adminChanges: '/admin/changes' as const,
  adminUser: (userId: string, context: ReturnContext = {}): string => withReturnContext(
    `/admin/users/${encodeURIComponent(userId)}`,
    context,
  ),
  learning: '/learning' as const,
  vocabulary: '/vocabulary' as const,
  vocabularyCategory: (categoryId: string): string => (
    `/vocabulary/${encodeURIComponent(categoryId)}`
  ),
  word: (wordId: string, context: ReturnContext = {}): string => withReturnContext(
    `/words/${encodeURIComponent(wordId)}`,
    context,
  ),
  topic: (topicId: string): string => `/learning/${encodeURIComponent(topicId)}`,
  lesson: (topicId: string): string => `/learn/${encodeURIComponent(topicId)}`,
  flashcards: (categoryId: string): string => `/flashcards/${encodeURIComponent(categoryId)}`,
  quiz: (categoryId: string): string => `/quiz/${encodeURIComponent(categoryId)}`,
  quizReview: (resultId: string, context: ReturnContext = {}): string => withReturnContext(
    `/quiz/review/${encodeURIComponent(resultId)}`,
    context,
  ),
  scenario: (scenarioId: string): string => `/practice/${encodeURIComponent(scenarioId)}`,
  story: (storyId: string): string => `/stories/${encodeURIComponent(storyId)}`,
  memoryGame: (context: ReturnContext = {}): string => withReturnContext('/games/memory', context),
  scrambleGame: (context: ReturnContext = {}): string => withReturnContext('/games/scramble', context),
};

/**
 * Accept only a bounded, same-origin application path before navigating to a
 * destination supplied through the URL.
 */
export function safeInternalReturnPath(value: string | null, fallback: string): string {
  if (
    !value
    || value.length > MAX_APP_URL_LENGTH
    || !value.startsWith('/')
    || value.startsWith('//')
    || value.includes('\\')
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(value, INTERNAL_ORIGIN);
    if (parsed.origin !== INTERNAL_ORIGIN) return fallback;
    const normalizedPath = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    return normalizedPath.length <= MAX_APP_URL_LENGTH ? normalizedPath : fallback;
  } catch {
    return fallback;
  }
}

/** Replace app-owned query keys while preserving other query state and hashes. */
export function setAppQueryParams(
  path: string,
  values: Record<string, string>,
): string | null {
  const safePath = safeInternalReturnPath(path, '');
  if (!safePath) return null;

  const parsed = new URL(safePath, INTERNAL_ORIGIN);
  for (const [key, value] of Object.entries(values)) {
    parsed.searchParams.set(key, value);
  }
  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

export function currentAppPath(pathname: string, search = '', hash = ''): string {
  return `${pathname}${search}${hash}`;
}

/** Read a one-based page number from URL state without accepting floats or unsafe integers. */
export function positivePageFromSearch(value: string | null): number {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 && page <= MAX_APP_PAGE ? page : 1;
}

/** Routes that draw their own chrome and so do not get the shared app bar. */
export function routeHasAppBar(pathname: string): boolean {
  return !pathname.startsWith('/admin') && !pathname.startsWith('/share/');
}

const under = (pathname: string, paths: readonly string[]) => paths.some(path => pathname === path || pathname.startsWith(`${path}/`));

export type PageArea = 'day' | 'dictionary' | 'lessons' | 'practice' | 'stories' | 'tutor' | 'plain';

/** Which part of the site a page belongs to. It picks the page's sky and the lit tab. */
export function pageArea(pathname: string): PageArea {
  if (pathname === '/' || under(pathname, ['/day'])) return 'day';
  if (under(pathname, ['/vocabulary', '/words'])) return 'dictionary';
  if (under(pathname, ['/learning', '/learn'])) return 'lessons';
  if (under(pathname, ['/stories'])) return 'stories';
  if (under(pathname, ['/library', '/flashcards', '/quiz', '/games'])) return 'practice';
  if (under(pathname, ['/chat', '/practice'])) return 'tutor';
  return 'plain';
}

/** One activity at a time: a phone hides the tab bar and the header stays small. */
export function isImmersiveRoute(pathname: string): boolean {
  return pathname !== '/flashcards/my-decks'
    && ['/quiz/', '/flashcards/', '/stories/', '/practice/', '/games/', '/learn/', '/day/'].some(path => pathname.startsWith(path));
}
