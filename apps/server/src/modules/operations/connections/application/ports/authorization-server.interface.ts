import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Audience, ConnectionScope } from '../../domain/connection-scope.js';
import type { INewConnection } from '../../domain/connection.entity.js';

/** The browser that asks: a request belongs to the one it started in, which holds a signed cookie of it. */
export interface IBrowser {
  readonly request: IncomingMessage;
  readonly response: ServerResponse;
}

/** An application waits for the answer of a person. */
export interface IConnectionRequest {
  readonly id: string;
  readonly audience: Audience;
  readonly clientId: string;
  readonly returnAddress: string;
  readonly scopes: readonly ConnectionScope[];
  /** Where the browser goes on after the answer, and from there back to the application. */
  readonly continueTo: string;
}

export interface IAccessToken {
  readonly grantId: string;
  readonly audience: Audience;
  readonly clientId: string;
  readonly scopes: readonly ConnectionScope[];
  readonly expiresAt: Date;
}

export interface IAuthorizationServer {
  /** Whether the server has the key it signs with. */
  readonly isConfigured: boolean;
  /** What it calls itself: to admins the address of their site, to customers the one of the shop. */
  readonly issuers: Readonly<Record<Audience, string>>;
  /** The endpoints its tokens are for, each for one of them. */
  readonly resources: Readonly<Record<Audience, string>>;
  /** Answers a request to one of the addresses of the sign-in. */
  handle(browser: IBrowser): Promise<void>;
  /** `null` when it does not wait in this browser, or no longer. */
  findRequest(id: string, browser: IBrowser): Promise<IConnectionRequest | null>;
  /** From now on `grantId` names the connection in every code and token of this request. */
  allow(
    request: IConnectionRequest,
    connection: Pick<INewConnection, 'grantId' | 'userId' | 'scopes'>,
    browser: IBrowser,
  ): Promise<void>;
  refuse(browser: IBrowser): Promise<void>;
  /** `null` for anything that is no token of this server, or an old one. */
  findAccessToken(token: string): Promise<IAccessToken | null>;
  /** Codes, tokens and requests whose time is over. */
  removeExpired(): Promise<void>;
}

export const AUTHORIZATION_SERVER = Symbol('AUTHORIZATION_SERVER');
