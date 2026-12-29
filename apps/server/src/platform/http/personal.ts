import type { ZodType } from 'zod';

/** What the OpenAPI document says of a field that `personal()` marks. */
const PERSONAL_EXTENSION = 'x-personal';

/**
 * Marks a field of an answer that tells who a customer or a partner is, how to reach them, what they wrote or where
 * their money goes. The admin site shows it as ever; an application sees it only with a right of its own.
 */
export const personal = <T extends ZodType>(schema: T): T => schema.meta({ [PERSONAL_EXTENSION]: true });
