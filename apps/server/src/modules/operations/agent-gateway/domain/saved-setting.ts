import type { AutonomyModes } from './agent-settings.js';

/** What the shopping assistant may know about a signed-in customer. `habits` and `preferences` are what it remembers. */
export const CUSTOMER_DATA = [
  'orders',
  'wishlist',
  'viewed',
  'points',
  'addresses',
  'reviews',
  'returns',
  'habits',
  'preferences',
] as const;
export type CustomerData = (typeof CUSTOMER_DATA)[number];

/** What the owner sets for the agent, with the names the agent reads in `analytics.agent_settings`. */
export interface ISettingValues {
  /** The kill switch. */
  readonly 'growth.enabled': boolean;
  /** `auto`: computed from the sales so far. */
  readonly 'growth.goal': {
    readonly revenue_target_vnd: number | 'auto';
    readonly margin_floor_pct: number;
    readonly max_spend_ratio_pct: number;
  };
  readonly 'growth.caps': {
    readonly monthly_ad_cap_vnd: number | 'auto';
    readonly per_campaign_vnd: number;
    readonly per_day_vnd: number;
  };
  readonly autonomy: AutonomyModes;
  /** Until then nothing the agent writes for customers leaves `shadow`. */
  readonly 'brand.approved': boolean;
  /** A second admin approves what is of high risk. */
  readonly 'approvals.high.two_person': boolean;
  /** The words watched in Google Trends, each with the slug of a category when it belongs to one. */
  readonly 'market.trend_keywords': readonly { readonly keyword: string; readonly category: string | null }[];
  /** `null`: no limit of a day for the models of the customer assistant. */
  readonly 'assistant.budget': { readonly daily_vnd: number | null };
  readonly 'assistant.memory': {
    /** The kill switch of all of it. */
    readonly enabled: boolean;
    /** `null`: until the customer or an admin deletes it. */
    readonly retention_days: number | null;
    readonly categories: Readonly<Record<CustomerData, boolean>>;
  };
  /** The switch of all learned answers: while it is off, the assistant neither learns nor gives any. */
  readonly 'assistant.reflexes': boolean;
}
export type SettingKey = keyof ISettingValues;

type AssistantKey = Extract<keyof ISettingValues, `assistant.${string}`>;

/** Of the agent itself; packages/contracts/test-vectors/agent-settings.json pins them. */
export const AGENT_DEFAULTS: Omit<ISettingValues, AssistantKey> = {
  'growth.enabled': true,
  'growth.goal': { revenue_target_vnd: 'auto', margin_floor_pct: 15, max_spend_ratio_pct: 8 },
  'growth.caps': { monthly_ad_cap_vnd: 'auto', per_campaign_vnd: 3_000_000, per_day_vnd: 500_000 },
  autonomy: {
    promotion: 'ask',
    facebook_post: 'shadow',
    ads_meta: 'shadow',
    ads_google: 'shadow',
    ads_tiktok: 'shadow',
    inventory: 'ask',
    ops_tasks: 'ask',
  },
  'brand.approved': false,
  'approvals.high.two_person': false,
  'market.trend_keywords': [],
};
/** Of the customer assistant, which gets them with each question. */
const ASSISTANT_DEFAULTS: Pick<ISettingValues, AssistantKey> = {
  'assistant.budget': { daily_vnd: null },
  'assistant.memory': {
    enabled: true,
    retention_days: null,
    categories: {
      ...{ orders: true, wishlist: true, viewed: true, points: true, addresses: true, reviews: true, returns: true },
      ...{ habits: true, preferences: true },
    },
  },
  'assistant.reflexes': false,
};
/** Until the owner saves something else. */
export const SETTING_DEFAULTS: ISettingValues = { ...AGENT_DEFAULTS, ...ASSISTANT_DEFAULTS };
export const SETTING_KEYS = Object.keys(SETTING_DEFAULTS) as readonly SettingKey[];

/** A key with a value of that key. */
export type SettingChange = { [K in SettingKey]: { readonly key: K; readonly value: ISettingValues[K] } }[SettingKey];
