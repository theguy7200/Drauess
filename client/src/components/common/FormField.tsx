import type {
  InputHTMLAttributes,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

export const FORM_FIELD_CLASSES =
  'w-full rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 caret-slate-900 ' +
  'outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/15 ' +
  'disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 ' +
  'dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400 dark:caret-slate-100 ' +
  'dark:focus:border-indigo-400 dark:focus:bg-slate-800 dark:focus:ring-indigo-400/20 ' +
  'dark:disabled:bg-slate-800/60 dark:disabled:text-slate-400';

export function Input({
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${FORM_FIELD_CLASSES} ${className}`} {...props} />;
}

export function Textarea({
  className = '',
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${FORM_FIELD_CLASSES} ${className}`} {...props} />;
}

export function Select({
  className = '',
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`${FORM_FIELD_CLASSES} ${className}`} {...props} />;
}
