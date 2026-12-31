import { useState } from 'react';
import { useAuth } from '@clerk/clerk-react';
import { X } from 'lucide-react';
import { useChatViewport } from '../../hooks/useChatViewport';
import { useEditMember, type AdminUser } from '../../hooks/useAdminQuery';
import { memberAction, type MemberAction, type MemberField } from '../../lib/memberWords';
import { ResponsiveSheet } from '../ResponsiveSheet';

export interface Note { text: string; problem?: boolean }

/** Says how a change went, over the page, so nothing under the finger moves. */
export function ResultNote({ note, onDismiss }: { note: Note | null; onDismiss: () => void }) {
  return (
    <div role={note?.problem ? 'alert' : 'status'} className="pointer-events-none fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-lg lg:left-72">
      {note && (
        <div className={`pointer-events-auto flex items-center gap-3 rounded-xl py-2 pl-4 pr-2 text-base text-white shadow-xl ${note.problem ? 'bg-red-800' : 'bg-teal-900'}`}>
          <p className="min-w-0 flex-1 [overflow-wrap:anywhere]">{note.text}</p>
          <button type="button" onClick={onDismiss} aria-label="Dismiss" className="grid h-11 w-11 flex-none place-items-center rounded-lg [@media(hover:hover)]:hover:bg-white/15"><X className="h-5 w-5" aria-hidden="true" /></button>
        </div>
      )}
    </div>
  );
}

/** The question before a change. */
export function ConfirmSheet({ action, pending, onCancel, onConfirm }: {
  action: MemberAction | null; pending: boolean; onCancel: () => void; onConfirm: () => void;
}) {
  const viewport = useChatViewport(!!action);
  // The words stay while the sheet moves out.
  const [shown, setShown] = useState(action);
  if (action && action !== shown) setShown(action);
  return (
    <ResponsiveSheet open={!!action} onClose={() => { if (!pending) onCancel(); }} title={shown?.title ?? ''} titleId="member-action-title" closeLabel="Close without changing anything" viewport={viewport}>
      <div className="space-y-3 text-base text-brown-800 dark:text-cream-100">
        {shown?.says.map(line => <p key={line}>{line}</p>)}
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 bigtext:grid-cols-1">
        <button type="button" disabled={pending} onClick={onCancel} className="action-button action-secondary min-h-12">Cancel</button>
        <button type="button" disabled={pending} aria-busy={pending} onClick={onConfirm} className={`action-button min-h-12 ${shown?.danger ? 'action-danger' : 'action-primary'}`}>{pending ? 'Saving…' : shown?.button}</button>
      </div>
    </ResponsiveSheet>
  );
}

interface Row { field: MemberField; on: boolean; title: string; says: string; state: string; give: string; take: string }

/** What an admin can give, take away or stop for one person. Each is separate from the others. */
export function MemberAccess({ user, onNote }: { user: AdminUser; onNote: (note: Note | null) => void }) {
  const { userId } = useAuth();
  const edit = useEditMember();
  const [action, setAction] = useState<MemberAction | null>(null);

  const rows: Row[] = [
    { field: 'friends_family', on: !!user.is_whitelisted, title: 'Friends & Family', says: 'Free Premium for family and friends.', state: user.is_whitelisted ? 'Yes' : 'No', give: 'Give', take: 'Take away' },
    { field: 'given_premium', on: !!user.given_premium, title: 'Premium from an admin', says: 'Free Premium for anyone else. It is separate from Friends & Family and from a plan they pay for.', state: user.given_premium ? 'Yes' : 'No', give: 'Give', take: 'Take away' },
    { field: 'is_admin', on: user.role === 'admin', title: 'Admin', says: 'An admin can open these pages and change what others have.', state: user.role === 'admin' ? 'Yes' : 'No', give: 'Make admin', take: 'Remove admin' },
    { field: 'banned', on: !!user.is_banned, title: 'Banned', says: 'Someone who is banned can’t use HåfaGPT with their account.', state: user.is_banned ? 'Yes' : 'No', give: 'Ban', take: 'Lift ban' },
  ];

  const save = async () => {
    if (!action) return;
    onNote(null);
    try {
      await edit.mutateAsync({ userId: user.user_id, changes: action.changes });
      onNote({ text: action.done });
    } catch (error) {
      onNote({ text: error instanceof Error ? error.message : 'Nothing was changed. Please try again.', problem: true });
    } finally {
      setAction(null);
    }
  };

  return (
    <section aria-labelledby="member-access" className="rounded-xl border border-cream-200 bg-white p-4 dark:border-brown-700 dark:bg-brown-900 sm:p-6">
      <h2 id="member-access" className="text-lg font-semibold text-brown-800 dark:text-cream-100">What this person has</h2>
      <ul className="mt-2 divide-y divide-cream-200 dark:divide-brown-700">
        {rows.map(row => {
          const fixed = user.is_owner && (row.field === 'is_admin' || row.field === 'banned');
          const closed = row.field === 'banned' && !user.can_change_ban;
          return (
            <li key={row.field} className="flex flex-wrap items-center gap-3 py-4 last:pb-0">
              <div className="min-w-0 flex-[999_1_min(100%,18rem)]">
                <h3 className="text-base font-semibold text-brown-800 dark:text-cream-100">{row.title}: <span className={row.on ? 'text-ink' : 'font-normal text-muted'}>{row.state}</span></h3>
                <p className="text-base text-muted">{fixed ? 'This is the owner, so this can’t be changed here.' : row.says}</p>
              </div>
              {fixed ? null : closed ? <p className="flex-[1_0_10rem] text-base text-brown-800 dark:text-cream-100">Bans can’t be changed right now.</p> : (
                <button type="button" onClick={() => setAction(memberAction(row.field, !row.on, user, user.user_id === userId))}
                  aria-label={`${row.on ? row.take : row.give}: ${row.title}`}
                  className={`action-button action-secondary min-h-11 flex-[1_0_10rem] ${row.field === 'banned' && !row.on ? '!text-red-700 dark:!text-red-300' : ''}`}>
                  {row.on ? row.take : row.give}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <ConfirmSheet action={action} pending={edit.isPending} onCancel={() => setAction(null)} onConfirm={() => void save()} />
    </section>
  );
}
