const MIN_PHONE_DIGITS = 9;
const MAX_TYPED_PHONE_DIGITS = 11;
const MIN_STREET_LENGTH = 4;
const MAX_ADDRESS_PART_LENGTH = 200;

type Text = string | null | undefined;

/** What an order or a checkout tells about a customer. */
export interface IContact {
  readonly phone?: string;
  readonly address?: string;
}

/** What a customer has typed at checkout so far. */
export interface ICheckoutContact {
  readonly phone?: Text;
  readonly street?: Text;
  readonly ward?: Text;
  readonly district?: Text;
  readonly city?: Text;
}

export interface IOrderContact {
  readonly phone: Text;
  readonly address: Text;
  readonly ward: Text;
  readonly district: Text;
  readonly city: Text;
  /** The customer receives goods at this address; an order for a showroom meeting carries the showroom's. */
  readonly isDeliveryAddress: boolean;
}

/** Digits only, with +84 written as a leading 0. */
export const normalizePhone = (phone: Text): string => {
  const digits = (phone ?? '').replace(/\D/g, '');
  return digits.startsWith('84') && digits.length === 11 ? `0${digits.slice(2)}` : digits;
};

const joinAddress = (parts: readonly Text[]): string =>
  parts
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ');

/** Half-typed values are left out. */
export const contactFromCheckout = ({ phone, street, ward, district, city }: ICheckoutContact): IContact => {
  const digits = normalizePhone(phone);
  const hasPhone = digits.length >= MIN_PHONE_DIGITS && digits.length <= MAX_TYPED_PHONE_DIGITS;
  const hasAddress = (street ?? '').trim().length >= MIN_STREET_LENGTH && Boolean(city);
  const parts = [street, ward, district, city].map((part) => part?.slice(0, MAX_ADDRESS_PART_LENGTH));
  return { ...(hasPhone && { phone: digits }), ...(hasAddress && { address: joinAddress(parts) }) };
};

export const contactFromOrder = (order: IOrderContact): IContact => {
  const digits = normalizePhone(order.phone);
  const address = order.isDeliveryAddress ? joinAddress([order.address, order.ward, order.district, order.city]) : '';
  return { ...(digits.length >= MIN_PHONE_DIGITS && { phone: digits }), ...(address && { address }) };
};
