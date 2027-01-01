import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { daySchema, idSchema, pageQueryFields } from '#platform/http/request.schema.js';
import { ACTOR_TYPES, OUTCOMES } from '../models/audit-event.model.js';

const MAX_TEXT_LENGTH = 100;
const text = z.string().trim().min(1).max(MAX_TEXT_LENGTH).optional();

export const listAuditEventsSchema = z.object({
  ...pageQueryFields,
  /** A part of its name, such as `refunds.` or `price`. */
  action: text,
  /** What it was done to, for example `order` and `42`. */
  entityType: text,
  entityId: text,
  actorUserId: idSchema.optional(),
  outcome: z.enum(OUTCOMES).optional(),
  /** Done by a connected application, such as Claude, in the name of a person. */
  isByApplication: z.stringbool().optional(),
  /** Days of the shop's calendar, both included. */
  from: daySchema.optional(),
  to: daySchema.optional(),
});
export type ListAuditEventsDto = z.output<typeof listAuditEventsSchema>;

const auditEventResponseSchema = z.object({
  /** Its position in the chain. */
  id: z.int(),
  occurredAt: z.iso.datetime(),
  actorType: z.enum(ACTOR_TYPES),
  actorUserId: z.int().nullable(),
  actorName: personal(z.string().nullable()),
  action: z.string(),
  entityType: z.string().nullable(),
  entityId: z.string().nullable(),
  outcome: z.enum(OUTCOMES),
  reason: z.string().nullable(),
  details: personal(z.record(z.string(), z.unknown()).nullable()),
  requestId: z.string().nullable(),
  /** The application that did it in the name of the person, such as Claude. */
  application: z.string().nullable(),
});
export type AuditEventDto = z.output<typeof auditEventResponseSchema>;

export const auditEventPageResponseSchema = z.object({
  items: z.array(auditEventResponseSchema),
  page: z.int(),
  perPage: z.int(),
  total: z.int(),
});

/** The first entry that does not match the hash kept of it, or of the one before; `null` when nobody touched the log. */
const firstBrokenSchema = z.object({ id: z.int(), occurredAt: z.iso.datetime() }).nullable();
export const auditCheckResponseSchema = z.object({ events: firstBrokenSchema, incidents: firstBrokenSchema });
export type AuditCheckDto = z.output<typeof auditCheckResponseSchema>;
