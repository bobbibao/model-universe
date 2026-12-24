import { z } from 'zod';
import { defineEvent } from './define-event.js';

/**
 * A person changed their profile, and it has a name, phone and address. Sent after every such change, not only the
 * first: a handler that rewards it does so once per user.
 */
export const profileCompletedEvent = defineEvent(
  'identity.ProfileCompleted.v1',
  z.object({ userId: z.int().positive() }),
);
