import { z } from 'zod';
import { defineEvent } from './define-event.js';

/** Somebody let an application of another company work in their name: at the admin site, or as a customer. */
export const connectionAllowedEvent = defineEvent(
  'connections.ConnectionAllowed.v1',
  z.object({
    connectionId: z.int().positive(),
    userId: z.int().positive(),
    audience: z.enum(['admin', 'shop']),
    application: z.string(),
    /** Where the sign-in ended. */
    returnHost: z.string(),
    scopes: z.array(z.string()),
  }),
);
