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
import { type Audience, connectionScopesIn, SCOPES_OF } from '../../domain/connection-scope.js';
import type { INewConnection } from '../../domain/connection.entity.js';
import { OauthRecordRepository } from '../persistence/oauth-record.repository.js';
import { AUTHORIZATION_OPTIONS, type IAuthorizationOptions } from './authorization-options.interface.js';
import { providerConfiguration, SESSION_COOKIE } from './provider-configuration.js';

/** Where the applications work, and what each of their tokens is for. */
const ENDPOINTS: Readonly<Record<Audience, string>> = { admin: '/api/mcp/admin', shop: '/api/mcp/account' };
/** The pages that ask the person: of the admin site, and of the shop. */
const CONSENT_PAGES: Readonly<Record<Audience, string>> = {
  admin: '/admin/ai/connections/allow',
  shop: '/vi/account/connections/allow',
};
/** Every connection starts from nothing: who allowed the last one in this browser is not who is asked now. */
const withoutSession = (cookies = ''): string =>
  cookies
    .split(';')
    .filter((cookie) => !cookie.trim().startsWith(SESSION_COOKIE))
    .join(';');
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');

/**
 * `oidc-provider`, on the tables of this module. An admin site with a host of its own has a provider of its own, because
 * the cookie of a sign-in belongs to one host; what they remember is in the same tables.
 */
@Injectable()
export class AuthorizationServer implements IAuthorizationServer {
  readonly isConfigured: boolean;
  readonly issuers: Readonly<Record<Audience, string>>;
  readonly resources: Readonly<Record<Audience, string>>;
  private readonly logger = new Logger(AuthorizationServer.name);
  /** By issuer. */
  private readonly built = new Map<string, Provider>();

  constructor(
    @Inject(AUTHORIZATION_OPTIONS) private readonly options: IAuthorizationOptions,
    @Inject(INCIDENT_LOG) private readonly incidents: IIncidentLog,
    private readonly records: OauthRecordRepository,
    private readonly checker: ConnectionChecker,
    private readonly web: PublicWebReader,
  ) {
    this.isConfigured = options.key !== null;
    this.issuers = options.sites;
    this.resources = this.addressesOf(ENDPOINTS);
  }

  async handle({ request, response }: IBrowser): Promise<void> {
    const issuer = this.issuerAt(request);
    const { protocol, host } = new URL(issuer);
    // The library builds addresses from these. The shop answers at several hosts, and only the issuer counts here.
    Object.assign(request.headers, { host, 'x-forwarded-host': host, 'x-forwarded-proto': protocol.slice(0, -1) });
    request.headers.cookie = withoutSession(request.headers.cookie);
    await this.providerOf(issuer).callback()(request, response);
  }

  async findRequest(id: string, { request, response }: IBrowser): Promise<IConnectionRequest | null> {
    const waiting = await this.findInteraction(request, response);
    if (waiting?.uid !== id) return null;
    const { client_id: clientId, redirect_uri: returnAddress, scope, resource } = waiting.params;
    const audience = this.audienceOf(resource);
    if (!audience) return null;
    return {
      ...{
        id,
        audience,
        clientId: textOf(clientId),
        returnAddress: textOf(returnAddress),
        continueTo: waiting.returnTo,
      },
      scopes: connectionScopesIn(textOf(scope), audience),
    };
  }

  async allow(
    { clientId, audience }: IConnectionRequest,
    { grantId, userId, scopes }: Pick<INewConnection, 'grantId' | 'userId' | 'scopes'>,
    { request, response }: IBrowser,
  ): Promise<void> {
    const accountId = String(userId);
    const resource = this.resources[audience];
    const provider = this.providerOf(this.issuers[audience]);
    const grant = new provider.Grant({ accountId, clientId });
    grant.jti = grantId;
    grant.addResourceScope(resource, [...scopes]);
    grant.addOIDCScope('offline_access');
    // What the person left out has an answer too; without one the library would ask again.
    grant.rejectResourceScope(
      resource,
      SCOPES_OF[audience].filter((scope) => !scopes.includes(scope)),
    );
    grant.rejectOIDCScope('openid');
    await grant.save();
    const result = { login: { accountId, remember: false }, consent: { grantId } };
    await provider.interactionResult(request, response, result, { mergeWithLastSubmission: false });
  }

  async refuse({ request, response }: IBrowser): Promise<void> {
    const result = { error: 'access_denied', error_description: 'The person refused the connection.' };
    await this.providerOf(this.issuerAt(request)).interactionResult(request, response, result, {
      mergeWithLastSubmission: false,
    });
  }

  async findAccessToken(token: string): Promise<IAccessToken | null> {
    if (!this.isConfigured) return null;
    const found = await this.providerOf(this.issuers.shop).AccessToken.find(token);
    const audience = this.audienceOf(found?.aud);
    if (!found?.grantId || !found.clientId || !audience) return null;
    return {
      ...{ grantId: found.grantId, audience, clientId: found.clientId },
      scopes: connectionScopesIn(found.scope, audience),
      expiresAt: new Date((found.exp ?? 0) * 1000),
    };
  }

  removeExpired(): Promise<void> {
    return this.records.removeExpired();
  }

  /** Which endpoint this is; the library asks for one that is there and open. */
  private audienceOf(resource: unknown): Audience | undefined {
    return (['admin', 'shop'] as const).find((audience) => this.resources[audience] === resource);
  }

  private addressesOf(paths: Readonly<Record<Audience, string>>): Readonly<Record<Audience, string>> {
    return { admin: `${this.issuers.admin}${paths.admin}`, shop: `${this.issuers.shop}${paths.shop}` };
  }

  /** Of the site the browser is at; any other host counts as the shop. */
  private issuerAt({ headers }: IncomingMessage): string {
    return headers.host === new URL(this.issuers.admin).host ? this.issuers.admin : this.issuers.shop;
  }

  private async findInteraction(request: IncomingMessage, response: ServerResponse): Promise<Interaction | null> {
    try {
      return await this.providerOf(this.issuerAt(request)).interactionDetails(request, response);
    } catch (error) {
      if (error instanceof errors.SessionNotFound) return null;
      throw error;
    }
  }

  private providerOf(issuer: string): Provider {
    const provider = this.built.get(issuer) ?? this.build(issuer);
    this.built.set(issuer, provider);
    return provider;
  }

  private build(issuer: string): Provider {
    if (this.options.key === null) throw new Error('CONNECTIONS_KEY is not set.');
    const provider = new Provider(
      issuer,
      providerConfiguration({
        audiences: (['admin', 'shop'] as const).filter((audience) => this.issuers[audience] === issuer),
        ...{ resources: this.resources, consentUrls: this.addressesOf(CONSENT_PAGES), key: this.options.key },
        audienceOf: (resource) => this.audienceOf(resource),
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
