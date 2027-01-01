import { useCallback, useState, useEffect } from 'react';
import { Link, useLocation, useSearchParams, useNavigate } from 'react-router-dom';
import { Search, Loader2, AlertCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAdminUsers, AdminUser } from '../../hooks/useAdminQuery';
import { dayAndTime, fullName } from '../../lib/memberWords';
import { StatusBadges } from './StatusBadges';
import { AdminLayout } from './AdminLayout';
import { appRoutes, currentAppPath, positivePageFromSearch } from '../../lib/routes';

function UserRow({ user, detailHref }: { user: AdminUser; detailHref: string }) {
  return (
    <tr className="[@media(hover:hover)]:hover:bg-cream-50 dark:[@media(hover:hover)]:hover:bg-brown-700/50 transition-colors">
      <td className="px-4 py-4">
        <div className="flex items-center gap-3">
          {user.image_url ? (
            <img src={user.image_url} alt={user.first_name || 'User'} className="w-10 h-10 flex-none rounded-full" />
          ) : (
            <div className="w-10 h-10 flex-none rounded-full bg-coral-100 flex items-center justify-center">
              <span className="text-coral-600 font-semibold">
                {(user.first_name || user.email || 'U')[0].toUpperCase()}
              </span>
            </div>
          )}
          <div>
            <Link to={detailHref} className="inline-block py-1 font-medium text-brown-800 dark:text-cream-100 [@media(hover:hover)]:hover:underline break-words">{fullName(user)}</Link>
            {[user.first_name, user.last_name].filter(Boolean).join(' ').trim() ? <p className="text-sm text-brown-600 dark:text-brown-100">{user.email || 'No email'}</p> : <p className="text-sm text-brown-600 dark:text-brown-100">No name on account</p>}
          </div>
        </div>
      </td>
      <td className="px-4 py-4">
        <div className="flex flex-wrap gap-1.5">
          <StatusBadges user={user} />
        </div>
      </td>
      <td className="whitespace-nowrap px-4 py-4 text-right tabular-nums">
        <div className="text-sm text-brown-600 dark:text-brown-300">
          <p>{user.total_messages.toLocaleString()} messages</p>
          <p>{user.total_quizzes.toLocaleString()} quizzes · {user.total_games.toLocaleString()} games</p>
        </div>
      </td>
      <td className="whitespace-nowrap px-4 py-4 text-right tabular-nums">
        <span className="text-sm text-brown-800 dark:text-cream-200">{dayAndTime(user.last_activity)}</span>
      </td>
    </tr>
  );
}

function MobileUserCard({ user, detailHref }: { user: AdminUser; detailHref: string }) {
  return (
    <div className="relative p-4 [@media(hover:hover)]:hover:bg-cream-50 dark:[@media(hover:hover)]:hover:bg-brown-700/50 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          {user.image_url ? (
            <img src={user.image_url} alt={user.first_name || 'User'} className="w-10 h-10 rounded-full flex-shrink-0" />
          ) : (
            <div className="w-10 h-10 rounded-full bg-coral-100 flex items-center justify-center flex-shrink-0">
              <span className="text-coral-600 font-semibold">
                {(user.first_name || user.email || 'U')[0].toUpperCase()}
              </span>
            </div>
          )}
          <div className="min-w-0">
            {/* The whole card opens the person. */}
            <Link to={detailHref} className="block !min-h-0 after:absolute after:inset-0 font-medium text-brown-800 dark:text-cream-100 [@media(hover:hover)]:hover:underline break-words">{fullName(user)}</Link>
            {[user.first_name, user.last_name].filter(Boolean).join(' ').trim() ? <p className="text-sm text-brown-600 dark:text-brown-100 [overflow-wrap:anywhere]">{user.email || 'No email'}</p> : <p className="text-sm text-brown-600 dark:text-brown-100">No name on account</p>}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5 mt-3">
        <StatusBadges user={user} />
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,4.5rem),1fr))] gap-2 mt-3 text-center text-xs text-brown-600 dark:text-brown-100">
        <div className="bg-cream-50 dark:bg-brown-700/50 rounded-lg py-1.5">
          <span className="font-semibold text-brown-700 dark:text-brown-100">{user.total_messages.toLocaleString()}</span> msgs
        </div>
        <div className="bg-cream-50 dark:bg-brown-700/50 rounded-lg py-1.5">
          <span className="font-semibold text-brown-700 dark:text-brown-100">{user.total_quizzes.toLocaleString()}</span> quiz
        </div>
        <div className="bg-cream-50 dark:bg-brown-700/50 rounded-lg py-1.5">
          <span className="font-semibold text-brown-700 dark:text-brown-100">{user.total_games.toLocaleString()}</span> games
        </div>
      </div>
      <p className="text-xs text-brown-600 dark:text-brown-100 mt-2">
        Last active: {dayAndTime(user.last_activity)}
      </p>
    </div>
  );
}

