import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api } from '../api/axios';
import { getErrorMessage } from '../lib/apiError';
import type { CurrentUser, MasterProfile } from '../types';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Field, Input, Textarea } from '../components/ui/Field';
import { PageHeader } from '../components/ui/PageHeader';
import { Spinner } from '../components/ui/Spinner';
import { CheckIcon, SparkIcon } from '../components/ui/icons';

interface MeResponse extends CurrentUser {
  master: MasterProfile | null;
}

const ROLE_LABELS: Record<CurrentUser['role'], string> = {
  MASTER: 'Мастер',
  CLIENT: 'Клиент',
  ADMIN: 'Администратор',
};

const emptyForm = {
  bio: '',
  portfolio: '',
  instagram: '',
  telegram: '',
};

export const Profile = () => {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [formData, setFormData] = useState({ ...emptyForm });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api
      .get<MeResponse>('/auth/me')
      .then((res) => {
        setMe(res.data);

        const master = res.data.master;
        if (master) {
          setFormData({
            bio: master.bio ?? '',
            portfolio: (master.portfolio ?? []).join('\n'),
            instagram: master.socials?.instagram ?? '',
            telegram: master.socials?.telegram ?? '',
          });
        }
      })
      .catch((err) => setError(getErrorMessage(err, 'Не удалось загрузить профиль')))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSaved(false);

    try {
      await api.put('/master', {
        bio: formData.bio,
        portfolio: formData.portfolio
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
        socials: {
          instagram: formData.instagram,
          telegram: formData.telegram,
        },
      });
      setSaved(true);
    } catch (err) {
      setError(getErrorMessage(err, 'Не удалось сохранить профиль'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-400">
        <Spinner className="size-4" />
        Загрузка профиля…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Профиль"
        description="Публичные данные мастера и контакты для клиентов."
      />

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {saved && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200"
        >
          <CheckIcon className="size-4" />
          Профиль сохранён
        </div>
      )}

      <Card className="max-w-2xl space-y-5">
        <div className="flex items-center gap-3 border-b border-ink-700/70 pb-5">
          <span className="flex size-11 items-center justify-center rounded-full bg-accent-500/15 text-accent-200 ring-1 ring-inset ring-accent-500/25">
            <SparkIcon className="size-5" />
          </span>
          <div>
            <p className="font-medium text-ink-100">{me?.email}</p>
            <p className="text-xs text-ink-400">
              Роль: {me ? ROLE_LABELS[me.role] : '—'}
            </p>
          </div>
        </div>

        {!me?.master ? (
          <p className="text-sm text-ink-400">
            Профиль мастера доступен только пользователям с ролью «Мастер».
          </p>
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            <Field label="О себе" hint="Стиль, опыт, особенности работы">
              <Textarea
                rows={4}
                value={formData.bio}
                onChange={(event) => setFormData({ ...formData, bio: event.target.value })}
                placeholder="Например: работаю в стиле неотрадишн, 6 лет практики…"
              />
            </Field>

            <Field label="Портфолио" hint="По одной ссылке на строку">
              <Textarea
                rows={3}
                value={formData.portfolio}
                onChange={(event) =>
                  setFormData({ ...formData, portfolio: event.target.value })
                }
                placeholder={'https://…/work-1.jpg\nhttps://…/work-2.jpg'}
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Instagram">
                <Input
                  value={formData.instagram}
                  onChange={(event) =>
                    setFormData({ ...formData, instagram: event.target.value })
                  }
                  placeholder="@username"
                />
              </Field>
              <Field label="Telegram">
                <Input
                  value={formData.telegram}
                  onChange={(event) =>
                    setFormData({ ...formData, telegram: event.target.value })
                  }
                  placeholder="@username"
                />
              </Field>
            </div>

            <div className="flex justify-end pt-1">
              <Button type="submit" loading={saving}>
                Сохранить профиль
              </Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
};