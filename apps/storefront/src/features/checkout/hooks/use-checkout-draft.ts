'use client';

import { useCallback, useState } from 'react';
import type { Account } from '@/features/session/components/session-provider';
import type { ICheckoutDraft } from '../utils/checkout';

const keyOf = (customerId: number): string => `checkout-address:${String(customerId)}`;

const emptyDraft = ({ lastName, firstName, phone }: Account): ICheckoutDraft => ({
  contact: { recipientName: `${lastName} ${firstName}`.trim(), phone: phone ?? '' },
  ...{ note: '', address: {}, method: 'COURIER_COD', visit: { date: '', slot: '09-12' }, plan: 'deposit' },
});

/** What this tab kept of the form of the same customer. */
const readDraft = (account: Account): ICheckoutDraft => {
  const empty = emptyDraft(account);
  try {
    const kept = JSON.parse(sessionStorage.getItem(keyOf(account.id)) ?? '{}') as Partial<ICheckoutDraft>;
    return { ...empty, ...kept };
  } catch {
    return empty;
  }
};

export type ChangeDraft = (change: Partial<ICheckoutDraft>) => void;

/** The form of the checkout. It stays in this tab, so that a reload does not ask for the address again. */
export const useCheckoutDraft = (account: Account): readonly [ICheckoutDraft, ChangeDraft] => {
  const [draft, setDraft] = useState(() => readDraft(account));

  const change = useCallback<ChangeDraft>(
    (values) => {
      setDraft((current) => {
        const next = { ...current, ...values };
        try {
          sessionStorage.setItem(keyOf(account.id), JSON.stringify(next));
        } catch {
          // Without storage the form lives as long as the page.
        }
        return next;
      });
    },
    [account.id],
  );
  return [draft, change];
};
