import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth, SignUpButton, PricingTable, useClerk } from '@clerk/clerk-react';
import { ChevronDown, Settings } from 'lucide-react';
import { useSubscription } from '../hooks/useSubscription';
import { getFreeLimitLabel, PREMIUM_PRICING } from '../lib/planConfig';
import { WIDE } from './LearnerPage';
import { PublicPage } from './PublicPage';

const primaryAction = 'action-button action-primary min-h-[3.25rem] w-full px-3 motion-reduce:transition-none';
const secondaryAction = 'action-button action-secondary min-h-[3.25rem] w-full px-3 motion-reduce:transition-none';
const plan = 'flex min-w-0 flex-col rounded-3xl p-4 sm:p-6';
const heading = 'text-2xl font-bold tracking-tight';

export function PricingPage() {
  const { isSignedIn } = useAuth();
  const { openUserProfile } = useClerk();
  const [showCheckout, setShowCheckout] = useState(false);
  const { isPremium, premiumUnknown, isLoading: subscriptionLoading } = useSubscription({ checkingOut: showCheckout });

  return (
    <PublicPage title="Plans and prices" subtitle="Start free, or choose Premium for unlimited chat, games, and quizzes." maxWidthClassName={WIDE} stickyHeader={false}>
      <div className="mb-10 grid gap-10 lg:mb-14 lg:grid-cols-[1.9fr_1fr] lg:gap-14">
      <section aria-label="Plans at a glance" className="min-w-0">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-3 sm:gap-5">
          <article aria-labelledby="free-plan" className={`${plan} bg-surface-subtle`}>
            <h2 id="free-plan" className="text-xl font-bold">Free</h2>
            <p className="mt-1 text-base"><strong className="text-3xl font-extrabold tracking-tight sm:text-4xl">$0</strong><span className="block sm:inline"> /month</span></p>
            <ul className="my-4 space-y-2 text-base leading-snug sm:text-lg sm:leading-snug">
              {(['chat', 'game', 'quiz'] as const).map((type) => <li key={type}>{getFreeLimitLabel(type)}</li>)}
            </ul>
            <div className="mt-auto">
              {!isSignedIn ? <SignUpButton mode="modal"><button className={secondaryAction}>Sign Up Free</button></SignUpButton> : <Link to="/chat" className={secondaryAction}>Keep learning</Link>}
            </div>
          </article>
          <article aria-labelledby="premium-plan" className={`${plan} bg-coral-100`}>
            <h2 id="premium-plan" className="text-xl font-bold">Premium</h2>
            <p className="mt-1 text-base"><strong className="text-3xl font-extrabold tracking-tight sm:text-4xl">{PREMIUM_PRICING.monthly}</strong><span className="block sm:inline"> /month</span></p>
            <p className="mt-1 text-base">or {PREMIUM_PRICING.annual}/year</p>
            <ul className="my-4 space-y-2 text-base leading-snug sm:text-lg sm:leading-snug"><li>Unlimited AI chat messages</li><li>Unlimited learning games</li><li>Unlimited quizzes</li></ul>
            <div className="mt-auto">
              {!isSignedIn ? (
                <SignUpButton mode="modal"><button className={primaryAction}>Sign Up &amp; Upgrade</button></SignUpButton>
              ) : subscriptionLoading ? (
                <p role="status" className="py-3 text-base">Checking your plan…</p>
              ) : isPremium || premiumUnknown ? (
                <button onClick={() => openUserProfile()} className={primaryAction}><Settings className="h-4 w-4 shrink-0" aria-hidden="true" /> Manage Subscription</button>
              ) : (
                <button onClick={() => setShowCheckout(!showCheckout)} aria-expanded={showCheckout} aria-controls="pricing-checkout" className={primaryAction}>
                  {showCheckout ? 'Hide Options' : 'Upgrade Now'}<ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              )}
            </div>
          </article>
        </div>
        <p className="mt-5 max-w-prose text-base text-muted">Premium is at early-adopter pricing during the beta, and the yearly plan saves {PREMIUM_PRICING.annualSavings} over paying monthly. Your subscription helps cover AI and hosting costs while we continue improving the platform.</p>
        {!isSignedIn && <p className="mt-3 max-w-prose text-base text-muted">With no account you can look up words, read stories and take their quizzes, play the picture games in My day, and do the Greetings lesson with its quiz. Chat, the other lessons, the games in Games, and the other quizzes need a free account.</p>}
        {isSignedIn && !subscriptionLoading && <p className="mt-3 max-w-prose text-base font-semibold">{premiumUnknown ? 'We can’t check your plan right now. Nothing about it has changed.' : `Your current plan: ${isPremium ? 'Premium' : 'Free'}`}</p>}
        {isSignedIn && !isPremium && !premiumUnknown && !subscriptionLoading && showCheckout && (
          <div id="pricing-checkout" className="mt-4 rounded-3xl bg-surface-subtle p-3"><div className="pricing-table-compact">
            <style>{`.pricing-table-compact [data-localization-key*="free"], .pricing-table-compact > div > div > div:first-child { display: none !important; }`}</style>
            <PricingTable />
          </div></div>
        )}
      </section>

      <section aria-labelledby="plan-details" className="lg:pt-6">
        <h2 id="plan-details" className={heading}>In both plans</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-lg marker:text-muted">
          <li>Unlimited vocabulary browsing</li>
          <li>Daily word &amp; stories</li>
        </ul>
        <p className="mt-3 max-w-prose text-base text-muted">Premium also includes priority support, and every subscription supports Chamorro language learning.</p>
      </section>
      </div>

      <section>
          <h2 className={heading}>
            Frequently asked questions
          </h2>
          
          <div className="mt-4 grid gap-x-16 gap-y-7 lg:grid-cols-2">
            <div>
              <h3 className="text-lg font-semibold">
                What is early-adopter pricing?
              </h3>
              <p className="mt-1 max-w-prose text-base text-muted">
                We're in beta and adding new features regularly! Early adopters get special discounted pricing. These funds help us cover AI costs (every message uses paid APIs) and keep the platform running.
              </p>
            </div>

            <div>
              <h3 className="text-lg font-semibold">
                When do my free uses reset?
              </h3>
              <p className="mt-1 max-w-prose text-base text-muted">
                Your daily limits reset at midnight (Guam time) every day. Come back tomorrow for more free uses!
              </p>
            </div>

            <div>
              <h3 className="text-lg font-semibold">
                Can I cancel my subscription?
              </h3>
              <p className="mt-1 max-w-prose text-base text-muted">
                Yes, at any time. Open <Link to="/settings" className="text-link">Settings</Link>, press Manage Subscription under “Your plan”, and cancel it in Billing. You'll keep Premium access until the end of your billing period. The Free plan has nothing to cancel.
              </p>
            </div>

            <div>
              <h3 className="text-lg font-semibold">
                How does my subscription help?
              </h3>
              <p className="mt-1 max-w-prose text-base text-muted">
                Every chat message, game, and quiz uses services that cost money to run. Your subscription helps cover AI, servers, and development so we can keep HåfaGPT accessible and continue improving it. Si Yu&apos;os Ma&apos;åse&apos;!
              </p>
            </div>
          </div>
      </section>

          <p className="mt-10 text-base">
            Questions? Contact us at{' '}
            <a 
              href="mailto:support@shimizu-technology.com"
              className="text-link [overflow-wrap:anywhere]"
            >
              support@shimizu-technology.com
            </a>
          </p>
    </PublicPage>
  );
}

export default PricingPage;
