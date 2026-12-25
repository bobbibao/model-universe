'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useToast } from '@/components/toast';
import { Notice } from '@/features/session/components/notice';
import { TextField } from '@/features/session/components/text-field';
import { HOME_ADDRESS_MIN, PHONE_PATTERN } from '@/features/session/fields';
import { useSession, type Account } from '@/features/session/islands/session-provider.island';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { useAccountProblem } from '../use-account-problem';
import { useAccount } from './account-gate.island';

const EDITABLE_FIELDS = ['lastName', 'firstName', 'phone', 'address'] as const;
type ProfileValues = Readonly<Record<(typeof EDITABLE_FIELDS)[number], string>>;

const valuesOf = ({ lastName, firstName, phone, address }: Account): ProfileValues => ({
  lastName,
  firstName,
  phone: phone ?? '',
  address: address ?? '',
});

export interface IProfileFormIslandProps {
  /** Changes the customer asked for and still has to save. */
  readonly proposed?: Partial<ProfileValues> | undefined;
  readonly onClose: () => void;
  readonly onSaved?: (() => void) | undefined;
}

export const ProfileFormIsland = ({ proposed, onClose, onSaved }: IProfileFormIslandProps) => {
  const t = useTranslations('account');
  const account = useAccount();
  const { setAccount } = useSession();
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [problem, setProblem] = useState<string>();
  const saved = valuesOf(account);

  const schema = useMemo(() => {
    const phone = z.string().trim().regex(PHONE_PATTERN, t('phoneInvalid'));
    const address = z
      .string()
      .trim()
      .min(HOME_ADDRESS_MIN, t('addressShort', { min: HOME_ADDRESS_MIN }));
    // An account of Google starts without a phone and an address: they may stay empty, but not become empty.
    return z.object({
      lastName: z.string().trim().min(1, t('lastNameMissing')),
      firstName: z.string().trim().min(1, t('firstNameMissing')),
      phone: saved.phone === '' ? phone.or(z.literal('')) : phone,
      address: saved.address === '' ? address.or(z.literal('')) : address,
    });
  }, [t, saved.phone, saved.address]);
  const { control, handleSubmit, formState } = useForm<ProfileValues>({
    resolver: zodResolver(schema),
    defaultValues: { ...saved, ...proposed },
  });

  const save = async (values: ProfileValues): Promise<void> => {
    const changes = Object.fromEntries(
      EDITABLE_FIELDS.filter((field) => values[field] !== saved[field]).map((field) => [field, values[field]]),
    ) as Partial<ProfileValues>;
    if (Object.keys(changes).length === 0) {
      onClose();
      return;
    }
    setProblem(undefined);
    try {
      const { user } = await answerOf(visitorApi().PUT('/api/v1/users/me', { body: changes }));
      setAccount(user);
      notify({ tone: 'success', title: t('saved') });
      onSaved?.();
      onClose();
    } catch (error) {
      setProblem(problemText(error));
    }
  };

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        void handleSubmit(save)(event);
      }}
    >
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <TextField control={control} name="lastName" label={t('lastName')} autoComplete="family-name" required />
        <TextField control={control} name="firstName" label={t('firstName')} autoComplete="given-name" required />
      </div>
      <TextField control={control} name="phone" label={t('phone')} type="tel" autoComplete="tel" />
      <TextField control={control} name="address" label={t('address')} autoComplete="street-address" />
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
      <div className="flex justify-end gap-3">
        <button type="button" className="mu-button-secondary" onClick={onClose}>
          {t('cancel')}
        </button>
        <button type="submit" className="mu-button" disabled={formState.isSubmitting}>
          {t('save')}
        </button>
      </div>
    </form>
  );
};
