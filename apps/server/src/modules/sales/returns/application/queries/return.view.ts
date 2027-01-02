import type { IOrder } from '../../../orders/index.js';
import { codeOf, type ReturnStage, stageOf } from '../../domain/complaint.policy.js';
import type { IReturnLine, IReturnProps, ReturnRequest } from '../../domain/return.entity.js';
import type { ReturnRefusal } from '../../domain/return.policy.js';
import type { IReturnEvent } from '../ports/return.repository.interface.js';
import type { IReturnEvidence } from '../ports/return-evidence.store.interface.js';

type OrderLine = IOrder['lines'][number];

interface IReturnLineView
  extends IReturnLine, Pick<OrderLine, 'productId' | 'productName' | 'imageUrl' | 'unitPriceVnd'> {}

export interface IReturnView extends Omit<
  IReturnProps,
  'customerUserId' | 'processedByUserId' | 'isReplacementReserved' | 'confirmedByUserId' | 'lines'
> {
  /** Such as `KN12`; `null` before the shop confirmed the complaint. */
  readonly code: string | null;
  readonly stage: ReturnStage;
  readonly lines: readonly IReturnLineView[];
}

export interface IReturnEventView {
  readonly id: number;
  readonly action: IReturnEvent['action'];
  readonly version: number;
  /** What one of them wrote with this step. */
  readonly note: string | null;
  /** How the shop kept its word; staff do not see it. */
  readonly fulfillment: { readonly externalReference: string; readonly details: string } | null;
  readonly createdAt: Date;
}

export interface IReturnDetailView extends IReturnView {
  readonly evidence: readonly IReturnEvidence[];
  /** The oldest first. */
  readonly events: readonly IReturnEventView[];
}

/** What of an order can be returned, for its customer. */
export interface IReturnOptionsView {
  /** Why nothing can be returned now. */
  readonly refusal: ReturnRefusal | null;
  readonly deadline: Date | null;
  readonly lines: readonly { readonly orderItemId: number; readonly returnable: number }[];
  /** The newest first. */
  readonly returns: readonly IReturnView[];
}

export interface IReturnCustomer {
  readonly id: number;
  readonly name: string;
  readonly email: string;
  readonly phone: string | null;
}

export interface IAdminReturnRowView extends IReturnView {
  readonly customer: IReturnCustomer | null;
}

/** How much money an offer or a review may promise. */
interface IRefundLimits {
  /** For the whole order. */
  readonly orderVnd: number;
  readonly lines: readonly { readonly lineId: number; readonly maxVnd: number }[];
}

export interface IAdminReturnView extends IReturnDetailView {
  readonly customer: IReturnCustomer | null;
  readonly order: Pick<IOrder, 'totalVnd' | 'deliveredAt' | 'createdAt'>;
  /** `null` for staff. */
  readonly refundLimits: IRefundLimits | null;
}

export const toReturnView = (request: ReturnRequest, order: Pick<IOrder, 'lines'>): IReturnView => {
  const sold = new Map(order.lines.map((line) => [line.id, line]));
  const { lines, ...props } = request.props;
  const { id, orderId, status, customerNote, adminNote, receivedAt, processedAt, createdAt } = props;
  const { resolutionVersion, resolutionStatus, resolutionTerms, confirmedAt, isOpenedByShop, evidenceRequest } = props;
  return {
    id,
    code: codeOf(request.props),
    stage: stageOf(request.props, new Date()),
    orderId,
    status,
    customerNote,
    adminNote,
    receivedAt,
    processedAt,
    resolutionVersion,
    resolutionStatus,
    resolutionTerms,
    confirmedAt,
    isOpenedByShop,
    evidenceRequest,
    createdAt,
    lines: lines.flatMap((line) => {
      const bought = sold.get(line.orderItemId);
      if (!bought) return [];
      const { productId, productName, imageUrl, unitPriceVnd } = bought;
      return { ...line, productId, productName, imageUrl, unitPriceVnd };
    }),
  };
};

export const toEventView = ({ id, action, version, note, fulfillment, createdAt }: IReturnEvent): IReturnEventView => ({
  id,
  action,
  version,
  note: note ?? null,
  fulfillment: fulfillment ? { externalReference: fulfillment.externalReference, details: fulfillment.details } : null,
  createdAt,
});

/** Staff follow a return, but its money and the transfer are the admin's. */
export const withoutMoneyWork = (view: IAdminReturnView): IAdminReturnView => ({
  ...view,
  refundLimits: null,
  events: view.events.map((event) => ({ ...event, fulfillment: null })),
});
