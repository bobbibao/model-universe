export interface IShippingOptions {
  /** The most a courier collects; the customer pays the rest upfront. */
  readonly codLimitVnd: number;
  /** Where the carrier reports, with the secret that opens it; `null` without one. */
  readonly webhookUrl: string | null;
  readonly webhookToken: string | undefined;
}

export const SHIPPING_OPTIONS = Symbol('SHIPPING_OPTIONS');
