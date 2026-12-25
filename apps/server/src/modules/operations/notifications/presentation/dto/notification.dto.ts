import { z } from 'zod';
import { idSchema, pageQueryFields } from '#platform/http/request.schema.js';
import { ALERT_STATUSES } from '../../infrastructure/persistence/admin-alert.model.js';
import { NOTICE_SEVERITIES } from '../../infrastructure/persistence/admin-notice.model.js';
import { DELIVERY_CHANNELS, DELIVERY_STATUSES } from '../../infrastructure/persistence/delivery.model.js';
import { NOTICE_TOPICS } from '../../domain/notice-topic.policy.js';
import { isPushServiceUrl } from '../../domain/push-service.policy.js';

export const pageQuerySchema = z.object(pageQueryFields);
export type PageQueryDto = z.output<typeof pageQuerySchema>;

export const listAlertsSchema = z.object({ ...pageQueryFields, status: z.enum(ALERT_STATUSES).optional() });
export type ListAlertsDto = z.output<typeof listAlertsSchema>;

export const listNoticesSchema = z.object({ ...pageQueryFields, isRead: z.stringbool().optional() });
export type ListNoticesDto = z.output<typeof listNoticesSchema>;

/** The last alert or notice the page showed; without it only the id of the newest one is answered. */
export const liveSchema = z.object({ after: z.union([z.literal('0').transform(() => 0), idSchema]).optional() });
export type LiveDto = z.output<typeof liveSchema>;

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

export const liveNoticesResponseSchema = z.object({
  /** Ask for what came after this one next time. */
  latestId: id,
  unreadCount: z.int(),
  notices: z.array(customerNoticeResponseSchema),
});
export type LiveNoticesResponseDto = z.output<typeof liveNoticesResponseSchema>;

const choice = { hasEmail: z.boolean(), hasInbox: z.boolean(), hasPush: z.boolean() };
export const noticePreferencesResponseSchema = z.object({
  topics: z.array(
    z.object({
      topic: z.enum(NOTICE_TOPICS),
      /** Money and contracts: always by email and in the inbox. */
      isRequired: z.boolean(),
      ...choice,
    }),
  ),
  /** What a browser needs to subscribe; `null` while Web Push is off. */
  pushKey: z.string().nullable(),
});
export type NoticePreferencesDto = z.output<typeof noticePreferencesResponseSchema>;
/** Topics that are left out stay as they are. */
export const saveNoticePreferencesSchema = z.object({
  topics: z
    .array(z.object({ topic: z.enum(NOTICE_TOPICS), ...choice }))
    .min(1)
    .refine((topics) => new Set(topics.map(({ topic }) => topic)).size === topics.length, 'Name each topic once.'),
});
export type SaveNoticePreferencesDto = z.output<typeof saveNoticePreferencesSchema>;

const endpoint = z.url().max(2000).refine(isPushServiceUrl, 'Not the address of a known push service.');
const keyOf = (bytes: number) =>
  z
    .string()
    .regex(/^[\w-]+={0,2}$/)
    .refine((key) => Buffer.from(key, 'base64url').length === bytes, `Use ${bytes} bytes in base64url.`);
/** As `PushSubscription.toJSON()` of the browser. */
export const pushSubscriptionSchema = z.object({
  endpoint,
  keys: z.object({ p256dh: keyOf(65), auth: keyOf(16) }),
});
export type PushSubscriptionDto = z.output<typeof pushSubscriptionSchema>;
export const removePushSubscriptionSchema = z.object({ endpoint });
export type RemovePushSubscriptionDto = z.output<typeof removePushSubscriptionSchema>;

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

/** For the bell of the admin site. */
export const liveStaffNewsSchema = liveAlertsResponseSchema.extend({ openCount: z.int() });
export type LiveStaffNewsDto = z.output<typeof liveStaffNewsSchema>;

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
