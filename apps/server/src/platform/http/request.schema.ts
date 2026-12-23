import { z } from 'zod';

const POSTGRES_INTEGER_MAX = 2_147_483_647;

/** An id in a path or a query. */
export const idSchema = z.coerce.number().int().min(1).max(POSTGRES_INTEGER_MAX);
/** An amount of money in a body. */
export const vndSchema = z.int().min(1).max(POSTGRES_INTEGER_MAX);
