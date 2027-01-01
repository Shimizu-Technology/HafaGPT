import type { ChatIntent } from '../lib/chatIntent';
import { ArrowUpRight } from 'lucide-react';
import { Button } from './Button';

interface WelcomeMessageProps {
  onSelect: (intent: ChatIntent) => void;
  onPrompt?: (prompt: string) => void;
  disabled?: boolean;
  intent?: ChatIntent;
  onStartPractice?: () => void;
}

const EXAMPLES: Record<ChatIntent, string[]> = {
  translate: ["Translate ‘Good morning’ into Chamorro.", "Translate ‘Thank you’ into Chamorro."],
  explain: ['Explain how to introduce myself in Chamorro.', 'How are Chamorro words pronounced?'],
  practice: ['Practice a short conversation about family.', 'Help me practice ordering food in Chamorro.'],
};
const DESCRIPTIONS: Record<ChatIntent, string> = {
  translate: 'Paste a phrase or notice, or try a short translation.',
  explain: 'Ask about a word, grammar, or life in Guam.',
  practice: 'Try a short exchange. Ask for a hint whenever you need one.',
};

/** A new chat starts at the top with what the chosen task does and a few ways in.
 *  The page title is the header's h1, so this adds no competing heading. */
export function WelcomeMessage({ onSelect, onPrompt, disabled = false, intent = 'explain', onStartPractice }: WelcomeMessageProps) {
  return (
    <div>
      <p aria-live="polite" className="text-base leading-snug text-muted">{DESCRIPTIONS[intent]}</p>
      <div className="mt-1" role="group" aria-label="Example prompts">
        {intent === 'practice' && onStartPractice && <Button size="large" disabled={disabled} onClick={onStartPractice} className="my-2 w-full sm:w-auto">Start guided practice</Button>}
        {EXAMPLES[intent].map(prompt => (
          <button key={prompt} type="button" disabled={disabled} onClick={() => onPrompt ? onPrompt(prompt) : onSelect(intent)}
            className="flex min-h-[3.25rem] w-full items-center justify-between gap-3 border-b border-cream-300 py-2.5 text-left text-base font-semibold leading-snug last:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-role disabled:cursor-not-allowed disabled:opacity-50 dark:border-brown-700">
            <span className="min-w-0 break-words">{prompt}</span><ArrowUpRight className="h-5 w-5 flex-none text-coral-700" aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}
