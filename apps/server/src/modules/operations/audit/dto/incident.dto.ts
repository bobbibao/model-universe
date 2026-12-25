import { z } from 'zod';
import { pageQueryFields } from '#platform/http/request.schema.js';
import { INCIDENT_STATUSES } from '../models/incident-group.model.js';

const MAX_TEXT_LENGTH = 10_000;
/** What a page shows its visitor; it makes it up itself. */
const reference = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{4,12}$/);

/** A failure in the browser of a visitor. */
export const reportClientErrorSchema = z.object({
  message: z.string().trim().min(1).max(MAX_TEXT_LENGTH),
  /** The path of the page. */
  page: z.string().max(MAX_TEXT_LENGTH).default(''),
  code: z.string().max(60).optional(),
  detail: z.string().max(MAX_TEXT_LENGTH).optional(),
  ref: reference.optional(),
});
export type ReportClientErrorDto = z.output<typeof reportClientErrorSchema>;

export const listIncidentsSchema = z.object({
  ...pageQueryFields,
  status: z.enum(INCIDENT_STATUSES).optional(),
  /** The code a customer quotes. */
  reference: reference.optional(),
});
export type ListIncidentsDto = z.output<typeof listIncidentsSchema>;

export const pageQuerySchema = z.object(pageQueryFields);
export type PageQueryDto = z.output<typeof pageQuerySchema>;

export const changeIncidentStatusSchema = z.object({ status: z.enum(INCIDENT_STATUSES) });
export type ChangeIncidentStatusDto = z.output<typeof changeIncidentStatusSchema>;

const incidentDetailsSchema = z.object({
  source: z.enum(['api', 'browser', 'worker']),
  where: z.string(),
  message: z.string(),
  code: z.string().nullable(),
  status: z.int().nullable(),
  userId: z.int().nullable(),
  role: z.string().nullable(),
  detail: z.string().nullable(),
});
export type IncidentDetailsDto = z.output<typeof incidentDetailsSchema>;

const incidentResponseSchema = incidentDetailsSchema.extend({
  reference: z.string(),
  occurredAt: z.iso.datetime(),
  requestId: z.string().nullable(),
});
export type IncidentDto = z.output<typeof incidentResponseSchema>;

export const incidentGroupResponseSchema = z.object({
  id: z.int(),
  status: z.enum(INCIDENT_STATUSES),
  incidentCount: z.int(),
  firstSeenAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
  latest: incidentResponseSchema,
});
export type IncidentGroupDto = z.output<typeof incidentGroupResponseSchema>;

const pageOf = <TItem extends z.ZodType>(item: TItem) =>
  z.object({ items: z.array(item), page: z.int(), perPage: z.int(), total: z.int() });
export const incidentGroupPageResponseSchema = pageOf(incidentGroupResponseSchema);
export const incidentPageResponseSchema = pageOf(incidentResponseSchema);
