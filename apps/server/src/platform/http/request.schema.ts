import { z } from 'zod';

const POSTGRES_INTEGER_MAX = 2_147_483_647;

/** An id in a path or a query. */
export const idSchema = z.coerce.number().int().min(1).max(POSTGRES_INTEGER_MAX);
/** An amount of money in a body. */
export const vndSchema = z.int().min(1).max(POSTGRES_INTEGER_MAX);
/** The reference of a transfer, as on the bank statement. */
export const bankReferenceSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    /^[A-Z0-9][A-Z0-9:/._-]{7,127}$/,
    'Use the bank reference: 8 to 128 letters, digits, ":", "/", ".", "_" or "-".',
  );
