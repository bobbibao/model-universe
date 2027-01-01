import { z } from 'zod';
import { defineEvent } from './define-event.js';

/** Goods of a supplier came in: customers who wait for one of these products can be told. */
export const stockReceivedEvent = defineEvent(
  'inventory.StockReceived.v1',
  z.object({ stockImportId: z.int().positive(), productIds: z.array(z.int().positive()).min(1) }),
);
