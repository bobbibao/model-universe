import type { Env } from '#platform/config/env.schema.js';
import type { Topic } from '../../domain/alerts/alert.policy.js';

/** The settings of the groups that are set by hand. */
export const CHAT_OF_TOPIC = {
  orders: 'TELEGRAM_CHAT_ORDERS',
  shipping: 'TELEGRAM_CHAT_SHIPPING',
  payments: 'TELEGRAM_CHAT_PAYMENTS',
  requests: 'TELEGRAM_CHAT_REQUESTS',
  system: 'TELEGRAM_CHAT_SYSTEM',
} as const satisfies Record<Topic, keyof Env>;
