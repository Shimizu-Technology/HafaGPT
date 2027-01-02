import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Lost, nowOrNever } from './nowOrNever';

const lost = 'Not confirmed';

describe('nowOrNever at its deadline', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('sends nothing when the sign-in comes back too late', async () => {
    let signIn!: (token: string) => void;
    const send = vi.fn();
    const failed = nowOrNever(() => new Promise<string>(resolve => { signIn = resolve; }), send, { lost, waitMs: 1000 })
      .catch((error: unknown) => error);

    await vi.advanceTimersByTimeAsync(1000);
    const error = await failed;
    expect(error).toBeInstanceOf(Lost);
    expect((error as Lost).message).toBe(lost);

    signIn('late');
    await vi.advanceTimersByTimeAsync(0);
    expect(send).not.toHaveBeenCalled();
  });

  it('breaks off a request whose answer is still being read', async () => {
    let signal!: AbortSignal;
    const send = vi.fn((_token: string | null, given: AbortSignal) => {
      signal = given;
      return new Promise<never>(() => {});
    });
    const failed = nowOrNever(async () => 'token', send, { lost, waitMs: 1000 }).catch((error: unknown) => error);

    await vi.advanceTimersByTimeAsync(999);
    expect(send).toHaveBeenCalledOnce();
    expect(signal.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    expect(await failed).toBeInstanceOf(Lost);
    expect(signal.aborted).toBe(true);
  });

  it('leaves no timer behind once the answer is in', async () => {
    let signal!: AbortSignal;
    const answer = await nowOrNever(async () => 'token', async (_token, given) => {
      signal = given;
      return 'saved';
    }, { lost, waitMs: 1000 });

    expect(answer).toBe('saved');
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(5000);
    expect(signal.aborted).toBe(false);
  });
});
