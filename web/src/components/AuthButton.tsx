import { useState, useEffect } from 'react';
import { SignInButton, SignedIn, SignedOut, UserButton } from '@clerk/clerk-react';
import { dark } from '@clerk/themes';
import { Sparkles, Settings, Shield, Sliders } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useMe } from '../hooks/useMe';
import { useSubscription } from '../hooks/useSubscription';

export function AuthButton() {
  const navigate = useNavigate();
  const { isPremium, premiumUnknown, isLoading } = useSubscription();
  const { data: me } = useMe();
  
  // Check dark mode from DOM directly (syncs with global theme toggle)
  const [isDark, setIsDark] = useState(() => 
    document.documentElement.classList.contains('dark')
  );
  
  // Listen for theme changes via MutationObserver
  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class']
    });
    
    return () => observer.disconnect();
  }, []);

  return (
    <>
      {/* Show sign in button when logged out */}
      <SignedOut>
        <SignInButton mode="modal">
          {/* A set width, so no font can make it outgrow the space kept for it in the bar. */}
          <button className="min-h-11 w-24 short:!min-h-[48px] short:!w-[min(6rem,14.5vw)] short:!text-[min(1rem,2.8vw)] flex-none whitespace-nowrap rounded-xl border border-brown-300 bg-surface text-base font-semibold text-ink transition-colors hover:bg-surface-subtle dark:border-brown-500">
            Sign In
          </button>
        </SignInButton>
      </SignedOut>
      
      {/* Show user profile button when logged in */}
      <SignedIn>
        <UserButton 
          afterSignOutUrl="/"
          appearance={{
            baseTheme: isDark ? dark : undefined,
            elements: {
              avatarBox: "w-9 h-9 short:!h-[36px] short:!w-[36px]",
              userButtonTrigger: "!min-h-[44px] !min-w-[44px] !p-1",
              userButtonPopoverCard: "rounded-xl ",
              userButtonPopoverActionButton: isDark ? "hover:bg-brown-700" : "hover:bg-teal-50",
            }
          }}
          // Center the popover on mobile, default alignment on desktop
          userProfileMode="modal"
          userProfileProps={{
            appearance: {
              baseTheme: isDark ? dark : undefined,
              elements: {
                modalContent: "mx-auto"
              }
            }
          }}
        >
          {/* Custom menu items */}
          <UserButton.MenuItems>
            {/* Admin Dashboard link - only for admins */}
            {me?.admin && (
              <UserButton.Action
                label="Admin Dashboard"
                labelIcon={<Shield className="w-4 h-4" style={{ color: '#ef4444' }} />}
                onClick={() => navigate('/admin')}
              />
            )}
            {/* Learning Preferences / Settings */}
            <UserButton.Action
              label="Learning Preferences"
              labelIcon={<Sliders className="w-4 h-4" style={{ color: isDark ? '#60a5fa' : '#0891b2' }} />}
              onClick={() => navigate('/settings')}
            />
            {/* Subscription management */}
            {isPremium ? (
              <UserButton.Action
                label="Manage Subscription"
                labelIcon={<Settings className="w-4 h-4" style={{ color: isDark ? '#9ca3af' : '#6b7280' }} />}
                onClick={() => navigate('/pricing')}
              />
            ) : premiumUnknown || isLoading ? (
              <UserButton.Action
                label="Plans and prices"
                labelIcon={<Settings className="w-4 h-4" style={{ color: isDark ? '#9ca3af' : '#6b7280' }} />}
                onClick={() => navigate('/pricing')}
              />
            ) : (
              <UserButton.Action
                label="Upgrade to Premium"
                labelIcon={<Sparkles className="w-4 h-4 text-amber-500" />}
                onClick={() => navigate('/pricing')}
              />
            )}
          </UserButton.MenuItems>
        </UserButton>
      </SignedIn>
    </>
  );
}

