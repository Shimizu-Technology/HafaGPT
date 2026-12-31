import { vi } from 'vitest';

/** Stands in for the browser's audio player. A sound loads at once, fails, or never gets there. */
export class FakePlayer {
  static last: FakePlayer;
  static played: string[] = [];
  static fails: (url: string) => boolean = () => false;
  static hangs: (url: string) => boolean = () => false;
  static install() {
    FakePlayer.played = [];
    FakePlayer.fails = FakePlayer.hangs = () => false;
    vi.stubGlobal('Audio', FakePlayer);
  }

  duration = 1;
  error: { code: number } | null = null;
  onloadeddata: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public src = '') { FakePlayer.last = this; }
  load() {
    queueMicrotask(() => {
      if (FakePlayer.hangs(this.src)) return;
      if (!FakePlayer.fails(this.src)) { this.onloadeddata?.(); return; }
      this.error = { code: 4 };
      this.onerror?.();
    });
  }
  pause() { /* nothing to pause */ }
  removeAttribute() { this.src = ''; }
  play() { FakePlayer.played.push(this.src); return Promise.resolve(); }
}
