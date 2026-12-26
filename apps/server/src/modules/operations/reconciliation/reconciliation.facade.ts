import { Inject, Injectable } from '@nestjs/common';
import { type IIncidentLog, INCIDENT_LOG } from '#common/application/incident-log.interface.js';
import {
  DIFFERENCE_KINDS,
  DifferenceFinder,
  type DifferenceKind,
  type IDifference,
} from './services/difference.finder.js';
import { ProductGapsService } from './services/product-gaps.service.js';

const PROBLEMS: Readonly<Record<DifferenceKind, string>> = {
  order_deposit: 'The upfront money of an order differs from its transfers.',
  order_collection: 'A paid order does not have all its money, or an unpaid one has it.',
  order_refund: 'An order got more money back than it paid.',
  hold_deposit: 'The deposit of a hold differs from its transfers.',
  unbooked_transfer: 'payOS confirmed money that no order or hold has.',
  unbooked_refund: 'A refund was paid out, but the ledger does not have it.',
  product_stock: 'The stock of a product differs from its movements.',
  order_stock: 'The stock an order took differs from its products.',
  hold_stock: 'The stock a hold took differs from its goods.',
};

const describe = ({ recordId, productId, expected, actual }: IDifference): string =>
  `#${recordId}${productId === null ? '' : ` (product #${productId})`}: ${expected} / ${actual}`;

/** What the worker may ask of the reconciliation. */
@Injectable()
export class ReconciliationFacade {
  constructor(
    private readonly finder: DifferenceFinder,
    @Inject(INCIDENT_LOG) private readonly incidents: IIncidentLog,
    private readonly gaps: ProductGapsService,
  ) {}

  /** The job every ten minutes: what is missing of the products on sale. */
  checkProducts(): Promise<void> {
    return this.gaps.check();
  }

  /** The daily job: staff find each kind of difference among the incidents. Nothing is corrected by itself. */
  async reportDifferences(): Promise<void> {
    const differences = await this.finder.find();
    for (const kind of DIFFERENCE_KINDS) {
      const found = differences.filter((difference) => difference.kind === kind);
      if (found.length)
        this.incidents.report({
          source: 'worker',
          where: 'daily reconciliation',
          code: kind,
          message: PROBLEMS[kind],
          detail: `${found.length} found (expected / actual). ${found.map(describe).join('; ')}`,
        });
    }
  }
}
