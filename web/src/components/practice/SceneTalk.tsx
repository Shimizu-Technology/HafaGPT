import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpenCheck, Lightbulb, Send, Sparkles } from 'lucide-react';
import { usePlaceholder } from '../../hooks/usePlaceholder';
import type { ConversationScenario } from '../../data/conversationScenarios';
import { hasVisiblePracticeFeedback, type PracticeDraft, type PracticeMessage } from '../../lib/conversationPractice';
import { Button } from '../Button';
import { PronunciationButton } from '../PronunciationButton';

/** A computer, where typing doesn't open a keyboard over the talk. */
const hasKeys = () => Boolean(window.matchMedia?.('(hover: hover) and (pointer: fine)').matches);

const GROUNDING = {
  canonical_support: { Sign: BookOpenCheck, says: 'Written by AI with help from our word lists' },
  source_support: { Sign: BookOpenCheck, says: 'Written by AI with help from the dictionary' },
  ai_only: { Sign: Sparkles, says: 'Written by AI' },
};

function Bubble({ message, name, english }: { message: PracticeMessage; name: string; english: boolean }) {
  if (message.role === 'user') {
    return (
      <div className="ml-auto w-fit max-w-[85%]">
        <p className="sr-only">You</p>
        <p className="break-words rounded-2xl rounded-br-md bg-action px-4 py-2.5 font-chamorro text-lg text-white">{message.chamorro}</p>
      </div>
    );
  }
  const suggestions = [...(message.feedback?.suggestions ?? []), ...(message.feedback?.corrections ?? [])];
  const encouragement = message.feedback?.encouragement;
  const grounding = message.groundingStatus && GROUNDING[message.groundingStatus];
  return (
    <div className="max-w-[34rem]">
      <p className="mb-1 text-base font-semibold">{name}</p>
      <div className="flex w-fit max-w-full items-start gap-1 rounded-2xl rounded-tl-md border border-cream-300 bg-surface py-2 pl-4 pr-1 dark:border-brown-700">
        <div className="min-w-0 break-words py-0.5 pr-2">
          {message.chamorro.trim() && <p lang="ch" className="font-chamorro text-xl font-medium leading-snug">{message.chamorro}</p>}
          {(english || !message.chamorro.trim()) && message.english && <p className="mt-1 text-base text-muted">{message.english}</p>}
        </div>
        {message.chamorro.trim() && <span className="flex-none"><PronunciationButton text={message.chamorro} label="Hear it" /></span>}
      </div>
      {grounding && <p className="mt-1.5 flex items-center gap-1.5 text-base text-muted"><grounding.Sign className="h-4 w-4 flex-none" aria-hidden="true" />{grounding.says}</p>}
      {message.feedback && hasVisiblePracticeFeedback(suggestions, encouragement) && (
        <div className="mt-2 border-l-4 border-teal-500 pl-3 text-base">
          {suggestions.length > 0 && <><p className="font-semibold">AI suggestions</p><ul className={suggestions.length > 1 ? 'list-disc pl-5' : ''}>{suggestions.map((suggestion, index) => <li key={index}>{suggestion}</li>)}</ul></>}
          {encouragement && <p>{encouragement}</p>}
        </div>
      )}
    </div>
  );
}

