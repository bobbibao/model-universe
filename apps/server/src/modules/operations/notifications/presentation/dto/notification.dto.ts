import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { idSchema, pageQueryFields } from '#platform/http/request.schema.js';
import { ALERT_STATUSES, TOPICS } from '../../domain/alert.policy.js';
import { DELIVERY_CHANNELS, DELIVERY_STATUSES, NOTICE_SEVERITIES } from '../../domain/delivery.policy.js';
import { NOTICE_TOPICS } from '../../domain/notice-topic.policy.js';
import { isPushServiceUrl } from '../../domain/push-service.policy.js';

export const pageQuerySchema = z.object(pageQueryFields);
export type PageQueryDto = z.output<typeof pageQuerySchema>;

export const listAlertsSchema = z.object({
  ...pageQueryFields,
  status: z.enum(ALERT_STATUSES).optional(),
  topic: z.enum(TOPICS).optional(),
});
export type ListAlertsDto = z.output<typeof listAlertsSchema>;

export const listNoticesSchema = z.object({ ...pageQueryFields, isRead: z.stringbool().optional() });
export type ListNoticesDto = z.output<typeof listNoticesSchema>;

/** The last alert or notice the page showed; without it only the id of the newest one is answered. */
export const liveSchema = z.object({ after: z.union([z.literal('0').transform(() => 0), idSchema]).optional() });
export type LiveDto = z.output<typeof liveSchema>;

const MAX_SEEN = 100;
export const markSeenSchema = z.union([
  z.strictObject({ alertIds: z.array(z.int().positive()).min(1).max(MAX_SEEN) }),
  /** Every open alert up to this one. */
  z.strictObject({ upToId: z.int().positive() }),
]);
export type MarkSeenDto = z.output<typeof markSeenSchema>;

export const listDeliveriesSchema = z.object({ ...pageQueryFields, status: z.enum(DELIVERY_STATUSES).optional() });
export type ListDeliveriesDto = z.output<typeof listDeliveriesSchema>;

const id = z.int();
const isoTime = z.iso.datetime();
const pageOf = <TItem extends z.ZodType>(item: TItem) =>
  z.object({ items: z.array(item), page: z.int(), perPage: z.int(), total: z.int() });

const messageState = z.object({
  id,
  channel: z.enum(DELIVERY_CHANNELS),
  /** The email address, the Telegram group, or the customer whose browser it is; `null` for who may not know it. */
  recipient: personal(z.string().nullable()),
  status: z.enum(DELIVERY_STATUSES),
  attemptCount: z.int(),
  lastError: z.string().nullable(),
  sentAt: isoTime.nullable(),
});

export const deliveryResponseSchema = messageState.extend({
  subject: z.string(),
  createdAt: isoTime,
});
export const deliveryPageResponseSchema = pageOf(deliveryResponseSchema);

export const customerNoticeResponseSchema = z.object({
  id,
  kind: z.string(),
  entityId: id,
  details: personal(z.record(z.string(), z.unknown())),
  readAt: isoTime.nullable(),
  createdAt: isoTime,
});
export const customerNoticePageResponseSchema = pageOf(customerNoticeResponseSchema).extend({
  /** Of the whole inbox, whatever the page shows. */
  unreadCount: z.int(),
});

export const liveNoticesResponseSchema = z.object({
  /** Ask for what came after this one next time. */
  latestId: id,
  unreadCount: z.int(),
  notices: z.array(customerNoticeResponseSchema),
});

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
  productId: id.nullable(),
  topic: z.enum(TOPICS),
  title: z.string(),
  /** Where its work is done in the admin site, below `/admin/`. */
  page: z.string(),
  content: personal(z.string()),
  status: z.enum(ALERT_STATUSES),
  resolvedByUserId: id.nullable(),
  createdAt: isoTime,
  deliveries: z.array(messageState),
});
/** `isSeen`: by who asks. */
export const alertPageResponseSchema = pageOf(alertResponseSchema.extend({ isSeen: z.boolean() })).extend({
  openCounts: z.record(z.enum(TOPICS), z.int()),
});

export const liveAlertsResponseSchema = z.object({
  /** Ask for what came after this one next time. */
  latestId: id,
  alerts: z.array(
    z.object({
      id,
      kind: z.string(),
      orderId: id.nullable(),
      title: z.string(),
      page: z.string(),
      summary: personal(z.string()),
      createdAt: isoTime,
    }),
  ),
});

/** For the bell of the admin site. */
export const liveStaffNewsSchema = z.object({
  openCount: z.int(),
  /** Of the open ones, for who listens. */
  unseenCount: z.int(),
  newestId: id,
  /** The unseen ones about orders, the latest first. */
  alerts: liveAlertsResponseSchema.shape.alerts,
});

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

export const orderMessagesResponseSchema = z.object({
  alerts: z.array(alertResponseSchema),
  customerNotices: z.array(customerNoticeResponseSchema.extend({ deliveries: z.array(messageState) })),
});
