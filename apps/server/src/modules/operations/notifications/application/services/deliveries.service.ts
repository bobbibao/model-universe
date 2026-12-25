import { Inject, Injectable, Logger } from '@nestjs/common';
import { Op, QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IMailer, MAILER } from '#common/application/mailer.interface.js';
import type { IPage } from '#common/application/page.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { Topic } from '../../domain/alert.policy.js';
import { CHAT_NOTIFIER, chatMessageSchema, type IChatNotifier } from '../ports/chat-notifier.interface.js';
import { MAX_ATTEMPTS, nextAttemptAt, SENDING_MINUTES } from '../../domain/delivery.policy.js';
import {
  DELIVERY_CHANNELS,
  DeliveryModel,
  type DeliverySource,
} from '../../infrastructure/persistence/delivery.model.js';
import type { DeliveryDto, ListDeliveriesDto, MessageStateDto } from '../../presentation/dto/notification.dto.js';
import { PUSH_SENDER, type IPushSender, pushMessageSchema } from '../ports/push-sender.interface.js';
import { PushSubscriptionModel } from '../../infrastructure/persistence/push-subscription.model.js';
import { TelegramGroupsService } from './telegram-groups.service.js';

/** Sent at the same time; a run takes at most so many turns, and the next run goes on. */
const BATCH_SIZE = 5;
const MAX_TURNS = 20;

/** Kept short: it is shown to staff. */
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error)).slice(0, 500);

const toState = (row: DeliveryModel): MessageStateDto => ({
  id: row.id as number,
  channel: row.channel,
  status: row.status,
  attemptCount: row.attemptCount,
  lastError: row.lastError,
  sentAt: row.sentAt?.toISOString() ?? null,
});
const toDelivery = (row: DeliveryModel): DeliveryDto => ({
  ...toState(row),
  recipient: row.recipient,
  subject: row.subject,
  createdAt: (row.createdAt as Date).toISOString(),
});

/** Sends the saved messages, each until it went out or its attempts are used up. */
@Injectable()
export class DeliveriesService {
  private readonly logger = new Logger(DeliveriesService.name);

  constructor(
    private readonly sequelize: Sequelize,
    private readonly groups: TelegramGroupsService,
    @Inject(MAILER) private readonly mailer: IMailer,
    @Inject(CHAT_NOTIFIER) private readonly chat: IChatNotifier,
    @Inject(PUSH_SENDER) private readonly push: IPushSender,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
  ) {}

  private readonly senders: Readonly<Record<DeliveryModel['channel'], (row: DeliveryModel) => Promise<ISent>>> = {
    email: (row) => this.email(row),
    telegram: (row) => this.write(row),
    push: (row) => this.pushTo(row),
  };

  /** Two runs at once never take the same message. After a crash one can go out twice, but none is lost. */
  async sendDue(): Promise<void> {
    await this.giveUpAbandoned();
    for (let turn = 0; turn < MAX_TURNS; turn += 1) {
      const rows = await this.claim();
      if (!rows.length) return;
      await Promise.all(rows.map((row) => this.send(row)));
    }
  }

