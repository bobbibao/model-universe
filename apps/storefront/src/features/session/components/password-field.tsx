'use client';

import { useTranslations } from 'next-intl';
import { type InputHTMLAttributes, type Ref, useId, useState } from 'react';
import { fieldAttributes, FieldFrame, type IFieldTexts } from '@/components/text-field';

export interface IPasswordFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'>, Omit<IFieldTexts, 'hint'> {
  readonly ref?: Ref<HTMLInputElement>;
}

/** A password the person can read while typing. The page has to load the `signIn` texts. */
export const PasswordField = ({ label, error, id, ...input }: IPasswordFieldProps) => {
  const t = useTranslations('signIn');
  const ownId = useId();
  const fieldId = id ?? `${input.name ?? 'password'}-${ownId}`;
  const [isVisible, setIsVisible] = useState(false);
  const { className, ...attributes } = fieldAttributes(fieldId, { error });

  return (
    <FieldFrame fieldId={fieldId} className="" label={label} error={error} isRequired={input.required === true}>
      <div className="relative">
        <input
          {...input}
          {...attributes}
          type={isVisible ? 'text' : 'password'}
          className={`${className} !rounded-xl !pr-20 ${error ? '!border-danger' : ''}`}
        />
        <button
          type="button"
          onClick={() => {
            setIsVisible(!isVisible);
          }}
          aria-pressed={isVisible}
          aria-controls={fieldId}
          aria-label={t(isVisible ? 'hidePassword' : 'showPassword')}
          className="absolute inset-y-1 right-1 rounded-lg px-3 text-xs font-semibold text-body hover:bg-gray focus-visible:outline focus-visible:outline-brand-hover dark:text-store-muted dark:hover:bg-store-card"
        >
          {t(isVisible ? 'hide' : 'show')}
        </button>
      </div>
    </FieldFrame>
  );
};
