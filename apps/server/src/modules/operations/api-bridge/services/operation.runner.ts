import type { AddressInfo } from 'node:net';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { ForbiddenError, InvalidRequestError } from '#common/domain/errors.js';
import { ActingFor } from '#platform/auth/acting-for.js';
import type { Env } from '#platform/config/env.schema.js';
import { type ApiError, apiErrorSchema } from '#platform/http/api-error.schema.js';
import { IdentityFacade } from '../../../customers/identity/index.js';
import { type IConnectedApplication, PERSONAL_SCOPE } from '../../connections/index.js';
import { hidePersonal } from '../policies/personal-fields.policy.js';
import type { IOperation } from './operation.catalogue.js';

const TIMEOUT_MS = 60_000;

export type OperationInput = Readonly<Record<string, unknown>>;

export type OperationAnswer =
  | { readonly answer: unknown; readonly isHidden: boolean }
  /** A file, which the person opens. */
  | { readonly link: string }
  | { readonly refusal: ApiError };

/** One part of a path stays one part: with "." and ".." in it the address would be the one of another route. */
const partOfPath = (name: string, values: readonly unknown[]): string => {
  const text = values.join(',');
  if (/^\.{0,2}$/.test(text)) throw new InvalidRequestError(`${name} is no "${text}".`);
  return encodeURIComponent(text);
};

/**
 * Runs a route of the API as the person of a connection: a request over HTTP to this very process, so that the guards,
 * the schemas, the idempotency keys and the filters are the ones of the admin site.
 */
@Injectable()
export class OperationRunner {
  private readonly shopUrl: string;

  constructor(
    private readonly adapter: HttpAdapterHost,
    private readonly actingFor: ActingFor,
    private readonly identity: IdentityFacade,
    config: ConfigService<Env, true>,
  ) {
    this.shopUrl = config.get('SHOP_PUBLIC_URL', { infer: true });
  }

  async read(
    operation: IOperation,
    input: OperationInput,
    { connectionId, userId, scopes }: Pick<IConnectedApplication, 'connectionId' | 'scopes' | 'userId'>,
    signal: AbortSignal,
  ): Promise<OperationAnswer> {
    const { area, personal } = operation;
    const missing = [
      ...(area && !scopes.includes(`${area}:read`) ? [`${area}:read`] : []),
      ...(personal === 'whole' && !scopes.includes(PERSONAL_SCOPE) ? [PERSONAL_SCOPE] : []),
    ];
    if (missing.length)
      throw new ForbiddenError(
        `This connection may not do that: it lacks ${missing.join(' and ')}. An admin can connect again and allow it.`,
      );
    const actor = await this.identity.findAdmin(userId);
    if (!actor) throw new ForbiddenError('This connection belongs to nobody who works at the shop.');

    const address = this.addressOf(operation, input);
    const response = await this.actingFor.run(actor, (headers) =>
      fetch(`${this.ownAddress()}${address}`, {
        // The limits count by address, and everybody who uses Claude shares the addresses of one company.
        headers: { ...headers, 'x-forwarded-for': `connection-${connectionId}` },
        redirect: 'manual',
        signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      }).then(async (answered) => ({ answered, body: Buffer.from(await answered.arrayBuffer()) })),
    );
    return this.answerOf(response, {
      // The admin site shows the same file to whoever is signed in there.
      fileLink: `${this.shopUrl}${address}`,
      personal: personal === 'whole' || scopes.includes(PERSONAL_SCOPE) ? new Set<string>() : personal,
    });
  }

  private answerOf(
    { answered, body }: { readonly answered: Response; readonly body: Buffer },
    { fileLink, personal }: { readonly fileLink: string; readonly personal: ReadonlySet<string> },
  ): OperationAnswer {
    const { status, headers } = answered;
    const type = headers.get('content-type') ?? '';
    const location = headers.get('location');
    if (location !== null) return { link: new URL(location, this.shopUrl).href };
    if (status >= 400) return { refusal: apiErrorSchema.parse(JSON.parse(body.toString())) };
    if (type.startsWith('application/json')) return hidePersonal(JSON.parse(body.toString()), personal);
    return type.startsWith('text/') ? { answer: body.toString(), isHidden: false } : { link: fileLink };
  }

  /** The path and the query. A name the route does not know is refused, because the route itself would pass over it. */
  private addressOf({ id, path, parameters }: IOperation, input: OperationInput): string {
    const known = new Map(parameters.map((parameter) => [parameter.name, parameter]));
    const unknown = Object.keys(input).filter((name) => !known.has(name));
    const missing = parameters.filter(({ name, isRequired }) => isRequired && input[name] === undefined);
    if (unknown.length || missing.length)
      throw new InvalidRequestError(
        [
          unknown.length ? `${id} does not know ${unknown.join(', ')}.` : '',
          missing.length ? `${id} needs ${missing.map(({ name }) => name).join(', ')}.` : '',
          `Its inputs: ${[...known.keys()].join(', ') || 'none'}.`,
        ]
          .filter(Boolean)
          .join(' '),
      );
    let address = path;
    const query = new URLSearchParams();
    for (const [name, value] of Object.entries(input)) {
      const values = (Array.isArray(value) ? value : [value]).filter((item) => item !== undefined && item !== null);
      if (known.get(name)?.in === 'path') address = address.replace(`{${name}}`, partOfPath(name, values));
      else for (const item of values) query.append(name, String(item));
    }
    return query.size ? `${address}?${query.toString()}` : address;
  }

  private ownAddress(): string {
    const server = this.adapter.httpAdapter.getHttpServer() as { address(): AddressInfo };
    return `http://127.0.0.1:${server.address().port}`;
  }
}
