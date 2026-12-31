import type { ReactNode } from 'react';

/** The next step of a lesson, held at the bottom of the screen so it never moves between steps. */
export function LessonDock({ children }: { children: ReactNode }) {
  return (
    <>
    <div className="h-6 flex-none" aria-hidden="true" />
    <div className="lesson-dock sticky bottom-0 z-20 -mx-4 mt-auto bigtext:static border-t border-cream-300 bg-surface px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3 dark:border-brown-700">
      {children}
    </div>
    </>
  );
}
