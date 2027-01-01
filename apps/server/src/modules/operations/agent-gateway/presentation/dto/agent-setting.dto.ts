import { z } from 'zod';
import { AUTONOMY_MODES } from '../../domain/settings/capability.js';
import { CUSTOMER_DATA } from '../../domain/settings/saved-setting.js';

/** Far above any value a small shop sets. */
const amount = z.int().min(0).max(100_000_000_000);
const amountOrAuto = z.union([amount, z.literal('auto')]);
const mode = z.enum(AUTONOMY_MODES);

const VALUES = {
  'growth.enabled': z.boolean(),
  'growth.goal': z.strictObject({
    revenue_target_vnd: amountOrAuto,
    margin_floor_pct: z.number().min(0).max(90),
    max_spend_ratio_pct: z.number().min(0).max(50),
  }),
  'growth.caps': z
    .strictObject({ monthly_ad_cap_vnd: amountOrAuto, per_campaign_vnd: amount, per_day_vnd: amount })
    .refine(({ per_day_vnd: day, per_campaign_vnd: campaign }) => day <= campaign, {
      error: 'A day must not cost more than a campaign.',
      path: ['per_day_vnd'],
    })
    .refine(({ monthly_ad_cap_vnd: month, per_campaign_vnd: campaign }) => month === 'auto' || campaign <= month, {
      error: 'A campaign must not cost more than a month.',
      path: ['per_campaign_vnd'],
    }),
  autonomy: z.strictObject({
    promotion: mode,
    facebook_post: mode,
    ads_meta: mode,
    ads_google: mode,
    ads_tiktok: mode,
    inventory: mode,
    ops_tasks: mode,
  }),
  'brand.approved': z.boolean(),
  'approvals.high.two_person': z.boolean(),
  'market.trend_keywords': z
    .array(
      z.object({
        keyword: z.string().trim().min(2).max(60),
        category: z
          .string()
          .trim()
          .nullable()
          .default(null)
          .transform((slug) => (slug === '' ? null : slug)),
      }),
    )
    .max(20)
    .refine((words) => new Set(words.map(({ keyword }) => keyword.toLowerCase())).size === words.length, {
      error: 'A keyword is there twice.',
    }),
  'assistant.budget': z.strictObject({ daily_vnd: amount.min(1).nullable() }),
  'assistant.memory': z.strictObject({
    enabled: z.boolean(),
    retention_days: z.int().min(1).max(3650).nullable(),
    categories: z.record(z.enum(CUSTOMER_DATA), z.boolean()),
  }),
  'assistant.reflexes': z.boolean(),
} as const;

const changeOf = <K extends keyof typeof VALUES>(key: K) => z.object({ key: z.literal(key), value: VALUES[key] });
/** The value has the names the agent reads. */
const changeSchema = z.discriminatedUnion('key', [
  changeOf('growth.enabled'),
  changeOf('growth.goal'),
  changeOf('growth.caps'),
  changeOf('autonomy'),
  changeOf('brand.approved'),
  changeOf('approvals.high.two_person'),
  changeOf('market.trend_keywords'),
  changeOf('assistant.budget'),
  changeOf('assistant.memory'),
  changeOf('assistant.reflexes'),
]);

export const changeAgentSettingSchema = z
  .object({
    change: changeSchema,
    /** The version the person saw; 0 for one nobody saved yet. */
    expectedVersion: z.int().min(0),
    reason: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .default(null)
      .transform((text) => (text === '' ? null : text)),
    /** The owner lets a capability act alone that has not earned it. */
    isForced: z.boolean().default(false),
  })
  .refine(({ isForced, reason }) => !isForced || reason !== null, {
    error: 'Write down why the conditions are passed over.',
    path: ['reason'],
  });
export type ChangeAgentSettingDto = z.output<typeof changeAgentSettingSchema>;

const nullableVnd = z.int().nullable();
export const agentSettingsResponseSchema = z.object({
  settings: z.array(
    z.object({ key: z.enum(Object.keys(VALUES) as (keyof typeof VALUES)[]), value: z.unknown() }).extend({
      version: z.int(),
      updatedAt: z.iso.datetime().nullable(),
    }),
  ),
  targets: z
    .object({
      month: z.iso.date(),
      trailingMonthlyRevenueVnd: nullableVnd,
      revenueTargetVnd: nullableVnd,
      revenueTargetSource: z.enum(['owner', 'auto_last_year', 'auto_trailing_3m', 'none']),
      monthlyAdCapVnd: z.int(),
      monthlyAdCapSource: z.enum(['owner', 'auto', 'none']),
    })
    .nullable(),
  /** By the models of the customer assistant. */
  assistantSpentTodayVnd: z.int(),
  history: z.array(
    z.object({
      id: z.int(),
      key: z.string(),
      oldValue: z.unknown(),
      newValue: z.unknown(),
      version: z.int(),
      changedByUserId: z.int().nullable(),
      reason: z.string().nullable(),
      createdAt: z.iso.datetime(),
    }),
  ),
});
