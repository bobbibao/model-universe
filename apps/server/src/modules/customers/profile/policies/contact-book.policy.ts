import { contactFromOrder, type IOrderContact } from '../../identity/index.js';

export const CONTACT_SOURCES = ['profile', 'order', 'address_book', 'hold', 'contact'] as const;
type ContactSource = (typeof CONTACT_SOURCES)[number];

/** One place where the shop saw a phone number or an address of a customer. */
export interface ISeenContact extends Partial<Omit<IOrderContact, 'isDeliveryAddress'>> {
  readonly source: ContactSource;
  readonly at: Date;
  readonly name?: string;
  /** `false`: the address is not where the customer receives goods. */
  readonly isDeliveryAddress?: boolean;
}

interface ISeen {
  readonly value: string;
  readonly sources: ContactSource[];
  readonly uses: number;
  readonly lastAt: Date;
}
export interface IContactBook {
  readonly phones: readonly (ISeen & { readonly names: string[] })[];
  readonly addresses: readonly ISeen[];
}

const MAX_NAMES = 3;

const group = (seen: readonly (ISeenContact & { readonly value: string | undefined })[]) => {
  const groups = new Map<string, { readonly value: string; readonly all: ISeenContact[] }>();
  for (const contact of seen) {
    if (!contact.value) continue;
    // However it was capitalised.
    const key = contact.value.toLowerCase();
    const known = groups.get(key);
    if (known) known.all.push(contact);
    else groups.set(key, { value: contact.value, all: [contact] });
  }
  return [...groups.values()]
    .map(({ value, all }) => ({
      value,
      sources: [...new Set(all.map(({ source }) => source))],
      uses: all.length,
      lastAt: new Date(Math.max(...all.map(({ at }) => at.getTime()))),
      names: [...new Set(all.map(({ name = '' }) => name.trim()).filter((name) => name !== ''))].slice(0, MAX_NAMES),
    }))
    .toSorted((a, b) => b.uses - a.uses || b.lastAt.getTime() - a.lastAt.getTime());
};

/** Every phone number and address of a customer once, the most used first. */
export const contactBook = (seen: readonly ISeenContact[]): IContactBook => {
  const contacts = seen.map((contact) => {
    const { phone, address, ward, district, city, isDeliveryAddress = true } = contact;
    return { contact, known: contactFromOrder({ phone, address, ward, district, city, isDeliveryAddress }) };
  });
  return {
    phones: group(contacts.map(({ contact, known }) => ({ ...contact, value: known.phone }))),
    addresses: group(contacts.map(({ contact, known }) => ({ ...contact, value: known.address }))).map(
      ({ value, sources, uses, lastAt }) => ({ value, sources, uses, lastAt }),
    ),
  };
};
