export type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
export type Role = 'guest' | 'customer' | 'staff' | 'admin' | 'agent';
export type InputSource = 'params' | 'query' | 'body' | 'cookies' | 'headers';
/** `http`: a test sends the request. `service`: a test calls the service method behind it. */
export type Coverage = 'http' | 'service' | 'none';

export interface IRouteError {
  readonly status: number;
  /** The stable `errorCode` (or `code` of the Agent API); absent when the shop only sends a message. */
  readonly code?: string;
  readonly message: string;
}

export interface IRoute {
  readonly method: Method;
  /** Express path below the shop's origin, such as `/api/orders/:id`. */
  readonly path: string;
  readonly handler: string;
  /** Who gets past the login and role checks in front of the handler. */
  readonly access: readonly Role[];
  /** Checks inside the handler or its service on top of `access`, such as a finance permission. */
  readonly guards: readonly string[];
  readonly inputs: Partial<Record<InputSource, readonly string[]>>;
  readonly success: readonly { readonly status: number; readonly kind: string; readonly fields: readonly string[] }[];
  readonly errors: readonly IRouteError[];
  readonly coverage: Coverage;
  readonly tests: readonly string[];
  /** The earlier route that always answers instead, when Express can never reach this one. */
  readonly shadowedBy?: string;
}
