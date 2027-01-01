import type { AddressInfo } from 'node:net';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { ForbiddenError, InvalidRequestError } from '#common/domain/errors.js';
import { ActingFor } from '#platform/auth/acting-for.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import type { Env } from '#platform/config/env.schema.js';
import { type ApiError, apiErrorSchema } from '#platform/http/api-error.schema.js';
import { IdentityFacade } from '../../../customers/identity/index.js';
import {
  type Audience,
  type ConnectionScope,
  type IApplicationAtWork,
  PERSONAL_SCOPE,
} from '../../connections/index.js';
import type { OperationInput } from '../policies/operation-input.policy.js';
import { requestOf } from '../policies/operation-input.policy.js';
import { hidePersonal } from '../policies/personal-fields.policy.js';
import type { IOperation } from './operation.catalogue.js';

const TIMEOUT_MS = 60_000;

export type OperationAnswer =
  | { readonly answer: unknown; readonly isHidden: boolean }
  /** A file, which the person opens. */
  | { readonly link: string }
  | { readonly refusal: ApiError };

interface IRunOptions {
  readonly signal?: AbortSignal | undefined;
  /** For the routes that ask for one, so that a repeated request does nothing twice. */
  readonly key?: string;
  readonly files?: readonly File[];
  /** What goes into the form with them. */
  readonly fields?: OperationInput;
  /** The person entered the code of their authenticator app for this very request. */
  readonly hasStepUp?: boolean;
}

/** What this connection lacks for the operation. */
export const missingScopes = (
  { area, method, personal }: Pick<IOperation, 'area' | 'method' | 'personal'>,
  scopes: IApplicationAtWork['scopes'],
): ConnectionScope[] => {
  const wanted: ConnectionScope[] = area ? [`${area}:read`] : [];
  if (area && method !== 'get') wanted.push(`${area}:write`);
  if (personal === 'whole') wanted.push(PERSONAL_SCOPE);
  return wanted.filter((scope) => !scopes.includes(scope));
};

/**
 * Runs a route of the API as the person of a connection: a request over HTTP to this very process, so that the guards,
 * the schemas, the idempotency keys and the filters are the ones of the site.
 */
@Injectable()
export class OperationRunner {
  private readonly sites: Readonly<Record<Audience, string>>;

  constructor(
    private readonly adapter: HttpAdapterHost,
    private readonly actingFor: ActingFor,
    private readonly identity: IdentityFacade,
    config: ConfigService<Env, true>,
  ) {
    this.sites = {
      admin: config.get('ADMIN_PUBLIC_URL', { infer: true }),
      shop: config.get('SHOP_PUBLIC_URL', { infer: true }),
    };
  }

  async assertAllowed(operation: IOperation, { userId, audience, scopes }: IApplicationAtWork): Promise<IActor> {
    const missing = missingScopes(operation, scopes);
    if (missing.length) {
      const wayOut =
        audience === 'admin'
          ? 'The person can open it on the page of this connection on the admin site, or connect again'
          : 'The person can connect again and allow it';
      throw new ForbiddenError(`This connection may not do that: it lacks ${missing.join(' and ')}. ${wayOut}.`);
    }
    const actor = await this.identity.findActor(userId, audience);
    if (!actor) throw new ForbiddenError('This account may not sign in here any more.');
    return actor;
  }

  async run(
    operation: IOperation,
    input: OperationInput,
    application: IApplicationAtWork,
    options: IRunOptions = {},
  ): Promise<OperationAnswer> {
    const actor = await this.assertAllowed(operation, application);
    const answered = await this.send(operation, input, { actor, application, ...options });
    const { personal } = operation;
    const { scopes } = application;
    return this.answerOf(
      answered,
      this.sites[application.audience],
      personal === 'whole' || scopes.includes(PERSONAL_SCOPE) ? new Set<string>() : personal,
    );
  }

  /** What the person would see, for the shop itself: whatever the connection may see. */
  async look(operation: IOperation, input: OperationInput, application: IApplicationAtWork): Promise<unknown> {
    const actor = await this.identity.findActor(application.userId, application.audience);
    if (!actor) throw new ForbiddenError('This account may not sign in here any more.');
    const sent = await this.send(operation, input, { actor, application });
    const answered = await this.answerOf(sent, this.sites[application.audience], new Set());
    if ('refusal' in answered) throw new InvalidRequestError(answered.refusal.error);
    return 'answer' in answered ? answered.answer : null;
  }

  private async send(
    operation: IOperation,
    input: OperationInput,
    {
      actor,
      application: { application: name, connectionId },
      key,
      files = [],
      fields = {},
      hasStepUp = false,
      signal,
    }: IRunOptions & { readonly actor: IActor; readonly application: IApplicationAtWork },
  ): Promise<{ readonly address: string; readonly answered: Response }> {
    const { address, body } = requestOf(operation, input);
    const form = new FormData();
    for (const name of Object.keys(operation.formFields)) form.append(name, String(fields[name]));
    for (const file of files) form.append(operation.files ?? 'files', file);
    const answered = await this.actingFor.run({ ...actor, hasStepUp }, { name, connectionId }, async (headers) => {
      const response = await fetch(`${this.ownAddress()}${address}`, {
        method: operation.method.toUpperCase(),
        headers: {
          ...headers,
          // The limits count by address, and everybody who uses Claude shares the addresses of one company.
          'x-forwarded-for': `connection-${connectionId}`,
          ...(key !== undefined && { 'idempotency-key': key }),
          ...(body && { 'content-type': 'application/json' }),
        },
        ...(body && { body: JSON.stringify(body) }),
        ...(operation.files !== null && { body: form }),
        redirect: 'manual',
        signal: AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(TIMEOUT_MS)]),
      });
      // To the end, while the request still has its person.
      return new Response(await response.arrayBuffer().then((content) => (content.byteLength ? content : null)), {
        status: response.status,
        headers: response.headers,
      });
    });
    return { address, answered };
  }

  private async answerOf(
    { address, answered }: { readonly address: string; readonly answered: Response },
    site: string,
    personal: ReadonlySet<string>,
  ): Promise<OperationAnswer> {
    const { status, headers, body } = answered;
    const type = headers.get('content-type') ?? '';
    const location = headers.get('location');
    if (location !== null) return { link: new URL(location, site).href };
    if (status >= 400) return { refusal: apiErrorSchema.parse(await answered.json()) };
    if (body === null) return { answer: null, isHidden: false };
    if (type.startsWith('application/json')) return hidePersonal(await answered.json(), personal);
    // The site shows the same file to whoever is signed in there.
    return type.startsWith('text/')
      ? { answer: await answered.text(), isHidden: false }
      : { link: `${site}${address}` };
  }

  private ownAddress(): string {
    const server = this.adapter.httpAdapter.getHttpServer() as { address(): AddressInfo };
    return `http://127.0.0.1:${server.address().port}`;
  }
}
