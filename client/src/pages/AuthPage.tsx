import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, setSession } from '../api/axios';
import { getErrorMessage } from '../lib/apiError';
import { Button } from '../components/ui/Button';
import { Field, LabeledInput, Select } from '../components/ui/Field';
import { LogoIcon, CalendarIcon, SeatIcon, WalletIcon } from '../components/ui/icons';

const FEATURES = [
  { icon: CalendarIcon, text: 'Расписание дня, недели и месяца без накладок' },
  { icon: SeatIcon, text: 'Сетка кресел коворкинга и брони по времени' },
  { icon: WalletIcon, text: 'Депозиты, статусы записей и база клиентов' },
];

const CURRENT_YEAR = new Date().getFullYear();

export const AuthPage = () => {
  const navigate = useNavigate();

  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('CLIENT');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const endpoint = isLogin ? '/auth/login' : '/auth/register';
      const payload = isLogin ? { email, password } : { email, password, role };

      const response = await api.post(endpoint, payload);
      setSession(response.data);

      // Администратор попадает в свой раздел коворкинга, мастер — в расписание
      const userRole = response.data?.user?.role;
      navigate(userRole === 'ADMIN' ? '/admin/workspace' : '/dashboard');
    } catch (err) {
      setError(getErrorMessage(err, 'Не удалось выполнить вход'));
    } finally {
      setLoading(false);
    }
  };

  const switchMode = () => {
    setIsLogin((value) => !value);
    setError('');
  };

  return (
    <div className="flex min-h-screen">
      {/* Презентационная панель */}
      <aside className="relative hidden w-1/2 flex-col justify-between overflow-hidden border-r border-ink-800 bg-ink-900/60 p-12 lg:flex">
        <div
          className="pointer-events-none absolute -left-24 top-1/3 size-[28rem] rounded-full bg-accent-600/20 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative flex items-center gap-3">
          <LogoIcon className="size-10" />
          <div>
            <p className="text-lg font-semibold tracking-tight">TattooFlow</p>
            <p className="text-xs text-ink-400">система управления тату-коворкингом</p>
          </div>
        </div>

        <div className="relative max-w-md">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight text-ink-100">
            Студия под контролем —<br />
            от первой заявки до депозита
          </h1>
          <ul className="mt-8 space-y-4">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-sm text-ink-300">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-ink-800 text-accent-300 ring-1 ring-inset ring-ink-700">
                  <Icon className="size-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-ink-500">
          © {CURRENT_YEAR} TattooFlow. Учебный проект.
        </p>
      </aside>

      {/* Форма */}
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <LogoIcon className="size-9" />
            <span className="text-lg font-semibold tracking-tight">TattooFlow</span>
          </div>

          <h2 className="text-2xl font-semibold tracking-tight">
            {isLogin ? 'Вход в систему' : 'Создание аккаунта'}
          </h2>
          <p className="mt-1 text-sm text-ink-400">
            {isLogin
              ? 'Введите данные, чтобы открыть расписание.'
              : 'Выберите роль — от неё зависит набор разделов.'}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-sm text-rose-200"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <LabeledInput
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="master@studio.ru"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />

            <LabeledInput
              label="Пароль"
              type="password"
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              placeholder="Минимум 6 символов"
              minLength={6}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />

            {!isLogin && (
              <Field label="Роль">
                <Select value={role} onChange={(event) => setRole(event.target.value)}>
                  <option value="CLIENT">Клиент</option>
                  <option value="MASTER">Мастер</option>
                  <option value="ADMIN">Администратор коворкинга</option>
                </Select>
              </Field>
            )}

            <Button type="submit" size="lg" loading={loading} className="w-full">
              {isLogin ? 'Войти' : 'Зарегистрироваться'}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-ink-400">
            {isLogin ? 'Нет аккаунта?' : 'Уже есть аккаунт?'}{' '}
            <button
              type="button"
              onClick={switchMode}
              className="font-medium text-accent-300 transition-colors hover:text-accent-200"
            >
              {isLogin ? 'Создать' : 'Войти'}
            </button>
          </p>
        </div>
      </main>
    </div>
  );
};