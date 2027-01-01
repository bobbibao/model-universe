import { Query } from '@nestjs/cqrs';

export interface ICarrierLabels {
  /** The page of the carriers that prints them; `null` without a real waybill. */
  readonly url: string | null;
  readonly count: number;
}

/** The carriers' own labels of the real waybills of a batch, or of one waybill. */
export class FindCarrierLabelsQuery extends Query<ICarrierLabels> {
  constructor(readonly of: { readonly batchId: number } | { readonly shipmentId: number }) {
    super();
  }
}
