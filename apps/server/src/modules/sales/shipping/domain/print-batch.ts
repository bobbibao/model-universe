/** The paper: one label to a sheet of A6 or 100 x 150 mm, or four to a sheet of A4. */
export const LABEL_SIZES = ['A6', '100x150', 'A4'] as const;
export type LabelSize = (typeof LABEL_SIZES)[number];

export const MAX_LABELS = 300;

/** Labels staff printed in one go. */
export interface IPrintBatch {
  readonly id: number;
  readonly createdByUserId: number;
  readonly shipmentIds: readonly number[];
  readonly size: LabelSize;
  readonly labelCount: number;
  /** How many of them were printed before. */
  readonly reprintCount: number;
  readonly createdAt: Date;
}
export type NewPrintBatch = Omit<IPrintBatch, 'id' | 'createdAt'>;

/** What the label of one parcel says. */
export interface IParcelLabel {
  readonly shipmentId: number;
  readonly orderId: number;
  /** For scanning when the parcel is packed or comes back. */
  readonly orderCode: string;
  readonly mode: 'live' | 'simulate';
  readonly carrierName: string;
  /** Empty until the carrier gave the parcel one. */
  readonly carrierCode: string;
  /** The code of SuperAI. */
  readonly trackingNumber: string | null;
  readonly parcelIndex: number;
  readonly parcelCount: number;
  /** `null` for a parcel nobody planned. */
  readonly cartonCode: string | null;
  readonly weightGram: number;
  readonly recipientName: string;
  readonly phone: string;
  readonly address: string;
  readonly codAmountVnd: number;
  readonly note: string | null;
  readonly items: readonly { readonly name: string; readonly quantity: number }[];
  readonly printedAt: Date | null;
  readonly printCount: number;
  readonly createdAt: Date;
}
