import { z } from 'zod';
import { BANK_REFERENCE_PATTERN } from '#common/domain/bank-reference.js';

export const POSTGRES_INTEGER_MAX = 2_147_483_647;

/** An id in a path or a query. */
export const idSchema = z.coerce.number().int().min(1).max(POSTGRES_INTEGER_MAX);
/** Which page of a list; spread it into the schema of the query. */
export const pageQueryFields = {
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(10),
};
/** A day to look things up by. Nothing of the shop is older, and the database cannot compute with the year 1. */
export const daySchema = z.iso
  .date()
  .refine((day) => day >= '2000-01-01' && day < '2100-01-01', 'Choose a day between 2000 and 2099.');
/** Days of the shop's calendar, both included; spread it into the schema of the query and give it to `periodOf`. */
export const periodQueryFields = { from: daySchema.optional(), to: daySchema.optional() };
/** An amount of money in a body. */
export const vndSchema = z.int().min(1).max(POSTGRES_INTEGER_MAX);
/** The reference of a transfer, as on the bank statement. */
export const bankReferenceSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(BANK_REFERENCE_PATTERN, 'Use the bank reference: 8 to 128 letters, digits, ":", "/", ".", "_" or "-".');
