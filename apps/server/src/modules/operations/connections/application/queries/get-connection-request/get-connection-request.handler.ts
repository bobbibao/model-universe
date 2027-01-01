import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ConnectionRequestReader } from '../../services/connection-request.reader.js';
import { GetConnectionRequestQuery, type IConnectionRequestView } from './get-connection-request.query.js';

@QueryHandler(GetConnectionRequestQuery)
export class GetConnectionRequestHandler implements IQueryHandler<GetConnectionRequestQuery> {
  constructor(private readonly requests: ConnectionRequestReader) {}

  async execute({ requestId, audience, browser }: GetConnectionRequestQuery): Promise<IConnectionRequestView> {
    const { request, application } = await this.requests.read(requestId, audience, browser);
    return {
      application: application.name,
      returnHost: new URL(request.returnAddress).host,
      isOnOwnComputer: application.returnsTo === 'own-computer',
      scopes: request.scopes,
    };
  }
}
