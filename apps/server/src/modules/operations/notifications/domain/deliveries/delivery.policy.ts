export const DELIVERY_CHANNELS = ['email', 'telegram', 'push'] as const;
export type DeliveryChannel = (typeof DELIVERY_CHANNELS)[number];
/** `skipped`: the channel is not configured; staff can send it again once it is. */
export const DELIVERY_STATUSES = ['pending', 'sending', 'sent', 'failed', 'skipped', 'cancelled'] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];
/** The tables a message can belong to. */
export type DeliverySource = 'customer_notification' | 'admin_alert' | 'admin_notification';

const MINUTE_MS = 60_000;
/** The wait after each failed attempt; after the last one a person has to look. */
const RETRY_MINUTES = [1, 5, 30, 120];
export const MAX_ATTEMPTS = RETRY_MINUTES.length + 1;
/** A worker that takes longer than this is gone, and another one sends the message. */
export const SENDING_MINUTES = 5;

/** When to try again after this many failed attempts; `null` for never. */
export const nextAttemptAt = (attempts: number, now: Date): Date | null => {
  const minutes = RETRY_MINUTES[attempts - 1];
  return minutes === undefined ? null : new Date(now.getTime() + minutes * MINUTE_MS);
};

export const NOTICE_SEVERITIES = ['info', 'warning', 'critical'] as const;
export type NoticeSeverity = (typeof NOTICE_SEVERITIES)[number];
/** Notices about the agent and the ads sent in one day; the admin site shows all of them. */
export const NOTICES_PER_DAY = 20;
