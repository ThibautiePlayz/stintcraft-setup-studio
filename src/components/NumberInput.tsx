import { Minus, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';

function editableText(value: number, precision: number): string {
  const fixed = value.toFixed(precision);
  return Object.is(Number(fixed), -0) ? (0).toFixed(precision) : fixed;
}

function useDraftNumber(
  value: number,
  precision: number,
  min: number,
  max: number,
  onCommit: (value: number) => void,
) {
  const [draft, setDraft] = useState(() => editableText(value, precision));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(editableText(value, precision));
  }, [value, precision, focused]);

  const commit = () => {
    const normalized = draft.trim().replace(',', '.');
    const parsed = Number(normalized);
    if (normalized !== '' && Number.isFinite(parsed)) {
      const clamped = Math.min(max, Math.max(min, parsed));
      onCommit(Number(clamped.toFixed(precision)));
    } else {
      setDraft(editableText(value, precision));
    }
    setFocused(false);
  };

  return {
    draft,
    setDraft,
    focused,
    setFocused,
    commit,
    reset: () => setDraft(editableText(value, precision)),
  };
}

export function StepperInput({
  value,
  min,
  max,
  step,
  precision,
  unit,
  ariaLabel,
  onChange,
  disabled = false,
  size = 'md',
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  precision: number;
  unit?: string;
  ariaLabel: string;
  onChange: (value: number) => void;
  disabled?: boolean;
  size?: 'sm' | 'md';
}) {
  const draft = useDraftNumber(value, precision, min, max, onChange);

  const nudge = (direction: 1 | -1) => {
    const next = Math.min(max, Math.max(min, value + direction * step));
    const rounded = Number(next.toFixed(precision));
    onChange(Object.is(rounded, -0) ? 0 : rounded);
  };

  return (
    <div className={`stepper stepper-${size} ${disabled ? 'is-disabled' : ''}`}>
      <button
        type="button"
        className="stepper-btn"
        onClick={() => nudge(-1)}
        disabled={disabled || value <= min + 1e-9}
        aria-label={`Decrease ${ariaLabel}`}
      >
        <Minus size={14} />
      </button>
      <div className="stepper-field">
        <input
          className="stepper-input"
          value={draft.draft}
          inputMode="decimal"
          aria-label={ariaLabel}
          disabled={disabled}
          onFocus={(event) => {
            draft.setFocused(true);
            event.currentTarget.select();
          }}
          onChange={(event) => draft.setDraft(event.target.value)}
          onBlur={draft.commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.currentTarget.blur();
            } else if (event.key === 'Escape') {
              draft.reset();
              draft.setFocused(false);
              event.currentTarget.blur();
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              nudge(1);
            } else if (event.key === 'ArrowDown') {
              event.preventDefault();
              nudge(-1);
            }
          }}
        />
        {unit && <span className="stepper-unit">{unit}</span>}
      </div>
      <button
        type="button"
        className="stepper-btn"
        onClick={() => nudge(1)}
        disabled={disabled || value >= max - 1e-9}
        aria-label={`Increase ${ariaLabel}`}
      >
        <Plus size={14} />
      </button>
    </div>
  );
}

export function BareNumberInput({
  value,
  precision = 0,
  min = -1e12,
  max = 1e12,
  ariaLabel,
  onCommit,
  className = '',
  placeholder,
  disabled = false,
}: {
  value: number;
  precision?: number;
  min?: number;
  max?: number;
  ariaLabel: string;
  onCommit: (value: number) => void;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  const draft = useDraftNumber(value, precision, min, max, onCommit);

  return (
    <input
      className={`bare-number ${className}`}
      value={draft.draft}
      inputMode="decimal"
      aria-label={ariaLabel}
      placeholder={placeholder}
      disabled={disabled}
      onFocus={(event) => {
        draft.setFocused(true);
        event.currentTarget.select();
      }}
      onChange={(event) => draft.setDraft(event.target.value)}
      onBlur={draft.commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') {
          draft.reset();
          draft.setFocused(false);
          event.currentTarget.blur();
        }
      }}
    />
  );
}

/** Free-form numeric input that accepts empty values (used for tyre temperatures). */
export function OptionalNumberInput({
  value,
  onCommit,
  ariaLabel,
  placeholder = '—',
  className = '',
}: {
  value: number | null;
  onCommit: (value: number | null) => void;
  ariaLabel: string;
  placeholder?: string;
  className?: string;
}) {
  const format = (input: number | null) => (input === null ? '' : String(Math.round(input * 10) / 10));
  const [draft, setDraft] = useState(() => format(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(format(value));
  }, [value, focused]);

  const commit = () => {
    const normalized = draft.trim().replace(',', '.');
    if (normalized === '') {
      onCommit(null);
    } else {
      const parsed = Number(normalized);
      if (Number.isFinite(parsed) && parsed >= -50 && parsed <= 1200) onCommit(parsed);
      else setDraft(format(value));
    }
    setFocused(false);
  };

  return (
    <input
      className={`bare-number optional-number ${className}`}
      value={draft}
      inputMode="decimal"
      aria-label={ariaLabel}
      placeholder={placeholder}
      onFocus={(event) => {
        setFocused(true);
        event.currentTarget.select();
      }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') {
          setDraft(format(value));
          setFocused(false);
          event.currentTarget.blur();
        }
      }}
    />
  );
}
