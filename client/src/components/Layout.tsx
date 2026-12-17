import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api, clearSession } from '../api/axios';
import { cx } from '../lib/cx';
import type { CurrentUser, NotificationItem } from '../types';
import {
  BellIcon,
  CalendarIcon,
  CloseIcon,
  LogoIcon,
  LogoutIcon,
  MenuIcon,
  SeatIcon,
  SettingsIcon,
  ShieldIcon,
  StudioIcon,
  UsersIcon,
} from './ui/icons';

interface NavItem {
  path: string;
  label: string;
  icon: typeof CalendarIcon;
  roles: Array<CurrentUser['role']>;
}

/** Разделы меню с учётом роли (ТЗ, F-20). */
const NAV_ITEMS: NavItem[] = [
  { path: '/studio', label: 'Студия', icon: StudioIcon, roles: ['MASTER'] },
  { path: '/dashboard', label: 'Расписание', icon: CalendarIcon, roles: ['MASTER'] },
  { path: '/clients', label: 'Клиенты', icon: UsersIcon, roles: ['MASTER'] },
  { path: '/workspace', label: 'Коворкинг', icon: SeatIcon, roles: ['MASTER'] },
  { path: '/admin/workspace', label: 'Коворкинг', icon: ShieldIcon, roles: ['ADMIN'] },
  { path: '/profile', label: 'Профиль', icon: SettingsIcon, roles: ['MASTER', 'ADMIN', 'CLIENT'] },
];

export const Layout = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const [user, setUser] = useState<CurrentUser | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Роль нужна, чтобы показать только подходящие разделы
  useEffect(() => {
    if (!localStorage.getItem('accessToken')) return;

    api
      .get<CurrentUser>('/auth/me')
      .then((res) => setUser(res.data))
      .catch(() => setUser(null));
  }, []);

  // Напоминания подтягиваем при переходе между разделами
  useEffect(() => {
    if (!localStorage.getItem('accessToken')) return;

    api
      .get<NotificationItem[]>('/notifications')
      .then((res) => setNotifications(res.data))
      .catch(() => setNotifications([]));
  }, [location.pathname]);

  const visibleNav = NAV_ITEMS.filter((item) => !user || item.roles.includes(user.role));

  const goTo = (path: string) => {
    setSidebarOpen(false);
    setNotificationsOpen(false);
    navigate(path);
  };

  const handleLogout = () => {
    clearSession();
    navigate('/auth');
  };

  return (
    <div className="min-h-screen md:grid md:grid-cols-[17rem_1fr]">
      {/* Мобильная шапка */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-ink-800 bg-ink-950/80 px-4 py-3 backdrop-blur md:hidden">
        <div className="flex items-center gap-2.5">
          <LogoIcon className="size-8" />
          <span className="font-semibold tracking-tight">TattooFlow</span>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen((open) => !open)}
          aria-label={sidebarOpen ? 'Закрыть меню' : 'Открыть меню'}
          className="rounded-lg p-2 text-ink-300 transition-colors hover:bg-ink-800 hover:text-ink-100"
        >
          {sidebarOpen ? <CloseIcon className="size-5" /> : <MenuIcon className="size-5" />}
        </button>
      </header>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-ink-800 bg-ink-900/95 p-4 backdrop-blur transition-transform duration-200',
          'md:sticky md:top-0 md:z-0 md:h-screen md:w-auto md:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="mb-8 flex items-center gap-2.5 px-2 pt-1">
          <LogoIcon className="size-9" />
          <div>
            <p className="font-semibold leading-tight tracking-tight">TattooFlow</p>
            <p className="text-xs text-ink-400">тату-коворкинг</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {visibleNav.map(({ path, label, icon: Icon }) => {
            const active = location.pathname === path;

            return (
              <button
                key={path}
                type="button"
                onClick={() => goTo(path)}
                className={cx(
                  'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors',
                  active
                    ? 'bg-accent-500/10 font-medium text-accent-200 ring-1 ring-inset ring-accent-500/20'
                    : 'text-ink-300 hover:bg-ink-800 hover:text-ink-100',
                )}
              >
                <Icon className={cx('size-4', active ? 'text-accent-300' : 'text-ink-400')} />
                {label}
              </button>
            );
          })}
        </nav>

        {/* Уведомления */}
        <div className="relative mt-4">
          <button
            type="button"
            onClick={() => setNotificationsOpen((open) => !open)}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ink-300 transition-colors hover:bg-ink-800 hover:text-ink-100"
          >
            <BellIcon className="size-4 text-ink-400" />
            Уведомления
            {notifications.length > 0 && (
              <span className="ml-auto rounded-full bg-accent-500 px-2 py-0.5 text-xs font-semibold text-white">
                {notifications.length}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <div className="absolute bottom-full left-0 z-50 mb-2 w-full overflow-hidden rounded-xl border border-ink-700 bg-ink-850 shadow-2xl shadow-black/40 animate-fade-in">
              <p className="border-b border-ink-700/80 px-3 py-2 text-xs font-medium uppercase tracking-wide text-ink-400">
                Ближайшие 24 часа
              </p>
              {notifications.length === 0 ? (
                <p className="px-3 py-3 text-xs text-ink-400">
                  Пока нет записей на ближайшие сутки.
                </p>
              ) : (
                <ul className="max-h-56 divide-y divide-ink-700/60 overflow-y-auto">
                  {notifications.map((item) => (
                    <li key={item.id} className="px-3 py-2.5 text-xs leading-relaxed text-ink-200">
                      {item.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ink-400 transition-colors hover:bg-rose-500/10 hover:text-rose-300"
        >
          <LogoutIcon className="size-4" />
          Выйти
        </button>
      </aside>

      <main className="min-w-0">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8 md:py-10">
          <Outlet />
        </div>
      </main>
    </div>
  );
};