import { z } from 'zod';
import { defineEvent } from './define-event.js';

/** An admin let an application of another company work with the products of the shop. */
export const connectionAllowedEvent = defineEvent(
  'connections.ConnectionAllowed.v1',
  z.object({
    connectionId: z.int().positive(),
    userId: z.int().positive(),
    application: z.string(),
    /** Where the sign-in ended. */
    returnHost: z.string(),
    scopes: z.array(z.string()),
  }),
);
