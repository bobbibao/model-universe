'use client';

import { useTranslations } from 'next-intl';
import { TextField } from '@/components/text-field';
import type { IContact } from '../utils/checkout';
import type { ContactErrors } from '../utils/shipping-errors';

export interface IContactFieldsProps {
  readonly nameLabel: string;
  readonly contact: IContact;
  readonly errors: ContactErrors;
  readonly onChange: (contact: IContact) => void;
}

/** Who gets the order. */
export const ContactFields = ({ nameLabel, contact, errors, onChange }: IContactFieldsProps) => {
  const t = useTranslations('checkout');
  const field = (key: keyof IContact) => ({
    ...{ name: key, value: contact[key] },
    error: errors[key] && t(`validation.${errors[key]}`),
    onChange: (event: { readonly target: { readonly value: string } }): void => {
      onChange({ ...contact, [key]: event.target.value });
    },
  });
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <TextField label={nameLabel} autoComplete="name" {...field('recipientName')} />
      <TextField label={t('phone')} type="tel" autoComplete="tel" {...field('phone')} />
    </div>
  );
};
