import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { STUDIO_UI as S } from "../../constants/studioTheme.js";
import { studioControlClassName } from "../../lib/studioTheme.js";
import { cn } from "../../lib/utils.js";

type Deferred = { deferred?: boolean };

const useDeferredField = <E extends HTMLInputElement | HTMLTextAreaElement>(
  deferred: boolean | undefined,
  value: unknown,
  onChange?: (event: ChangeEvent<E>) => void,
  onBlur?: (event: FocusEvent<E>) => void,
) => {
  const [local, setLocal] = useState(value);
  const pending = useRef<ChangeEvent<E> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(onChange);
  latest.current = onChange;

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const event = pending.current;
    pending.current = null;
    if (event) latest.current?.(event);
  }, []);

  useEffect(() => {
    if (!pending.current) setLocal(value);
  }, [value]);

  useEffect(() => flush, [flush]);

  if (!deferred) return { value, onChange, onBlur };
  return {
    value: local as typeof value,
    onChange: (event: ChangeEvent<E>) => {
      setLocal(event.target.value);
      pending.current = event;
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, S.DEFER_MS);
    },
    onBlur: (event: FocusEvent<E>) => {
      flush();
      onBlur?.(event);
    },
  };
};

// Single-line input standardized at 40px including border.
export const StudioInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & Deferred>(
  ({ className, deferred, value, onChange, onBlur, ...props }, ref) => {
    const field = useDeferredField<HTMLInputElement>(deferred, value, onChange, onBlur);
    return (
      <input
        {...props}
        value={field.value as InputHTMLAttributes<HTMLInputElement>["value"]}
        onChange={field.onChange}
        onBlur={field.onBlur}
        ref={ref}
        className={studioControlClassName(cn(S.INPUT, "box-border h-10 px-3.5 text-xs", className))}
      />
    );
  },
);

// Single-line select standardized at 40px including border.
export const StudioSelect = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => (
    <select {...props} ref={ref} className={studioControlClassName(cn(S.SELECT, "box-border h-10 px-3.5 text-xs", className))} />
  ),
);

export const StudioTextarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & Deferred>(
  ({ className, deferred, value, onChange, onBlur, ...props }, ref) => {
    const field = useDeferredField<HTMLTextAreaElement>(deferred, value, onChange, onBlur);
    return (
      <textarea
        {...props}
        value={field.value as TextareaHTMLAttributes<HTMLTextAreaElement>["value"]}
        onChange={field.onChange}
        onBlur={field.onBlur}
        ref={ref}
        className={studioControlClassName(cn(S.TEXTAREA, "box-border px-3.5 py-2.5 text-xs", className))}
      />
    );
  },
);

export const Input = StudioInput;
export const Select = StudioSelect;
export const Textarea = StudioTextarea;
