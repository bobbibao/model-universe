import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { type IListingContent, listingValueVnd } from '../listings/listing.entity.js';

/** The guarantee is 10% of the value of the listing; only the rounding is the owner's choice. */
const GUARANTEE_BASIS_POINTS = 1000;
const GUARANTEE_ROUNDINGS = { ceil: Math.ceil, floor: Math.floor, nearest: Math.round } as const;
type GuaranteeRounding = keyof typeof GUARANTEE_ROUNDINGS;
const POSTGRES_INTEGER_MAX = 2_147_483_647;

/** The version of the marketplace rules an owner approved. */
export interface IMarketplacePolicy {
  readonly id: number;
  readonly version: number;
  readonly settings: Readonly<Record<string, unknown>>;
}

export interface IGuaranteeQuote {
  readonly productValueVnd: number;
  readonly requiredVnd: number;
  readonly policyId: number;
  readonly policyVersion: number;
  readonly settings: IMarketplacePolicy['settings'];
}

const isRounding = (value: unknown): value is GuaranteeRounding =>
  typeof value === 'string' && Object.hasOwn(GUARANTEE_ROUNDINGS, value);

const roundingOf = (policy: IMarketplacePolicy | null): GuaranteeRounding | null => {
  const rounding = policy?.settings.guaranteeRounding;
  return policy?.settings.guaranteeBasisPoints === GUARANTEE_BASIS_POINTS && isRounding(rounding) ? rounding : null;
};

/** `null` while the owner approved no usable marketplace policy. */
export const quoteGuarantee = (
  policy: IMarketplacePolicy | null,
  offer: Pick<IListingContent, 'priceVnd' | 'stock'>,
): IGuaranteeQuote | null => {
  const rounding = roundingOf(policy);
  if (!policy || !rounding) return null;
  const productValueVnd = listingValueVnd(offer);
  if (!Number.isSafeInteger(productValueVnd) || productValueVnd < 1 || productValueVnd > POSTGRES_INTEGER_MAX)
    throw new ConflictError('Review the current listing value.', { reason: 'PARTNER_STATE_CHANGED' });
  const requiredVnd = GUARANTEE_ROUNDINGS[rounding](productValueVnd / 10);
  if (requiredVnd < 1)
    throw new InvalidRequestError('The listing value cannot produce a positive guarantee.', {
      reason: 'PARTNER_LISTING_INVALID',
    });
  return {
    productValueVnd,
    requiredVnd,
    policyId: policy.id,
    policyVersion: policy.version,
    settings: policy.settings,
  };
};