export function AdminUsers() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const urlSearch = searchParams.get('search') || '';
  const [search, setSearch] = useState(urlSearch);
  const page = positivePageFromSearch(searchParams.get('page'));
  
  const { data, isLoading, error } = useAdminUsers(page, 20, urlSearch);
  const returnTo = currentAppPath(location.pathname, location.search, location.hash);
  
  useEffect(() => {
    if (search === urlSearch) return;
    const timer = setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (search) next.set('search', search);
      else next.delete('search');
      next.delete('page');
      const nextSearch = next.toString();
      navigate(currentAppPath(
        location.pathname,
        nextSearch ? `?${nextSearch}` : '',
        location.hash,
      ), { replace: true });
    }, 300);
    return () => clearTimeout(timer);
  }, [location.hash, location.pathname, navigate, search, searchParams, urlSearch]);
  
  useEffect(() => {
    setSearch(urlSearch);
  }, [urlSearch]);

  const setPage = useCallback((nextPage: number, replace = false) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage > 1) next.set('page', String(nextPage));
    else next.delete('page');
    const nextSearch = next.toString();
    navigate(currentAppPath(
      location.pathname,
      nextSearch ? `?${nextSearch}` : '',
      location.hash,
    ), { replace });
  }, [location.hash, location.pathname, navigate, searchParams]);

  useEffect(() => {
    if (!data || data.total === 0) return;
    const lastPage = Math.max(1, data.total_pages);
    if (page > lastPage) setPage(lastPage, true);
  }, [data, page, setPage]);
  
  if (error) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
            <h2 className="text-xl font-bold text-brown-800 dark:text-cream-100 mb-2">Error loading users</h2>
            <p className="text-brown-600 dark:text-brown-300">{error.message}</p>
          </div>
        </div>
      </AdminLayout>
    );
  }
  
  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-brown-800 dark:text-cream-100">Users</h1>
          <p className="text-brown-600 dark:text-brown-300">{(data?.total ?? 0).toLocaleString()} total users. Open someone to change what they have or to see a plan they pay for.</p>
        </div>
        
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-brown-600 dark:text-brown-100" />
          <input
            aria-label="Search users"
            type="text" value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by email or name..."
            className="w-full pl-12 pr-4 py-3 bg-white dark:bg-brown-900 border border-cream-200 dark:border-brown-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-coral-500 text-brown-800 dark:text-cream-100 placeholder:text-brown-600 dark:placeholder:text-brown-100"
          />
        </div>
        
        <div className="bg-white dark:bg-brown-900 rounded-xl border border-cream-200 dark:border-brown-700">
          {isLoading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-coral-500" /></div>
          ) : (
            <>
              <div className="hidden md:block bigtext:!hidden overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-brown-600 dark:text-brown-300 ">User</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-brown-600 dark:text-brown-300 ">Status</th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-brown-600 dark:text-brown-300">Activity</th>
                      <th className="px-4 py-3 text-right text-xs font-semibold whitespace-nowrap text-brown-600 dark:text-brown-300">Last active</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cream-200 dark:divide-brown-700">
                    {data?.users.map((user) => (
                      <UserRow key={user.user_id} user={user} detailHref={appRoutes.adminUser(user.user_id, { returnTo })} />
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="md:hidden bigtext:!block divide-y divide-cream-200 dark:divide-brown-700">
                {data?.users.map((user) => (
                  <MobileUserCard key={user.user_id} user={user} detailHref={appRoutes.adminUser(user.user_id, { returnTo })} />
                ))}
              </div>
              {data?.users.length === 0 && <div className="py-12 text-center"><p className="text-brown-600 dark:text-brown-300">No users found</p></div>}
            </>
          )}
        </div>
        
        {data && data.total_pages > 1 && (
          <div className="flex items-center justify-between">
            <p className="text-sm text-brown-600 dark:text-brown-300">Page {data.page} of {data.total_pages}</p>
            <div className="flex items-center gap-2">
              <button aria-label="Previous users page" onClick={() => setPage(Math.max(1, page - 1))} disabled={page === 1} className="min-h-11 min-w-11 p-2 rounded-lg border border-cream-200 dark:border-brown-700 [@media(hover:hover)]:hover:bg-cream-50 dark:[@media(hover:hover)]:hover:bg-brown-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
                <ChevronLeft className="w-5 h-5 text-brown-600 dark:text-brown-300" />
              </button>
              <button aria-label="Next users page" onClick={() => setPage(Math.min(data.total_pages, page + 1))} disabled={page === data.total_pages} className="min-h-11 min-w-11 p-2 rounded-lg border border-cream-200 dark:border-brown-700 [@media(hover:hover)]:hover:bg-cream-50 dark:[@media(hover:hover)]:hover:bg-brown-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
                <ChevronRight className="w-5 h-5 text-brown-600 dark:text-brown-300" />
              </button>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

export default AdminUsers;
