import type { IContact } from './checkout';

const PHONE = /^\+?[\d\s.-]{8,15}$/;

/** What is wrong with a field of the contact: a text of `checkout.validation`. */
export type ContactErrors = Partial<Record<keyof IContact, 'recipientRequired' | 'phoneInvalid'>>;

export const contactErrors = ({ recipientName, phone }: IContact): ContactErrors => ({
  ...(!recipientName.trim() && { recipientName: 'recipientRequired' }),
  ...(!PHONE.test(phone.trim()) && { phone: 'phoneInvalid' }),
});
