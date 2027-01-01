export interface IRefundOptions {
  /** The owner pays every refund in the bank app and confirms it; nothing here sends money. */
  readonly isManual: boolean;
  /** Only for the payOS way. Off, a person decides and sends every refund. */
  readonly isAutomatic: boolean;
}

export const REFUND_OPTIONS = Symbol('REFUND_OPTIONS');
