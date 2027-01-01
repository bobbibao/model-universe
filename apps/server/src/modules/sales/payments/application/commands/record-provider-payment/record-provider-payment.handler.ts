import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { type PaymentProblemDetectedPayload, paymentProblemDetectedEvent } from '#events/payments.events.js';
import { DomainError } from '#common/domain/domain.error.js';
import { providerReference } from '../../../domain/external-reference.js';
import type { PaymentLink } from '../../../domain/payment-link.entity.js';
import { nextPrepaymentKind, prepaymentRefusal, splitTransfer } from '../../../domain/receipt.policy.js';
import type { ILedgerKeeper } from '../../ports/payable-source.interface.js';
import { PayableRegistry } from '../../services/payable.registry.js';
import type { IProviderPayment, IProviderTransaction } from '../../ports/payment-gateway.interface.js';
import { type IPaymentLedger, PAYMENT_LEDGER } from '../../ports/payment-ledger.interface.js';
import { type IPaymentLinkRepository, PAYMENT_LINK_REPOSITORY } from '../../ports/payment-link.repository.interface.js';
import { ReceiptRecorder } from '../../services/receipt.recorder.js';
import { RecordProviderPaymentCommand } from './record-provider-payment.command.js';

type Problem = Omit<PaymentProblemDetectedPayload, 'payable'>;

/** The same payment would be refused again, so sending it again helps nobody. */
const isFinalRefusal = (error: unknown): error is DomainError =>
  error instanceof DomainError && error.code !== 'unavailable' && !error.isRetryable;

