import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export const EmptyState = ({ icon, title, description, action, className }: EmptyStateProps) => (
  <div
    className={cx(
      'flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-ink-700 px-6 py-12 text-center',
      className,
    )}
  >
    {icon && (
      <div className="flex size-11 items-center justify-center rounded-xl bg-ink-800 text-ink-400">
        {icon}
      </div>
    )}
    <div>
      <p className="text-sm font-medium text-ink-200">{title}</p>
      {description && <p className="mt-1 text-sm text-ink-400">{description}</p>}
    </div>
    {action}
  </div>
);