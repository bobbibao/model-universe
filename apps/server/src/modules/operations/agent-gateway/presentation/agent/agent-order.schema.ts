import { z } from 'zod';
import { marketObservationsSchema } from '../../../../growth/market/index.js';
import { AGENT_MARKETING_ROUTES, agentOutcomeSchema } from '../../../../growth/marketing/index.js';
import type { AgentOrder, AgentReport } from '../../application/actions/agent-order.js';
import type { PromotionWrite } from '../../domain/actions/promotion.policy.js';
import type { ShopWrite } from '../../domain/actions/shop-write.js';

// The bodies of the Agent API (packages/contracts/openapi/web-agent-api.yaml) that belong to the gateway. `null` is the
// same as left out, and a field the contract does not know is refused.

const MAX_VND = 1_000_000_000;
const optional = <TSchema extends z.ZodType>(schema: TSchema) => schema.nullish().transform((value) => value ?? null);
const text = (max: number) => z.string().min(1).max(max);
const note = optional(z.string().max(2_000));
const skus = z.array(text(255)).min(1).max(500);
const moment = optional(z.iso.datetime({ offset: true }).transform((at) => new Date(at)));
const days = z.int().min(1).max(90);
const campaignRef = optional(text(64));

const promotion = (write: PromotionWrite): AgentOrder => ({ target: 'promotions', write });
const shop = (write: ShopWrite): AgentOrder => ({ target: 'shop', write });
const report = (written: AgentReport): AgentOrder => ({ target: 'reports', report: written });

const discountSchema = z
  .strictObject({
    skus: optional(skus),
    category: optional(text(64)),
    percent: z.number().gt(0).max(90),
    duration_days: days,
    starts_at: moment,
    campaign_ref: campaignRef,
    replace_existing: optional(z.boolean()),
  })
  .transform(({ skus: named, category, ...body }, context) => {
    if ((named === null) === (category === null)) {
      context.addIssue({ code: 'custom', message: 'exactly one of skus and category' });
      return z.NEVER;
    }
    return promotion({
      kind: 'start_discount',
      target: named === null ? { category: category ?? '' } : { skus: named },
      percent: body.percent,
      days: body.duration_days,
      startsAt: body.starts_at,
      campaignRef: body.campaign_ref,
      isReplacing: body.replace_existing ?? false,
    });
  });

const couponSchema = z
  .strictObject({
    code: z.string().regex(/^AI-[A-Z0-9]{4,12}$/),
    title: text(255),
    percent: z.int().min(1).max(50),
    duration_days: days,
    starts_at: moment,
    min_order_vnd: optional(z.int().min(0).max(MAX_VND)),
    usage_limit: optional(z.int().min(1).max(100_000)),
    campaign_ref: campaignRef,
  })
  .transform((body) =>
    promotion({
      kind: 'create_coupon',
      code: body.code,
      title: body.title,
      percent: body.percent,
      days: body.duration_days,
      startsAt: body.starts_at,
      minOrderVnd: body.min_order_vnd ?? 0,
      usageLimit: body.usage_limit,
      campaignRef: body.campaign_ref,
    }),
  );

const adjustmentSchema = z
  .strictObject({
    sku: text(255),
    new_status: z.enum(['restock', 'available', 'quarantine', 'donation_pending', 'recycle']),
    reason: note,
  })
  .transform(({ sku, new_status: status, reason }) =>
    shop({
      kind: 'adjust_inventory',
      sku,
      status: status === 'restock' ? 'available' : status,
      reason: reason === '' ? null : reason,
    }),
  );

const channelSchema = z
  .strictObject({ skus, to_channel: z.enum(['web', 'outlet']) })
  .transform(({ skus: moved, to_channel: channel }) => shop({ kind: 'switch_channel', skus: moved, channel }));

const taskSchema = z
  .strictObject({
    title: text(255),
    assignee_role: text(64),
    description: note,
    due_in_days: optional(z.int().min(0).max(365)),
  })
  .transform(({ title, assignee_role: assigneeRole, description, due_in_days: dueInDays }) =>
    shop({ kind: 'create_task', title, assigneeRole, description: description === '' ? null : description, dueInDays }),
  );

const checklistSchema = z
  .strictObject({ sop_id: text(64), add_items: z.array(text(2_000)).min(1).max(50) })
  .transform(({ sop_id: sopId, add_items: items }) =>
    shop({ kind: 'add_checklist_items', sopId, items: items.map((item) => item.trim()) }),
  );

const noticeSchema = z
  .strictObject({
    subject: text(200),
    message: text(5_000),
    severity: optional(z.enum(['info', 'warning', 'critical'])),
    dedupe_key: optional(text(128)),
  })
  .transform(({ dedupe_key: dedupeKey, severity, ...notice }) =>
    report({ kind: 'notice', notice: { ...notice, severity: severity ?? 'info', dedupeKey } }),
  );

const metricsSchema = z
  .strictObject({ lookback_days: optional(z.int().min(1).max(7)) })
  .transform(({ lookback_days: lookbackDays }) => report({ kind: 'metrics', lookbackDays: lookbackDays ?? 2 }));

const marketingOrders = Object.fromEntries(
  Object.entries(AGENT_MARKETING_ROUTES).map(([route, schemaOf]) => [
    route,
    (ref: string) => schemaOf(ref).transform((write): AgentOrder => ({ target: 'marketing', write })),
  ]),
);

/** Every write of the Agent API; `ref`: the part of the path between the braces. */
const AGENT_ROUTES: Readonly<Record<string, (ref: string) => z.ZodType<AgentOrder>>> = {
  ...marketingOrders,
  'pricing/discounts': () => discountSchema,
  'promotions/coupons': () => couponSchema,
  'promotions/{ref}/end': (ref) =>
    z.strictObject({ reason: note }).transform(() => promotion({ kind: 'end_promotions', ref })),
  'inventory/adjustments': () => adjustmentSchema,
  'channels/switch': () => channelSchema,
  tasks: () => taskSchema,
  'sop/checklists': () => checklistSchema,
  'market/observations': () => marketObservationsSchema.transform((read) => report({ kind: 'market', report: read })),
  'marketing/metrics/sync': () => metricsSchema,
  'marketing/outcomes': () => agentOutcomeSchema.transform((outcome) => report({ kind: 'outcome', outcome })),
  'notifications/admins': () => noticeSchema,
};

const PLACEHOLDER = '{ref}';
const routes = Object.entries(AGENT_ROUTES).map(([route, schemaOf]) => {
  const parts = route.split('/');
  return { parts, refAt: parts.indexOf(PLACEHOLDER), schemaOf };
});

/** The schema of the body of `marketing/ads/x/pause`; `null` for a path the contract does not know. */
export const orderSchemaOf = (path: readonly string[]): z.ZodType<AgentOrder> | null => {
  const route = routes.find(
    ({ parts }) =>
      parts.length === path.length && parts.every((part, index) => part === PLACEHOLDER || part === path[index]),
  );
  return route?.schemaOf(path[route.refAt] ?? '') ?? null;
};
