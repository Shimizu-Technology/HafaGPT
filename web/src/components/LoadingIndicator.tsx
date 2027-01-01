import { ThinkingDots } from './Message';

/** Fallback wait state for replies that do not stream; matches the streaming reply's first moment. */
export function LoadingIndicator() {
  return (
    <div className="mb-6 max-w-[68ch] animate-fade-in">
      <p className="mb-1.5 text-base font-semibold">HåfaGPT</p>
      <div className="flex min-h-[1.5rem] items-center gap-2 py-1">
        <ThinkingDots />
        <span role="status" className="text-base text-muted">Thinking…</span>
      </div>
    </div>
  );
}
