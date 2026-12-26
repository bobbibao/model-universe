import { createHmac } from 'node:crypto';

/** Tells people apart and nothing else: without the secret nobody finds the account or the address behind it. */
export const visitorKeyOf = (customerUserId: number | null, address: string, secret: string): string =>
  createHmac('sha256', secret)
    .update(customerUserId === null ? `address:${address}` : `user:${customerUserId}`)
    .digest('hex')
    .slice(0, 32);
