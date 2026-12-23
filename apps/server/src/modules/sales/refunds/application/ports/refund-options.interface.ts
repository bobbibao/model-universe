export interface IRefundOptions {
  /** The switch of the owner: off, a person decides and sends every refund. */
  readonly isAutomatic: boolean;
}

export const REFUND_OPTIONS = Symbol('REFUND_OPTIONS');