  async list({ page, perPage, status }: ListDeliveriesDto): Promise<IPage<DeliveryDto>> {
    const { rows, count: total } = await DeliveryModel.findAndCountAll({
      where: status ? { status } : {},
      attributes: { exclude: ['body'] },
      order: [['id', 'DESC']],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    return { items: rows.map(toDelivery), page, perPage, total };
  }

  /** What became of the messages, by the id of the notice they belong to. */
  async statesOf(sourceType: DeliverySource, sourceIds: readonly number[]): Promise<Map<number, MessageStateDto[]>> {
    const rows = await DeliveryModel.findAll({
      // Rows of the Zalo channel, which the shop removed, stay in the table.
      where: { sourceType, sourceId: [...sourceIds], channel: [...DELIVERY_CHANNELS] },
      attributes: { exclude: ['body'] },
      order: [['id', 'ASC']],
    });
    const states = new Map<number, MessageStateDto[]>();
    for (const row of rows) states.set(row.sourceId, [...(states.get(row.sourceId) ?? []), toState(row)]);
    return states;
  }

  /** Staff send a message again that failed, or whose channel was not configured. */
  async retry(deliveryId: number, actorUserId: number): Promise<DeliveryDto> {
    return this.unitOfWork.run(async (unit) => {
      const transaction = toSequelizeTransaction(unit);
      const row = await DeliveryModel.findByPk(deliveryId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!row) throw new NotFoundError('The message was not found.');
      if (row.status === 'sent') throw new ConflictError('The message went out already.', { reason: 'ALREADY_SENT' });
      if (row.status === 'pending' || row.status === 'sending') return toDelivery(row);
      const details = { channel: row.channel, status: row.status, attemptCount: row.attemptCount };
      await row.update({ status: 'pending', attemptCount: 0, scheduledAt: new Date() }, { transaction });
      await this.auditLog.record(
        {
          actorUserId,
          action: 'notifications.retryDelivery',
          entityType: 'notification_delivery',
          entityId: deliveryId,
          details,
        },
        unit,
      );
      return toDelivery(row);
    });
  }

  /** Their worker stopped in the middle of the last attempt. */
  private async giveUpAbandoned(): Promise<void> {
    await DeliveryModel.update(
      { status: 'failed', lastError: 'The worker stopped while it was sending.' },
      { where: { status: 'sending', attemptCount: { [Op.gte]: MAX_ATTEMPTS }, scheduledAt: { [Op.lte]: new Date() } } },
    );
  }

  private claim(): Promise<DeliveryModel[]> {
    return this.sequelize.query(
      `UPDATE notifications.notification_delivery SET status = 'sending', attempt_count = attempt_count + 1,
              scheduled_at = now() + make_interval(mins => :minutes), updated_at = now()
        WHERE id IN (SELECT id FROM notifications.notification_delivery
                      WHERE status IN ('pending', 'failed', 'sending') AND attempt_count < :maxAttempts
                        AND scheduled_at <= now()
                      ORDER BY scheduled_at, id LIMIT :limit FOR UPDATE SKIP LOCKED)
        RETURNING *`,
      {
        replacements: { minutes: SENDING_MINUTES, maxAttempts: MAX_ATTEMPTS, limit: BATCH_SIZE },
        type: QueryTypes.SELECT,
        model: DeliveryModel,
        mapToModel: true,
      },
    );
  }

  private async send(row: DeliveryModel): Promise<void> {
    try {
      const { obstacle, messageId } = await this.senders[row.channel](row);
      if (obstacle) await row.update({ status: 'skipped', lastError: obstacle });
      else await row.update({ status: 'sent', providerMessageId: messageId, sentAt: new Date(), lastError: null });
    } catch (error) {
      const next = nextAttemptAt(row.attemptCount, new Date());
      await row.update({ status: 'failed', lastError: messageOf(error), ...(next && { scheduledAt: next }) });
      const about = { deliveryId: row.id as number, channel: row.channel, attempts: row.attemptCount };
      if (next) this.logger.warn('A message was not sent and is tried again.', about);
      else this.logger.error('A message was given up after its last attempt.', about);
    }
  }

  private async email({ recipient: to, subject, body: html, mailbox }: DeliveryModel): Promise<ISent> {
    if (!this.mailer.isConfigured()) return { obstacle: 'Email is not configured.' };
    return { messageId: await this.mailer.send({ to, subject, html, mailbox }) };
  }

  private async write({ recipient, body }: DeliveryModel): Promise<ISent> {
    if (!this.chat.isConfigured()) return { obstacle: 'Telegram is not configured.' };
    const chatId = await this.groups.findChat(recipient as Topic);
    if (chatId === null) return { obstacle: 'No Telegram group is connected.' };
    return { messageId: await this.chat.send(chatId, chatMessageSchema.parse(JSON.parse(body))) };
  }

  private async pushTo({ recipient, body }: DeliveryModel): Promise<ISent> {
    if (this.push.applicationKey === null) return { obstacle: 'Web Push is not configured.' };
    const browser = await PushSubscriptionModel.findByPk(Number(recipient));
    if (!browser) return { obstacle: 'The customer turned it off on this browser.' };
    if ((await this.push.send(browser, pushMessageSchema.parse(JSON.parse(body)))) === 'sent') return {};
    await browser.destroy();
    return { obstacle: 'The browser does not take messages any more.' };
  }
}

interface ISent {
  readonly messageId?: string;
  /** Why nothing can be sent, however often it is tried. */
  readonly obstacle?: string;
}
