import { isTwoLevelAddress } from '@mu/domain';
import { z } from 'zod';

const MAX_LENGTH = 500;
const MIN_STREET_LENGTH = 4;

const text = z.string().trim().max(MAX_LENGTH);
const optionalText = text.nullish().transform((value) => (value === '' ? null : (value ?? null)));
const code = z.string().trim().max(16);
/** A position outside Vietnam is a mistake of the map, not a reason to refuse the address. */
const coordinate = (min: number, max: number) => z.number().min(min).max(max).nullable().catch(null).default(null);

export const deliveryAddressSchema = z
  .object({
    provinceCode: code.min(1),
    provinceName: text.default(''),
    /** Empty in an address of two levels. */
    districtCode: code.default(''),
    districtName: text.default(''),
    communeCode: code.min(1),
    communeName: text.default(''),
    street: z.string().trim().min(MIN_STREET_LENGTH).max(255),
    latitude: coordinate(8, 24),
    longitude: coordinate(102, 110),
  })
  .refine((address) => address.districtCode !== '' || isTwoLevelAddress(address), {
    path: ['districtCode'],
    error: 'Choose the district.',
  });

const addressFields = {
  label: z.string().trim().min(1).max(80),
  shipping: z.object({
    recipientName: text.min(1),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9\s.-]{8,15}$/, 'Enter a valid phone number.'),
    note: optionalText,
    /** These four come from `delivery` when it is given. */
    address: text.default(''),
    ward: optionalText,
    district: optionalText,
    city: text.default(''),
  }),
  delivery: deliveryAddressSchema.nullable().default(null),
};

interface IPlace {
  readonly shipping: { readonly address: string; readonly city: string };
  readonly delivery: object | null;
}
const hasStreet = ({ shipping, delivery }: IPlace) => delivery !== null || shipping.address.length >= MIN_STREET_LENGTH;
const hasCity = ({ shipping, delivery }: IPlace) => delivery !== null || shipping.city !== '';
const STREET_MISSING = { path: ['shipping', 'address'], error: 'Enter the house number and street.' };
const CITY_MISSING = { path: ['shipping', 'city'], error: 'Enter the province or city.' };

export const addAddressSchema = z
  .object({ ...addressFields, requestKey: z.string().regex(/^[A-Za-z0-9:_-]{8,128}$/) })
  .refine(hasStreet, STREET_MISSING)
  .refine(hasCity, CITY_MISSING);
export type AddAddressDto = z.output<typeof addAddressSchema>;

/** The version the customer saw: a change made elsewhere in the meantime is not overwritten. */
const expectedVersion = z.int();

export const changeAddressSchema = z
  .object({ ...addressFields, expectedVersion })
  .refine(hasStreet, STREET_MISSING)
  .refine(hasCity, CITY_MISSING);
export type ChangeAddressDto = z.output<typeof changeAddressSchema>;

export const removeAddressSchema = z.object({ expectedVersion });
export type RemoveAddressDto = z.output<typeof removeAddressSchema>;

export const addressResponseSchema = z.object({
  id: z.int(),
  label: z.string(),
  shipping: z.object({
    recipientName: z.string(),
    phone: z.string(),
    address: z.string(),
    ward: z.string().nullable(),
    district: z.string().nullable(),
    city: z.string(),
    note: z.string().nullable(),
  }),
  delivery: z
    .object({
      provinceCode: z.string(),
      provinceName: z.string(),
      districtCode: z.string(),
      districtName: z.string(),
      communeCode: z.string(),
      communeName: z.string(),
      street: z.string(),
      latitude: z.number().nullable(),
      longitude: z.number().nullable(),
    })
    .nullable(),
  version: z.int(),
});
export type AddressDto = z.output<typeof addressResponseSchema>;
export const addressesResponseSchema = z.array(addressResponseSchema);
export const removedAddressResponseSchema = z.object({ removed: z.literal(true) });
