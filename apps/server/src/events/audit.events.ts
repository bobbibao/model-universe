import { z } from 'zod';
import { defineEvent } from './define-event.js';

/** The first technical failure of its kind in this hour, or a problem that started; the log keeps every one. */
export const incidentReportedEvent = defineEvent(
  'audit.IncidentReported.v1',
  z.object({
    reference: z.string(),
    source: z.enum(['api', 'browser', 'worker']),
    where: z.string(),
    message: z.string(),
    code: z.string().nullable(),
    status: z.int().nullable(),
    userId: z.int().positive().nullable(),
  }),
);
