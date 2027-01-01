import { useClerk } from '@clerk/clerk-react';
import { CreditCard } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSubscription } from '../hooks/useSubscription';
import { FREE_TIER_LIMITS } from '../lib/planConfig';
import { Button } from './Button';

/** Which plan this member has, and the way to change or cancel it. */
export function YourPlan() {
  const { openUserProfile } = useClerk();
  const { isPremium, premiumUnknown, isLoading } = useSubscription();
  const known = !isLoading && !premiumUnknown;
  const title = isLoading ? 'Checking your plan…' : premiumUnknown ? 'We can’t check your plan right now' : isPremium ? 'Premium' : 'Free';
  const says = isLoading ? '' : premiumUnknown ? 'Nothing about it has changed.'
    : isPremium ? 'Unlimited AI chat messages, learning games and quizzes.'
      : `${FREE_TIER_LIMITS.chat} AI chat messages, ${FREE_TIER_LIMITS.game} learning games and ${FREE_TIER_LIMITS.quiz} quizzes per day.`;
  return (
    <section aria-labelledby="settings-membership">
      <h2 id="settings-membership" className="text-xl font-bold">Your plan</h2>
      <div className="mt-1 flex min-h-[4.5rem] items-center gap-3 py-2">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-coral-100 text-coral-700"><CreditCard className="h-6 w-6" aria-hidden="true" /></span>
        <p role="status" className="min-w-0 flex-1 break-words">
          <span className="block text-lg font-bold leading-snug">{title}</span>
          <span className="block text-base leading-snug text-muted">{says}</span>
        </p>
      </div>
      {!isLoading && (isPremium || premiumUnknown) && (
        <p className="mb-3 text-base">If you pay for a subscription, press Manage Subscription and open Billing to change or cancel it. You keep Premium until the end of your billing period.</p>
      )}
      <div className="flex flex-wrap gap-2">
        {!isLoading && (isPremium || premiumUnknown) && <Button onClick={() => openUserProfile()}>Manage Subscription</Button>}
        <Link to="/pricing" className="action-button action-secondary">{known && !isPremium ? 'See Premium and prices' : 'Plans and prices'}</Link>
      </div>
    </section>
  );
}
