/**
 * NumericInput - A user-friendly numeric input component
 *
 * Features:
 * - type="text" with inputMode="numeric" for mobile keyboard
 * - Value is committed on Enter or blur (not on every keystroke)
 * - Invalid input reverts to previous value
 * - Optional min/max validation
 * - Optional normalization function (e.g., for angle wrapping)
 * - Optional nullable mode for optional values
 */

import React, { useState, useRef } from 'react';

interface NumericInputProps {
  /** Current value (null for empty/unset) */
  value: number | null;
  /** Callback when value is committed */
  onChange: (value: number | null) => void;
  /** Minimum value (optional) */
  min?: number;
  /** Maximum value (optional) */
  max?: number;
  /** Custom normalization function (e.g., angle wrapping) */
  normalize?: (value: number) => number;
  /** Additional CSS classes */
  className?: string;
  /** Suffix text (e.g., "°", "px") */
  suffix?: string;
  /** Placeholder text */
  placeholder?: string;
  /** Whether input is disabled */
  disabled?: boolean;
  /** Allow null/empty value (default: false - empty reverts to previous) */
  allowNull?: boolean;
  /** Title/tooltip text */
  title?: string;
}

export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onChange,
  min,
  max,
  normalize,
  className = '',
  suffix,
  placeholder,
  disabled = false,
  allowNull = false,
  title,
}) => {
  const [draft, setDraft] = useState<{ source: number | null; text: string } | null>(null);
  const cancelling = useRef(false);
  if (draft && !Object.is(draft.source, value)) setDraft(null);
  const inputValue = draft?.text ?? String(value ?? '');

  const commit = () => {
    setDraft(null);
    if (cancelling.current) return;
    const trimmed = inputValue.trim();

    // Handle empty input
    if (trimmed === '') {
      if (allowNull && value !== null) onChange(null);
      return;
    }

    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(trimmed)) return;

    let finalValue = parsed;

    // Apply normalization if provided
    if (normalize) {
      finalValue = normalize(finalValue);
    } else {
      // Apply min/max clamp if no custom normalize
      if (min !== undefined && finalValue < min) {
        finalValue = min;
      }
      if (max !== undefined && finalValue > max) {
        finalValue = max;
      }
    }

    // Only call onChange if value actually changed
    if (finalValue !== value) {
      onChange(finalValue);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    if (e.key === 'Enter' || e.key === 'Escape') {
      e.preventDefault();
      cancelling.current = e.key === 'Escape';
      // Blur owns the commit. React state still holds the draft during this event.
      e.currentTarget.blur();
      cancelling.current = false;
    }
  };

  return (
    <div className="flex items-center">
      <input
        type="text"
        inputMode="numeric"
        className={`px-1 py-0.5 text-xs text-center border border-office-border rounded focus:border-office-accent focus:outline-none ${
          disabled ? 'bg-gray-100 text-gray-400' : ''
        } ${className}`}
        value={inputValue}
        onChange={(e) => setDraft({ source: value, text: e.target.value })}
        onBlur={commit}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        disabled={disabled}
        title={title}
      />
      {suffix && (
        <span className="text-xs text-office-text-secondary ml-0.5">{suffix}</span>
      )}
    </div>
  );
};

export default NumericInput;
