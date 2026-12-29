import { Inject, Injectable } from '@nestjs/common';
import { NotFoundError } from '#common/domain/errors.js';
import { findApplication, type IKnownApplication } from '../../domain/known-application.policy.js';
import {
  AUTHORIZATION_SERVER,
  type IAuthorizationServer,
  type IBrowser,
  type IConnectionRequest,
} from '../ports/authorization-server.interface.js';
import { ConnectionChecker } from './connection.checker.js';

@Injectable()
export class ConnectionRequestReader {
  constructor(
    @Inject(AUTHORIZATION_SERVER) private readonly server: IAuthorizationServer,
    private readonly checker: ConnectionChecker,
  ) {}

  /** `NotFoundError` when nothing waits for an answer in this browser under this id. */
  async read(
    id: string,
    browser: IBrowser,
  ): Promise<{ readonly request: IConnectionRequest; readonly application: IKnownApplication }> {
    const request = (await this.checker.isOn()) ? await this.server.findRequest(id, browser) : null;
    const application = findApplication(request?.clientId);
    if (!request || !application)
      throw new NotFoundError('This request has ended.', { reason: 'CONNECTION_REQUEST_ENDED' });
    return { request, application };
  }
}
