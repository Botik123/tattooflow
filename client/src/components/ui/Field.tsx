import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { useId } from 'react';
import { cx } from '../../lib/cx';

const CONTROL =
  'w-full rounded-xl border border-ink-600 bg-ink-900/70 px-3 py-2 text-sm text-ink-100 ' +
  'placeholder:text-ink-400 transition-colors hover:border-ink-500 ' +
  'focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/25 ' +
  'disabled:cursor-not-allowed disabled:opacity-60';

interface FieldProps {
  label: string;
  hint?: string;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}

/** Обёртка «подпись + поле» с едиными отступами. */
export const Field = ({ label, hint, htmlFor, children, className }: FieldProps) => (
  <label className={cx('flex flex-col gap-1.5', className)} htmlFor={htmlFor}>
    <span className="text-xs font-medium uppercase tracking-wide text-ink-400">{label}</span>
    {children}
    {hint && <span className="text-xs text-ink-400">{hint}</span>}
  </label>
);

export const Input = ({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) => (
  <input className={cx(CONTROL, className)} {...props} />
);

export const Textarea = ({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea className={cx(CONTROL, 'min-h-24 resize-y', className)} {...props} />
);

export const Select = ({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select className={cx(CONTROL, 'appearance-none pr-8', className)} {...props} />
);

/**
 * Поле формы с автоматической связкой label <-> control.
 * Используется для простых случаев: <LabeledInput label="Email" ... />.
 */
type LabeledInputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
};

export const LabeledInput = ({ label, hint, id, className, ...props }: LabeledInputProps) => {
  const autoId = useId();
  const inputId = id ?? autoId;

  return (
    <Field label={label} hint={hint} htmlFor={inputId} className={className}>
      <Input id={inputId} {...props} />
    </Field>
  );
};