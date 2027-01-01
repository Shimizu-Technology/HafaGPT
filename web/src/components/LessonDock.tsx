import type { ReactNode } from 'react';

/** The next step of a lesson, held at the bottom of the screen so it never moves between steps. `beside` puts it in its own column on a computer. A `tall` one joins the page where it would leave no room for the card. */
export function LessonDock({ children, beside = false, tall = false }: { children: ReactNode; beside?: boolean; tall?: boolean }) {
  return (
    <>
    <div className={`order-last h-6 flex-none short:!h-2 ${beside ? 'lg:hidden' : ''}`} aria-hidden="true" />
    <div className={`lesson-dock order-last sticky bottom-0 z-20 -mx-4 mt-auto bigtext:static lowdesk:!static ${tall ? 'lesson-dock--tall low:!static' : ''} data-[tall]:static border-t border-cream-300 bg-surface px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3 short:!pt-2 short:!pb-[max(.5rem,env(safe-area-inset-bottom))] short:[&_.action-button]:!min-h-[48px] short:[&_.action-button]:!text-[min(1.0625rem,3vw)] short:[&_.action-button]:!py-1 dark:border-brown-700 ${beside ? 'lg:static lg:mx-0 lg:mt-0 lg:border-0 lg:p-0' : ''}`}>
      {children}
    </div>
    </>
  );
}
