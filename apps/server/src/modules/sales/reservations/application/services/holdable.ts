import type { ISaleItem } from '../../../../catalog/products/index.js';

/** Only goods of the shop that are on sale and whose ownership was verified. It says nothing about the stock. */
export const canBeHeld = ({ isSellable, partnerId, ownershipVerifiedAt }: ISaleItem): boolean =>
  isSellable && partnerId === null && ownershipVerifiedAt !== null;
