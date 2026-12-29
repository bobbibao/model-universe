import type { IncomingMessage, ServerResponse } from 'node:http';
import { Inject, Injectable, Logger } from '@nestjs/common';
import Provider, { errors, type Interaction } from 'oidc-provider';
import { type IIncidentLog, INCIDENT_LOG } from '#common/application/incident-log.interface.js';
import { PublicWebReader } from '#platform/http/public-web.reader.js';
import type {
  IAccessToken,
  IAuthorizationServer,
  IBrowser,
  IConnectionRequest,
} from '../../application/ports/authorization-server.interface.js';
import { ConnectionChecker } from '../../application/services/connection.checker.js';
import { CONNECTION_SCOPES, connectionScopesIn } from '../../domain/connection-scope.js';
import type { INewConnection } from '../../domain/connection.entity.js';
import { OauthRecordRepository } from '../persistence/oauth-record.repository.js';
import { AUTHORIZATION_OPTIONS, type IAuthorizationOptions } from './authorization-options.interface.js';
import { providerConfiguration, SESSION_COOKIE } from './provider-configuration.js';

/** Where the applications work, and what each of their tokens is for. */
const ENDPOINT = '/api/mcp/admin';
/** The page of the admin site that asks the person. */
const CONSENT_PAGE = '/admin/ai/connections/allow';
/** Every connection starts from nothing: who allowed the last one in this browser is not who is asked now. */
const withoutSession = (cookies = ''): string =>
  cookies
    .split(';')
    .filter((cookie) => !cookie.trim().startsWith(SESSION_COOKIE))
    .join(';');
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');

/** `oidc-provider`, on the tables of this module. Everything it says about addresses is `SHOP_PUBLIC_URL`. */
@Injectable()
export class AuthorizationServer implements IAuthorizationServer {
  readonly isConfigured: boolean;
  readonly issuer: string;
  readonly resource: string;
  private readonly logger = new Logger(AuthorizationServer.name);
  private built: Provider | undefined;

  constructor(
    @Inject(AUTHORIZATION_OPTIONS) private readonly options: IAuthorizationOptions,
    @Inject(INCIDENT_LOG) private readonly incidents: IIncidentLog,
    private readonly records: OauthRecordRepository,
    private readonly checker: ConnectionChecker,
    private readonly web: PublicWebReader,
  ) {
    this.isConfigured = options.key !== null;
    this.issuer = options.shopUrl;
    this.resource = `${options.shopUrl}${ENDPOINT}`;
  }

  async handle({ request, response }: IBrowser): Promise<void> {
    const { protocol, host } = new URL(this.issuer);
    // The library builds addresses from these. The shop answers at several hosts, and only one of them counts here.
    Object.assign(request.headers, { host, 'x-forwarded-host': host, 'x-forwarded-proto': protocol.slice(0, -1) });
    request.headers.cookie = withoutSession(request.headers.cookie);
    await this.provider.callback()(request, response);
  }

  async findRequest(id: string, { request, response }: IBrowser): Promise<IConnectionRequest | null> {
    const waiting = await this.findInteraction(request, response);
    if (waiting?.uid !== id) return null;
    const { client_id: clientId, redirect_uri: returnAddress, scope } = waiting.params;
    return {
      ...{ id, clientId: textOf(clientId), returnAddress: textOf(returnAddress), continueTo: waiting.returnTo },
      scopes: connectionScopesIn(textOf(scope)),
    };
  }

  async allow(
    { clientId }: IConnectionRequest,
    { grantId, userId, scopes }: Pick<INewConnection, 'grantId' | 'userId' | 'scopes'>,
    { request, response }: IBrowser,
  ): Promise<void> {
    const accountId = String(userId);
    const grant = new this.provider.Grant({ accountId, clientId });
    grant.jti = grantId;
    grant.addResourceScope(this.resource, [...scopes]);
    grant.addOIDCScope('offline_access');
    // What the person left out has an answer too; without one the library would ask again.
    grant.rejectResourceScope(
      this.resource,
      CONNECTION_SCOPES.filter((scope) => !scopes.includes(scope)),
    );
    grant.rejectOIDCScope('openid');
    await grant.save();
    const result = { login: { accountId, remember: false }, consent: { grantId } };
    await this.provider.interactionResult(request, response, result, { mergeWithLastSubmission: false });
  }

  async refuse({ request, response }: IBrowser): Promise<void> {
    const result = { error: 'access_denied', error_description: 'The person refused the connection.' };
    await this.provider.interactionResult(request, response, result, { mergeWithLastSubmission: false });
  }

  async findAccessToken(token: string): Promise<IAccessToken | null> {
    if (!this.isConfigured) return null;
    const found = await this.provider.AccessToken.find(token);
    if (!found?.grantId || !found.clientId || found.aud !== this.resource) return null;
    return {
      ...{ grantId: found.grantId, clientId: found.clientId, scopes: connectionScopesIn(found.scope) },
      expiresAt: new Date((found.exp ?? 0) * 1000),
    };
  }

  removeExpired(): Promise<void> {
    return this.records.removeExpired();
  }

  private async findInteraction(request: IncomingMessage, response: ServerResponse): Promise<Interaction | null> {
    try {
      return await this.provider.interactionDetails(request, response);
    } catch (error) {
      if (error instanceof errors.SessionNotFound) return null;
      throw error;
    }
  }

  private get provider(): Provider {
    return (this.built ??= this.build());
  }

  private build(): Provider {
    if (this.options.key === null) throw new Error('CONNECTIONS_KEY is not set.');
    const provider = new Provider(
      this.issuer,
      providerConfiguration({
        ...{ resource: this.resource, consentUrl: `${this.issuer}${CONSENT_PAGE}`, key: this.options.key },
        ...{ records: this.records, checker: this.checker, web: this.web },
      }),
    );
    provider.proxy = true;
    // Why a proof was refused is only here; the application reads that it was. The words are those of the library.
    provider.on('grant.error', (_, error) => {
      if (error instanceof errors.InvalidClientAuth)
        this.logger.warn(`An application did not prove who it is: ${error.error_detail ?? 'no reason'}`);
    });
    provider.on('server_error', ({ path }, error) => {
      this.logger.error(error);
      const { message, stack } = error;
      this.incidents.report({
        source: 'api',
        where: `OAuth ${path.replace(/[\w-]{20,}$/, '')}`,
        message,
        detail: stack,
      });
    });
    return provider;
  }
}
