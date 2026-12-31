import type { IAddressDraft } from '@mu/ui';
import type { IContact } from '@/features/checkout/utils/checkout';
import { readAccountDraft, removeAccountDraft, writeAccountDraft } from '@/lib/utils/account-draft';

export interface IAddressFormDraft {
  /** `null` when adding a new address; the address id when editing an existing one. */
  readonly addressId: number | null;
  readonly label: string;
  readonly contact: IContact;
  readonly note: string;
  readonly place: IAddressDraft;
}

const DRAFT_SCOPE = 'address-book';
export const ADDRESS_KEY_SCOPE = 'address-book-key';

const isRecord = (raw: unknown): raw is Record<string, unknown> =>
  typeof raw === 'object' && raw !== null && !Array.isArray(raw);

const optionalString = (raw: unknown): string | undefined => (typeof raw === 'string' ? raw : undefined);
const optionalCoord = (raw: unknown): number | null | undefined =>
  raw === null || typeof raw === 'number' ? raw : undefined;

const parsePlace = (raw: unknown): IAddressDraft | undefined => {
  if (!isRecord(raw)) return undefined;
  const provinceCode = optionalString(raw.provinceCode);
  const provinceName = optionalString(raw.provinceName);
  const districtCode = optionalString(raw.districtCode);
  const districtName = optionalString(raw.districtName);
  const communeCode = optionalString(raw.communeCode);
  const communeName = optionalString(raw.communeName);
  const street = optionalString(raw.street);
  const latitude = optionalCoord(raw.latitude);
  const longitude = optionalCoord(raw.longitude);
  return {
    ...(provinceCode !== undefined ? { provinceCode } : {}),
    ...(provinceName !== undefined ? { provinceName } : {}),
    ...(districtCode !== undefined ? { districtCode } : {}),
    ...(districtName !== undefined ? { districtName } : {}),
    ...(communeCode !== undefined ? { communeCode } : {}),
    ...(communeName !== undefined ? { communeName } : {}),
    ...(street !== undefined ? { street } : {}),
    ...(latitude !== undefined ? { latitude } : {}),
    ...(longitude !== undefined ? { longitude } : {}),
  };
};

const parseDraft = (raw: unknown): IAddressFormDraft | undefined => {
  if (!isRecord(raw)) return undefined;
  if (raw.addressId !== null && typeof raw.addressId !== 'number') return undefined;
  if (typeof raw.label !== 'string' || typeof raw.note !== 'string') return undefined;
  if (!isRecord(raw.contact)) return undefined;
  if (typeof raw.contact.recipientName !== 'string' || typeof raw.contact.phone !== 'string') return undefined;
  const place = parsePlace(raw.place);
  if (!place) return undefined;
  return {
    addressId: raw.addressId,
    label: raw.label,
    contact: { recipientName: raw.contact.recipientName, phone: raw.contact.phone },
    note: raw.note,
    place,
  };
};

export const readAddressDraft = (accountId: number): IAddressFormDraft | undefined =>
  readAccountDraft(accountId, DRAFT_SCOPE, parseDraft);

export const writeAddressDraft = (accountId: number, draft: IAddressFormDraft): void => {
  writeAccountDraft(accountId, DRAFT_SCOPE, draft);
};

export const removeAddressDraft = (accountId: number): void => {
  removeAccountDraft(accountId, DRAFT_SCOPE);
};

export const removeAddressRequestKey = (accountId: number): void => {
  removeAccountDraft(accountId, ADDRESS_KEY_SCOPE);
};
