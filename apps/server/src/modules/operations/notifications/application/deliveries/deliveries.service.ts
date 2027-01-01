import { Inject, Injectable, Logger } from '@nestjs/common';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IMailer, MAILER } from '#common/application/mailer.interface.js';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import type { Topic } from '../../domain/alert.policy.js';
import {
  type DeliveryChannel,
  type DeliverySource,
  type DeliveryStatus,
  nextAttemptAt,
} from '../../domain/delivery.policy.js';
import { CHAT_NOTIFIER, chatMessageSchema, type IChatNotifier } from './chat-notifier.interface.js';
import {
  DELIVERY_REPOSITORY,
  type IClaimedDelivery,
  type IDelivery,
  type IDeliveryRepository,
} from './delivery.repository.interface.js';
import { type IPushSender, PUSH_SENDER, pushMessageSchema } from './push-sender.interface.js';
import {
  type IPushSubscriptionRepository,
  PUSH_SUBSCRIPTION_REPOSITORY,
} from './push-subscription.repository.interface.js';
import { TelegramGroupsService } from './telegram-groups.service.js';

export interface IMessageState {
  readonly id: number;
  readonly channel: DeliveryChannel;
  readonly status: DeliveryStatus;
  readonly attemptCount: number;
  readonly lastError: string | null;
  readonly sentAt: string | null;
}

export interface IDeliveryView extends IMessageState {
  readonly recipient: string;
  readonly subject: string;
  readonly createdAt: string;
}

/** Sent at the same time; a run takes at most so many turns, and the next run goes on. */
const BATCH_SIZE = 5;
const MAX_TURNS = 20;

/** Nobody has an address below it (RFC 2606). The copy of the shop for staging gives one to every real customer. */
const NOBODYS_DOMAIN = '.invalid';

/** Kept short: it is shown to staff. */
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error)).slice(0, 500);

const toState = ({ id, channel, status, attemptCount, lastError, sentAt }: IDelivery): IMessageState => ({
  id,
  channel,
  status,
  attemptCount,
  lastError,
  sentAt: sentAt?.toISOString() ?? null,
});
const toView = (delivery: IDelivery): IDeliveryView => ({
  ...toState(delivery),
  recipient: delivery.recipient,
  subject: delivery.subject,
  createdAt: delivery.createdAt.toISOString(),
});

/** Sends the saved messages, each until it went out or its attempts are used up. */
@Injectable()
export class DeliveriesService {
  private readonly logger = new Logger(DeliveriesService.name);

  constructor(
    @Inject(DELIVERY_REPOSITORY) private readonly deliveries: IDeliveryRepository,
    @Inject(PUSH_SUBSCRIPTION_REPOSITORY) private readonly browsers: IPushSubscriptionRepository,
    private readonly groups: TelegramGroupsService,
    @Inject(MAILER) private readonly mailer: IMailer,
    @Inject(CHAT_NOTIFIER) private readonly chat: IChatNotifier,
    @Inject(PUSH_SENDER) private readonly push: IPushSender,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
  ) {}

  private readonly senders: Readonly<Record<DeliveryChannel, (message: IClaimedDelivery) => Promise<ISent>>> = {
    email: (message) => this.email(message),
    telegram: (message) => this.write(message),
    push: (message) => this.pushTo(message),
  };

  /** Two runs at once never take the same message. After a crash one can go out twice, but none is lost. */
  async sendDue(): Promise<void> {
    await this.deliveries.failAbandoned('The worker stopped while it was sending.');
    for (let turn = 0; turn < MAX_TURNS; turn += 1) {
      const messages = await this.deliveries.claim(BATCH_SIZE);
      if (!messages.length) return;
      await Promise.all(messages.map((message) => this.send(message)));
    }
  }

  async list(filter: IPageRequest & { readonly status?: DeliveryStatus | undefined }): Promise<IPage<IDeliveryView>> {
    const { items, ...page } = await this.deliveries.list(filter);
    return { ...page, items: items.map(toView) };
  }

