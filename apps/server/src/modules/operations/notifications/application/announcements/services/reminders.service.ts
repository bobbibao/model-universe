import { Inject, Injectable } from '@nestjs/common';
import { transferMemo } from '@mu/domain';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { type IOrder, OrdersFacade } from '../../../../../sales/orders/index.js';
import { vndText } from '../shared/notice-email.js';
import { type IAlert, NoticesService } from '../../notices/services/notices.service.js';

const HOUR_MS = 3_600_000;
const HOURS_PER_DAY = 24;
const BATCH_SIZE = 100;

const lateOrderAlert = (order: IOrder, now: number): IAlert => {
  const hours = Math.floor((now - order.createdAt.getTime()) / HOUR_MS);
  const isDayOld = hours >= HOURS_PER_DAY;
  return {
    kind: 'confirmation_overdue',
    orderId: order.id,
    dedupeKey: `order:${order.id}:confirm-overdue:${isDayOld ? 'day' : 'first'}`,
    title: `Đơn #${transferMemo(order.id)} chờ xác nhận ${isDayOld ? `${Math.floor(hours / HOURS_PER_DAY)} ngày` : `${hours} giờ`}`,
    lines: [
      `Khách: ${order.recipientName} · ${vndText(order.totalVnd)}`,
      'Khách đang thấy đơn "Đang chuẩn bị hàng". Hãy kiểm tra và xác nhận để tạo vận đơn.',
    ],
  };
};

/** What nobody did in time. A reminder is saved once, however often the job runs. */
@Injectable()
export class RemindersService {
  constructor(
    private readonly orders: OrdersFacade,
    private readonly notices: NoticesService,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  /** An order waits an hour for its confirmation, then a day. */
  async remind(): Promise<void> {
    const now = Date.now();
    for (const order of await this.orders.listToConfirm(new Date(now - HOUR_MS), BATCH_SIZE))
      await this.unitOfWork.run((transaction) => this.notices.alertAdmins(lateOrderAlert(order, now), transaction));
  }
}
