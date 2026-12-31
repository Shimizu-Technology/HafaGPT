import type { ReactNode } from 'react';
import { BrandMark } from './BrandMark';

/** A page or a section that is on its way. The words show for everyone, not only screen readers. */
export function PageLoading({ label = 'Loading…', className = 'min-h-[50vh]' }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={`flex flex-col items-center justify-center gap-3 px-4 text-center ${className}`}>
      <BrandMark className="state-bloom h-14 w-14" />
      <p className="text-base font-medium text-muted">{label}</p>
    </div>
  );
}

/** Nothing here yet, or nothing loaded: what happened, then the way on. */
export function PageNotice({ title, children, action, alert = false, headingLevel = 2, className = '' }: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  /** Something went wrong, so say it aloud. */
  alert?: boolean;
  headingLevel?: 1 | 2 | 3;
  className?: string;
}) {
  const Heading = `h${headingLevel}` as 'h1' | 'h2' | 'h3';
  return (
    <section role={alert ? 'alert' : undefined} className={`mx-auto max-w-md px-4 py-10 text-center ${className}`}>
      <BrandMark className={`mx-auto h-14 w-14 ${alert ? 'opacity-40 grayscale' : ''}`} />
      <Heading className="mt-4 text-balance text-2xl font-bold tracking-tight text-ink">{title}</Heading>
      {children && <div className="mt-2 text-base leading-relaxed text-muted">{children}</div>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-3">{action}</div>}
    </section>
  );
}
