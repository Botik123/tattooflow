import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';
import { getBookingStatus } from '../../lib/bookingStatus';

interface BadgeProps {
  children: ReactNode;
  className?: string;
}

export const Badge = ({ children, className }: BadgeProps) => (
  <span
    className={cx(
      'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
      className,
    )}
  >
    {children}
  </span>
);

/** Бейдж статуса записи с цветной точкой. */
export const StatusBadge = ({ status }: { status: string }) => {
  const meta = getBookingStatus(status);

  return (
    <Badge className={meta.badge}>
      <span className={cx('size-1.5 rounded-full', meta.dot)} aria-hidden="true" />
      {meta.label}
    </Badge>
  );
};