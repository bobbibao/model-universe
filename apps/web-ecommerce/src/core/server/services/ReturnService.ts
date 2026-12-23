import CatalogIntakeModel from '../database/client/models/CatalogIntake.Model';
import { lockCatalog } from './catalog/CatalogTreeService';
import { Op, Transaction, WhereOptions } from 'sequelize';
import OrderModel from '../database/client/models/Order.Model';
import OrderItemModel from '../database/client/models/OrderItem.Model';
import ProductModel from '../database/client/models/Product.Model';
import ReturnRequestModel, { ReturnStatus } from '../database/client/models/ReturnRequest.Model';
import ReturnItemModel, {
  RESTOCKABLE_CONDITIONS,
  RETURN_CONDITIONS,
  RETURN_REASONS,
  ReturnCondition,
  ReturnReason,
} from '../database/client/models/ReturnItem.Model';
import UserModel from '../database/internal/models/User.Model';
import DatabaseProvider from '../database/Database.Provider';
import HttpError from '../../../shared/server/utils/HttpError';
import EvidenceService, { isVideo } from './EvidenceService';
import NotificationDispatchService from './NotificationDispatchService';
import { transferMemo } from '../../../shared/payment';
import { allocateVnd } from '../../../shared/money-allocation';
import { escapeHtml, renderServiceNoticeEmail } from './mail/EmailTemplate';
import { orderUrl } from './delivery/Messages';
import { formatVND } from '../../../shared/server/utils/utils';
import { asTrimmedString, toInteger } from '../../../shared/server/utils/ValidationUtils';

// Returns: a customer asks to return lines of a delivered order within the return window; an admin receives
// (with each line's condition and refund) or rejects the request, once. Neither step changes stock or the
// order: stock changes only when an admin explicitly restocks a received line in sellable condition, and the
// refund is recorded here and paid outside the system (cash on delivery shop).

export const RETURN_WINDOW_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_NOTE_LENGTH = 1000;
const STATUSES: ReturnStatus[] = ['REQUESTED', 'RECEIVED', 'REJECTED'];

const itemsInclude = {
  model: ReturnItemModel,
  as: 'items',
  include: [
    {
      model: OrderItemModel,
      as: 'orderItem',
      attributes: ['id', 'productId', 'productName', 'imageUrl', 'quantity', 'unitPrice'],
    },
  ],
};

// Delivery date of an order; orders delivered before `deliveredAt` existed fall back to their last update.
const deliveredOn = (order: OrderModel): Date => new Date(order.deliveredAt ?? order.updatedAt);

const returnDeadline = (order: OrderModel): Date =>
  new Date(deliveredOn(order).getTime() + RETURN_WINDOW_DAYS * DAY_MS);

export default class ReturnService {
  // What the customer paid for each order line: its value less its share of the order discount (whole VND).
  // The refund proposed for a returned line is capped at the paid share of the returned quantity.
  private async paidLineValues(orderId: number, transaction?: Transaction): Promise<Map<number, number>> {
    const order = await OrderModel.findByPk(orderId, { attributes: ['id', 'discount'], transaction });
    const lines = await OrderItemModel.findAll({
      where: { orderId },
      attributes: ['id', 'quantity', 'unitPrice'],
      transaction,
    });
    if (!order || !lines.length) return new Map();
    const values = lines.map((line) => ({ id: line.id, valueVnd: line.quantity * line.unitPrice }));
    const discounts = allocateVnd(Math.min(order.discount || 0, values.reduce((sum, line) => sum + line.valueVnd, 0)), values);
    return new Map(values.map((line) => [line.id, line.valueVnd - (discounts.get(line.id) || 0)]));
  }

  private static refundCap(paid: Map<number, number>, orderItem: OrderItemModel, quantity: number): number {
    const lineValue = orderItem.unitPrice * orderItem.quantity;
    const net = paid.get(orderItem.id) ?? lineValue;
    return orderItem.quantity > 0 ? Math.floor((net * quantity) / orderItem.quantity) : 0;
  }

  // Quantity of each order line already covered by returns that were not rejected.
  private async requestedQuantities(orderId: number, transaction?: Transaction): Promise<Map<number, number>> {
    const items = await ReturnItemModel.findAll({
      include: [
        {
          model: ReturnRequestModel,
          as: 'returnRequest',
          attributes: [],
          where: { orderId, status: { [Op.ne]: 'REJECTED' } },
        },
      ],
      transaction,
    });
    const quantities = new Map<number, number>();
    items.forEach((item) => quantities.set(item.orderItemId, (quantities.get(item.orderItemId) || 0) + item.quantity));
    return quantities;
  }

