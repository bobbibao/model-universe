import { z } from 'zod';
import { idSchema, pageQueryFields } from '#platform/http/request.schema.js';
import { ALERT_STATUSES } from './admin-alert.model.js';
import { NOTICE_SEVERITIES } from './admin-notice.model.js';
import { DELIVERY_CHANNELS, DELIVERY_STATUSES } from './delivery.model.js';

export const pageQuerySchema = z.object(pageQueryFields);
export type PageQueryDto = z.output<typeof pageQuerySchema>;

export const listAlertsSchema = z.object({ ...pageQueryFields, status: z.enum(ALERT_STATUSES).optional() });
export type ListAlertsDto = z.output<typeof listAlertsSchema>;

/** The last alert the page showed; without it only the id of the newest one is answered. */
export const listNoticesSchema = z.object({ ...pageQueryFields, isRead: z.stringbool().optional() });
export type ListNoticesDto = z.output<typeof listNoticesSchema>;

export const liveAlertsSchema = z.object({ after: z.union([z.literal('0').transform(() => 0), idSchema]).optional() });
export type LiveAlertsDto = z.output<typeof liveAlertsSchema>;

export const listDeliveriesSchema = z.object({ ...pageQueryFields, status: z.enum(DELIVERY_STATUSES).optional() });
export type ListDeliveriesDto = z.output<typeof listDeliveriesSchema>;

const id = z.int();
const isoTime = z.iso.datetime();
const pageOf = <TItem extends z.ZodType>(item: TItem) =>
  z.object({ items: z.array(item), page: z.int(), perPage: z.int(), total: z.int() });

const messageState = z.object({
  id,
  channel: z.enum(DELIVERY_CHANNELS),
  status: z.enum(DELIVERY_STATUSES),
  attemptCount: z.int(),
  lastError: z.string().nullable(),
  sentAt: isoTime.nullable(),
});
export type MessageStateDto = z.output<typeof messageState>;

export const deliveryResponseSchema = messageState.extend({
  recipient: z.string(),
  subject: z.string(),
  createdAt: isoTime,
});
export type DeliveryDto = z.output<typeof deliveryResponseSchema>;
export const deliveryPageResponseSchema = pageOf(deliveryResponseSchema);

export const customerNoticeResponseSchema = z.object({
  id,
  kind: z.string(),
  entityId: id,
  details: z.record(z.string(), z.unknown()),
  readAt: isoTime.nullable(),
  createdAt: isoTime,
});
export type CustomerNoticeDto = z.output<typeof customerNoticeResponseSchema>;
export const customerNoticePageResponseSchema = pageOf(customerNoticeResponseSchema).extend({
  /** Of the whole inbox, whatever the page shows. */
  unreadCount: z.int(),
});
export type CustomerNoticePageDto = z.output<typeof customerNoticePageResponseSchema>;

export const alertResponseSchema = z.object({
  id,
  kind: z.string(),
  orderId: id.nullable(),
  title: z.string(),
  content: z.string(),
  status: z.enum(ALERT_STATUSES),
  resolvedByUserId: id.nullable(),
  createdAt: isoTime,
  deliveries: z.array(messageState),
});
export type AlertDto = z.output<typeof alertResponseSchema>;
export const alertPageResponseSchema = pageOf(alertResponseSchema);

export const liveAlertsResponseSchema = z.object({
  /** Ask for what came after this one next time. */
  latestId: id,
  alerts: z.array(
    z.object({
      id,
      kind: z.string(),
      orderId: id.nullable(),
      title: z.string(),
      summary: z.string(),
      createdAt: isoTime,
    }),
  ),
});
export type LiveAlertsResponseDto = z.output<typeof liveAlertsResponseSchema>;

export const adminNoticePageResponseSchema = pageOf(
  z.object({
    id,
    subject: z.string(),
    message: z.string(),
    severity: z.enum(NOTICE_SEVERITIES),
    createdAt: isoTime,
    /** Empty for a repeated notice, or one over the daily limit. */
    deliveries: z.array(messageState),
  }),
);
export type AdminNoticeDto = z.output<typeof adminNoticePageResponseSchema>['items'][number];

export const orderMessagesResponseSchema = z.object({
  alerts: z.array(alertResponseSchema),
  customerNotices: z.array(customerNoticeResponseSchema.extend({ deliveries: z.array(messageState) })),
});
export type OrderMessagesDto = z.output<typeof orderMessagesResponseSchema>;