  /** What became of the messages, by the id of the notice they belong to. */
  async statesOf(sourceType: DeliverySource, sourceIds: readonly number[]): Promise<Map<number, IMessageState[]>> {
    const states = new Map<number, IMessageState[]>();
    for (const delivery of await this.deliveries.listOf(sourceType, sourceIds))
      states.set(delivery.sourceId, [...(states.get(delivery.sourceId) ?? []), toState(delivery)]);
    return states;
  }

  /** Staff send a message again that failed, or whose channel was not configured. */
  async retry(deliveryId: number, actorUserId: number): Promise<IDeliveryView> {
    return this.unitOfWork.run(async (transaction) => {
      const delivery = await this.deliveries.lock(deliveryId, transaction);
      if (!delivery) throw new NotFoundError('The message was not found.');
      const { channel, status, attemptCount } = delivery;
      if (status === 'sent') throw new ConflictError('The message went out already.', { reason: 'ALREADY_SENT' });
      if (status === 'pending' || status === 'sending') return toView(delivery);
      const change = { status: 'pending', attemptCount: 0 } as const;
      await this.deliveries.update(deliveryId, { ...change, scheduledAt: new Date() }, transaction);
      await this.auditLog.record(
        {
          actorUserId,
          action: 'notifications.retryDelivery',
          entityType: 'notification_delivery',
          entityId: deliveryId,
          details: { channel, status, attemptCount },
        },
        transaction,
      );
      return toView({ ...delivery, ...change });
    });
  }

  private async send(message: IClaimedDelivery): Promise<void> {
    const { id, channel, attemptCount } = message;
    try {
      const { obstacle, messageId: providerMessageId } = await this.senders[channel](message);
      await this.deliveries.update(
        id,
        obstacle
          ? { status: 'skipped', lastError: obstacle }
          : { status: 'sent', providerMessageId, sentAt: new Date(), lastError: null },
      );
    } catch (error) {
      const next = nextAttemptAt(attemptCount, new Date());
      const failure = { status: 'failed', lastError: messageOf(error) } as const;
      await this.deliveries.update(id, { ...failure, ...(next && { scheduledAt: next }) });
      const about = { deliveryId: id, channel, attempts: attemptCount };
      if (next) this.logger.warn('A message was not sent and is tried again.', about);
      else this.logger.error('A message was given up after its last attempt.', about);
    }
  }

  private async email({ recipient: to, subject, body: html, mailbox }: IClaimedDelivery): Promise<ISent> {
    if (!this.mailer.isConfigured()) return { obstacle: 'Email is not configured.' };
    if (to.endsWith(NOBODYS_DOMAIN)) return { obstacle: 'The address belongs to nobody.' };
    return { messageId: await this.mailer.send({ to, subject, html, mailbox }) };
  }

  private async write({ recipient, body }: IClaimedDelivery): Promise<ISent> {
    if (!this.chat.isConfigured()) return { obstacle: 'Telegram is not configured.' };
    const chatId = await this.groups.findChat(recipient as Topic);
    if (chatId === null) return { obstacle: 'No Telegram group is connected.' };
    return { messageId: await this.chat.send(chatId, chatMessageSchema.parse(JSON.parse(body))) };
  }

  private async pushTo({ recipient, body }: IClaimedDelivery): Promise<ISent> {
    if (this.push.applicationKey === null) return { obstacle: 'Web Push is not configured.' };
    const browserId = Number(recipient);
    const browser = await this.browsers.find(browserId);
    if (!browser) return { obstacle: 'The customer turned it off on this browser.' };
    if ((await this.push.send(browser, pushMessageSchema.parse(JSON.parse(body)))) === 'sent') return {};
    await this.browsers.remove(browserId);
    return { obstacle: 'The browser does not take messages any more.' };
  }
}

interface ISent {
  readonly messageId?: string;
  /** Why nothing can be sent, however often it is tried. */
  readonly obstacle?: string;
}
