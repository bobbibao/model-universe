export const FACT_KINDS = ['interest', 'budget', 'goal', 'avoid'] as const;

/** Something a customer said about themselves. */
export interface INewCustomerFact {
  readonly kind: (typeof FACT_KINDS)[number];
  readonly text: string;
  /** Their own words. */
  readonly quote: string;
  readonly learnedAt: Date;
}

export interface ICustomerFact extends INewCustomerFact {
  readonly id: number;
}
