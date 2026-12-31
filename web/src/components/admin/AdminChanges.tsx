import { Link } from 'react-router-dom';
import { useMemberChanges, type MemberChange } from '../../hooks/useAdminQuery';
import { changeWords, dayAndTime } from '../../lib/memberWords';
import { appRoutes } from '../../lib/routes';
import { PageLoading, PageNotice } from '../PageState';
import { AdminLayout } from './AdminLayout';

function Person({ id, name }: { id: string; name: string | null }) {
  if (id === 'deleted-account') return <>a deleted account</>;
  if (id === 'copy-script') return <>The move from Clerk</>;
  return (
    <Link to={appRoutes.adminUser(id, { returnTo: appRoutes.adminChanges })} className="font-semibold text-ink underline decoration-1 underline-offset-4 [overflow-wrap:anywhere]">{name || id}</Link>
  );
}

function Line({ change }: { change: MemberChange }) {
  const [before, after] = changeWords(change);
  return (
    <li className="py-4">
      <p className="text-base text-brown-800 dark:text-cream-100">
        <Person id={change.changed_by} name={change.changed_by_name} /> {before} <Person id={change.member_id} name={change.member_name} />{after && ` ${after}`}
      </p>
      <time dateTime={change.changed_at} className="text-sm text-muted">{dayAndTime(change.changed_at)}</time>
    </li>
  );
}

/** The last 20 changes to what people have. */
export function AdminChanges() {
  const { data, isLoading, error, refetch } = useMemberChanges();
  return (
    <AdminLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-brown-800 dark:text-cream-100 sm:text-3xl">Last 20 changes</h1>
          <p className="text-base text-muted">Who changed Friends &amp; Family, Premium, admins and bans.</p>
        </div>
        {isLoading ? <PageLoading label="Loading the changes…" /> : error ? (
          <PageNotice title="We couldn’t load the changes" alert action={<button type="button" onClick={() => void refetch()} className="action-button action-primary min-h-11">Try again</button>}>
            <p>{error.message}</p>
          </PageNotice>
        ) : !data?.length ? (
          <PageNotice title="No changes recorded yet"><p>Changes show here once accounts move to our own records.</p></PageNotice>
        ) : (
          <ol className="divide-y divide-cream-200 rounded-xl border border-cream-200 bg-white px-4 dark:divide-brown-700 dark:border-brown-700 dark:bg-brown-900 sm:px-6">
            {data.map((change, index) => <Line key={`${change.changed_at}-${change.field}-${index}`} change={change} />)}
          </ol>
        )}
      </div>
    </AdminLayout>
  );
}
