export interface ISuperAiOptions {
  /** Without an account of the shop, fees are estimated. */
  readonly token: string | undefined;
  /** Of the account before this one: only it knows the waybills it made. */
  readonly previousToken: string | undefined;
  readonly baseUrl: string;
  /** SuperAI has no sandbox: `simulate` never books a real carrier. */
  readonly mode: 'live' | 'simulate';
}

export const SUPERAI_URL = 'https://api.superai.vn';

export const SUPERAI_OPTIONS = Symbol('SUPERAI_OPTIONS');
