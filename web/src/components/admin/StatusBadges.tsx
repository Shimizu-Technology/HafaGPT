import type { ReactNode } from 'react';
import { Ban, Crown, Shield, Star } from 'lucide-react';
import type { AdminUser } from '../../hooks/useAdminQuery';

const looks = {
  red: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200',
  teal: 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-200',
  plain: 'bg-cream-200 text-brown-800 dark:bg-brown-700 dark:text-cream-100',
};

function Badge({ look, icon: Icon, children }: { look: keyof typeof looks; icon: typeof Ban; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-sm font-medium ${looks[look]}`}><Icon className="h-3.5 w-3.5 flex-none" aria-hidden="true" />{children}</span>;
}

/** What someone has that isn't ordinary. Nothing here says "Free": the list doesn't know who pays. */
export function StatusBadges({ user, children }: { user: AdminUser; children?: ReactNode }) {
  return (
    <>
      {user.is_banned && <Badge look="red" icon={Ban}>Banned</Badge>}
      {user.is_owner ? <Badge look="teal" icon={Shield}>Owner</Badge> : user.role === 'admin' && <Badge look="teal" icon={Shield}>Admin</Badge>}
      {user.is_whitelisted && <Badge look="plain" icon={Star}>Friends &amp; Family</Badge>}
      {(user.given_premium || (user.is_premium && !user.is_whitelisted)) && <Badge look="plain" icon={Crown}>Premium</Badge>}
      {children}
    </>
  );
}
