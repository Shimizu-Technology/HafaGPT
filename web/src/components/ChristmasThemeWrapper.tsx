import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { usePromoStatus } from '../hooks/useSubscription';

/** Loaded only in its season. It is decoration around the whole site, so without it the site just goes on. */
const effect = (load: () => Promise<ComponentType>) => lazy(() => load().catch(() => () => null).then(shown => ({ default: shown })));
const Snowfall = effect(() => import('./Snowfall').then(({ Snowfall }) => () => <Snowfall count={25} />));
const Fireworks = effect(() => import('./Fireworks').then(({ Fireworks }) => () => <Fireworks />));

interface ChristmasThemeWrapperProps {
  children: ReactNode;
}

/**
 * Global wrapper that applies seasonal theme effects to all pages.
 * 
 * This component checks the site theme from the API and conditionally
 * renders the appropriate effect:
 * - Christmas: Snowfall (❄️)
 * - New Year: Fireworks (🎆)
 */
export function ChristmasThemeWrapper({ children }: ChristmasThemeWrapperProps) {
  const { data: promo } = usePromoStatus();
  const theme = promo?.theme;
  
  const isChristmasTheme = theme === 'christmas';
  const isNewYearTheme = theme === 'newyear';
  
  return (
    <>
      <Suspense fallback={null}>
        {isChristmasTheme && <Snowfall />}
        {isNewYearTheme && <Fireworks />}
      </Suspense>
      
      {/* Render children (the actual app) */}
      {children}
    </>
  );
}

export default ChristmasThemeWrapper;
