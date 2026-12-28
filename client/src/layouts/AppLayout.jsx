import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderKanban,
  GitCompareArrows,
  FileBarChart2,
  History,
  Settings,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  ShieldCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { Logo } from '../components/common/Logo.jsx';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/compare', label: 'Compare', icon: GitCompareArrows },
  { to: '/reports', label: 'Reports', icon: FileBarChart2 },
  { to: '/activity', label: 'Activity', icon: History },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppLayout() {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await logout();
      toast.success('Signed out safely.');
      navigate('/login');
    } catch {
      toast.error('Failed to log out. Please try again.');
    }
  };

  const navLinkClass = ({ isActive }) =>
    `flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] dark:bg-[#172554]/60 dark:text-[#93C5FD] dark:border-[#1E3A8A]'
        : 'border border-transparent text-[#4B5563] hover:bg-[#ECEFF3] hover:text-[#181B1F] dark:text-[#9CA3AF] dark:hover:bg-[#22262C] dark:hover:text-[#F3F4F6]'
    }`;

  return (
    <div className="flex min-h-screen bg-[#F4F5F7] dark:bg-[#111315]">
      <aside
        className={`no-print hidden shrink-0 flex-col border-r border-[#D8DCE3] bg-[#FBFBFC] lg:flex dark:border-[#2A2F36] dark:bg-[#181B1F] ${
          collapsed ? 'w-[68px]' : 'w-60'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-[#D8DCE3] px-3.5 dark:border-[#2A2F36]">
          <Logo collapsed={collapsed} />
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-md p-1 text-[#6B7280] hover:bg-[#ECEFF3] hover:text-[#181B1F] dark:hover:bg-[#272C33] dark:hover:text-[#F3F4F6]"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-2.5" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={navLinkClass} title={collapsed ? label : undefined}>
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!collapsed && <span>{label}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-[#D8DCE3] p-2.5 dark:border-[#2A2F36]">
          {!collapsed && (
            <div className="mb-2.5 rounded-md border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-2 text-[11px] text-[#14532D] dark:border-[#14532D] dark:bg-[#0B2619] dark:text-[#86EFAC]">
              <div className="flex items-center gap-1.5 font-semibold">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Zero-Secret Mode
              </div>
              <p className="mt-0.5 leading-snug">
                Values stay in browser memory. Metadata only.
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-[#4B5563] hover:bg-[#FEF2F2] hover:text-[#B91C1C] dark:text-[#9CA3AF] dark:hover:bg-[#2A1215] dark:hover:text-[#F87171]"
            title={collapsed ? 'Logout' : undefined}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span>Logout</span>}
          </button>
          {!collapsed && (
            <div className="mt-2 flex items-center gap-3 px-3 text-[11px] text-[#6B7280] dark:text-[#7A828E]">
              <Link to="/privacy" className="hover:underline">Privacy</Link>
              <span>/</span>
              <Link to="/terms" className="hover:underline">Terms</Link>
            </div>
          )}
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div className="fixed inset-0 bg-black/55" onClick={() => setMobileOpen(false)} />
          <div className="relative flex w-60 flex-col border-r border-[#D8DCE3] bg-[#FBFBFC] dark:border-[#2A2F36] dark:bg-[#181B1F]">
            <div className="flex h-14 items-center justify-between border-b border-[#D8DCE3] px-4 dark:border-[#2A2F36]">
              <Logo />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-md p-1 text-[#6B7280] hover:bg-[#ECEFF3] dark:hover:bg-[#272C33]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-2.5">
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={navLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
            <div className="border-t border-[#D8DCE3] p-2.5 dark:border-[#2A2F36]">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-[#4B5563] hover:bg-[#FEF2F2] hover:text-[#B91C1C] dark:text-[#9CA3AF] dark:hover:bg-[#2A1215]"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#D8DCE3] bg-[#FBFBFC] px-4 sm:px-6 dark:border-[#2A2F36] dark:bg-[#181B1F]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-1.5 text-[#4B5563] hover:bg-[#ECEFF3] lg:hidden dark:text-[#9CA3AF] dark:hover:bg-[#272C33]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <Logo />
            </div>
            <span className="hidden font-mono text-xs text-[#6B7280] sm:inline-block dark:text-[#9CA3AF]">
              Catch configuration errors before they become production incidents.
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="rounded-md border border-[#C8CDD6] p-1.5 text-[#4B5563] hover:bg-[#ECEFF3] dark:border-[#343A43] dark:text-[#D1D5DB] dark:hover:bg-[#272C33]"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <div className="flex items-center gap-2.5 border-l border-[#D8DCE3] pl-3 dark:border-[#2A2F36]">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#1D4ED8] text-xs font-semibold text-white">
                {(user?.name || 'U').charAt(0).toUpperCase()}
              </div>
              <div className="hidden text-right sm:block">
                <p className="text-xs font-semibold text-[#181B1F] dark:text-[#F3F4F6]">
                  {user?.name || 'Engineer'}
                </p>
                <p className="font-mono text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
                  {user?.email}
                </p>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
