import { useRef, useState } from 'react';
import type { PartErrors } from '../utils/part-draft';
import { refusedFieldsOf } from '../utils/part-problems';

/** The errors a form of a part shows: its own from the first save on, and those the api found in the last one. */
export const usePartErrors = (own: PartErrors) => {
  const summary = useRef<HTMLDivElement>(null);
  const [isChecked, setIsChecked] = useState(false);
  const [refused, setRefused] = useState<PartErrors>({});
  /** The last refusal named its fields, so its general text says nothing more. */
  const [isNamed, setIsNamed] = useState(false);

  /** Once it is drawn: the button that was pressed can be far below it. */
  const showSummary = (): void => {
    requestAnimationFrame(() => {
      summary.current?.scrollIntoView({ block: 'start' });
      summary.current?.focus({ preventScroll: true });
    });
  };

  return {
    summary,
    /** Why the save failed, unless the fields say it. */
    general: (problem: string | undefined): string | undefined => (isNamed ? undefined : problem),
    shown: isChecked ? { ...refused, ...own } : refused,
    /** Whether the form may be sent; otherwise it says what is wrong. */
    check: (): boolean => {
      setIsChecked(true);
      if (Object.keys(own).length === 0) return true;
      showSummary();
      return false;
    },
    /** Sends the form, and finds the fields the api refused. */
    send: async (action: () => Promise<void>): Promise<void> => {
      setRefused({});
      setIsNamed(false);
      try {
        await action();
      } catch (error) {
        const fields = refusedFieldsOf(error);
        setRefused(fields);
        setIsNamed(Object.keys(fields).length > 0);
        showSummary();
        throw error;
      }
    },
    /** What the api said of a field no longer holds once the field changed. */
    forget: (fields: readonly string[]): void => {
      setRefused((current) => Object.fromEntries(Object.entries(current).filter(([field]) => !fields.includes(field))));
    },
    reset: (): void => {
      setIsChecked(false);
      setRefused({});
    },
  };
};
