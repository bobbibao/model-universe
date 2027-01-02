import { Inject, Injectable, Logger, type MessageEvent, type OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import {
  auditTime,
  catchError,
  concatMap,
  defer,
  EMPTY,
  filter,
  finalize,
  interval,
  map,
  merge,
  type Observable,
  startWith,
  Subject,
  takeUntil,
  timer,
} from 'rxjs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { RateLimitedError } from '#common/domain/rate-limited.error.js';
import { type INotificationOptions, NOTIFICATION_OPTIONS } from '../announcements/notification-options.interface.js';

const CHANNEL = 'notifications.live';
/** Several notices of one moment are told together. */
const GATHER_MS = 200;
/** Shorter than the patience of the proxies in between. */
const HEARTBEAT_MS = 25_000;
/** Then the browser connects again by itself, which checks its session again. */
const LIFETIME_MS = 10 * 60_000;
const MAX_STREAMS_PER_PERSON = 10;

/** The inbox of one customer, or the one all staff share. */
type Inbox = number | 'staff';

interface IStreamOptions<TNews> {
  readonly inbox: Inbox;
  /** The signed-in person who reads. */
  readonly userId: number;
  readonly read: () => Promise<TNews>;
  /** What the browser says when it connects again, for news that go on from the last one. */
  readonly positionOf?: (news: TNews) => number;
  /** Reads again so often without a signal, because a signal can be lost. */
  readonly recheckMs?: number;
}

/**
 * Tells the open pages that something was saved. The signal says only in which inbox: each stream reads for itself
 * what is new. Notices are saved by the worker and read in the api process, so the signal goes through Redis.
 */
@Injectable()
export class LiveNoticesService implements OnModuleDestroy {
  private readonly logger = new Logger(LiveNoticesService.name);
  private readonly redisUrl: string;
  /** `null`: any of them, after signals may have been lost. */
  private readonly signals = new Subject<string | null>();
  private readonly closing = new Subject<void>();
  private readonly streamCounts = new Map<number, number>();
  private publisher: Redis | undefined;
  private subscriber: Redis | undefined;

  constructor(@Inject(NOTIFICATION_OPTIONS) { redisUrl }: INotificationOptions) {
    this.redisUrl = redisUrl;
  }

  /** Once the change is really saved. A lost signal costs only time: the next one brings both notices. */
  announceAfterCommit(inbox: Inbox, unit: ITransaction): void {
    unit.afterCommit(() => {
      this.announce(inbox);
    });
  }

  announce(inbox: Inbox): void {
    this.publisher ??= this.connect();
    this.publisher.publish(CHANNEL, String(inbox)).catch(() => {
      this.logger.warn('The open pages were not told about a notice.');
    });
  }

  /** What is new now, and again whenever something changes. */
  stream<TNews extends object>(options: IStreamOptions<TNews>): Observable<MessageEvent> {
    const { inbox, userId, read, positionOf, recheckMs } = options;
    if ((this.streamCounts.get(userId) ?? 0) >= MAX_STREAMS_PER_PERSON)
      throw new RateLimitedError('Too many pages are open.', LIFETIME_MS / 1000, 'TOO_MANY_REQUESTS');
    return defer(() => {
      this.countStream(userId, 1);
      this.listen();
      // Every event carries it, also the heartbeat: Nest numbers an event without an id by itself, and a browser that
      // connects again with such a number would get old notices once more. Empty says nothing.
      let position = '';
      let told = '';
      const failure = new Subject<void>();
      const signals = this.signals.pipe(filter((signal) => signal === null || signal === String(inbox)));
      const news = merge(signals, recheckMs === undefined ? EMPTY : interval(recheckMs)).pipe(
        auditTime(GATHER_MS),
        startWith(null),
        concatMap(async (): Promise<MessageEvent | null> => {
          const answer = await read();
          if (positionOf) position = String(positionOf(answer));
          const text = JSON.stringify(answer);
          if (text === told) return null;
          told = text;
          return { id: position, data: answer };
        }),
        filter((event) => event !== null),
        catchError((error: unknown) => {
          this.logger.error(error, 'A live stream could not read its news.');
          // The browser connects again and goes on from the last notice it got.
          failure.next();
          return EMPTY;
        }),
      );
      const beats = interval(HEARTBEAT_MS).pipe(map((): MessageEvent => ({ type: 'ping', id: position, data: '' })));
      return merge(beats, news).pipe(
        takeUntil(merge(this.closing, failure, timer(LIFETIME_MS))),
        finalize(() => {
          this.countStream(userId, -1);
        }),
      );
    });
  }

  /** Open streams would keep the process from stopping. */
  onModuleDestroy(): void {
    this.closing.next();
    this.publisher?.disconnect();
    this.subscriber?.disconnect();
  }

  private countStream(userId: number, change: 1 | -1): void {
    const count = (this.streamCounts.get(userId) ?? 0) + change;
    if (count > 0) this.streamCounts.set(userId, count);
    else this.streamCounts.delete(userId);
  }

  private listen(): void {
    if (this.subscriber) return;
    const subscriber = this.connect();
    this.subscriber = subscriber;
    subscriber.on('message', (_channel, inbox) => {
      this.signals.next(inbox);
    });
    // Also after a lost connection.
    subscriber.on('ready', () => {
      subscriber.subscribe(CHANNEL).then(
        () => {
          this.signals.next(null);
        },
        () => undefined,
      );
    });
  }

  private connect(): Redis {
    const redis = new Redis(this.redisUrl, { maxRetriesPerRequest: 1, autoResubscribe: false });
    // Without a listener ioredis prints every lost connection; the readiness check reports it.
    redis.on('error', () => undefined);
    return redis;
  }
}
