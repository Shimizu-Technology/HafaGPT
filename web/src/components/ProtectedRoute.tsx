import { useUser } from '@clerk/clerk-react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { useAuthLoadTimeout } from '../hooks/useAuthLoadTimeout';
import { lazyNamed } from '../lib/lazyNamed';
import { PageLoading, PageNotice } from './PageState';

// Only a signed-out visitor needs the gate, so its copy and previews stay out of the entry bundle.
const SignInGate = lazyNamed(() => import('./SignInGate'), 'SignInGate');

interface ProtectedRouteProps {
  children: React.ReactNode;
}

/**
 * Protected route wrapper that requires authentication.
 * A signed-out visitor sees the sign-in gate, which previews Learn and Games read-only.
 */
export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { isLoaded, isSignedIn } = useUser();
  const authLoadTimedOut = useAuthLoadTimeout(isLoaded);

  // Show loading state while Clerk is initializing
  if (!isLoaded && !authLoadTimedOut) {
    return <PageLoading className="min-h-[80vh]" />;
  }

  if (!isLoaded && authLoadTimedOut) {
    return (
      <main>
        <PageNotice
          title="We could not check your sign-in"
          headingLevel={1}
          alert
          className="pt-16"
          action={(
            <>
              <button type="button" onClick={() => void window.__hafagptRecoverStaleBuild?.()} className="action-button action-primary min-h-11">
                <RefreshCw className="h-4 w-4" aria-hidden="true" /> Repair and reload
              </button>
              <Link to="/" className="action-button action-secondary min-h-11">Return home</Link>
            </>
          )}
        >
          <p>This browser is taking too long to read its saved account state. Your account and learning progress are safe.</p>
        </PageNotice>
      </main>
    );
  }

  if (!isSignedIn) return <SignInGate />;

  // User is authenticated, render the protected content
  return <>{children}</>;
}
