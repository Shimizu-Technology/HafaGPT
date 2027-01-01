import { useEffect } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';

interface ToastProps {
  message: string;
  description?: string;
  /** Something may have gone wrong: another icon, and it stays long enough to read and act on. */
  failed?: boolean;
  onClose: () => void;
}

/** A short word about something that just happened, over the page. */
export function Toast({ message, description, failed = false, onClose }: ToastProps) {
  useEffect(() => {
    const timer = setTimeout(onClose, failed ? 8000 : 2500);
    return () => clearTimeout(timer);
  }, [failed, onClose]);
  const Icon = failed ? AlertCircle : CheckCircle2;

  return (
    <div role="status" className="fixed left-1/2 top-20 z-50 w-max max-w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 animate-slide-down sm:top-24">
      <div className="flex items-start gap-3 rounded-2xl border border-cream-300 bg-surface px-4 py-3 text-ink shadow-lg dark:border-brown-700">
        <Icon className={`mt-0.5 h-6 w-6 flex-none ${failed ? 'text-coral-700' : 'text-teal-700 dark:text-teal-300'}`} aria-hidden="true" />
        <div className="min-w-0 flex-1 break-words">
          <p className="text-base font-semibold">{message}</p>
          {description && <p className="text-base text-muted">{description}</p>}
        </div>
      </div>
    </div>
  );
}
