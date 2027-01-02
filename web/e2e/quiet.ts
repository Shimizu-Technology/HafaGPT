import { test as base, type Page } from '@playwright/test';

/*
 * The browser tests never make a sound. The browser's own voice is spoken by the computer, past the
 * browser's mute switch, so every page gets a silent one before its first script: it keeps what it was
 * asked to say, and starts and ends like the real one. Every spec takes `test` from here
 * (src/lib/quietTests.test.ts), and asks `spoken` what was said and in which language.
 */
export { expect, type Locator, type Page, type Route } from '@playwright/test';

export interface Spoken { text: string; lang: string }

function silentVoice() {
  const said: Spoken[] = [];
  let ending: ReturnType<typeof setTimeout> | undefined;
  const voice = Object.assign(new EventTarget(), {
    speaking: false, pending: false, paused: false, onvoiceschanged: null,
    getVoices: () => [], pause() {}, resume() {},
    cancel() { clearTimeout(ending); voice.speaking = false; },
    speak(line: SpeechSynthesisUtterance) {
      said.push({ text: line.text, lang: line.lang });
      if ((window as { noVoice?: boolean }).noVoice) { setTimeout(() => line.dispatchEvent(new Event('error'))); return; }
      voice.speaking = true;
      line.dispatchEvent(new Event('start'));
      ending = setTimeout(() => { voice.speaking = false; line.dispatchEvent(new Event('end')); }, 50);
    },
  });
  Object.assign(window, { said });
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: voice });
}

export const test = base.extend({
  context: async ({ context }, run) => {
    await context.addInitScript(silentVoice);
    await run(context);
  },
});

/** Everything the device's voice was asked for on this page, in order. */
export const spoken = (page: Page): Promise<Spoken[]> => page.evaluate(() => (window as unknown as { said: Spoken[] }).said);

/** A computer with no voice: every line asked for on this page's next load fails. */
export const withoutVoice = (page: Page) => page.addInitScript(() => { Object.assign(window, { noVoice: true }); });
