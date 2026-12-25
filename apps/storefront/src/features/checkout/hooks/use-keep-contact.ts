import { useEffect, useRef } from 'react';
import { toDelivery } from '@/features/delivery/utils/areas';
import type { Account } from '@/features/session/components/session-provider';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { ICheckoutDraft } from '../utils/checkout';

const TYPING_MS = 1000;
/** The digits of a phone number that is typed to the end. */
const PHONE = /^\d{9,12}$/;

const contactOf = ({ method, address, contact }: ICheckoutDraft) => {
  const typed = contact.phone.replaceAll(/\D/g, '');
  const place = method === 'COURIER_COD' ? toDelivery(address) : null;
  return {
    phone: PHONE.test(typed) ? typed : '',
    street: place?.street ?? '',
    ward: place?.communeName ?? '',
    district: place?.districtName ?? '',
    city: place?.provinceName ?? '',
  };
};

/**
 * Keeps the phone and the address of a checkout for an account that has none, also when no order follows. The server
 * never replaces what the account has.
 */
export const useKeepContact = ({ role, phone, address }: Account, draft: ICheckoutDraft): void => {
  const isComplete = role !== 'USER' || (Boolean(phone?.trim()) && Boolean(address?.trim()));
  const kept = useRef('');
  const contact = JSON.stringify(contactOf(draft));

  useEffect(() => {
    if (isComplete || contact === kept.current) return;
    const body = JSON.parse(contact) as ReturnType<typeof contactOf>;
    if (!body.phone && !body.street) return;
    const timer = setTimeout(() => {
      kept.current = contact;
      // The checkout works without it, and the order brings the same facts again.
      answerOf(visitorApi().POST('/api/v1/users/me/checkout-contact', { body })).catch(() => undefined);
    }, TYPING_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [isComplete, contact]);
};
