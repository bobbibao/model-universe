import { Inject, Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { CancelPaymentLinksCommand } from './application/commands/cancel-payment-links/cancel-payment-links.command.js';
import { CreatePaymentLinkCommand } from './application/commands/create-payment-link/create-payment-link.command.js';
import { ReconcileAllOpenLinksCommand } from './application/commands/reconcile-all-open-links/reconcile-all-open-links.command.js';
import { ReconcilePayableCommand } from './application/commands/reconcile-payable/reconcile-payable.command.js';
import type { ILedgerKeeper, IPayableSource } from './application/ports/payable-source.interface.js';
import {
  type INewLedgerEntry,
  type IOrderTransfer,
  type IPaidRecord,
  type IPaymentLedger,
  type IPaymentSource,
  PAYMENT_LEDGER,
} from './application/ports/payment-ledger.interface.js';
import { type IPaymentGateway, PAYMENT_GATEWAY } from './application/ports/payment-gateway.interface.js';
import {
  type IPaymentLinkRepository,
  PAYMENT_LINK_REPOSITORY,
} from './application/ports/payment-link.repository.interface.js';
import { type IPaymentLinkView, toPaymentLinkView } from './application/queries/payment-link.view.js';
import type { IVerifiedMoney } from './application/commands/record-verified-transfer/record-verified-transfer.command.js';
import { CollectionRecorder } from './application/services/collection.recorder.js';
import { PayableRegistry } from './application/services/payable.registry.js';
import type { IPayableRef, IPayableSnapshot, PayableType, Locale } from './domain/payable.js';

export interface ICheckoutPayment {
  /** `null` while there is no QR to pay. */
  readonly payment: IPaymentLinkView | null;
  /** The last transfer was too small: the shop gives it back. */
  readonly underpaid: { readonly expectedVnd: number; readonly reference: string | null } | null;
}

/** What other modules and the worker may ask of payments. */
@Injectable()
export class PaymentsFacade {
  constructor(
    private readonly payables: PayableRegistry,
    @Inject(PAYMENT_LEDGER) private readonly ledger: IPaymentLedger,
    @Inject(PAYMENT_LINK_REPOSITORY) private readonly links: IPaymentLinkRepository,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: IPaymentGateway,
    private readonly commandBus: CommandBus,
    private readonly collections: CollectionRecorder,
  ) {}

  /** The module that owns a payable type calls this once at startup. */
  registerPayable(source: IPayableSource): void {
    this.payables.register(source);
  }

  /** The same for a module that keeps the ledger of its payments itself. */
  registerLedgerKeeper(keeper: ILedgerKeeper): void {
    this.payables.registerLedgerKeeper(keeper);
  }

  /** Locks the payable until the transaction ends; `NotFoundError` when there is none. */
  lockPayable(payable: IPayableRef, transaction: ITransaction): Promise<IPayableSnapshot> {
    return this.payables.get(payable, { transaction });
  }

  /** Records that were cancelled since then, received money and keep no deduction. */
  listRefundable(type: PayableType, cancelledSince: Date): Promise<number[]> {
    return this.payables.source(type).listRefundable(cancelledSince);
  }

  /** Everyone who records this transfer waits until the transaction ends. Take it before the lock on any record. */
  lockReference(externalReference: string, transaction: ITransaction): Promise<void> {
    return this.ledger.lockReference(externalReference, transaction);
  }

  /** The transfer is in a ledger of the shop, however its reference was written. */
  async isRecorded(externalReference: string, transaction: ITransaction): Promise<boolean> {
    return (await this.ledger.findByReference(externalReference, transaction)) !== null;
  }

  /** Every payment payOS confirmed for this record, the oldest first. */
  listSources(record: IPaidRecord, transaction: ITransaction): Promise<IPaymentSource[]> {
    return this.ledger.listSources(record, transaction);
  }

  /** The recorded money of these orders, the oldest first. */
  listTransfers(orderIds: readonly number[], transaction?: ITransaction): Promise<IOrderTransfer[]> {
    return this.ledger.listOfOrders(orderIds, transaction);
  }

  /** The upfront money of the order that went back to the customer. */
  refundedVnd(orderId: number, transaction: ITransaction): Promise<number> {
    return this.ledger.refundedVnd(orderId, transaction);
  }

  /** Upfront money of the order left the shop's account. */
  recordRefund(refund: Omit<INewLedgerEntry, 'kind'>, transaction: ITransaction): Promise<void> {
    return this.ledger.add({ ...refund, kind: 'refund' }, transaction);
  }

  /** What was left to pay came when the customer collected the goods. Lock the reference first, then the order. */
  recordCollection(
    orderId: number,
    money: IVerifiedMoney,
    staffUserId: number,
    transaction: ITransaction,
  ): Promise<void> {
    return this.collections.record(orderId, staffUserId, money, transaction);
  }

  /** Money another module already verified becomes the upfront payment of an order. */
  recordTransferredDeposit(deposit: Omit<INewLedgerEntry, 'kind'>, transaction: ITransaction): Promise<void> {
    return this.ledger.add({ ...deposit, kind: 'receipt' }, transaction);
  }

  /** Whether customers can pay with a QR of payOS. */
  get isOnline(): boolean {
    return this.gateway.isEnabled;
  }

  /** The QR for the upfront amount; an open one for the same amount is used again. */
  async openLink(payable: IPayableRef, ownerUserId: number, locale: Locale): Promise<void> {
    await this.commandBus.execute(new CreatePaymentLinkCommand(payable, ownerUserId, locale));
  }

  /** The QR for the part the customer chose to pay now. */
  openLinkFor(payable: IPayableRef, ownerUserId: number, chosenVnd: number, locale: Locale): Promise<IPaymentLinkView> {
    return this.commandBus.execute(new CreatePaymentLinkCommand(payable, ownerUserId, locale, chosenVnd));
  }

  /** Nothing may be paid any more. Best effort at payOS: money that still arrives is recorded or reported. */
  cancelLinks(payable: IPayableRef, reason: string): Promise<void> {
    return this.commandBus.execute(new CancelPaymentLinksCommand(payable, reason));
  }

  /** What the QR page of a checkout shows. */
  async findCheckoutPayment(checkoutSessionId: number, amountVnd: number): Promise<ICheckoutPayment> {
    const payable = { type: 'checkout_session', id: checkoutSessionId } as const;
    const link = await this.links.findPayable(payable, amountVnd, new Date());
    if (link) return { payment: toPaymentLinkView(link), underpaid: null };
    const underpaid = (await this.links.listByStatus(payable, ['UNDERPAID'])).at(-1)?.props;
    return {
      payment: null,
      underpaid: underpaid ? { expectedVnd: underpaid.amountVnd, reference: underpaid.externalReference } : null,
    };
  }

  /** Asks payOS once more whether the money arrived; with an owner, only for their own payment. */
  reconcile(payable: IPayableRef, ownerUserId?: number): Promise<void> {
    return this.commandBus.execute(new ReconcilePayableCommand(payable, ownerUserId));
  }

  /** The minute job: links whose webhook may be lost. */
  reconcileAllOpenLinks(): Promise<void> {
    return this.commandBus.execute(new ReconcileAllOpenLinksCommand());
  }
}
