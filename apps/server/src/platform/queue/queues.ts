/** Every queue and how many of its jobs one worker process runs at a time. */
export const QUEUES = {
  payments: { concurrency: 1 },
  fulfillment: { concurrency: 4 },
  notifications: { concurrency: 8 },
  loyalty: { concurrency: 2 },
  catalog: { concurrency: 2 },
  marketing: { concurrency: 1 },
  outbox: { concurrency: 1 },
  events: { concurrency: 4 },
  /** One at a time: each job waits for a model. */
  assistant: { concurrency: 1 },
  maintenance: { concurrency: 1 },
} as const;

export type QueueName = keyof typeof QUEUES;