/** Lock order, here and in every other money command: link, bank reference, payable. */
@CommandHandler(RecordProviderPaymentCommand)
export class RecordProviderPaymentHandler implements ICommandHandler<RecordProviderPaymentCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PAYMENT_LINK_REPOSITORY) private readonly links: IPaymentLinkRepository,
    @Inject(PAYMENT_LEDGER) private readonly ledger: IPaymentLedger,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly payables: PayableRegistry,
    private readonly recorder: ReceiptRecorder,
  ) {}

  async execute({ payment }: RecordProviderPaymentCommand): Promise<boolean> {
    try {
      return await this.unitOfWork.run((transaction) => this.record(payment, null, transaction));
    } catch (error) {
      if (!isFinalRefusal(error)) throw error;
      // The payable's module will never take this money. Nothing is left of the first attempt: keep the payment, tell
      // staff, and stop payOS from sending it again.
      return this.unitOfWork.run((transaction) => this.record(payment, error, transaction));
    }
  }

  private async record(
    payment: IProviderPayment,
    refusal: DomainError | null,
    transaction: ITransaction,
  ): Promise<boolean> {
    const link = await this.links.lockByProviderOrderCode(payment.providerOrderCode, transaction);
    if (!link) return false;
    const newTransactions = await this.ledger.addSources(link.props.id, payment, transaction);
    const keeper = this.payables.ledgerKeeper(link.props.payable.type);
    if (keeper && !refusal) {
      await this.handOver(keeper, link, payment, newTransactions, transaction);
      return true;
    }
    if (link.isPaid) {
      await this.reportSecondPayment(link, newTransactions, transaction);
      return true;
    }
    const { status, externalReference: previousReference, amountVnd: expectedVnd } = link.props;
    const externalReference = providerReference(payment.transactions[0]?.reference, payment.providerOrderCode);
    const isRepeatedUnderpayment =
      status === 'UNDERPAID' && previousReference === externalReference && payment.amountVnd < expectedVnd;
    if (isRepeatedUnderpayment) return true;

    link.confirm(payment.amountVnd, externalReference, new Date());
    if (refusal) await this.reportUnapplied(link, payment.amountVnd, externalReference, refusal, transaction);
    else await this.settle(link, payment.amountVnd, externalReference, transaction);
    await this.links.save(link, transaction);
    return true;
  }

  /** Every transfer goes to the module that keeps the ledger, also one that is too small or came too late. */
  private async handOver(
    keeper: ILedgerKeeper,
    link: PaymentLink,
    { providerOrderCode, amountVnd, transactions }: IProviderPayment,
    newTransactions: readonly IProviderTransaction[],
    transaction: ITransaction,
  ): Promise<void> {
    const { id: linkId, payable, amountVnd: expectedVnd } = link.props;
    const transfers = transactions.map((source) => ({
      source,
      externalReference: providerReference(source.reference, providerOrderCode),
    }));
    const [first] = transfers;
    // payOS names the transactions of a paid link sooner or later; the next check asks again.
    if (!first) return;
    // All before the record, and always in the same order.
    for (const reference of transfers.map(({ externalReference }) => externalReference).toSorted())
      await this.ledger.lockReference(reference, transaction);
    for (const { source, externalReference } of transfers) {
      const transfer = { amountVnd: source.amountVnd, externalReference, expectedVnd, linkId };
      const isBooked = await keeper.bookTransfer(payable.id, transfer, transaction);
      if (isBooked || !newTransactions.includes(source)) continue;
      const { amountVnd: transferredVnd } = source;
      const money = { transferredVnd, expectedVnd, unappliedVnd: transferredVnd, externalReference };
      const reason = 'PAYMENT_REFERENCE_REUSED';
      await this.report(link, { ...money, problem: 'not_applicable', reason }, transaction);
    }
    link.confirm(amountVnd, first.externalReference, new Date());
    await this.links.save(link, transaction);
  }

  private async settle(
    link: PaymentLink,
    transferredVnd: number,
    externalReference: string,
    transaction: ITransaction,
  ): Promise<void> {
    const { payable, amountVnd: expectedVnd, providerOrderCode } = link.props;
    const transfer = { transferredVnd, expectedVnd, unappliedVnd: transferredVnd, externalReference };
    if (!link.isPaid) return this.report(link, { ...transfer, problem: 'underpaid' }, transaction);

    await this.ledger.lockReference(externalReference, transaction);
    const current = await this.payables.get(payable, { transaction });
    // A checkout session has no order yet: what the customer agreed to is the QR they paid.
    const snapshot = payable.type === 'order' ? current : { ...current, upfrontDueVnd: expectedVnd };
    const recorded = await this.ledger.findByReference(externalReference, transaction);
    if (recorded) {
      // Staff may have entered this very transfer from the bank statement before payOS reported it.
      const isCounted = payable.type === 'order' && recorded.orderId === payable.id && recorded.kind !== 'refund';
      const unappliedVnd = isCounted ? Math.max(0, transferredVnd - recorded.amountVnd) : transferredVnd;
      if (unappliedVnd === 0) return;
      const reason = 'PAYMENT_REFERENCE_REUSED';
      return this.report(link, { ...transfer, problem: 'not_applicable', unappliedVnd, reason }, transaction);
    }

    const { appliedVnd, excessVnd } = splitTransfer(snapshot, transferredVnd);
    const kind = nextPrepaymentKind(payable.type, snapshot);
    const refusal = prepaymentRefusal(snapshot, kind, appliedVnd);
    if (refusal) return this.reportUnapplied(link, transferredVnd, externalReference, refusal, transaction);

    const orderId = await this.recorder.record(
      {
        payable,
        snapshot,
        kind,
        amountVnd: appliedVnd,
        externalReference,
        actorUserId: snapshot.ownerUserId,
        reason: `payOS verified payment, link ${providerOrderCode}`,
        verifiedBy: 'payos',
      },
      transaction,
    );
    link.assignOrder(orderId);
    if (excessVnd > 0)
      await this.report(link, { ...transfer, problem: 'overpaid', unappliedVnd: excessVnd }, transaction);
  }

  /** The whole transfer belongs to the customer: nothing in the shop can take it. */
  private reportUnapplied(
    link: PaymentLink,
    transferredVnd: number,
    externalReference: string,
    refusal: DomainError,
    transaction: ITransaction,
  ): Promise<void> {
    const problem = {
      problem: 'not_applicable',
      transferredVnd,
      expectedVnd: link.props.amountVnd,
      unappliedVnd: transferredVnd,
      externalReference,
      reason: refusal.reason ?? refusal.message,
    } as const;
    return this.report(link, problem, transaction);
  }

  /** Another transfer into a link that is already settled: staff must give it back. */
  private async reportSecondPayment(
    link: PaymentLink,
    newTransactions: readonly IProviderTransaction[],
    transaction: ITransaction,
  ): Promise<void> {
    const { providerOrderCode, externalReference: settledReference } = link.props;
    // It was settled without a transaction, and this is the one that was missing.
    if (settledReference === providerReference(undefined, providerOrderCode)) return;
    for (const { reference, amountVnd } of newTransactions)
      await this.report(
        link,
        {
          problem: 'not_applicable',
          transferredVnd: amountVnd,
          expectedVnd: 0,
          unappliedVnd: amountVnd,
          externalReference: providerReference(reference, providerOrderCode),
          reason: 'ALREADY_PAID',
        },
        transaction,
      );
  }

  private report(link: PaymentLink, problem: Problem, transaction: ITransaction): Promise<void> {
    const { payable } = link.props;
    return this.events.publish([paymentProblemDetectedEvent.of({ payable, ...problem })], { transaction });
  }
}
