import { useEffect, useRef } from 'react';
import type { Account } from '@/features/session/islands/session-provider.island';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { IWish } from './checkout';

const TYPING_MS = 1000;
/** The digits of a phone number that is typed to the end. */
const PHONE = /^\d{9,12}$/;

const contactOf = ({ method, address, visit }: IWish) => {
  const isPickup = method === 'DIRECT_MEETING';
  const typed = (isPickup ? visit.phone : (address?.shipping.phone ?? '')).replaceAll(/\D/g, '');
  const place = isPickup ? undefined : address?.shipping;
  return {
    phone: PHONE.test(typed) ? typed : '',
    street: place?.address ?? '',
    ward: place?.ward ?? '',
    district: place?.district ?? '',
    city: place?.city ?? '',
  };
};

/**
 * Keeps the phone and the address of a checkout for an account that has none, also when no order follows. The server
 * never replaces what the account has.
 */
export const useKeepContact = ({ role, phone, address }: Account, wish: IWish): void => {
  const isComplete = role !== 'USER' || (Boolean(phone?.trim()) && Boolean(address?.trim()));
  const kept = useRef('');
  const contact = JSON.stringify(contactOf(wish));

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
