/** An address in the areas the courier knows, with its codes. */
export interface IDeliveryAddress {
  readonly provinceCode: string;
  readonly provinceName: string;
  /** Empty in an address of two levels. */
  readonly districtCode: string;
  readonly districtName: string;
  readonly communeCode: string;
  readonly communeName: string;
  readonly street: string;
  readonly latitude: number | null;
  readonly longitude: number | null;
}

/** Who receives a parcel and where, as text. */
export interface IRecipient {
  readonly recipientName: string;
  readonly phone: string;
  readonly address: string;
  readonly ward: string | null;
  readonly district: string | null;
  readonly city: string;
}

/** Province and ward without a district, as Vietnam has them since July 2025; the courier codes them "P29C0120". */
export const isTwoLevelAddress = ({ communeCode }: Pick<IDeliveryAddress, 'communeCode'>): boolean =>
  /^P\d+C\d+$/i.test(communeCode);

export const formatDeliveryAddress = ({
  street,
  communeName,
  districtName,
  provinceName,
}: Pick<IDeliveryAddress, 'street' | 'communeName' | 'districtName' | 'provinceName'>): string =>
  [street, communeName, districtName, provinceName].filter((part) => part !== '').join(', ');

const plainText = (text: string | null): string =>
  (text ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[.,;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** One number, whether it starts with +84, 84 or 0. */
const plainPhone = (phone: string): string => {
  const digits = phone.replace(/\D/g, '');
  return digits.startsWith('84') && digits.length >= 11 ? `0${digits.slice(2)}` : digits;
};

/** Equal for the same person at the same place, however the address was written. */
export const savedAddressKey = (recipient: IRecipient, delivery: IDeliveryAddress | null): string =>
  JSON.stringify([
    plainText(recipient.recipientName),
    plainPhone(recipient.phone),
    delivery?.communeCode ?? [recipient.ward, recipient.district, recipient.city].map(plainText).join('|'),
    plainText(delivery?.street ?? recipient.address),
  ]);