/** The conversation, with the field to answer in at the bottom. */
export function SceneTalk({ scene, talk, waiting, failed, english, saved, earlierKept, keyboard, text, onText, onPhrase, onSend, onRecap }: {
  scene: ConversationScenario;
  talk: PracticeDraft;
  waiting: boolean;
  /** The last answer didn't arrive. It is back in the field. */
  failed: boolean;
  english: boolean;
  /** Whether this device keeps the conversation. */
  saved: boolean;
  /** Whether it still holds the talk before this one, because nothing was answered here yet. */
  earlierKept: boolean;
  keyboard: boolean;
  text: string;
  onText: (text: string) => void;
  onPhrase: (phrase: string) => void;
  onSend: () => void;
  onRecap: () => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const waited = useRef(waiting);
  const field = useRef<HTMLInputElement | null>(null);
  const [phrases, setPhrases] = useState<boolean | null>(null);
  // With a keyboard or large text there is room for the talk only, until someone asks for the phrases.
  const showPhrases = phrases ?? !(keyboard || document.documentElement.hasAttribute('data-large-text'));
  const { ref: measure, placeholder } = usePlaceholder('Type in Chamorro', 'Answer');
  const setField = useCallback((node: HTMLInputElement | null) => { field.current = node; measure(node); }, [measure]);
  const count = talk.messages.length;
  const heard = talk.messages.map(message => message.role).lastIndexOf('character');
  useEffect(() => { if (failed) setPhrases(null); }, [failed]); // The message about it needs the room more

  // The answer just given stays at the top, with all of the reply under it. Before that, the opening line.
  useLayoutEffect(() => {
    const box = list.current;
    if (!box) return;
    if (talk.isComplete) { box.scrollTop = 0; return; }
    const own = box.querySelectorAll<HTMLElement>('[data-from="user"]');
    const top = own[own.length - 1] ?? box.querySelector<HTMLElement>('[data-from]');
    box.scrollTop = top && !waiting ? top.offsetTop - 12 : box.scrollHeight;
  }, [count, waiting, keyboard, talk.isComplete]);

  // On a computer, the field is ready for an answer. It is described by the newest message, so a screen reader says that too.
  // A phone or tablet starts at the newest message, so its keyboard stays closed, and reading it all again starts at the first one.
  useEffect(() => {
    if (field.current && hasKeys()) { field.current.focus({ preventScroll: true }); return; }
    const said = list.current?.querySelectorAll<HTMLElement>('[data-from]');
    said?.[talk.isComplete ? 0 : said.length - 1]?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the talk opens
  }, []);

  // With real keys, the next answer can be typed as soon as the reply is there.
  useEffect(() => {
    if (waited.current && !waiting && !talk.isComplete && hasKeys()) field.current?.focus({ preventScroll: true });
    waited.current = waiting;
  }, [waiting, talk.isComplete]);

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div ref={list} role="log" aria-label={`Conversation with ${scene.characterName}`} tabIndex={0} className="relative min-h-0 flex-1 overflow-y-auto overscroll-y-contain py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-role">
        <div className="mx-auto max-w-3xl space-y-5 px-4">
          <p className="text-base text-muted">{earlierKept ? 'Your earlier conversation stays saved until you answer here.' : saved ? 'Saved on this device for 7 days.' : 'This device can’t save the conversation. Keep this page open.'}</p>
          {talk.messages.map((message, at) => <div key={message.id} id={at === heard ? 'talk-newest' : undefined} data-from={message.role} tabIndex={-1} className="rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus-role"><Bubble message={message} name={scene.characterName} english={english} /></div>)}
          {waiting && <p className="animate-pulse text-base text-muted motion-reduce:animate-none">{scene.characterName} is typing…</p>}
        </div>
      </div>
      <div className="flex-none border-t border-cream-300 bg-surface pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3 dark:border-brown-700">
        <div className="mx-auto max-w-3xl">
          {talk.isComplete ? <div className="px-4"><Button size="large" onClick={onRecap} className="min-h-[3.25rem] w-full text-[1.0625rem]">Back to recap</Button></div> : (
            <>
              {failed && <p role="alert" className="mb-2 px-4 text-base font-semibold text-danger dark:text-red-300">Not sent. Try again.</p>}
              {showPhrases && (
                <ul id="talk-phrases" aria-label="Phrases that help" className="mb-3 flex [scrollbar-width:none] [&::-webkit-scrollbar]:hidden snap-x gap-2 overflow-x-auto px-4 lg:flex-wrap">
                  {scene.usefulPhrases.map(({ chamorro, english: means }) => (
                    <li key={chamorro} className="flex-none snap-start scroll-ml-4">
                      <button type="button" disabled={waiting} onClick={() => { onPhrase(chamorro); if (hasKeys()) field.current?.focus(); }} className="min-h-12 rounded-2xl border-2 border-cream-300 px-3 py-1 text-left disabled:opacity-60 dark:border-brown-700">
                        <span lang="ch" className="block font-chamorro text-lg font-semibold leading-tight">{chamorro}</span>
                        <span className="block text-sm text-muted">{means}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <form className="flex items-center gap-2 px-4" onSubmit={event => { event.preventDefault(); onSend(); }}>
                <button type="button" onClick={() => setPhrases(!showPhrases)} aria-expanded={showPhrases} aria-controls={showPhrases ? 'talk-phrases' : undefined} aria-label="Phrases that help" className={`flex h-12 w-12 bigtext:h-[52px] bigtext:w-[52px] flex-none items-center justify-center rounded-full ${showPhrases ? 'bg-coral-100 text-coral-700' : 'text-muted'}`}><Lightbulb className="h-6 w-6" aria-hidden="true" /></button>
                <input ref={setField} type="text" value={text} onChange={event => onText(event.target.value)} readOnly={waiting} maxLength={600} aria-label="Conversation response" aria-describedby="talk-newest" placeholder={placeholder}
                  autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="send" className="field min-h-12 min-w-0 flex-1 text-lg" />
                {/* Keeps the field's focus, so the keyboard doesn't close and open again. */}
                <button type="submit" onPointerDown={event => { if (document.activeElement === field.current) event.preventDefault(); }} disabled={!text.trim() || waiting} aria-label="Send response" className="flex h-12 w-12 bigtext:h-[52px] bigtext:w-[52px] flex-none items-center justify-center rounded-full bg-action text-white disabled:opacity-50"><Send className="h-5 w-5" aria-hidden="true" /></button>
              </form>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
