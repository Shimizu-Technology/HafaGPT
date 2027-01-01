import type { ReactNode } from 'react';
import { ArrowLeft, Moon, Sun, type LucideIcon } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Spot, type SpotName } from './SpotArt';
import { fitWord } from '../lib/largeText';
import { useTheme } from '../hooks/useTheme';
import { isImmersiveRoute, pageArea, routeHasAppBar } from '../lib/routes';

interface LearnerPageShellProps {
  children: ReactNode;
  className?: string;
}

export function LearnerPageShell({ children, className = '' }: LearnerPageShellProps) {
  return (
    // As tall as what Safari shows between its bars. `min-h-screen` is taller there, so the end of a page that should fit was cut off.
    <div className={`min-h-[100svh] bg-surface pb-24 text-ink topmenu:pb-8 ${className}`}>
      {children}
    </div>
  );
}

interface LearnerPageHeaderProps {
  title: string;
  subtitle?: string;
  /** Kept so existing pages still compile; the header no longer draws an icon tile beside the title. */
  icon?: LucideIcon;
  /** When the page renders its own `<h1>`, this label becomes a plain line of context. */
  titleAs?: 'h1' | 'p';
  /** The title is a Chamorro word, so it takes the site's Chamorro type. */
  chamorroTitle?: boolean;
  backTo?: string;
  backLabel?: string;
  onBack?: () => void;
  trailing?: ReactNode;
  /** A drawing of what the page is about, standing on the shore. */
  spot?: SpotName;
  below?: ReactNode;
  /** @deprecated No icon tile is drawn any more. */
  iconClassName?: string;
  maxWidthClassName?: string;
  showThemeToggle?: boolean;
  sticky?: boolean;
}

/** For pages that use the full width: header and content line up with the site bar. */
export const WIDE = 'max-w-6xl lg:px-8';

const roundControl = 'flex h-11 w-11 bigtext:h-[60px] bigtext:w-[60px] flex-none items-center justify-center rounded-full bg-surface text-ink';

/** "Back to all topics" reads as "All topics" beside the arrow. */
function shortBackLabel(label: string) {
  const text = label.replace(/^(back to|back|return to|leave) (the )?/i, '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * The top of every page: a solid bar with the way back, then the title under
 * that part of the site's sky, ending in a shoreline. During one activity
 * (a quiz, a game, a lesson) the title moves into the bar to leave room.
 */
export function LearnerPageHeader({
  title,
  subtitle,
  titleAs = 'h1',
  chamorroTitle = false,
  backTo = '/',
  backLabel = 'Back to My day',
  onBack,
  trailing,
  spot,
  below,
  maxWidthClassName = 'max-w-5xl',
  showThemeToggle = true,
  sticky = true,
}: LearnerPageHeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const { pathname } = useLocation();
  const compact = isImmersiveRoute(pathname);
  const Title = titleAs;

  const backClass = compact ? roundControl : 'inline-flex min-h-11 min-w-0 items-center gap-2 rounded-3xl bg-surface py-1 pl-3 pr-4 text-base font-semibold text-ink bigtext:gap-[6px] bigtext:pl-[10px] bigtext:pr-[14px] bigtext:text-[min(1rem,7vw)]';
  const backFace = <><ArrowLeft className="h-5 w-5 flex-none bigtext:h-[26px] bigtext:w-[26px]" aria-hidden="true" />{!compact && <span className="min-w-0 break-words">{shortBackLabel(backLabel)}</span>}</>;
  const back = onBack
    ? <button type="button" onClick={onBack} aria-label={backLabel} className={backClass}>{backFace}</button>
    : <Link to={backTo} replace aria-label={backLabel} className={backClass}>{backFace}</Link>;
  // The shared app bar carries the theme toggle where the menu is at the top.
  const themeToggle = showThemeToggle && (
    <button type="button" onClick={toggleTheme} aria-label="Toggle theme" className={`${roundControl} ${routeHasAppBar(pathname) ? compact ? 'sm:hidden short:!flex' : 'topmenu:hidden' : ''}`}>
      {theme === 'light' ? <Moon className="h-5 w-5" aria-hidden="true" /> : <Sun className="h-5 w-5" aria-hidden="true" />}
    </button>
  );

  return (
    // No box of its own, so the bar can stay in view for the whole page.
    <header className="contents" data-area={pageArea(pathname)}>
      <div className={`page-bar ${sticky ? 'sticky top-0 z-30 bigtext:relative short:!relative low:!relative' : 'relative z-20'}`}>
        <div className={`mx-auto px-4 pb-2 pt-[max(.5rem,env(safe-area-inset-top))] ${maxWidthClassName}`}>
          <div className={`flex min-h-11 items-center justify-between gap-3 bigtext:gap-[8px] ${compact ? 'bigtext:flex-wrap' : ''}`}>
            {back}
            {compact && (
              <div className="min-w-0 flex-1 bigtext:order-last bigtext:basis-full">
                <Title lang={chamorroTitle ? 'ch' : undefined} className={`break-words text-lg font-bold leading-tight sm:text-xl ${chamorroTitle ? 'font-chamorro' : ''}`}>{title}</Title>
                {subtitle && <p className="break-words text-sm leading-snug">{subtitle}</p>}
              </div>
            )}
            <div className="bar-controls flex flex-none items-center gap-1.5">{trailing}{themeToggle}</div>
          </div>
          {compact && below && <div className="mt-2">{below}</div>}
        </div>
      </div>
      {!compact && (
        <div className="page-sky">
          <div className={`mx-auto px-4 pb-8 pt-3 sm:pb-10 sm:pt-6 short:!pb-4 short:!pt-1 ${maxWidthClassName}`}>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <Title lang={chamorroTitle ? 'ch' : undefined} style={fitWord(title)} className={titleAs !== 'h1' ? 'break-words text-lg font-bold' : `text-balance break-words leading-tight [overflow-wrap:anywhere] sm:text-5xl short:!text-[min(2.25rem,7vw,var(--fit))] ${chamorroTitle ? 'font-chamorro text-4xl bigtext:!text-[min(2.25rem,var(--fit))] font-semibold' : 'text-3xl bigtext:text-[min(1.875rem,10.7vw,var(--fit))] font-extrabold tracking-tight'}`}>{title}</Title>
                {subtitle && <p className={`break-words text-base ${titleAs === 'h1' ? 'mt-1.5 sm:text-lg' : ''}`}>{subtitle}</p>}
              </div>
              {spot && <Spot name={spot} className="!h-16 !w-16 bigtext:!hidden short:!hidden sm:!h-24 sm:!w-24 sm:upto-[767px]:!-mb-24 sm:upto-[767px]:!h-36 sm:upto-[767px]:!w-36 md:!-mb-24 md:!h-36 md:!w-36 lg:!mr-10" />}
            </div>
            {below && <div className="mt-4">{below}</div>}
          </div>
          <Shoreline />
        </div>
      )}
    </header>
  );
}

/** Where the sky meets the page. */
export function Shoreline() {
  return (
    <svg className="page-shore" viewBox="0 0 400 14" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path className="page-sea" d="M0 5 Q100 -1 200 4 T400 3 V14 H0 Z" />
      <path fill="rgb(var(--surface))" d="M0 11 Q100 5 200 10 T400 8 V14 H0 Z" />
    </svg>
  );
}
