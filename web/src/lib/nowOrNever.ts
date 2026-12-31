/** The connection went, or no answer came in time. What was not sent by then never is. */
export class Lost extends Error {}

/**
 * For a change that must not go out later by itself: signs in and sends now, or fails with `lost`.
 * `send` reads the answer too: what happens after it returns isn't covered.
 * The mutation also needs `networkMode: 'always'`, or React Query holds it back and sends it once the connection returns.
 */
export async function nowOrNever<T>(
  getToken: () => Promise<string | null>,
  send: (token: string | null, signal: AbortSignal) => Promise<T>,
  { lost, waitMs = 30_000 }: { lost: string; waitMs?: number },
): Promise<T> {
  if (navigator.onLine === false) throw new Lost(lost);
  const ended = new AbortController();
  const end = () => ended.abort();
  const timer = window.setTimeout(end, waitMs);
  window.addEventListener('offline', end);
  const ask = async () => {
    const token = await getToken();
    if (ended.signal.aborted) throw new Lost(lost);
    return send(token, ended.signal);
  };
  try {
    return await Promise.race([
      ask(),
      new Promise<never>((_, reject) => ended.signal.addEventListener('abort', () => reject(new Lost(lost)))),
    ]);
  } catch (error) {
    // A fetch that breaks off says so with one of the first two. An answer that was cut short can't be read.
    throw error instanceof TypeError || error instanceof DOMException || error instanceof SyntaxError ? new Lost(lost) : error;
  } finally {
    window.clearTimeout(timer);
    window.removeEventListener('offline', end);
  }
}
