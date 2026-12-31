import { useClerk } from '@clerk/clerk-react';
import { Link } from 'react-router-dom';
import { PageNotice } from './PageState';

const link = 'inline-flex min-h-11 items-center font-semibold text-coral-700 underline underline-offset-4';

/** All a suspended person sees. Their plan and their account stay theirs to manage. */
export function SuspendedPage() {
  const { openUserProfile, signOut } = useClerk();
  return (
    <main className="grid min-h-screen place-items-center bg-cream-50 dark:bg-brown-950">
      <PageNotice
        title="This account is suspended"
        headingLevel={1}
        action={<>
          <button type="button" onClick={() => openUserProfile()} className="action-button action-primary min-h-11">Manage plan or account</button>
          <button type="button" onClick={() => void signOut()} className="action-button action-secondary min-h-11">Sign out</button>
        </>}
      >
        <p>You can’t use HåfaGPT with it right now. If you think this is a mistake, write to <a href="mailto:support@shimizu-technology.com" className="font-semibold text-coral-700 underline underline-offset-4 [overflow-wrap:anywhere]">support@shimizu-technology.com</a>.</p>
        <p className="mt-3">You can still manage or cancel your plan, or delete your account.</p>
        <p className="mt-3 flex flex-wrap justify-center gap-x-6"><Link to="/support" className={link}>Support</Link><Link to="/privacy" className={link}>Privacy</Link></p>
      </PageNotice>
    </main>
  );
}
