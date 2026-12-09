'use client';

import { forwardRef, InputHTMLAttributes } from 'react';
import { CalendarDays, Clock } from 'lucide-react';
import { ClearButton } from './ClearButton';

interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> {
  showClear?: boolean;
  onClear?: () => void;
  error?: string;
  className?: string;
}

/** Field types that open the browser's date or time picker; they get a calendar or clock icon. */
const PICKER_TYPES = new Set(['date', 'datetime-local', 'month', 'week', 'time']);

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { showClear, onClear, value, disabled, error, className = '', type, ...props },
  ref
) {
  const hasError = !!error;
  const borderClass = hasError
    ? 'border-red-500 focus:border-red-500'
    : 'border-black';
  const picker = typeof type === 'string' && PICKER_TYPES.has(type);
  const PickerIcon = type === 'time' ? Clock : CalendarDays;

  return (
    <div className="relative">
      <input
        ref={ref}
        {...props}
        type={type}
        value={value}
        disabled={disabled}
        className={`w-full p-2 ${showClear ? 'pr-8' : ''} ${picker ? 'hub-picker-field relative pr-10' : ''} border-2 rounded-lg bg-white text-black placeholder:text-gray-500 focus:outline-none transition-all ${borderClass} ${className}`}
      />
      {picker ? (
        <PickerIcon
          aria-hidden
          className={`hub-picker-icon pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 ${disabled ? 'text-gray-400' : 'text-red-500'}`}
        />
      ) : null}
      {showClear && value && onClear && (
        <ClearButton onClick={onClear} disabled={disabled} />
      )}
    </div>
  );
});
