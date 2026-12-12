import type { HTMLAttributes } from 'react';
import { cx } from '../../lib/cx';

/** Базовая карточка: тёмная поверхность с тонкой рамкой. */
export const Card = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cx('card-surface p-5', className)} {...props} />
);