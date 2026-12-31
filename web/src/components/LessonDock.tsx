import type { ReactNode } from 'react';

/** The next step of a lesson, held at the bottom of the screen so it never moves between steps. */
export function LessonDock({ children }: { children: ReactNode }) {
  return (
    <>
    <div className="h-6 flex-none short:!h-2" aria-hidden="true" />
    <div className="lesson-dock sticky bottom-0 z-20 -mx-4 mt-auto bigtext:static border-t border-cream-300 bg-surface px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3 short:!pt-2 short:!pb-[max(.5rem,env(safe-area-inset-bottom))] short:[&_.action-button]:!min-h-[48px] short:[&_.action-button]:!text-[min(1.0625rem,3vw)] short:[&_.action-button]:!py-1 dark:border-brown-700">
      {children}
    </div>
    </>
  );
}
