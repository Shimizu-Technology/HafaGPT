type ReadToken = () => Promise<string | null>;

/** Clerk can wait a long time for a token on a bad connection. The device's voice should not. */
const TOKEN_TIMEOUT_MS = 4000;
let readToken: ReadToken | null = null;

/** Live speech is for signed-in members. Everyone else hears recordings or the device's own voice. */
export function setLiveSpeechAccount(next: ReadToken | null) { readToken = next; }

export const canUseLiveSpeech = () => readToken !== null;

/**
 * The member's sign-in token, or null when live speech can't be asked for right now.
 * Every caller goes through here, so a token that arrives after its member signed out is never sent.
 */
export async function liveSpeechToken(): Promise<string | null> {
  const account = readToken;
  if (!account) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const token = await Promise.race([
      account(),
      new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), TOKEN_TIMEOUT_MS); }),
    ]);
    return readToken === account ? token : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
