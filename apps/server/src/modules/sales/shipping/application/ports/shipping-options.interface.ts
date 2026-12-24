export interface IShippingOptions {
  /** The most a courier collects; the customer pays the rest upfront. */
  readonly codLimitVnd: number;
}

export const SHIPPING_OPTIONS = Symbol('SHIPPING_OPTIONS');
