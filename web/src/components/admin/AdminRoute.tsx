import { useUser } from '@clerk/clerk-react';
import { Navigate, Link } from 'react-router-dom';
import { Shield, Loader2 } from 'lucide-react';

import { useMe } from '../../hooks/useMe';
import { useAuthLoadTimeout } from '../../hooks/useAuthLoadTimeout';

interface AdminRouteProps {
  children: React.ReactNode;
}

export function AdminRoute({ children }: AdminRouteProps) {
  const { user, isLoaded } = useUser();
  const { data: me, isError, refetch } = useMe();
  
  const timedOut = useAuthLoadTimeout(isLoaded);
  // The server says who is an admin, and checks it again on every admin request.
  const noAnswer = useAuthLoadTimeout(!user || !!me || isError, 10_000);
  const unchecked = !!user && !me && (isError || noAnswer);
  if ((!isLoaded && timedOut) || unchecked) {
    return (
      <main className="grid min-h-screen place-items-center bg-cream-50 px-4 dark:bg-brown-950">
        <section role="alert" className="max-w-md rounded-2xl border border-cream-300 bg-white p-6 text-center dark:border-brown-700 dark:bg-brown-950">
          <h1 className="text-xl font-bold text-brown-900 dark:text-cream-100">{unchecked ? 'We could not check your account' : 'We could not check your sign-in'}</h1>
          <p className="mt-3 text-brown-600 dark:text-brown-100">Check your connection and try again to open administration.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => { if (unchecked) void refetch(); else window.location.reload(); }} className="min-h-11 rounded-xl bg-action px-4 font-semibold text-white [@media(hover:hover)]:hover:bg-action-hover">Try again</button>
            <Link to="/" className="inline-flex min-h-11 items-center rounded-xl border border-cream-300 px-4 text-brown-800 dark:text-cream-100">Return home</Link>
          </div>
        </section>
      </main>
    );
  }

  // Show loading while auth is being checked
  if (!isLoaded || (user && !me)) {
    return (
      <div className="min-h-screen bg-cream-50 dark:bg-brown-900 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-coral-500 mx-auto mb-4" />
          <p className="text-brown-600 dark:text-brown-300">Loading...</p>
        </div>
      </div>
    );
  }
  
  // Check if user is signed in
  if (!user) {
    return <Navigate to="/" replace />;
  }
  
  if (!me?.admin) {
    return (
      <div className="min-h-screen bg-cream-50 dark:bg-brown-900 flex items-center justify-center p-4">
        <div className="bg-white dark:bg-brown-900 rounded-2xl p-8 max-w-md w-full text-center border border-cream-200 dark:border-brown-700">
          <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
            <Shield className="w-8 h-8 text-red-500" />
          </div>
          <h1 className="text-2xl font-bold text-brown-800 dark:text-cream-100 mb-2">
            Access Denied
          </h1>
          <p className="text-brown-600 dark:text-brown-300 mb-6">
            You don't have permission to access the admin dashboard. 
            This area is restricted to administrators only.
          </p>
          <a 
            href="/"
            className="pressable inline-flex min-h-11 items-center gap-2 px-6 py-3 bg-action text-white rounded-xl font-medium [@media(hover:hover)]:hover:opacity-90 transition-opacity"
          >
            Return to My day
          </a>
        </div>
      </div>
    );
  }
  
  return <>{children}</>;
}

export default AdminRoute;

