import { useLayoutEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookOpen, GraduationCap, MessageCircle, Moon, Settings, Sun, SunMedium } from 'lucide-react';
import { useUser } from '@clerk/clerk-react';
import { useChatViewport } from '../hooks/useChatViewport';
import { usePromoStatus } from '../hooks/useSubscription';
import { useMediaQuery, useTopMenu } from '../hooks/useMediaQuery';
import { useTheme } from '../hooks/useTheme';
import { SIDEWAYS_PHONE } from '../lib/layoutWidths';
import { isImmersiveRoute, pageArea, routeHasAppBar, type PageArea } from '../lib/routes';
import { mayHaveClerkSession } from '../lib/clerkSessionHint';
import { AccountSlot } from './AccountSlot';
import { BrandMark } from './BrandMark';

/** The place kept for "Sign In", so the neighbouring controls never move. */
const SIGN_IN_PLACE = 'flex h-11 w-24 short:!h-[48px] short:!w-[min(6rem,14.5vw)] flex-none items-center justify-end';
/** The place kept for the picture of an account. It only grows when the menu can't load. */
const ACCOUNT_PLACE = 'flex h-11 min-w-11 short:!h-[48px] short:!min-w-[min(48px,8.4vw)] flex-none items-center justify-end';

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
  // Before Clerk has loaded, a returning account is only likely.
  const accountPlace = user || (user === undefined && mayHaveClerkSession()) ? ACCOUNT_PLACE : SIGN_IN_PLACE;
  const { theme, toggleTheme } = useTheme();
  const atTop = useTopMenu();
  const sideways = useMediaQuery(SIDEWAYS_PHONE);
  const shown = routeHasAppBar(pathname);
  const immersive = isImmersiveRoute(pathname);
  const seasonal = promo?.theme === 'christmas' ? 'christmas' : promo?.theme === 'newyear' ? 'newyear' : null;
  const bar = useRef<HTMLDivElement>(null);
  // The pages around it ask how tall it is. That changes with the text size, and when its links take two rows.
  useLayoutEffect(() => {
    const measure = () => {
      const height = `${bar.current?.getBoundingClientRect().height ?? 0}px`;
      document.documentElement.style.setProperty('--top-menu', atTop ? height : '0px');
      document.documentElement.style.setProperty('--tab-bar', atTop ? '0px' : height);
    };
    measure();
    if (!bar.current || typeof ResizeObserver === 'undefined') return;
    const watcher = new ResizeObserver(measure);
    watcher.observe(bar.current, { box: 'border-box' });
    return () => watcher.disconnect();
  }, [atTop, shown, immersive, keyboardHidden]);
  if (!shown) return null;
  const area = pageArea(pathname);
  // Bedtime is dark whatever the theme, and so is the bar above it.
  const bedtime = /^\/day\/bedtime(\/|$)/.test(pathname);
  return (
    <div className={bedtime ? 'dark contents' : 'contents'}>
    <div ref={bar} data-app-bar hidden={keyboardHidden} aria-hidden={keyboardHidden || undefined} {...(keyboardHidden ? { inert: '' } : {})} className={`${keyboardHidden ? '!hidden' : ''} border-cream-300 bg-surface text-ink dark:border-brown-700 topmenu:relative topmenu:border-b ${immersive ? 'hidden sm:block short:!hidden' : 'fixed bottom-0 left-0 right-0 z-40 border-t safe-area-bottom topmenu:block topmenu:border-t-0'}`}>
      <div className="mx-auto max-w-6xl topmenu:flex topmenu:min-h-14 topmenu:flex-wrap short:!min-h-0 short:!flex-nowrap short:!gap-[4px] short:!px-[16px] topmenu:justify-end topmenu:items-center topmenu:gap-4 topmenu:px-4 lg:px-8">
        {/* On wider screens this bar is the app's only masthead: the mark and
            name, the four destinations, then theme and account. The brand link
            and the controls sit outside the Primary landmark so it keeps four
            destinations. */}
        <Link to="/" aria-label="HåfaGPT home" className="hidden min-h-11 min-w-11 short:!min-h-[48px] short:!min-w-[min(48px,8.4vw)] flex-none items-center gap-2.5 rounded-xl pr-2 topmenu:mr-auto short:!pr-0 text-lg font-bold text-ink topmenu:flex">
          <BrandMark className="h-8 w-8 short:!h-[32px] short:!w-[32px]" seasonal={seasonal} />
          <span aria-hidden="true" className="max-md:hidden">HåfaGPT</span>
        </Link>
        <nav aria-label="Primary" className="grid min-h-16 grid-cols-4 items-stretch bigtext:min-h-0 bigtext:grid-cols-2 bigtext:gap-x-[4px] bigtext:px-[4px] topmenu:flex topmenu:min-h-14 topmenu:gap-1 short:!min-h-[56px] short:!gap-[4px]">
          {/* With large text there are two rows, and a line above the lower one would look like it's under the upper one. So the whole place gets a frame. */}
          {destinations.map(({ to, label, icon: Icon, areas }) => {
            const active = areas.includes(area);
            return (
              <Link key={to} to={to} aria-current={active ? 'page' : undefined} className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 border-t-[3px] bigtext:min-h-[48px] bigtext:flex-row bigtext:gap-[6px] bigtext:pb-0 bigtext:text-[min(.875rem,6vw)] px-[2px] pb-1 text-center text-xs [overflow-wrap:anywhere] topmenu:whitespace-nowrap short:!min-h-[56px] short:!px-[clamp(5px,calc(2vw-6.4px),8px)] short:!text-[min(1rem,2.8vw)] focus-visible:ring-inset focus-visible:ring-offset-0 topmenu:border-b-[3px] topmenu:border-t-0 topmenu:px-2 topmenu:pb-0 topmenu:pt-[3px] topmenu:text-base md:px-4 ${active ? 'border-action font-bold text-ink bigtext:rounded-xl bigtext:border-[3px] short:!rounded-none short:!border-x-0 short:!border-t-0' : 'border-transparent font-medium text-muted hover:text-ink'}`}>
                <Icon className={`h-6 w-6 flex-none bigtext:h-[24px] bigtext:w-[24px] topmenu:hidden ${active ? 'text-coral-700' : ''}`} aria-hidden="true" />{label}
              </Link>
            );
          })}
        </nav>
        <div className="hidden flex-none items-center gap-1 short:!gap-[4px] topmenu:flex">
          {/* Settings and the account control have their place while Clerk or the menu chunk
              loads, and for guests, so nothing moves. */}
          <div data-slot="settings" className="h-11 w-11 flex-none short:!h-[48px] short:!w-[min(48px,8.4vw)]">
            {user && (
              <Link to="/settings" aria-label="Learning settings" className="flex h-11 w-11 short:!h-[48px] short:!w-[min(48px,8.4vw)] items-center justify-center rounded-xl text-brown-600 hover:bg-cream-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-500 dark:text-brown-100 dark:hover:bg-brown-900">
                <Settings className="h-5 w-5 short:!h-[22px] short:!w-[22px]" aria-hidden="true" />
              </Link>
            )}
          </div>
          <button type="button" onClick={toggleTheme} aria-label="Toggle theme" className="flex h-11 w-11 short:!h-[48px] short:!w-[min(48px,8.4vw)] items-center justify-center rounded-xl text-brown-600 hover:bg-cream-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-500 dark:text-brown-100 dark:hover:bg-brown-900">
            {theme === 'light' ? <Moon className="h-5 w-5 short:!h-[22px] short:!w-[22px]" aria-hidden="true" /> : <Sun className="h-5 w-5 short:!h-[22px] short:!w-[22px]" aria-hidden="true" />}
          </button>
          {atTop && !(immersive && sideways) ? <AccountSlot place={accountPlace} /> : <div data-slot="account" className={accountPlace} />}
        </div>
      </div>
    </div>
    </div>
  );
}
