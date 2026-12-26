import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { CARRIER_GATEWAY, type ICarrierGateway } from '../../../shipments/ports/carrier-gateway.interface.js';
import { type IPrintBatchRepository, PRINT_BATCH_REPOSITORY } from '../../ports/print-batch.repository.interface.js';
import {
  type IShipmentRepository,
  SHIPMENT_REPOSITORY,
} from '../../../shipments/ports/shipment.repository.interface.js';
import { FindCarrierLabelsQuery, type ICarrierLabels } from './find-carrier-labels.query.js';

@QueryHandler(FindCarrierLabelsQuery)
export class FindCarrierLabelsHandler implements IQueryHandler<FindCarrierLabelsQuery> {
  constructor(
    @Inject(PRINT_BATCH_REPOSITORY) private readonly batches: IPrintBatchRepository,
    @Inject(SHIPMENT_REPOSITORY) private readonly shipments: IShipmentRepository,
    @Inject(CARRIER_GATEWAY) private readonly carriers: ICarrierGateway,
  ) {}

  async execute({ of }: FindCarrierLabelsQuery): Promise<ICarrierLabels> {
    const shipmentIds = 'shipmentId' in of ? [of.shipmentId] : (await this.batches.find(of.batchId))?.shipmentIds;
    const shipments = shipmentIds ? await this.shipments.list(shipmentIds) : [];
    if (shipments.length === 0) throw new NotFoundError('The requested record was not found.');
    const codes = shipments.flatMap(({ isLive, props }) => (isLive ? (props.trackingNumber ?? []) : []));
    return { url: codes.length > 0 ? await this.carriers.findLabelsUrl(codes) : null, count: codes.length };
  }
}
