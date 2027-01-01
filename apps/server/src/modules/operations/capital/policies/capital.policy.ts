/** What the owner had put in before the shop kept this book, what they add, and what they take back. */
export const CAPITAL_KINDS = ['OPENING', 'ADD', 'WITHDRAW'] as const;
export type CapitalKind = (typeof CAPITAL_KINDS)[number];

/** Of one entry, of what the shop has, and of the profit of a week: a share of it stays an exact number. */
export const MAX_CAPITAL_VND = 100_000_000_000;
