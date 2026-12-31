import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useUser } from '@clerk/clerk-react';
import { 
  LayoutDashboard, 
  Users, 
  BarChart3,
  Settings,
  ArrowLeft,
  Menu,
  X,
  Moon,
  Sun,
  Volume2,
  History
} from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import { BrandMark } from '../BrandMark';

interface AdminLayoutProps {
  children: React.ReactNode;
}

const navItems = [
  { path: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/admin/users', label: 'Users', icon: Users },
  { path: '/admin/changes', label: 'Changes', icon: History },
  { path: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { path: '/admin/audio', label: 'Audio review', icon: Volume2 },
  { path: '/admin/settings', label: 'Settings', icon: Settings },
];

export function AdminLayout({ children }: AdminLayoutProps) {
  const location = useLocation();
  const { user } = useUser();
  const { theme, toggleTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const mobileDialogRef = useRef<HTMLDialogElement>(null);
  const mainContentRef = useRef<HTMLElement>(null);

  // Native dialog keeps closed navigation out of the tab order and makes the
  // open drawer modal, including focus containment and Escape support.
  useEffect(() => {
    const dialog = mobileDialogRef.current;
    if (!dialog) return;
    if (sidebarOpen && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLButtonElement>('button')?.focus();
    }
    if (!sidebarOpen && dialog.open) dialog.close();
    if (!sidebarOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, [sidebarOpen]);

  useLayoutEffect(() => {
    setSidebarOpen(false);
    // Close before focusing: native dialog restoration must not put focus back
    // on the menu button after the destination main has received it.
    if (mobileDialogRef.current?.open) mobileDialogRef.current.close();
    mainContentRef.current?.focus({ preventScroll: true });
  }, [location.pathname]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => { if (desktop.matches) setSidebarOpen(false); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  const sidebarContent = (
    <>
        {/* Sidebar Header */}
        <div className="min-h-16 flex flex-none items-center justify-between px-4 pt-[env(safe-area-inset-top)] border-b border-cream-200 dark:border-brown-700">
          <Link to="/admin" onClick={() => setSidebarOpen(false)} className="flex items-center gap-2 [@media(hover:hover)]:hover:opacity-80 transition-opacity">
            <BrandMark className="w-7 h-7" />
            <span className="font-bold text-brown-800 dark:text-cream-100">HåfaGPT Admin</span>
          </Link>
          <button 
            onClick={() => setSidebarOpen(false)}
            aria-label="Close admin navigation"
            className="lg:hidden min-h-11 min-w-11 p-2 [@media(hover:hover)]:hover:bg-cream-100 dark:[@media(hover:hover)]:hover:bg-brown-700 rounded-lg"
          >
            <X className="w-5 h-5 text-brown-600 dark:text-brown-300" />
          </button>
        </div>
        
        {/* Navigation */}
        <nav aria-label="Admin" className="flex-1 overflow-y-auto overscroll-y-contain p-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.path === '/admin'
              ? location.pathname === item.path
              : location.pathname === item.path || location.pathname.startsWith(`${item.path}/`);
            return (
              <Link
                key={item.path}
                to={item.path}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setSidebarOpen(false)}
                className={`
                  pressable flex min-h-11 items-center gap-3 px-4 py-3 rounded-xl font-medium transition-colors
                  ${isActive 
                    ? 'bg-coral-50 dark:bg-brown-700 text-coral-800'
                    : 'text-brown-600 dark:text-brown-300 [@media(hover:hover)]:hover:bg-cream-100 dark:[@media(hover:hover)]:hover:bg-brown-700'
                  }
                `}
              >
                <Icon className="w-5 h-5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        
        {/* Sidebar Footer */}
        <div className="flex-none p-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-cream-200 dark:border-brown-700">
          <Link
            to="/"
            onClick={() => setSidebarOpen(false)}
            className="pressable flex min-h-11 items-center gap-3 px-4 py-3 rounded-xl text-brown-600 dark:text-brown-300 [@media(hover:hover)]:hover:bg-cream-100 dark:[@media(hover:hover)]:hover:bg-brown-700 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            Back to App
          </Link>
        </div>

    </>
  );

  return (
    <div className="min-h-screen bg-cream-50 dark:bg-brown-950">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-cream-200 bg-white dark:border-brown-700 dark:bg-brown-900 lg:flex">
        {sidebarContent}
      </aside>
      <dialog
        ref={mobileDialogRef}
        aria-label="Admin navigation"
        onCancel={() => setSidebarOpen(false)}
        onClose={() => setSidebarOpen(false)}
        onClick={(event) => { if (event.target === mobileDialogRef.current) setSidebarOpen(false); }}
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(88vw,20rem)] max-w-none border-0 bg-white p-0 text-brown-800 backdrop:bg-black/50 dark:bg-brown-900 dark:text-cream-100 lg:hidden"
      >
        <div className="flex h-full flex-col">{sidebarContent}</div>
      </dialog>

      {/* Main Content */}
      <div className="lg:ml-64">
        {/* Top Header */}
        <header className="bg-white/80 dark:bg-brown-950/80 backdrop-blur-sm border-b border-cream-200 dark:border-brown-700 sticky top-0 z-30">
          <div className="px-4 py-3 flex items-center justify-between safe-area-top">
            {/* Mobile menu button */}
            <button 
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin navigation"
              aria-expanded={sidebarOpen}
              className="lg:hidden min-h-11 min-w-11 p-2 [@media(hover:hover)]:hover:bg-cream-100 dark:[@media(hover:hover)]:hover:bg-brown-700 rounded-lg"
            >
              <Menu className="w-5 h-5 text-brown-600 dark:text-brown-300" />
            </button>
            
            {/* Page title - shows on mobile */}
            <div className="flex items-center gap-1 text-sm font-semibold text-brown-800 dark:text-cream-100 lg:hidden">
              <BrandMark className="h-5 w-5" />
              HåfaGPT Admin
            </div>
            
            {/* Right side */}
            <div className="flex items-center gap-3 ml-auto">
              <button
                onClick={toggleTheme}
                className="min-h-11 min-w-11 p-2 rounded-lg [@media(hover:hover)]:hover:bg-cream-100 dark:[@media(hover:hover)]:hover:bg-brown-700 transition-colors flex items-center justify-center"
                aria-label="Toggle theme"
              >
                {theme === 'light' 
                  ? <Moon className="w-5 h-5 text-brown-600 dark:text-brown-300" /> 
                  : <Sun className="w-5 h-5 text-brown-600 dark:text-brown-300" />
                }
              </button>
              
              {user && (
                <div className="flex items-center gap-2">
                  {user.imageUrl && (
                    <img 
                      src={user.imageUrl} 
                      alt={user.firstName || 'Admin'} 
                      className="hidden sm:block w-8 h-8 rounded-full"
                    />
                  )}
                  <span className="inline-block bigtext:max-sm:hidden max-w-20 truncate text-xs font-medium text-brown-700 dark:text-brown-100 sm:max-w-48 sm:text-sm" title={user.fullName || user.emailAddresses[0]?.emailAddress}>
                    {user.fullName || user.emailAddresses[0]?.emailAddress}
                  </span>
                </div>
              )}
            </div>
          </div>
        </header>
        
        {/* Page Content */}
        <main ref={mainContentRef} tabIndex={-1} className="p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}

export default AdminLayout;

