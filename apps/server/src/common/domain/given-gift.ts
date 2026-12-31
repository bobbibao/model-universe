/** A gift of the shop in a cart or an order, as it was called then. */
export interface IGivenGift {
  readonly giftId: number;
  readonly name: string;
  readonly imageUrl: string | null;
  readonly quantity: number;
}
