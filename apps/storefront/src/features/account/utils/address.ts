import type { IAddressDraft } from '@mu/ui';
import type { AnswerOf } from '@/lib/api/api-answer';

export type SavedAddress = AnswerOf<'/api/v1/addresses'>[number];

/** The place on one line. */
export const placeOf = ({ delivery, shipping }: SavedAddress): string =>
  (delivery
    ? [delivery.street, delivery.communeName, delivery.districtName, delivery.provinceName]
    : [shipping.address, shipping.ward, shipping.district, shipping.city]
  )
    .filter(Boolean)
    .join(', ');

/** An older address is only text: the picker finds its areas by their names. */
export const draftOf = ({ delivery, shipping: { address, ward, district, city } }: SavedAddress): IAddressDraft =>
  delivery ?? {
    street: address,
    ...(ward && { communeName: ward }),
    ...(district && { districtName: district }),
    provinceName: city,
  };