  // Why an order cannot be returned (undefined when it can).
  private ineligibility(order: OrderModel): string | undefined {
    if (order.status !== 'DELIVERED') return 'Only delivered orders can open a return request.';
    if (Date.now() > returnDeadline(order).getTime()) {
      return `The ${RETURN_WINDOW_DAYS}-day return request window has ended.`;
    }
    return undefined;
  }

  // Return information for one of the customer's orders: deadline, what can still be returned, and requests.
  async getForOrder(userId: number, orderId: number) {
    const order = await OrderModel.findOne({
      where: { id: orderId, userId },
      include: [{ model: OrderItemModel, as: 'items' }],
    });
    if (!order) throw HttpError.notFound('Order not found.');
    const requested = await this.requestedQuantities(orderId);
    const returns = await ReturnRequestModel.findAll({
      where: { orderId, userId },
      attributes: ['id', 'status', 'resolutionStatus', 'customerNote', 'adminNote', 'receivedAt', 'processedAt', 'createdAt'],
      include: [itemsInclude],
      order: [['createdAt', 'DESC']],
    });
    const blocked = this.ineligibility(order);
    return {
      canRequest: !blocked,
      blockedReason: blocked ?? null,
      deadline: order.status === 'DELIVERED' ? returnDeadline(order) : null,
      lines: ((order.get('items') as OrderItemModel[]) || []).map((item) => ({
        orderItemId: item.id,
        returnable: Math.max(0, item.quantity - (requested.get(item.id) || 0)),
      })),
      returns,
    };
  }

