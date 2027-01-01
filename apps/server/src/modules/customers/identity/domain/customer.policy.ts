const NEW_CUSTOMER_DAYS = 30;

/** Delivered orders that make a customer a returning one. */
export const REPEAT_ORDERS = 2;

/** Who signed up since then is a new customer. */
export const newCustomerSince = (now: Date): Date => new Date(now.getTime() - NEW_CUSTOMER_DAYS * 86_400_000);
