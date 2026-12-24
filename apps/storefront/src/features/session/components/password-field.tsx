'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { FieldValues } from 'react-hook-form';
import { TextField, type ITextFieldProps } from './text-field';

type PasswordFieldProps<TValues extends FieldValues> = Omit<ITextFieldProps<TValues>, 'type' | 'trailingAddon'>;

/** A password the person can read while typing. The page has to load the `signIn` texts. */
export const PasswordField = <TValues extends FieldValues>(props: PasswordFieldProps<TValues>) => {
  const t = useTranslations('signIn');
  const [isVisible, setIsVisible] = useState(false);

  return (
    <TextField
      {...props}
      type={isVisible ? 'text' : 'password'}
      className="pr-16"
      trailingAddon={
        <button
          type="button"
          onClick={() => {
            setIsVisible(!isVisible);
          }}
          aria-pressed={isVisible}
          aria-label={t(isVisible ? 'hidePassword' : 'showPassword')}
          className="-mr-2 inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-control px-2 text-xs font-semibold text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
        >
          {t(isVisible ? 'hide' : 'show')}
        </button>
      }
    />
  );
};