  async create(userId: number, data: Record<string, unknown>) {
    const orderId = toInteger(data.orderId);
    const note = asTrimmedString(data.note);
    const rawItems = Array.isArray(data.items) ? data.items : [];
    if (!orderId) throw HttpError.badRequest('Invalid order.');

    const requestId = await DatabaseProvider.getInstance().transaction(async (transaction) => {
      // Locking the order serialises concurrent requests for it, so quantities cannot be claimed twice.
      const order = await OrderModel.findOne({
        where: { id: orderId, userId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!order) throw HttpError.notFound('Order not found.');
      const blocked = this.ineligibility(order);
      if (blocked) throw HttpError.badRequest(blocked);

      const orderItems = new Map(
        (await OrderItemModel.findAll({ where: { orderId }, transaction })).map((item) => [item.id, item]),
      );
      const requested = await this.requestedQuantities(orderId, transaction);
      const errors: string[] = [];
      const seen = new Set<number>();
      const lines = rawItems.map((raw) => {
        const orderItemId = toInteger(raw?.orderItemId) || 0;
        const quantity = toInteger(raw?.quantity) || 0;
        const reason = asTrimmedString(raw?.reason) as ReturnReason;
        const orderItem = orderItems.get(orderItemId);
        if (!orderItem || seen.has(orderItemId)) {
          errors.push('This return line does not belong to the order.');
          return null;
        }
        seen.add(orderItemId);
        const returnable = orderItem.quantity - (requested.get(orderItemId) || 0);
        if (quantity < 1 || quantity > returnable) {
          errors.push(`${orderItem.productName}: at most ${Math.max(0, returnable)} units can be requested.`);
        }
        if (!RETURN_REASONS.includes(reason))
          errors.push(`${orderItem.productName}: choose a supported return reason.`);
        return { orderItemId, quantity, reason };
      });
      if (lines.length === 0) errors.push('Select at least one model.');
      if (note.length > MAX_NOTE_LENGTH) errors.push(`Details must be at most ${MAX_NOTE_LENGTH} characters.`);
      if (errors.length > 0) throw HttpError.badRequest('The return request is invalid.', errors);

      const request = await ReturnRequestModel.create(
        { orderId, userId, customerNote: note || null, resolutionStatus: 'pending' },
        { transaction },
      );
      // A return needs a video of the parcel being opened and the problem (owner decision 2026-10-20); the owner then
      // reviews it and settles the refund with the customer directly.
      const evidence =
        Array.isArray(data.evidenceIds) && data.evidenceIds.length
          ? await new EvidenceService().bind(data.evidenceIds, userId, 'return', request.id, transaction)
          : [];
      if (!evidence.some((file) => isVideo(file.mimeType)))
        throw HttpError.badRequest(
          'Attach a video of opening the parcel that shows the problem.',
          undefined,
          'RETURN_VIDEO_REQUIRED',
        );
      await ReturnItemModel.bulkCreate(
        lines.map((line) => ({ ...line, returnRequestId: request.id })),
        { transaction },
      );
      await new NotificationDispatchService().alertAdmins(
        {
          kind: 'return_requested',
          orderId: order.id,
          dedupeKey: `return:${request.id}:requested`,
          title: `Yêu cầu đổi trả mới · đơn #${transferMemo(order.id)}`,
          content: [
            ...lines.map((line) => `${line!.quantity} × ${orderItems.get(line!.orderItemId)!.productName} (${line!.reason})`),
            note ? `Khách ghi: ${note.slice(0, 300)}` : '',
            'Xem video mở hàng ở Quản trị → Đổi trả',
          ]
            .filter(Boolean)
            .join('\n'),
        },
        transaction,
      );
      return request.id;
    });
    return ReturnRequestModel.findByPk(requestId, { include: [itemsInclude] });
  }

  private async admin(actorUserId: number) {
    const actor = await UserModel.findByPk(actorUserId);
    if (!actor?.isActive || actor.role !== 'ADMIN') throw HttpError.forbidden();
  }

  async listAdmin(status: string | undefined, limit: number, offset: number) {
    const where: WhereOptions = STATUSES.includes(status as ReturnStatus) ? { status } : {};
    return ReturnRequestModel.findAndCountAll({
      where,
      include: [itemsInclude, { model: UserModel, as: 'user', attributes: ['id', 'firstName', 'lastName', 'email'] }],
      // Waiting requests first (ENUM declaration order), then the newest.
      order: [
        ['status', 'ASC'],
        ['createdAt', 'DESC'],
      ],
      limit,
      offset,
      distinct: true,
    });
  }

  async getAdmin(id: number) {
    const request = await ReturnRequestModel.findByPk(id, {
      include: [
        itemsInclude,
        { model: UserModel, as: 'user', attributes: ['id', 'firstName', 'lastName', 'email', 'phone'] },
        { model: OrderModel, as: 'order', attributes: ['id', 'deliveredAt', 'total', 'createdAt'] },
      ],
    });
    if (!request) throw HttpError.notFound('Support request not found.');
    const paid = await this.paidLineValues(request.orderId);
    for (const item of (request.get('items') as ReturnItemModel[]) || []) {
      const orderItem = item.get('orderItem') as OrderItemModel | undefined;
      if (orderItem) item.setDataValue('maxRefund' as never, ReturnService.refundCap(paid, orderItem, item.quantity) as never);
    }
    request.setDataValue('evidence', await new EvidenceService().list(request.userId, 'return', id));
    return request;
  }

  // Receive (with each line's condition and refund) or reject a waiting request. Stock is not changed here.
  async intake(adminId: number, id: number, data: Record<string, unknown>) {
    await this.admin(adminId);
    const decision = asTrimmedString(data.decision) as ReturnStatus;
    const adminNote = asTrimmedString(data.adminNote);
    if (decision !== 'RECEIVED' && decision !== 'REJECTED') throw HttpError.badRequest('Invalid review decision.');
    if (decision === 'REJECTED' && !adminNote) throw HttpError.badRequest('A rejection reason is required.');
    if (adminNote.length > MAX_NOTE_LENGTH)
      throw HttpError.badRequest(`Details must be at most ${MAX_NOTE_LENGTH} characters.`);

    await DatabaseProvider.getInstance().transaction(async (transaction) => {
      const request = await ReturnRequestModel.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!request) throw HttpError.notFound('Support request not found.');
      if (request.status !== 'REQUESTED') throw HttpError.conflict('This request was already reviewed.');
      if (decision === 'REJECTED' && request.resolutionStatus === 'accepted')
        throw HttpError.conflict(
          'An accepted support agreement must be fulfilled; it cannot be rejected unilaterally.',
        );
      const now = new Date();
      let refundTotal = 0;

      if (decision === 'RECEIVED') {
        const items = await ReturnItemModel.findAll({
          where: { returnRequestId: id },
          include: [
            { model: OrderItemModel, as: 'orderItem', attributes: ['id', 'productName', 'unitPrice', 'quantity'] },
          ],
          transaction,
        });
        const paid = await this.paidLineValues(request.orderId, transaction);
        const inputs = new Map((Array.isArray(data.items) ? data.items : []).map((raw) => [toInteger(raw?.id), raw]));
        const errors: string[] = [];
        const updates = items.map((item) => {
          const orderItem = item.get('orderItem') as OrderItemModel;
          const raw = inputs.get(item.id);
          const condition = asTrimmedString(raw?.condition) as ReturnCondition;
          const refundAmount = toInteger(raw?.refundAmount);
          const maxRefund = ReturnService.refundCap(paid, orderItem, item.quantity);
          if (!RETURN_CONDITIONS.includes(condition))
            errors.push(`${orderItem.productName}: choose the received condition.`);
          if (refundAmount === undefined || refundAmount < 0 || refundAmount > maxRefund) {
            errors.push(`${orderItem.productName}: the proposed refund must be from 0 to ${maxRefund} VND.`);
          }
          return { item, condition, refundAmount: refundAmount as number };
        });
        if (errors.length > 0) throw HttpError.badRequest('The item receipt details are invalid.', errors);
        for (const update of updates) {
          await update.item.update({ condition: update.condition, refundAmount: update.refundAmount }, { transaction });
        }
        refundTotal = updates.reduce((sum, update) => sum + update.refundAmount, 0);
      }

      await request.update(
        {
          status: decision,
          adminNote: adminNote || null,
          receivedAt: decision === 'RECEIVED' ? now : null,
          processedAt: now,
          processedBy: adminId,
        },
        { transaction },
      );
      await this.notifyDecision(request, decision, adminNote, refundTotal, transaction);
    });
    return this.getAdmin(id);
  }

  // Tells the customer the shop received or rejected their return, in the inbox and by email (once per request).
  private async notifyDecision(
    request: ReturnRequestModel,
    decision: ReturnStatus,
    adminNote: string,
    refundTotal: number,
    transaction: Transaction,
  ) {
    const orderCode = transferMemo(request.orderId);
    const received = decision === 'RECEIVED';
    const title = received ? 'Shop đã nhận hàng trả lại' : 'Yêu cầu trả hàng chưa được chấp nhận';
    const details = [
      { label: 'Đơn hàng', value: `#${orderCode}`, isHighlight: true },
      { label: 'Yêu cầu hỗ trợ', value: `#${request.id}` },
      ...(received ? [{ label: 'Số tiền shop đề xuất hoàn', value: formatVND(refundTotal) }] : []),
      ...(adminNote ? [{ label: received ? 'Ghi chú của shop' : 'Lý do', value: escapeHtml(adminNote) }] : []),
    ];
    await new NotificationDispatchService().notifyCustomer(
      {
        userId: request.userId,
        kind: received ? 'order_return_received' : 'order_return_rejected',
        entityId: request.orderId,
        dedupeKey: `return:${request.id}:${received ? 'received' : 'rejected'}`,
        details: {
          orderCode,
          returnId: request.id,
          ...(received ? { proposedRefundVnd: refundTotal } : {}),
          ...(adminNote ? { reason: adminNote } : {}),
        },
        email: {
          subject: `${title} (đơn #${orderCode})`,
          body: renderServiceNoticeEmail({
            badge: 'Trả hàng',
            title,
            message: received
              ? 'Shop đã nhận lại mô hình bạn gửi trả và ghi nhận tình trạng hàng. Khoản hoàn tiền sẽ được thống nhất với bạn trong yêu cầu hỗ trợ.'
              : 'Shop đã xem yêu cầu trả hàng của bạn nhưng chưa thể chấp nhận. Bạn có thể xem lý do và liên hệ shop nếu cần.',
            details,
            actionButton: { text: 'Xem đơn hàng', url: orderUrl() },
          }),
        },
      },
      transaction,
    );
  }

  // The only step that changes stock: puts a received line in sellable condition back into stock, once.
  async restockItem(returnId: number, itemId: number, actorUserId: number) {
    await this.admin(actorUserId);
    await DatabaseProvider.getInstance().transaction(async (transaction) => {
      const item = await ReturnItemModel.findOne({
        where: { id: itemId, returnRequestId: returnId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!item) throw HttpError.notFound('Return line not found.');
      const request = await ReturnRequestModel.findByPk(returnId, { transaction });
      if (request?.status !== 'RECEIVED')
        throw HttpError.badRequest('Only physically received items can be restocked.');
      if (!item.condition || !RESTOCKABLE_CONDITIONS.includes(item.condition)) {
        throw HttpError.badRequest('Damaged models cannot return to sellable stock.');
      }
      if (item.restockedAt) throw HttpError.conflict('This line has already been restocked.');
      await lockCatalog(transaction);
      const orderItem = await OrderItemModel.findByPk(item.orderItemId, { transaction });
      const original = orderItem ? await ProductModel.findByPk(orderItem.productId, { transaction }) : null;
      const product = original
        ? await ProductModel.findByPk(original.catalogCanonicalId ?? original.id, { transaction, lock: transaction.LOCK.UPDATE })
        : null;
      if (!product) throw HttpError.notFound('The original model no longer exists.');
      await CatalogIntakeModel.create({ productId: product.id, sourceType: 'return', sourceId: String(item.id), quantity: item.quantity, unitCostVnd: product.importPrice, actorUserId: actorUserId ?? null, snapshot: { returnId, orderItemId: item.orderItemId, originalProductId: orderItem!.productId, condition: item.condition } }, { transaction });
      await product.update({ stock: product.stock + item.quantity }, { transaction });
      await item.update({ restockedAt: new Date() }, { transaction });
    });
    return this.getAdmin(returnId);
  }
}
