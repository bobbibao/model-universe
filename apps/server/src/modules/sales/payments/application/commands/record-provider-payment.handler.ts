import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '../../../../../common/application/event-publisher.interface.js';
import {
  type ITransaction,
  type IUnitOfWork,
  UNIT_OF_WORK,
} from '../../../../../common/application/unit-of-work.interface.js';
import {
  type PaymentProblemDetectedPayload,
  paymentProblemDetectedEvent,
} from '../../../../../events/payments.events.js';
import { providerReference } from '../../domain/external-reference.js';
import type { PaymentLink } from '../../domain/payment-link.js';
import { nextPrepaymentKind, prepaymentRefusal, splitTransfer } from '../../domain/receipt.policy.js';
import { PayableRegistry } from '../payable.registry.js';
import type { IProviderTransaction } from '../ports/payment-gateway.interface.js';
import { type IPaymentLedger, PAYMENT_LEDGER } from '../ports/payment-ledger.interface.js';
import { type IPaymentLinkRepository, PAYMENT_LINK_REPOSITORY } from '../ports/payment-link.repository.interface.js';
import { ReceiptRecorder } from '../receipt.recorder.js';
import { RecordProviderPaymentCommand } from './record-provider-payment.command.js';

type Problem = Omit<PaymentProblemDetectedPayload, 'payable'>;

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

  execute({ payment }: RecordProviderPaymentCommand): Promise<boolean> {
    return this.unitOfWork.run(async (transaction) => {
      const link = await this.links.lockByProviderOrderCode(payment.providerOrderCode, transaction);
      if (!link) return false;
      const newTransactions = await this.ledger.addSources(link.props.id, payment, transaction);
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
      await this.links.save(link, transaction);
      await this.settle(link, payment.amountVnd, externalReference, transaction);
      return true;
    });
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
    const snapshot = await this.payables.get(payable, { transaction });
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
    const kind = nextPrepaymentKind(snapshot);
    const refusal = prepaymentRefusal(snapshot, kind, appliedVnd);
    if (refusal) {
      const reason = refusal.reason ?? refusal.message;
      return this.report(link, { ...transfer, problem: 'not_applicable', reason }, transaction);
    }

    await this.recorder.record(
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
    if (excessVnd > 0)
      await this.report(link, { ...transfer, problem: 'overpaid', unappliedVnd: excessVnd }, transaction);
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
