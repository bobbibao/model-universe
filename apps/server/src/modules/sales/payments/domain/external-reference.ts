/** The bank or provider reference of real money, upper-case. */
export const EXTERNAL_REFERENCE_PATTERN = /^[A-Z0-9:_.-]{8,128}$/;

const PROVIDER_PREFIX = 'PAYOS-';

/** The ledger reference of a payOS transaction; payOS may confirm a link without naming the transaction. */
export const providerReference = (reference: string | undefined, providerOrderCode: number): string => {
  const cleaned = (reference ?? '').toUpperCase().replace(/[^A-Z0-9:_.-]/g, '');
  return `${PROVIDER_PREFIX}${cleaned === '' ? `LINK${providerOrderCode}` : cleaned}`.slice(0, 128);
};

/**
 * The references that name the same transfer. Staff read `FT123` on the bank statement of a transfer payOS reports as
 * `PAYOS-FT123`; the money still counts once.
 */
export const equivalentReferences = (externalReference: string): readonly [bare: string, provider: string] => {
  const bare = externalReference.startsWith(PROVIDER_PREFIX)
    ? externalReference.slice(PROVIDER_PREFIX.length)
    : externalReference;
  return [bare, `${PROVIDER_PREFIX}${bare}`];
};
