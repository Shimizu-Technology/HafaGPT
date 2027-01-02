import { useRef, useState } from 'react';
import { Loader2, Square, Volume2 } from 'lucide-react';
import { useSpeech } from '../hooks/useSpeech';

interface PronunciationButtonProps {
  text: string;
  label?: string;
  showLabel?: boolean;
  /** Its recording, or nothing: never a voice that is made for it now. */
  recordedOnly?: boolean;
  className?: string;
}

export function PronunciationButton(props: PronunciationButtonProps) {
  return <PronunciationPlayback key={props.text} {...props} />;
}

function PronunciationPlayback({
  text,
  label = 'Listen',
  showLabel = false,
  recordedOnly = false,
  className = '',
}: PronunciationButtonProps) {
  const { speak, speakRecorded, stop, isSpeaking, playbackSource, speechError } = useSpeech();
  const [requesting, setRequesting] = useState(false);
  const isBusy = requesting || isSpeaking;
  const requestId = useRef(0);
  const handleListen = async () => {
    if (isSpeaking || requesting) { requestId.current += 1; stop(); setRequesting(false); return; }
    const id = ++requestId.current;
    setRequesting(true);
    try { await (recordedOnly ? speakRecorded : speak)(text); } finally { if (id === requestId.current) setRequesting(false); }
  };

  return (
    <div className={`inline-flex ${showLabel ? 'min-w-0' : 'flex-none'}`}>
      <button
        type="button"
        onClick={() => void handleListen()}
        aria-busy={isBusy}
        disabled={!text.trim()}
        aria-label={isBusy ? `Stop pronunciation for ${text}` : `${label}: ${text}`}
        className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-3 text-base font-semibold text-coral-700 transition-colors hover:bg-coral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      >
        {requesting && !isSpeaking ? (
          <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : isSpeaking ? (
          <Square className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Volume2 className="h-5 w-5" aria-hidden="true" />
        )}
        {showLabel && <span>{isSpeaking ? 'Stop' : isBusy ? 'Stop loading' : label}</span>}
      </button>
      {/* Every page with sound says once, in full, that the voice is made by AI. Here a
          screen reader hears which voice played; a problem shows over the page (index.css). */}
      <span data-note={speechError ? 'error' : playbackSource ?? undefined} className="sound-note" aria-live="polite">
        {speechError ? `${speechError} Ask a grown-up to read this with you.` : playbackSource === 'device' ? 'This is your device’s own voice, so it may sound off.' : playbackSource === 'recording' ? 'Recorded voice' : playbackSource === 'generated' ? 'Voice made by AI' : ''}
      </span>
    </div>
  );
}
