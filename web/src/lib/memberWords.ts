import type { AdminUser, MemberChange } from '../hooks/useAdminQuery';

/** What an admin can set for someone. */
export type MemberField = 'is_admin' | 'friends_family' | 'given_premium' | 'banned';

export const fullName = (person: Pick<AdminUser, 'first_name' | 'last_name' | 'email'>): string =>
  [person.first_name, person.last_name].filter(Boolean).join(' ').trim() || person.email || 'User details';

const day = (when: string) => new Date(when).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

/** The one way these pages write a time: Dec 28, 2026, 2:00 PM. Clerk's times are milliseconds, ours are ISO. */
export function dayAndTime(when: string | null): string {
  const date = new Date(when && /^\d+$/.test(when) ? Number(when) : when ?? NaN);
  return Number.isNaN(date.getTime()) ? '—'
    // Joined here, because Safari would write "at" between them.
    : `${date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}, ${date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
}

/** The plan someone pays for, apart from what an admin gave. */
export function paidPlan(user: AdminUser): { text: string; running: boolean } {
  const { subscription_status: status, paid_until: until } = user;
  // Friends & Family used to be written down as a plan of that name.
  const name = user.plan_name && user.plan_name !== 'Friends & Family' ? user.plan_name : null;
  if (status === 'unknown') return { text: 'We can’t tell right now', running: false };
  if (!status || !name) return { text: 'None', running: false };
  if (status === 'active') return { text: `${name}, active`, running: true };
  if (status === 'canceled') return { text: until ? `${name}, canceled. Paid until ${day(until)}` : `${name}, canceled`, running: !!until };
  if (status === 'past_due') return { text: `${name}, the last payment didn’t go through`, running: false };
  return { text: `${name}, ${status.replace(/_/g, ' ')}`, running: false };
}

export interface MemberAction {
  title: string;
  says: string[];
  button: string;
  done: string;
  danger?: boolean;
  changes: Partial<Record<MemberField, boolean>>;
}

const FREE_AGAIN = 'If nothing else gives them Premium, they go back to the free daily limits.';

/** The question before each change: what it does, in plain words, and what is said once it is saved. */
export function memberAction(field: MemberField, value: boolean, user: AdminUser, isSelf: boolean, oneMark = false): MemberAction {
  const name = fullName(user);
  const self = isSelf ? ['This is your own account. You will lose these admin pages.'] : [];
  switch (field) {
    case 'friends_family':
      return value ? {
        title: `Give ${name} Friends & Family?`, button: 'Give', done: `${name} has Friends & Family.`,
        says: ['They get Premium for free, with no end date. You can take it away at any time.',
          ...(oneMark && user.given_premium ? ['For now the Premium an admin gave them becomes part of it.'] : [])], changes: { friends_family: true },
      } : {
        title: `Take Friends & Family away from ${name}?`, button: 'Take away', done: `${name} no longer has Friends & Family.`,
        says: [`They lose this free Premium right away. ${FREE_AGAIN}`,
          ...(oneMark ? ['For now this also takes away any Premium an admin gave them.'] : [])], changes: { friends_family: false },
      };
    case 'given_premium':
      return value ? {
        title: `Give ${name} Premium?`, button: 'Give', done: `${name} has Premium.`,
        says: ['They get Premium for free, with no end date. You can take it away at any time.'], changes: { given_premium: true },
      } : {
        title: `Take Premium away from ${name}?`, button: 'Take away', done: `${name} no longer has the Premium you gave.`,
        says: [`They lose this free Premium right away. ${FREE_AGAIN}`, 'This doesn’t touch a plan they pay for.'], changes: { given_premium: false },
      };
    case 'is_admin': {
      const alsoPremium = !user.is_whitelisted && !user.given_premium;
      return value ? {
        title: `Make ${name} an admin?`, button: 'Make admin', done: `${name} is an admin.`,
        says: [
          'They can open these admin pages, see everyone’s name and email, and change what others have.',
          ...(alsoPremium ? ['They also get Premium. They keep it if you remove them as an admin later.'] : []),
        ],
        changes: { is_admin: true, ...(alsoPremium ? { given_premium: true } : {}) },
      } : {
        title: `Remove ${name} as an admin?`, button: 'Remove admin', danger: isSelf, done: `${name} is no longer an admin.`,
        says: [...self, 'They can no longer open the admin pages. Any Premium they have stays.'], changes: { is_admin: false },
      };
    }
    case 'banned':
      return value ? {
        title: `Ban ${name}?`, button: 'Ban', danger: true, done: `${name} is banned.`,
        says: [
          ...self,
          'They can’t use HåfaGPT with this account until you lift the ban. Nothing they saved is deleted.',
          'They can still sign in to manage or cancel their plan, or to delete their account.',
          ...(paidPlan(user).running ? ['They pay for a plan. A ban doesn’t cancel it.'] : []),
        ],
        changes: { banned: true },
      } : {
        title: `Lift the ban on ${name}?`, button: 'Lift ban', done: `${name} can use HåfaGPT again.`,
        says: ['They can use HåfaGPT again right away, with everything they had saved.'], changes: { banned: false },
      };
  }
}

/** One line of the history around the person's name: "gave Ana Friends & Family". */
export function changeWords({ field, new_value: on }: Pick<MemberChange, 'field' | 'new_value'>): [string, string] {
  switch (field) {
    case 'is_admin': return on ? ['made', 'an admin'] : ['removed', 'as an admin'];
    case 'friends_family': return on ? ['gave', 'Friends & Family'] : ['took Friends & Family away from', ''];
    case 'given_premium': return on ? ['gave', 'Premium'] : ['took Premium away from', ''];
    case 'banned': return on ? ['banned', ''] : ['lifted the ban on', ''];
    default: return ['changed', ''];
  }
}
