import { Link, useLocation } from 'react-router-dom';
import { BookOpen, GraduationCap, MessageCircle, Moon, Settings, Sun, SunMedium } from 'lucide-react';
import { useUser } from '@clerk/clerk-react';
import { useChatViewport } from '../hooks/useChatViewport';
import { usePromoStatus } from '../hooks/useSubscription';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useTheme } from '../hooks/useTheme';
import { isImmersiveRoute, pageArea, routeHasAppBar, type PageArea } from '../lib/routes';
import { AccountSlot } from './AccountSlot';
import { BrandMark } from './BrandMark';

const destinations: { to: string; label: string; icon: typeof BookOpen; areas: PageArea[] }[] = [
  { to: '/', label: 'My day', icon: SunMedium, areas: ['day'] },
  { to: '/vocabulary', label: 'Dictionary', icon: BookOpen, areas: ['dictionary'] },
  { to: '/learning', label: 'Lessons', icon: GraduationCap, areas: ['lessons', 'practice', 'stories'] },
  { to: '/chat', label: 'Tutor', icon: MessageCircle, areas: ['tutor'] },
];

/** The one menu: a tab bar on a phone, the top bar everywhere else. */
export function BottomNav() {
  const { pathname } = useLocation();
  const tutor = pathname === '/chat' || pathname.startsWith('/chat/');
  const { keyboardOpen } = useChatViewport(tutor);
  const keyboardHidden = tutor && keyboardOpen;
  const { data: promo } = usePromoStatus();
  const { user } = useUser();
  const { theme, toggleTheme } = useTheme();
  const wide = useMediaQuery('(min-width: 640px)');
  const seasonal = promo?.theme === 'christmas' ? 'christmas' : promo?.theme === 'newyear' ? 'newyear' : null;
  if (!routeHasAppBar(pathname)) return null;
  const immersive = isImmersiveRoute(pathname);
  const area = pageArea(pathname);
  // Bedtime is dark whatever the theme, and so is the bar above it.
  const bedtime = /^\/day\/bedtime(\/|$)/.test(pathname);
  return (
    <div className={bedtime ? 'dark contents' : 'contents'}>
    <div data-app-bar hidden={keyboardHidden} aria-hidden={keyboardHidden || undefined} {...(keyboardHidden ? { inert: '' } : {})} className={`${keyboardHidden ? '!hidden' : ''} border-cream-300 bg-surface text-ink dark:border-brown-700 sm:relative sm:border-b ${immersive ? 'hidden sm:block short:!hidden' : 'fixed bottom-0 left-0 right-0 z-40 border-t safe-area-bottom sm:block sm:border-t-0 short:!relative'}`}>
      <div className="mx-auto max-w-6xl sm:flex sm:min-h-14 sm:flex-wrap short:!min-h-0 short:!flex-nowrap short:!gap-[4px] short:!px-[16px] sm:justify-end sm:items-center sm:gap-4 sm:px-4 lg:px-8">
        {/* On wider screens this bar is the app's only masthead: the mark and
            name, the four destinations, then theme and account. The brand link
            and the controls sit outside the Primary landmark so it keeps four
            destinations. */}
        <Link to="/" aria-label="HåfaGPT home" className="hidden min-h-11 min-w-11 short:!min-h-[48px] short:!min-w-[48px] flex-none items-center gap-2.5 rounded-xl pr-2 sm:mr-auto short:!pr-0 text-lg font-bold text-ink sm:flex">
          <BrandMark className="h-8 w-8 short:!h-[32px] short:!w-[32px]" seasonal={seasonal} />
          <span aria-hidden="true" className="max-md:hidden">HåfaGPT</span>
        </Link>
        <nav aria-label="Primary" className="grid min-h-16 grid-cols-4 items-stretch bigtext:min-h-0 bigtext:grid-cols-2 max-sm:bigtext:gap-x-[8px] max-sm:bigtext:px-[8px] sm:flex sm:min-h-14 sm:gap-1 short:!min-h-[56px]">
          {/* With large text there are two rows, and a line above the lower one would look like it's under the upper one. So the whole place gets a frame. */}
          {destinations.map(({ to, label, icon: Icon, areas }) => {
            const active = areas.includes(area);
            return (
              <Link key={to} to={to} aria-current={active ? 'page' : undefined} className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 border-t-[3px] bigtext:min-h-[48px] bigtext:flex-row bigtext:gap-[6px] bigtext:pb-0 bigtext:text-[min(.875rem,6.4vw)] px-[2px] pb-1 text-center text-xs [overflow-wrap:anywhere] sm:whitespace-nowrap short:!min-h-[56px] short:!px-[8px] short:!text-[min(1rem,2.8vw)] focus-visible:ring-inset focus-visible:ring-offset-0 sm:border-b-[3px] sm:border-t-0 sm:px-2 sm:pb-0 sm:pt-[3px] sm:text-base md:px-4 ${active ? 'border-action font-bold text-ink max-sm:bigtext:rounded-xl max-sm:bigtext:border-[3px]' : 'border-transparent font-medium text-muted hover:text-ink'}`}>
                <Icon className={`h-6 w-6 flex-none bigtext:h-[24px] bigtext:w-[24px] sm:hidden ${active ? 'text-coral-700' : ''}`} aria-hidden="true" />{label}
              </Link>
            );
          })}
        </nav>
        <div className="hidden flex-none items-center gap-1 sm:flex">
          {/* Fixed-width slots: Settings and the account control occupy their space
              while Clerk or the menu chunk loads, and for guests, so nothing moves. */}
          <div data-slot="settings" className="h-11 w-11 flex-none short:!h-[48px] short:!w-[48px]">
            {user && (
              <Link to="/settings" aria-label="Learning settings" className="flex h-11 w-11 short:!h-[48px] short:!w-[48px] items-center justify-center rounded-xl text-brown-600 hover:bg-cream-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-500 dark:text-brown-100 dark:hover:bg-brown-900">
                <Settings className="h-5 w-5 short:!h-[22px] short:!w-[22px]" aria-hidden="true" />
              </Link>
            )}
          </div>
          <button type="button" onClick={toggleTheme} aria-label="Toggle theme" className="flex h-11 w-11 short:!h-[48px] short:!w-[48px] items-center justify-center rounded-xl text-brown-600 hover:bg-cream-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-500 dark:text-brown-100 dark:hover:bg-brown-900">
            {theme === 'light' ? <Moon className="h-5 w-5 short:!h-[22px] short:!w-[22px]" aria-hidden="true" /> : <Sun className="h-5 w-5 short:!h-[22px] short:!w-[22px]" aria-hidden="true" />}
          </button>
          {wide ? <AccountSlot /> : <div data-slot="account" className="h-11 w-24 flex-none short:!h-[48px] short:!w-[min(6rem,124px)]" />}
        </div>
      </div>
    </div>
    </div>
  );
}
